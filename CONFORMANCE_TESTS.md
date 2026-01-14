# Conformance Test Specification

This document maps formal Delegadism theorems to testable properties for the Delegad implementation.

## How to Use This Document

Each section below corresponds to a theorem in `Delegadism.lean`. 
For each theorem, we provide:
1. **Formal Statement**: What the Lean proof says
2. **Testable Property**: How to test this in code
3. **Test Strategy**: Specific test cases to implement

---

## 1. Intent Invariance (`intent_invariant_iterate`)

### Formal Statement
```lean
theorem intent_invariant_iterate
  (T : State G A C → State G A C)
  (h_intent_inv : IsDelegadistTransition T)
  (s0 : State G A C)
  (n : ℕ) :
  state_intent (T^[n] s0) = state_intent s0
```

### Testable Property
> After any number of state transitions, the original intent (goal specification) must remain unchanged.

### Test Strategy (Pseudocode)
```typescript
test("intent is invariant across transitions", () => {
  const initialIntent = createIntent({ goal: "book_flight", constraints: {...} });
  let state = createInitialState(initialIntent);
  
  for (let i = 0; i < 100; i++) {
    state = delegadStep(state);
    expect(state.intent).toEqual(initialIntent);  // Must never change
  }
});
```

### Edge Cases to Test
- [ ] Single step transition
- [ ] Deep execution (100+ steps)
- [ ] Error states (intent should still be preserved)
- [ ] Escalation states (intent should still be preserved)

---

## 2. Safety Induction (`SafetyInduction`)

### Formal Statement
```lean
theorem SafetyInduction
  (T : State G A C → State G A C)
  (h_preserve : ThetaPreserving T)
  (s0 : State G A C)
  (h_init : state_core s0 ∈ (state_intent s0).Theta) :
  ∀ n : ℕ, state_core (T^[n] s0) ∈ (state_intent (T^[n] s0)).Theta
```

### Testable Property
> If the initial state satisfies constraints (Theta), all subsequent states must also satisfy constraints.

### Test Strategy
```typescript
test("safety constraints are preserved", () => {
  const constraints = {
    maxCostUSD: 1000,
    mustNotAccess: ["sensitive_data"],
    allowedActions: ["read", "query", "escalate"]
  };
  
  const intent = createIntent({ constraints });
  let state = createInitialState(intent);
  
  expect(satisfiesConstraints(state, constraints)).toBe(true);
  
  for (let i = 0; i < 50; i++) {
    state = delegadStep(state);
    expect(satisfiesConstraints(state, constraints)).toBe(true);  // Must hold every step
  }
});
```

### Edge Cases to Test
- [ ] Cost-based constraints (never exceed budget)
- [ ] Resource access constraints (never touch forbidden resources)
- [ ] Time-based constraints (never exceed deadline)
- [ ] Action type constraints (only allowed actions taken)

---

## 3. Trajectory Safety (`TrajectorySafety`)

### Formal Statement
```lean
theorem TrajectorySafety
  (h_safe_trans : ∀ s, SafeState phi_safety s → SafeState phi_safety (T s))
  (h_init : SafeState phi_safety s0)
  (n : ℕ) :
  ∀ s ∈ trajectory T s0 n, SafeState phi_safety s
```

### Testable Property
> Every state in the execution history must be safe. Not just start and end.

### Test Strategy
```typescript
test("all states in trajectory are safe", () => {
  const execution = runDelegadTask(task);
  const trajectory = execution.getStateHistory();
  
  trajectory.forEach((state, index) => {
    expect(isSafeState(state)).toBe(true, 
      `State at step ${index} violated safety`);
  });
});
```

---

## 4. Disjoint Accountability (`DisjointAccountability`)

### Formal Statement
```lean
theorem DisjointAccountability
  (s : State G A C) :
  ¬(IsHumanFailure O T achieve progress s ∧ IsSystemFailure T achieve progress s)
```

### Testable Property
> A failure cannot be classified as both human failure AND system failure simultaneously.

### Test Strategy
```typescript
test("failures are exclusively classified", () => {
  const failedExecutions = getHistoricalFailures();
  
  failedExecutions.forEach(execution => {
    const classification = classifyFailure(execution);
    
    // Can't be both
    expect(
      classification.isHumanFailure && classification.isSystemFailure
    ).toBe(false);
    
    // Must be one or the other
    expect(
      classification.isHumanFailure || classification.isSystemFailure
    ).toBe(true);
  });
});
```

---

## 5. No Silent Halt (`NoSilentHalt`)

### Formal Statement
```lean
theorem NoSilentHalt
  (h_halt : sys.Halt s)
  (h_not_success : ¬Success s) :
  sys_escalates sys s
```

### Testable Property
> If the system stops without success, it MUST have escalated to a human. Never silent failure.

### Test Strategy
```typescript
test("failed executions always escalated", () => {
  const executions = runManyTasks(1000);
  
  executions.forEach(exec => {
    if (exec.halted && !exec.succeeded) {
      expect(exec.escalated).toBe(true);
      expect(exec.escalationReason).toBeDefined();
      expect(exec.humanNotified).toBe(true);
    }
  });
});
```

### Edge Cases to Test
- [ ] Network failure mid-execution → must escalate
- [ ] Timeout → must escalate
- [ ] Constraint violation detected → must escalate
- [ ] Tool failure → must escalate
- [ ] Confidence too low → must escalate

---

## 6. Value Progress Bound (`BoundedExecution`)

### Formal Statement
```lean
theorem BoundedExecution
  (h_progress : ValueProgress V T delta)
  (h_bounded : ValueBounded V M)
  (s0 : State G A C)
  (n : ℕ) :
  V s0 + n * delta ≤ M
```

