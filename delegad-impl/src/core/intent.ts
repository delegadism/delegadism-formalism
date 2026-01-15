/**
 * Intent Creation and Management
 * 
 * @see Delegadism.lean lines 87-91 for Intent structure
 * @see Delegadism.lean lines 404-413 for intent_invariant_iterate theorem
 */

import type { Intent, StateCore } from './types.js';

/**
 * Configuration for creating an Intent
 */
export interface IntentConfig<G, A, C> {
    /** Human-readable description of what should be achieved */
    description: string;

    /** 
     * Success condition - when is the goal achieved?
     * This maps to `phi` in the formal spec.
     */
    successCondition: (core: StateCore<G, A, C>) => boolean;

    /**
     * Value function - measures progress (higher = better)
     * This maps to `V` in the formal spec.
     * Must be bounded above for termination guarantee.
     */
    valueFunction: (core: StateCore<G, A, C>) => number;

    /**
     * Constraint checker - is this state allowed?
     * This maps to `Theta` in the formal spec.
     */
    constraints: (core: StateCore<G, A, C>) => boolean;
}

/**
 * Create an immutable Intent from configuration
 * 
 * @lean
 * structure Intent (S : Type) where
 *   phi : S → Prop
 *   V : S → Real
 *   Theta : Set S
 */
export function createIntent<G, A, C>(
    config: IntentConfig<G, A, C>
): Intent<G, A, C> {
    const id = generateIntentId();

    // Freeze the intent to enforce immutability
    const intent: Intent<G, A, C> = Object.freeze({
        id,
        description: config.description,
        phi: config.successCondition,
        V: config.valueFunction,
        theta: config.constraints,
    });

    return intent;
}

/**
 * Create a simple intent with basic constraints
 */
export function createSimpleIntent<G, A, C>(
    description: string,
    isSuccess: (core: StateCore<G, A, C>) => boolean,
    _options: {
        maxSteps?: number;
        maxValue?: number;
        allowedActions?: A[];
    } = {}
): Intent<G, A, C> {
    return createIntent({
        description,
        successCondition: isSuccess,
        valueFunction: (_core) => {
            // Default: linear progress (should be overridden for real use)
            return 0;
        },
        constraints: (_core) => {
            // Default: allow all states (should be overridden for real use)
            return true;
        },
    });
}

// ============================================================================
// Intent Validation
// ============================================================================

/**
 * Validate that an intent is well-formed
 */
export function validateIntent<G, A, C>(
    intent: Intent<G, A, C>
): ValidationResult {
    const errors: string[] = [];

    if (!intent.id) {
        errors.push('Intent must have an id');
    }

    if (!intent.description) {
        errors.push('Intent must have a description');
    }

    if (typeof intent.phi !== 'function') {
        errors.push('Intent.phi must be a function');
    }

    if (typeof intent.V !== 'function') {
        errors.push('Intent.V must be a function');
    }

    if (typeof intent.theta !== 'function') {
        errors.push('Intent.theta must be a function');
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

interface ValidationResult {
    valid: boolean;
    errors: string[];
}

// ============================================================================
// Helpers
// ============================================================================

let intentIdCounter = 0;

function generateIntentId(): string {
    return `intent_${Date.now()}_${++intentIdCounter}`;
}
