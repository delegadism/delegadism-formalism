/**
 * Delegad - A Delegadist System Implementation
 * 
 * This package implements the Delegadism formal specification.
 * See the companion Lean proofs in ../Delegadism.lean
 * 
 * @packageDocumentation
 */

// Core types and state management
export {
    // Types
    type Ownership,
    type OutcomeVal,
    type StateCore,
    type Intent,
    type DelegadState,
    type StateMetadata,

    // State functions
    createInitialState,
    createNextState,
    intentsEqual,
    isInTheta,
    isSuccess,
    getValue,
} from './core/types.js';

export {
    // State accessors
    getSubgoal,
    getAction,
    getContext,
    getIntent,
    getCore,

    // State transitions
    applyTransition,
    isStateSuccessful,
    isStateInConstraints,
    getStateValue,

    // Assertions
    assertIntentInvariant,
    assertConstraintsSatisfied,
    assertHumanOwnership,
    InvariantViolation,
} from './core/state.js';

// Intent creation
export {
    type IntentConfig,
    createIntent,
    createSimpleIntent,
    validateIntent,
} from './core/intent.js';

// Engine
export {
    type TransitionConfig,
    type TransitionResult,
    transition,
    isHalted,
} from './engine/transition.js';

export {
    type ExecutorConfig,
    type ExecutionResult,
    execute,
    getTrajectory,
    verifyTrajectorySafety,
} from './engine/executor.js';

// Escalation
export {
    type EscalationReason,
    type EscalationReasonType,
    type EscalationConfig,
    type EscalationCheckResult,
    shouldEscalate,
    wouldEscalate,
} from './escalation/conditions.js';

export {
    type EscalationHandler,
    type EscalationEvent,
    handleEscalation,
    getEscalationLog,
    clearEscalationLog,
    createConsoleEscalationHandler,
    createWebhookEscalationHandler,
} from './escalation/handler.js';

// Invariant assertions
export {
    type AssertionResult,
    assertIntentInvariantAcrossTrajectory,
    assertSafetyInduction,
    assertTrajectorySafety,
    assertNoSilentHalt,
    assertDisjointAccountability,
    assertOwnershipInvariant,
    assertAllInvariants,
    logAssertionResults,
} from './invariants/assertions.js';

/**
 * Delegad version
 */
export const VERSION = '0.1.0';

/**
 * Quick start example:
 * 
 * ```typescript
 * import { createIntent, createInitialState, execute } from '@delegad/core';
 * 
 * const intent = createIntent({
 *   description: 'Complete task X',
 *   successCondition: (core) => core.subgoal === 'done',
 *   valueFunction: (core) => core.progress,
 *   constraints: (core) => core.cost < 100,
 * });
 * 
 * const result = await execute(intent, {
 *   maxSteps: 1000,
 *   minConfidence: 0.7,
 *   // ... other config
 * });
 * 
 * if (result.outcome === 'success') {
 *   console.log('Task completed!');
 * } else {
 *   console.log('Escalated:', result.escalationReason);
 * }
 * ```
 */
