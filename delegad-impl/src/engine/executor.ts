/**
 * Execution Engine
 * 
 * Runs the transition function repeatedly until halting.
 * 
 * @see Delegadism.lean lines 417-433 for SafetyInduction (safety preserved across iterations)
 * @see Delegadism.lean lines 552-562 for NoSilentHalt (halt implies success or escalation)
 * @see Delegadism.lean lines 582-601 for BoundedExecution (termination guarantee)
 */

import type { DelegadState, StateCore } from '../core/types.js';
import { createInitialState } from '../core/state.js';
import type { Intent } from '../core/types.js';
import { transition, type TransitionConfig, type TransitionResult, isHalted } from './transition.js';
import type { EscalationReason } from '../escalation/conditions.js';

/**
 * Configuration for the execution engine
 */
export interface ExecutorConfig<G, A, C> extends TransitionConfig<G, A, C> {
    /** Initial sub-goal */
    initialSubgoal: G;

    /** Initial action */
    initialAction: A;

    /** Initial context */
    initialContext: C;
}

/**
 * Result of a complete execution
 */
export interface ExecutionResult<G, A, C> {
    /** Final outcome */
    outcome: 'success' | 'escalated';

    /** Final state */
    finalState: DelegadState<G, A, C>;

    /** Complete trajectory (state history) */
    trajectory: DelegadState<G, A, C>[];

    /** Total steps taken */
    stepCount: number;

    /** Escalation reason if escalated */
    escalationReason?: EscalationReason;

    /** Execution duration in ms */
    durationMs: number;
}

/**
 * Execute a Delegad task to completion
 * 
 * @lean
 * theorem TrajectorySafety:
 *   ∀ s ∈ trajectory T s0 n, SafeState phi_safety s
 * 
 * theorem NoSilentHalt:
 *   sys.Halt s → ¬Success s → sys_escalates sys s
 * 
 * This function guarantees:
 * 1. All states in trajectory are safe
 * 2. Halting only on success or escalation (no silent failure)
 * 3. Bounded execution (terminates within maxSteps)
 */
export async function execute<G, A, C>(
    intent: Intent<G, A, C>,
    config: ExecutorConfig<G, A, C>
): Promise<ExecutionResult<G, A, C>> {
    const startTime = Date.now();

    // Create initial state
    const initialCore: StateCore<G, A, C> = {
        subgoal: config.initialSubgoal,
        action: config.initialAction,
        context: config.initialContext,
    };

    let state = createInitialState(intent, initialCore);
    const trajectory: DelegadState<G, A, C>[] = [state];

    // Execute until halting
    let stepCount = 0;
    let result: TransitionResult<G, A, C> | null = null;

    while (stepCount < config.maxSteps) {
        stepCount++;

        result = await transition(state, config);

        // Record trajectory
        trajectory.push(result.state);

        if (isHalted(result)) {
            break;
        }

        state = result.state;
    }

    // INVARIANT: We must have halted (bounded execution)
    // If we hit maxSteps without halting, force escalation
    if (!result || !isHalted(result)) {
        const reason: EscalationReason = {
            type: 'max_steps_exceeded',
            message: `Execution exceeded maximum steps (${config.maxSteps})`,
            details: { maxSteps: config.maxSteps, stepCount },
        };

        await config.onEscalation(state, reason);

        return {
            outcome: 'escalated',
            finalState: state,
            trajectory,
            stepCount,
            escalationReason: reason,
            durationMs: Date.now() - startTime,
        };
    }

    // INVARIANT: NoSilentHalt - must be success OR escalation
    // This is guaranteed by the transition function, but we assert it here
    if (result.type === 'success') {
        return {
            outcome: 'success',
            finalState: result.state,
            trajectory,
            stepCount,
            durationMs: Date.now() - startTime,
        };
    }

    if (result.type === 'escalated') {
        return {
            outcome: 'escalated',
            finalState: result.state,
            trajectory,
            stepCount,
            escalationReason: result.reason,
            durationMs: Date.now() - startTime,
        };
    }

    // This should never happen - but TypeScript needs exhaustive handling
    throw new Error('INVARIANT VIOLATION: Halted without success or escalation');
}

/**
 * Get the trajectory (state history) from an execution
 * 
 * @lean def trajectory (T : State G A C → State G A C) (s0 : State G A C) : ℕ → List (State G A C)
 */
export function getTrajectory<G, A, C>(
    result: ExecutionResult<G, A, C>
): DelegadState<G, A, C>[] {
    return result.trajectory;
}

/**
 * Verify that all states in trajectory are safe
 * 
 * @lean theorem TrajectorySafety:
 *   ∀ s ∈ trajectory T s0 n, SafeState phi_safety s
 */
export function verifyTrajectorySafety<G, A, C>(
    trajectory: DelegadState<G, A, C>[],
    phiSafety: (state: DelegadState<G, A, C>) => boolean
): { allSafe: boolean; violations: number[] } {
    const violations: number[] = [];

    trajectory.forEach((state, index) => {
        if (!phiSafety(state)) {
            violations.push(index);
        }
    });

    return {
        allSafe: violations.length === 0,
        violations,
    };
}
