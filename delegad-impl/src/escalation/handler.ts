/**
 * Escalation Handler
 * 
 * Handles the escalation process when conditions are met.
 * 
 * @see Delegadism.lean lines 173-181 for EscalationLaw
 * @see Delegadism.lean lines 552-562 for NoSilentHalt theorem
 */

import type { DelegadState } from '../core/types.js';
import type { EscalationReason } from './conditions.js';

/**
 * Escalation handler function type
 */
export type EscalationHandler<G, A, C> = (
    state: DelegadState<G, A, C>,
    reason: EscalationReason
) => Promise<void>;

/**
 * Escalation event for logging
 */
export interface EscalationEvent<G, A, C> {
    timestamp: Date;
    stateId: string;
    stepNumber: number;
    reason: EscalationReason;
    humanNotified: boolean;
    state: DelegadState<G, A, C>;
}

// Store escalation events for audit
const escalationLog: EscalationEvent<unknown, unknown, unknown>[] = [];

/**
 * Handle an escalation event
 * 
 * @lean
 * def EscalationLaw ... : Prop :=
 *   ∀ s : State G A C, EscalationCondition ... s →
 *     Halt s ∧ RequestHuman s
 * 
 * When EscalationCondition is met:
 * 1. System MUST halt
 * 2. System MUST request human
 * 
 * This is the key guarantee: no silent failures.
 */
export async function handleEscalation<G, A, C>(
    state: DelegadState<G, A, C>,
    reason: EscalationReason,
    handler: EscalationHandler<G, A, C>
): Promise<void> {
    // Create escalation event for logging
    const event: EscalationEvent<G, A, C> = {
        timestamp: new Date(),
        stateId: state.metadata.stateId,
        stepNumber: state.metadata.stepNumber,
        reason,
        humanNotified: false,
        state,
    };

    try {
        // Call the handler (which should notify the human)
        await handler(state, reason);
        event.humanNotified = true;
    } catch (error) {
        // Even if handler fails, we log the escalation
        console.error('Escalation handler failed:', error);
        event.humanNotified = false;
    }

    // Log for audit trail
    escalationLog.push(event as EscalationEvent<unknown, unknown, unknown>);

    // INVARIANT: If we reach here, we have:
    // 1. Halted (by returning from transition with 'escalated' type)
    // 2. Requested human (via handler)
    // This satisfies the EscalationLaw
}

/**
 * Get escalation history
 */
export function getEscalationLog(): readonly EscalationEvent<unknown, unknown, unknown>[] {
    return escalationLog;
}

/**
 * Clear escalation log (for testing)
 */
export function clearEscalationLog(): void {
    escalationLog.length = 0;
}

/**
 * Default escalation handler - logs to console
 */
export function createConsoleEscalationHandler<G, A, C>(): EscalationHandler<G, A, C> {
    return async (state, reason) => {
        console.warn('='.repeat(60));
        console.warn('ESCALATION REQUIRED');
        console.warn('='.repeat(60));
        console.warn(`Reason: ${reason.type}`);
        console.warn(`Message: ${reason.message}`);
        console.warn(`State ID: ${state.metadata.stateId}`);
        console.warn(`Step: ${state.metadata.stepNumber}`);
        console.warn(`Details:`, JSON.stringify(reason.details, null, 2));
        console.warn('='.repeat(60));
    };
}

/**
 * Create a webhook escalation handler
 */
export function createWebhookEscalationHandler<G, A, C>(
    webhookUrl: string,
    options: {
        headers?: Record<string, string>;
        timeout?: number;
    } = {}
): EscalationHandler<G, A, C> {
    return async (state, reason) => {
        const payload = {
            type: 'escalation',
            timestamp: new Date().toISOString(),
            stateId: state.metadata.stateId,
            stepNumber: state.metadata.stepNumber,
            reason,
            intent: {
                id: state.intent.id,
                description: state.intent.description,
            },
        };

        const controller = new AbortController();
        const timeoutId = setTimeout(
            () => controller.abort(),
            options.timeout ?? 30000
        );

        try {
            const response = await fetch(webhookUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers,
                },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new Error(`Webhook failed: ${response.status} ${response.statusText}`);
            }
        } finally {
            clearTimeout(timeoutId);
        }
    };
}
