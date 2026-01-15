/**
 * Runtime Invariant Assertions
 * 
 * This module provides runtime checks that correspond to
 * the formal theorems in Delegadism.lean.
 * 
 * These assertions should be called at appropriate points
 * to catch invariant violations during execution.
 */

import type { DelegadState } from '../core/types.js';
import { intentsEqual, isInTheta } from '../core/state.js';
import type { ExecutionResult } from '../engine/executor.js';

/**
 * Assertion result
 */
export interface AssertionResult {
    passed: boolean;
    theorem: string;
    message: string;
    details?: Record<string, unknown>;
}

/**
 * Assert intent_invariant_iterate theorem
 * 
 * @lean
 * theorem intent_invariant_iterate:
 *   state_intent (T^[n] s0) = state_intent s0
 * 
 * Checks that intent is the same across all states in trajectory.
 */
export function assertIntentInvariantAcrossTrajectory<G, A, C>(
    trajectory: DelegadState<G, A, C>[]
): AssertionResult {
    if (trajectory.length === 0) {
        return {
            passed: true,
            theorem: 'intent_invariant_iterate',
            message: 'Empty trajectory - trivially satisfied',
        };
    }

    const initialIntent = trajectory[0].intent;

    for (let i = 1; i < trajectory.length; i++) {
        if (!intentsEqual(initialIntent, trajectory[i].intent)) {
            return {
                passed: false,
                theorem: 'intent_invariant_iterate',
                message: `Intent changed at step ${i}`,
                details: {
                    initialIntentId: initialIntent.id,
                    changedIntentId: trajectory[i].intent.id,
                    step: i,
                },
            };
        }
    }

    return {
        passed: true,
        theorem: 'intent_invariant_iterate',
        message: `Intent preserved across all ${trajectory.length} states`,
    };
}

/**
 * Assert SafetyInduction theorem
 * 
 * @lean
 * theorem SafetyInduction:
 *   h_init : state_core s0 ∈ (state_intent s0).Theta
 *   ∀ n : ℕ, state_core (T^[n] s0) ∈ (state_intent (T^[n] s0)).Theta
 * 
 * Checks that all states satisfy constraints.
 */
export function assertSafetyInduction<G, A, C>(
    trajectory: DelegadState<G, A, C>[]
): AssertionResult {
    for (let i = 0; i < trajectory.length; i++) {
        const state = trajectory[i];
        if (!isInTheta(state)) {
            return {
                passed: false,
                theorem: 'SafetyInduction',
                message: `State at step ${i} violates constraints`,
                details: {
                    stateId: state.metadata.stateId,
                    step: i,
                },
            };
        }
    }

    return {
        passed: true,
        theorem: 'SafetyInduction',
        message: `All ${trajectory.length} states satisfy constraints`,
    };
}

/**
 * Assert TrajectorySafety theorem
 * 
 * @lean
 * theorem TrajectorySafety:
 *   ∀ s ∈ trajectory T s0 n, SafeState phi_safety s
 * 
 * Checks that all states are safe according to phi_safety.
 */
export function assertTrajectorySafety<G, A, C>(
    trajectory: DelegadState<G, A, C>[],
    phiSafety: (state: DelegadState<G, A, C>) => boolean
): AssertionResult {
    for (let i = 0; i < trajectory.length; i++) {
        const state = trajectory[i];
        if (!phiSafety(state)) {
            return {
                passed: false,
                theorem: 'TrajectorySafety',
                message: `State at step ${i} is not safe`,
                details: {
                    stateId: state.metadata.stateId,
                    step: i,
                },
            };
        }
    }

    return {
        passed: true,
        theorem: 'TrajectorySafety',
        message: `All ${trajectory.length} states are safe`,
    };
}

/**
 * Assert NoSilentHalt theorem
 * 
 * @lean
 * theorem NoSilentHalt:
 *   sys.Halt s → ¬Success s → sys_escalates sys s
 * 
 * Checks that execution ended with either success or escalation.
 */