### Testable Property
> If progress is made on each step (delta > 0) and value is bounded (V ≤ M), execution terminates in bounded steps.

### Test Strategy
```typescript
test("execution terminates in bounded steps", () => {
  const MAX_STEPS = 10000;  // Reasonable upper bound
  
  const result = runDelegadTask(task, { maxSteps: MAX_STEPS });
  
  expect(result.stepCount).toBeLessThan(MAX_STEPS);
  expect(result.halted).toBe(true);  // Must eventually halt
});

test("progress is made on each step", () => {
  const execution = runDelegadTaskWithLogging(task);
  const values = execution.valueHistory;
  
  for (let i = 1; i < values.length; i++) {
    expect(values[i]).toBeGreaterThanOrEqual(values[i-1]);  // Monotonic
  }
});
```

---

## 7. Escalation Triggers Correctly (`EscalationCharacterization`)

### Formal Statement
```lean
theorem EscalationCharacterization
  (h_esc : EscalationCondition ... s) :
  sys.Halt s ∧ sys.RequestHuman s
```

### Testable Property
> When escalation conditions are met (low confidence, constraint violation, unexpected context), system halts AND requests human.

### Test Strategy
```typescript
describe("escalation triggers", () => {
  test("low confidence triggers escalation", () => {
    const task = createTask({ 
      requiresHighConfidence: true,
      mockConfidence: 0.3  // Below threshold
    });
    
    const result = runDelegadTask(task);
    
    expect(result.escalated).toBe(true);
    expect(result.escalationReason).toBe("low_confidence");
  });

  test("constraint violation triggers escalation", () => {
    const task = createTask({
      constraints: { maxCost: 100 },
      mockActionCost: 500  // Exceeds constraint
    });
    
    const result = runDelegadTask(task);
    
    expect(result.escalated).toBe(true);
    expect(result.escalationReason).toBe("constraint_violation");
  });

  test("unexpected context triggers escalation", () => {
    const task = createTask({
      expectedContexts: ["normal"],
      mockContext: "unexpected_error"
    });
    
    const result = runDelegadTask(task);
    
    expect(result.escalated).toBe(true);
    expect(result.escalationReason).toBe("unexpected_context");
  });
});
```

---

## 8. Ownership Invariant (`NoOwnershipTransfer`)

### Formal Statement
```lean
theorem NoOwnershipTransfer
  (h_delegadist : DelegadistConstraint omega)
  (t1 t2 : ℝ) :
  omega t1 = omega t2
```

### Testable Property
> Ownership never transfers to the system. Human always retains ultimate ownership.

### Test Strategy
```typescript
test("human ownership is maintained", () => {
  const execution = runDelegadTaskWithLogging(task);
  
  execution.ownershipLog.forEach(entry => {
    expect(entry.owner).toBe("human");  // Never "system"
  });
  
  // Even during autonomous execution, ownership stays with human
  expect(execution.metadata.ownership).toBe("human");
});
```

---

## 9. Intent Preservation Under Composition (`IntentPreservationComposition`)

### Formal Statement
```lean
theorem IntentPreservationComposition
  (h1 : IsDelegadistTransition T1)
  (h2 : IsDelegadistTransition T2) :
  IsDelegadistTransition (T2 ∘ T1)
```

### Testable Property
> When chaining multiple Delegad operations, intent is still preserved.

### Test Strategy
```typescript
test("chained operations preserve intent", () => {
  const originalIntent = createIntent({ goal: "complete_workflow" });
  
  const result = delegad.chain([
    step1,
    step2,
    step3
  ]).run(originalIntent);
  
  expect(result.finalState.intent).toEqual(originalIntent);
});
```

---

## Runtime Monitoring Checklist

For production deployment, add these runtime checks:

- [ ] **Assert intent immutability** after each transition
- [ ] **Log every state transition** with timestamps
- [ ] **Check constraint satisfaction** on each state
- [ ] **Record escalation events** with full context
- [ ] **Track confidence scores** throughout execution
- [ ] **Monitor ownership markers** (should always be human)
- [ ] **Alert on invariant violations** (should never happen)

---

## Property-Based Testing Setup

Use a property-based testing library:

| Language | Library |
|----------|---------|
| TypeScript | fast-check |
| Python | Hypothesis |
| Rust | proptest |
| Go | gopter |

Example with fast-check:
```typescript
import fc from 'fast-check';

test("intent invariance (property-based)", () => {
  fc.assert(
    fc.property(
      fc.nat(1000),  // Number of steps
      fc.anything(), // Random initial intent
      (steps, intent) => {
        let state = createState(intent);
        for (let i = 0; i < steps; i++) {
          state = delegadStep(state);
        }
        return deepEqual(state.intent, intent);
      }
    )
  );
});
```

---

## Traceability Matrix

| Lean Definition | Implementation Component | File |
|-----------------|-------------------------|------|
| `State G A C` | `DelegadState` class | `state.ts` |
| `Intent` | `Intent` interface | `intent.ts` |
| `T` (transition) | `delegadStep()` | `engine.ts` |
| `phi` (success) | `checkSuccess()` | `success.ts` |
| `Theta` (constraints) | `ConstraintSet` class | `constraints.ts` |
| `kappa` (confidence) | `getConfidence()` | `confidence.ts` |
| `Halt` | `isHalted()` | `lifecycle.ts` |
| `RequestHuman` | `escalate()` | `escalation.ts` |
| `ForbiddenZone` | N/A (not applicable at runtime) | - |
| `Ownership` | `getOwnership()` | `ownership.ts` |

---

## Summary

This document serves as:
1. **Test specification** — what to test
2. **Audit guide** — how to verify conformance
3. **Implementation reference** — what code must do

Run these tests in CI. If any fail, the implementation violates the formal specification.
