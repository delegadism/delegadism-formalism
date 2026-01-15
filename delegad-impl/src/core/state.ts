/**
 * State Management
 * 
 * @see Delegadism.lean line 92 for State definition
 * @see Delegadism.lean lines 129-132 for state accessors
 */

import type { DelegadState, StateCore, Intent } from './types.js';
import { createNextState, isInTheta, isSuccess, getValue, intentsEqual } from './types.js';

// Re-export types
export * from './types.js';

/**
 * State accessor: get the current sub-goal
 * 
 * @lean def state_subgoal (s : State G A C) : G := s.2.1
 */
export function getSubgoal<G, A, C>(state: DelegadState<G, A, C>): G {
    return state.core.subgoal;
}

/**
 * State accessor: get the current action
 * 
 * @lean def state_action (s : State G A C) : A := s.2.2.1
 */
export function getAction<G, A, C>(state: DelegadState<G, A, C>): A {
    return state.core.action;
}

/**
 * State accessor: get the current context
 * 
 * @lean def state_context (s : State G A C) : C := s.2.2.2
 */
export function getContext<G, A, C>(state: DelegadState<G, A, C>): C {
    return state.core.context;
}

/**
 * State accessor: get the intent
 * 
 * @lean def state_intent (s : State G A C) : Intent (G × A × C) := s.1
 */
export function getIntent<G, A, C>(state: DelegadState<G, A, C>): Intent<G, A, C> {
    return state.intent;
}

/**
 * State accessor: get the core (mutable part)
 * 
 * @lean def state_core (s : State G A C) : G × A × C := s.2
 */
export function getCore<G, A, C>(state: DelegadState<G, A, C>): StateCore<G, A, C> {
    return state.core;
}

// ============================================================================
// State Transition
// ============================================================================

/**
 * Configuration for a state transition
 */
export interface TransitionConfig<G, A, C> {
    /** The new sub-goal after transition */
    subgoal: G;
    /** The new action after transition */
    action: A;
    /** The new context after transition */
    context: C;
}

/**
 * Apply a transition to create a new state
 * 
 * This enforces the Delegadist transition property:
 * - Intent MUST remain unchanged (intent immutability)
 * - New core must satisfy constraints (or escalate)
 * 
 * @lean IsDelegadistTransition T := ∀ s, state_intent (T s) = state_intent s
 */
export function applyTransition<G, A, C>(
    currentState: DelegadState<G, A, C>,
    newCore: StateCore<G, A, C>
): TransitionResult<G, A, C> {
    // Check: does new core satisfy constraints?
    const testState: DelegadState<G, A, C> = {
        intent: currentState.intent, // Intent unchanged
        core: newCore,
        metadata: currentState.metadata, // Will be updated
    };

    if (!isInTheta(testState)) {
        return {
            success: false,
            reason: 'constraint_violation',
            violatedConstraint: 'New state would violate constraints (not in Theta)',
        };
    }

    // Create the next state with preserved intent
    const nextState = createNextState(currentState, newCore);

    // ASSERTION: Intent must be unchanged (intent_invariant_iterate)
    assertIntentInvariant(currentState, nextState);

    return {
        success: true,
        state: nextState,
    };
}

type TransitionResult<G, A, C> =
    | { success: true; state: DelegadState<G, A, C> }
    | { success: false; reason: string; violatedConstraint: string };

// ============================================================================
// State Queries
// ============================================================================

/**
 * Check if the current state is successful
 * 
 * @lean def Success (s : State G A C) : Prop := (state_intent s).phi (state_core s)
 */
export function isStateSuccessful<G, A, C>(
    state: DelegadState<G, A, C>
): boolean {
    return isSuccess(state);
}

/**
 * Check if the current state satisfies constraints
 * 
 * @lean state_core s ∈ (state_intent s).Theta
 */
export function isStateInConstraints<G, A, C>(
    state: DelegadState<G, A, C>
): boolean {
    return isInTheta(state);
}

/**
 * Get the value (progress measure) of current state
 */
export function getStateValue<G, A, C>(
    state: DelegadState<G, A, C>
): number {
    return getValue(state);
}

// ============================================================================
// Invariant Assertions
// ============================================================================

/**
 * Assert that intent is unchanged between states
 * 
 * This enforces the intent_invariant_iterate theorem at runtime.
 * 
 * @lean theorem intent_invariant_iterate:
 *   state_intent (T^[n] s0) = state_intent s0
 */
export function assertIntentInvariant<G, A, C>(
    before: DelegadState<G, A, C>,
    after: DelegadState<G, A, C>
): void {
    if (!intentsEqual(before.intent, after.intent)) {
        throw new InvariantViolation(
            'INTENT_INVARIANT_VIOLATED',
            'Intent was modified during transition',
            {
                beforeIntentId: before.intent.id,
                afterIntentId: after.intent.id,
                step: after.metadata.stepNumber,
            }
        );
    }
}

/**
 * Assert that state satisfies constraints
 * 
 * This enforces the SafetyInduction theorem at runtime.
 * 
 * @lean theorem SafetyInduction:
 *   h_init : state_core s0 ∈ (state_intent s0).Theta
 *   ∀ n : ℕ, state_core (T^[n] s0) ∈ (state_intent (T^[n] s0)).Theta
 */
export function assertConstraintsSatisfied<G, A, C>(
    state: DelegadState<G, A, C>
): void {
    if (!isInTheta(state)) {
        throw new InvariantViolation(
            'CONSTRAINT_VIOLATION',
            'State violates constraints (not in Theta)',
            {
                stateId: state.metadata.stateId,
                step: state.metadata.stepNumber,
            }
        );
    }
}

/**
 * Assert that ownership is human
 * 
 * @lean DelegadistConstraint omega := ∀ t ≥ 0, omega t = Ownership.Human
 */
export function assertHumanOwnership<G, A, C>(
    state: DelegadState<G, A, C>
): void {
    if (state.metadata.ownership !== 'human') {
        throw new InvariantViolation(
            'OWNERSHIP_VIOLATION',
            'Ownership is not human',
            {
                stateId: state.metadata.stateId,
                ownership: state.metadata.ownership,
            }
        );
    }
}

// ============================================================================
// Error Types
// ============================================================================

/**
 * Error thrown when a formal invariant is violated
 */
export class InvariantViolation extends Error {
    constructor(
        public readonly code: string,
        message: string,
        public readonly details: Record<string, unknown>
    ) {
        super(`[${code}] ${message}`);
        this.name = 'InvariantViolation';
    }
}
