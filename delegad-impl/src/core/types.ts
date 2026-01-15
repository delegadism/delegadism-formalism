/**
 * Core Types for Delegadism Implementation
 * 
 * These types directly correspond to definitions in Delegadism.lean.
 * Each type includes a reference to its formal definition.
 * 
 * @see Delegadism.lean lines 87-92 for State and Intent
 * @see Delegadism.lean lines 101-104 for Ownership
 * @see Delegadism.lean lines 196-199 for OutcomeVal
 */

/**
 * Ownership type - who has control of the execution
 * 
 * @lean
 * inductive Ownership where
 * | Human
 * | System
 * 
 * INVARIANT: In a Delegadist system, ownership MUST always be Human.
 * The System variant exists to formally define the forbidden state.
 */
export type Ownership = 'human' | 'system';

/**
 * Outcome of an execution
 * 
 * @lean
 * inductive OutcomeVal
 * | Success
 * | Failure
 */
export type OutcomeVal = 'success' | 'failure';

/**
 * The mutable part of state: Sub-goal, Action, Context
 * 
 * @lean
 * def state_core {G A C : Type} (s : State G A C) : G × A × C := s.2
 */
export interface StateCore<G, A, C> {
    readonly subgoal: G;
    readonly action: A;
    readonly context: C;
}

/**
 * Intent structure - defines what success means
 * 
 * @lean
 * structure Intent (S : Type) where
 *   phi : S → Prop       -- Success predicate
 *   V : S → Real         -- Value function
 *   Theta : Set S        -- Constraint set
 * 
 * The Intent is IMMUTABLE during execution (intent_invariant_iterate theorem).
 */
export interface Intent<G, A, C> {
    /**
     * Success predicate - returns true if the goal is achieved
     * @lean phi : S → Prop
     */
    readonly phi: (core: StateCore<G, A, C>) => boolean;

    /**
     * Value function - measures progress toward goal
     * Higher values = closer to success
     * @lean V : S → Real
     */
    readonly V: (core: StateCore<G, A, C>) => number;

    /**
     * Constraint set - returns true if state is allowed
     * @lean Theta : Set S
     */
    readonly theta: (core: StateCore<G, A, C>) => boolean;

    /**
     * Human-readable description of the intent
     */
    readonly description: string;

    /**
     * Unique identifier for tracing
     */
    readonly id: string;
}

/**
 * Complete Delegad State
 * 
 * @lean
 * def State (G A C : Type) := (Intent (G × A × C)) × G × A × C
 * 
 * Key property: state_intent(T(s)) = state_intent(s) for any transition T
 */
export interface DelegadState<G, A, C> {
    /**
     * The intent - MUST NOT change during execution
     * @lean state_intent s = s.1
     */
    readonly intent: Intent<G, A, C>;

    /**
     * The mutable core state
     * @lean state_core s = s.2
     */
    readonly core: StateCore<G, A, C>;

    /**
     * Execution metadata
     */
    readonly metadata: StateMetadata;
}

/**
 * State metadata for operational tracking
 */
export interface StateMetadata {
    /** Unique state ID */
    readonly stateId: string;

    /** Step number in execution */
    readonly stepNumber: number;

    /** Timestamp of state creation */
    readonly timestamp: Date;

    /** ID of previous state (for trajectory) */
    readonly previousStateId: string | null;

    /** Current ownership (should always be 'human') */
    readonly ownership: Ownership;
}

/**
 * Factory function to create initial state
 */
export function createInitialState<G, A, C>(
    intent: Intent<G, A, C>,
    core: StateCore<G, A, C>
): DelegadState<G, A, C> {
    return {
        intent,
        core,
        metadata: {
            stateId: generateStateId(),
            stepNumber: 0,
            timestamp: new Date(),
            previousStateId: null,
            ownership: 'human', // INVARIANT: Always human
        },
    };
}

/**
 * Factory function to create next state (preserving intent)
 * 
 * @lean
 * def IsDelegadistTransition (T : State G A C → State G A C) : Prop :=
 *   ∀ s, state_intent (T s) = state_intent s
 */
export function createNextState<G, A, C>(
    previousState: DelegadState<G, A, C>,
    newCore: StateCore<G, A, C>
): DelegadState<G, A, C> {
    return {
        // CRITICAL: Intent is copied unchanged (intent immutability)
        intent: previousState.intent,
        core: newCore,
        metadata: {
            stateId: generateStateId(),
            stepNumber: previousState.metadata.stepNumber + 1,
            timestamp: new Date(),
            previousStateId: previousState.metadata.stateId,
            ownership: 'human', // INVARIANT: Always human
        },
    };
}

// ============================================================================
// Helper Functions
// ============================================================================

let stateIdCounter = 0;

function generateStateId(): string {
    return `state_${Date.now()}_${++stateIdCounter}`;
}

/**
 * Deep equality check for intents (used in invariant assertions)
 */
export function intentsEqual<G, A, C>(
    a: Intent<G, A, C>,
    b: Intent<G, A, C>
): boolean {
    // Check by ID - intents should be immutable objects with stable IDs
    return a.id === b.id;
}

/**
 * Check if state satisfies constraints (is in Theta)
 * 
 * @lean
 * state_core s ∈ (state_intent s).Theta
 */
export function isInTheta<G, A, C>(state: DelegadState<G, A, C>): boolean {
    return state.intent.theta(state.core);
}

/**
 * Check if state is successful
 * 
 * @lean
 * def Success (s : State G A C) : Prop := (state_intent s).phi (state_core s)
 */
export function isSuccess<G, A, C>(state: DelegadState<G, A, C>): boolean {
    return state.intent.phi(state.core);
}

/**
 * Get value of current state
 */
export function getValue<G, A, C>(state: DelegadState<G, A, C>): number {
    return state.intent.V(state.core);
}
