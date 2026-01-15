/**
 * Escalation Conditions
 * 
 * Determines when the system should escalate to a human.
 * 
 * @see Delegadism.lean lines 163-171 for EscalationCondition
 * @see Delegadism.lean lines 530-538 for EscalationCharacterization theorem
 */

import type { DelegadState } from '../core/types.js';
import { getSubgoal, getContext } from '../core/state.js';

/**
 * Reason for escalation
 * 
 * @lean
 * def EscalationCondition ... (s : State G A C) : Prop :=
 *   kappa (state_subgoal s) (state_context s) < kappa_min ∨
 *   ¬ Consistent T achieve progress (state_subgoal s) (state_intent s) ∨
 *   state_context s ∉ C_expected
 */
export interface EscalationReason {
    type: EscalationReasonType;
    message: string;
    details: Record<string, unknown>;
}

export type EscalationReasonType =
    | 'low_confidence'      // kappa < kappa_min
    | 'inconsistent_subgoal' // ¬ Consistent g i
    | 'unexpected_context'  // context ∉ C_expected
    | 'constraint_violation' // state would leave Theta
    | 'max_steps_exceeded'  // bounded execution limit
    | 'tool_failure'        // external tool failed
    | 'user_requested';     // manual escalation

/**
 * Configuration for escalation checking
 */
export interface EscalationConfig<G, C> {
    /** Minimum confidence threshold (kappa_min) */
    minConfidence: number;

    /** Function to compute confidence score (kappa) */
    computeConfidence: (subgoal: G, context: C) => Promise<number>;

    /** Set of expected contexts (C_expected) */
    expectedContexts: Set<string>;

    /** Optional: custom inconsistency checker */
    checkConsistency?: (subgoal: G, state: DelegadState<G, unknown, C>) => boolean;
}

/**
 * Result of escalation check
 */
export interface EscalationCheckResult {
    shouldEscalate: boolean;
    reason: EscalationReason;
}

/**
 * Check if escalation condition is met
 * 
 * @lean
 * def EscalationCondition ... (s : State G A C) : Prop :=
 *   kappa (state_subgoal s) (state_context s) < kappa_min ∨
 *   ¬ Consistent T achieve progress (state_subgoal s) (state_intent s) ∨
 *   state_context s ∉ C_expected
 */
export async function shouldEscalate<G, A, C>(
    state: DelegadState<G, A, C>,
    config: EscalationConfig<G, C>
): Promise<EscalationCheckResult> {
    const subgoal = getSubgoal(state);
    const context = getContext(state);

    // Condition 1: Low confidence (kappa < kappa_min)
    const confidence = await config.computeConfidence(subgoal, context);
    if (confidence < config.minConfidence) {
        return {
            shouldEscalate: true,
            reason: {
                type: 'low_confidence',
                message: `Confidence ${confidence} is below threshold ${config.minConfidence}`,
                details: {
                    confidence,
                    threshold: config.minConfidence,
                    subgoal,
                    context,
                },
            },
        };
    }

    // Condition 2: Unexpected context (context ∉ C_expected)
    const contextKey = contextToKey(context);
    if (!config.expectedContexts.has(contextKey)) {
        return {
            shouldEscalate: true,
            reason: {
                type: 'unexpected_context',
                message: `Context '${contextKey}' is not in expected contexts`,
                details: {
                    context,
                    contextKey,
                    expectedContexts: Array.from(config.expectedContexts),
                },
            },
        };
    }

    // Condition 3: Inconsistent sub-goal (if checker provided)
    if (config.checkConsistency && !config.checkConsistency(subgoal, state as DelegadState<G, unknown, C>)) {
        return {
            shouldEscalate: true,
            reason: {
                type: 'inconsistent_subgoal',
                message: 'Sub-goal is inconsistent with current state',
                details: {
                    subgoal,
                },
            },
        };
    }

    // No escalation needed
    return {
        shouldEscalate: false,
        reason: {
            type: 'low_confidence', // placeholder, not used
            message: 'No escalation needed',
            details: {},
        },
    };
}

/**
 * Convert context to a string key for lookup
 */
function contextToKey<C>(context: C): string {
    if (typeof context === 'string') {
        return context;
    }
    if (typeof context === 'object' && context !== null && 'type' in context) {
        return String((context as { type: unknown }).type);
    }
    return JSON.stringify(context);
}

/**
 * Check if a state would trigger escalation
 * 
 * @lean
 * theorem EscalationCharacterization
 *   (h_esc : EscalationCondition ... s) :
 *   sys.Halt s ∧ sys.RequestHuman s
 */
export async function wouldEscalate<G, A, C>(
    state: DelegadState<G, A, C>,
    config: EscalationConfig<G, C>
): Promise<boolean> {
    const result = await shouldEscalate(state, config);
    return result.shouldEscalate;
}
