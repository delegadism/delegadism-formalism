/**
 * Conformance Tests for Delegadism Theorems
 * 
 * These tests verify that the implementation satisfies
 * the properties proven in Delegadism.lean.
 * 
 * Each test corresponds to a theorem in the formal specification.
 */

import { describe, it, expect } from 'vitest';
import {
    createIntent,
    createInitialState,
    createNextState,
    intentsEqual,
    type DelegadState,
    type Intent,
} from '../core/index.js';
import {
    assertIntentInvariantAcrossTrajectory,
    assertSafetyInduction,
    assertNoSilentHalt,
    assertOwnershipInvariant,
    assertAllInvariants,
} from '../invariants/assertions.js';
import type { ExecutionResult } from '../engine/executor.js';

// ============================================================================
// Test Fixtures
// ============================================================================

type TestSubgoal = string;
type TestAction = string;
type TestContext = { type: string; value: number };

function createTestIntent(): Intent<TestSubgoal, TestAction, TestContext> {
    return createIntent({
        description: 'Test intent',
        successCondition: (core) => core.subgoal === 'done',
        valueFunction: (core) => core.context.value,
        constraints: (core) => core.context.value >= 0 && core.context.value <= 100,
    });
}

function createTestState(
    intent: Intent<TestSubgoal, TestAction, TestContext>,
    subgoal: TestSubgoal = 'start',
    value: number = 0
): DelegadState<TestSubgoal, TestAction, TestContext> {
    return createInitialState(intent, {
        subgoal,
        action: 'idle',
        context: { type: 'normal', value },
    });
}

// ============================================================================
// THEOREM 1: intent_invariant_iterate
// ============================================================================

describe('intent_invariant_iterate', () => {
    /**
     * @lean
     * theorem intent_invariant_iterate:
     *   state_intent (T^[n] s0) = state_intent s0
     */

    it('intent is preserved after one transition', () => {
        const intent = createTestIntent();
        const s0 = createTestState(intent);

        const s1 = createNextState(s0, {
            subgoal: 'step1',
            action: 'process',
            context: { type: 'normal', value: 10 },
        });

        expect(intentsEqual(s0.intent, s1.intent)).toBe(true);
        expect(s0.intent.id).toBe(s1.intent.id);
    });

    it('intent is preserved after many transitions', () => {
        const intent = createTestIntent();
        let state = createTestState(intent);
        const trajectory = [state];

        for (let i = 0; i < 100; i++) {
            state = createNextState(state, {
                subgoal: `step${i}`,
                action: 'process',
                context: { type: 'normal', value: i },
            });
            trajectory.push(state);
        }

        const result = assertIntentInvariantAcrossTrajectory(trajectory);
        expect(result.passed).toBe(true);
    });

    it('detects intent change violation', () => {
        const intent1 = createTestIntent();
        const intent2 = createIntent({
            description: 'Different intent',
            successCondition: () => false,
            valueFunction: () => 0,
            constraints: () => true,
        });

        const s0 = createTestState(intent1);
        const s1 = createTestState(intent2);

        const trajectory = [s0, s1];
        const result = assertIntentInvariantAcrossTrajectory(trajectory);

        expect(result.passed).toBe(false);
        expect(result.theorem).toBe('intent_invariant_iterate');
    });
});

// ============================================================================
// THEOREM 2: SafetyInduction
// ============================================================================

describe('SafetyInduction', () => {
    /**
     * @lean
     * theorem SafetyInduction:
     *   h_init : state_core s0 ∈ (state_intent s0).Theta
     *   ∀ n : ℕ, state_core (T^[n] s0) ∈ Theta
     */

    it('maintains constraints across transitions', () => {
        const intent = createTestIntent();
        let state = createTestState(intent, 'start', 50);
        const trajectory = [state];

        // All transitions stay within constraints (value 0-100)
        for (let i = 51; i <= 100; i++) {
            state = createNextState(state, {
                subgoal: `step${i}`,
                action: 'process',
                context: { type: 'normal', value: i },
            });
            trajectory.push(state);
        }

        const result = assertSafetyInduction(trajectory);
        expect(result.passed).toBe(true);
    });

    it('detects constraint violation', () => {
        const intent = createTestIntent();
        const s0 = createTestState(intent, 'start', 50);

        // Violate constraint: value > 100
        const s1 = createNextState(s0, {
            subgoal: 'step1',
            action: 'process',
            context: { type: 'normal', value: 150 }, // VIOLATION
        });

        const trajectory = [s0, s1];
        const result = assertSafetyInduction(trajectory);

        expect(result.passed).toBe(false);
        expect(result.theorem).toBe('SafetyInduction');
    });
});

// ============================================================================
// THEOREM 3: NoSilentHalt
// ============================================================================

describe('NoSilentHalt', () => {
    /**
     * @lean
     * theorem NoSilentHalt:
     *   sys.Halt s → ¬Success s → sys_escalates sys s
     */

    it('successful execution passes', () => {
        const intent = createTestIntent();
        const finalState = createTestState(intent, 'done', 100);

        const result: ExecutionResult<TestSubgoal, TestAction, TestContext> = {
            outcome: 'success',
            finalState,
            trajectory: [finalState],
            stepCount: 1,
            durationMs: 100,
        };

        const assertion = assertNoSilentHalt(result);
        expect(assertion.passed).toBe(true);
    });

    it('escalated execution passes', () => {
        const intent = createTestIntent();
        const finalState = createTestState(intent, 'stuck', 50);

        const result: ExecutionResult<TestSubgoal, TestAction, TestContext> = {
            outcome: 'escalated',
            finalState,
            trajectory: [finalState],
            stepCount: 10,
            escalationReason: {
                type: 'low_confidence',
                message: 'Confidence too low',
                details: { confidence: 0.3 },
            },
            durationMs: 100,
        };

        const assertion = assertNoSilentHalt(result);
        expect(assertion.passed).toBe(true);
    });
});

// ============================================================================
// THEOREM 4: OwnershipInvariant
// ============================================================================

describe('OwnershipInvariant', () => {
    /**
     * @lean
     * theorem OwnershipInvariant:
     *   omega t = Ownership.Human
     */

    it('ownership is always human', () => {
        const intent = createTestIntent();
        let state = createTestState(intent);
        const trajectory = [state];

        for (let i = 0; i < 10; i++) {
            state = createNextState(state, {
                subgoal: `step${i}`,
                action: 'process',
                context: { type: 'normal', value: i * 10 },
            });
            trajectory.push(state);
        }

        const result = assertOwnershipInvariant(trajectory);
        expect(result.passed).toBe(true);
    });
});

// ============================================================================
// ALL INVARIANTS
// ============================================================================

describe('All Invariants', () => {
    it('well-formed execution passes all invariants', () => {
        const intent = createTestIntent();
        let state = createTestState(intent);
        const trajectory = [state];

        for (let i = 1; i <= 10; i++) {
            state = createNextState(state, {
                subgoal: i === 10 ? 'done' : `step${i}`,
                action: 'process',
                context: { type: 'normal', value: i * 10 },
            });
            trajectory.push(state);
        }

        const result: ExecutionResult<TestSubgoal, TestAction, TestContext> = {
            outcome: 'success',
            finalState: state,
            trajectory,
            stepCount: 10,
            durationMs: 100,
        };

        const assertions = assertAllInvariants(result);
        expect(assertions.allPassed).toBe(true);
    });
});
