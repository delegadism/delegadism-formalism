/**
 * Transition Function Implementation
 * 
 * This is the core of the Delegad engine - the transition function T.
 * 
 * @see Delegadism.lean line 153 for IsDelegadistTransition
 * @see Delegadism.lean lines 417-433 for SafetyInduction theorem
 */

import type { DelegadState, StateCore } from '../core/types.js';
import {
    createNextState,
    isInTheta,
    isSuccess,
    assertIntentInvariant,
    assertConstraintsSatisfied,
    assertHumanOwnership,
} from '../core/state.js';
import { shouldEscalate, type EscalationReason } from '../escalation/conditions.js';
import { handleEscalation } from '../escalation/handler.js';

/**
 * Configuration for the transition function
 */
export interface TransitionConfig<G, A, C> {
    /** Maximum steps before forced termination */
    maxSteps: number;

    /** Minimum confidence threshold (kappa_min) */
    minConfidence: number;

    /** Function to compute next core state */
    computeNextCore: (state: DelegadState<G, A, C>) => Promise<StateCore<G, A, C>>;

    /** Function to compute confidence score */
    computeConfidence: (subgoal: G, context: C) => Promise<number>;

    /** Set of expected contexts */
    expectedContexts: Set<string>;

    /** Handler for escalation */
    onEscalation: (state: DelegadState<G, A, C>, reason: EscalationReason) => Promise<void>;

    /** Handler for success */
    onSuccess: (state: DelegadState<G, A, C>) => Promise<void>;
}

/**
 * The main transition function
 * 
 * @lean
 * def IsDelegadistTransition (T : State G A C → State G A C) : Prop :=
 *   ∀ s, state_intent (T s) = state_intent s
 * 
 * This function enforces:
 * 1. Intent immutability
 * 2. Constraint preservation
 * 3. Escalation when necessary
 */
export async function transition<G, A, C>(
    state: DelegadState<G, A, C>,
    config: TransitionConfig<G, A, C>
): Promise<TransitionResult<G, A, C>> {
    // PRE-CONDITIONS: Check invariants
    assertHumanOwnership(state);
    assertConstraintsSatisfied(state);

    // Check if we should escalate
    const escalationCheck = await shouldEscalate(state, {
        minConfidence: config.minConfidence,
        computeConfidence: config.computeConfidence,
        expectedContexts: config.expectedContexts,
    });

    if (escalationCheck.shouldEscalate) {
        await handleEscalation(state, escalationCheck.reason, config.onEscalation);
        return {
            type: 'escalated',
            state,
            reason: escalationCheck.reason,
        };
    }

    // Compute the next core state
    const nextCore = await config.computeNextCore(state);

    // Check if next state would violate constraints
    const testState: DelegadState<G, A, C> = {
        intent: state.intent,
        core: nextCore,
        metadata: state.metadata,
    };

    if (!isInTheta(testState)) {
        // Would violate constraints - escalate instead
        const reason: EscalationReason = {
            type: 'constraint_violation',
            message: 'Next state would violate constraints',
            details: { nextCore },
        };
        await handleEscalation(state, reason, config.onEscalation);
        return {
            type: 'escalated',
            state,
            reason,
        };
    }

    // Create the next state (preserving intent)
    const nextState = createNextState(state, nextCore);

    // POST-CONDITIONS: Assert invariants
    assertIntentInvariant(state, nextState);
    assertConstraintsSatisfied(nextState);
    assertHumanOwnership(nextState);

    // Check for success
    if (isSuccess(nextState)) {
        await config.onSuccess(nextState);
        return {
            type: 'success',
            state: nextState,
        };
    }

    // Continue execution
    return {
        type: 'continue',
        state: nextState,
    };
}

/**
 * Result of a single transition
 */
export type TransitionResult<G, A, C> =
    | { type: 'continue'; state: DelegadState<G, A, C> }
    | { type: 'success'; state: DelegadState<G, A, C> }
    | { type: 'escalated'; state: DelegadState<G, A, C>; reason: EscalationReason };

/**
 * Check if the system is halted
 * 
 * @lean sys.Halt s
 */
export function isHalted<G, A, C>(result: TransitionResult<G, A, C>): boolean {
    return result.type === 'success' || result.type === 'escalated';
}