export function assertNoSilentHalt<G, A, C>(
    result: ExecutionResult<G, A, C>
): AssertionResult {
    // The execution result type guarantees this, but we check anyway
    if (result.outcome !== 'success' && result.outcome !== 'escalated') {
        return {
            passed: false,
            theorem: 'NoSilentHalt',
            message: 'Execution halted without success or escalation',
            details: {
                outcome: result.outcome,
                finalStateId: result.finalState.metadata.stateId,
            },
        };
    }

    // If halted without success, must have escalated
    if (result.outcome !== 'success' && !result.escalationReason) {
        return {
            passed: false,
            theorem: 'NoSilentHalt',
            message: 'Non-success halt without escalation reason',
            details: {
                outcome: result.outcome,
            },
        };
    }

    return {
        passed: true,
        theorem: 'NoSilentHalt',
        message: result.outcome === 'success'
            ? 'Execution succeeded'
            : `Execution escalated: ${result.escalationReason?.type}`,
    };
}

/**
 * Assert DisjointAccountability theorem
 * 
 * @lean
 * theorem DisjointAccountability:
 *   ¬(IsHumanFailure ... s ∧ IsSystemFailure ... s)
 * 
 * Checks that failures are classified as exactly one type.
 */
export function assertDisjointAccountability(
    isHumanFailure: boolean,
    isSystemFailure: boolean
): AssertionResult {
    if (isHumanFailure && isSystemFailure) {
        return {
            passed: false,
            theorem: 'DisjointAccountability',
            message: 'Failure classified as both human and system failure',
        };
    }

    return {
        passed: true,
        theorem: 'DisjointAccountability',
        message: 'Failure classification is disjoint',
        details: {
            isHumanFailure,
            isSystemFailure,
        },
    };
}

/**
 * Assert OwnershipInvariant theorem
 * 
 * @lean
 * theorem OwnershipInvariant:
 *   omega t = Ownership.Human
 * 
 * Checks that ownership is always human.
 */
export function assertOwnershipInvariant<G, A, C>(
    trajectory: DelegadState<G, A, C>[]
): AssertionResult {
    for (let i = 0; i < trajectory.length; i++) {
        const state = trajectory[i];
        if (state.metadata.ownership !== 'human') {
            return {
                passed: false,
                theorem: 'OwnershipInvariant',
                message: `Ownership is not human at step ${i}`,
                details: {
                    stateId: state.metadata.stateId,
                    ownership: state.metadata.ownership,
                    step: i,
                },
            };
        }
    }

    return {
        passed: true,
        theorem: 'OwnershipInvariant',
        message: `Ownership is human across all ${trajectory.length} states`,
    };
}

/**
 * Run all invariant assertions on an execution result
 */
export function assertAllInvariants<G, A, C>(
    result: ExecutionResult<G, A, C>,
    options: {
        phiSafety?: (state: DelegadState<G, A, C>) => boolean;
    } = {}
): {
    allPassed: boolean;
    results: AssertionResult[];
} {
    const results: AssertionResult[] = [];

    results.push(assertIntentInvariantAcrossTrajectory(result.trajectory));
    results.push(assertSafetyInduction(result.trajectory));
    results.push(assertNoSilentHalt(result));
    results.push(assertOwnershipInvariant(result.trajectory));

    if (options.phiSafety) {
        results.push(assertTrajectorySafety(result.trajectory, options.phiSafety));
    }

    const allPassed = results.every((r) => r.passed);

    return { allPassed, results };
}

/**
 * Log assertion results
 */
export function logAssertionResults(
    results: { allPassed: boolean; results: AssertionResult[] }
): void {
    console.log('\n=== Invariant Assertion Results ===\n');

    for (const result of results.results) {
        const status = result.passed ? '✓' : '✗';
        console.log(`${status} ${result.theorem}: ${result.message}`);
        if (!result.passed && result.details) {
            console.log(`  Details: ${JSON.stringify(result.details)}`);
        }
    }

    console.log(`\nOverall: ${results.allPassed ? 'ALL PASSED' : 'SOME FAILED'}`);
}
