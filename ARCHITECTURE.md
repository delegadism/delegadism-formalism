# Delegadism Architecture Documentation

This document maps every formal definition in `Delegadism.lean` to its corresponding implementation component.

## Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                      DELEGAD SYSTEM                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐         │
│  │   Intent    │    │    State    │    │ Constraints │         │
│  │   (phi,V,Θ) │    │   (G,A,C)   │    │   (Theta)   │         │
│  └──────┬──────┘    └──────┬──────┘    └──────┬──────┘         │
│         │                  │                  │                 │
│         └──────────────────┼──────────────────┘                 │
│                            ▼                                    │
│                   ┌─────────────────┐                           │
│                   │  Transition T   │                           │
│                   │  (Engine Core)  │                           │
│                   └────────┬────────┘                           │
│                            │                                    │
│         ┌──────────────────┼──────────────────┐                 │
│         ▼                  ▼                  ▼                 │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐         │
│  │   Success   │    │ Confidence  │    │ Escalation  │         │
│  │ Check (phi) │    │ Score (κ)   │    │   Logic     │         │
│  └─────────────┘    └─────────────┘    └─────────────┘         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Formal Definition Mapping

### Core Types

| Lean Definition | Type/Signature | Implementation | Description |
|-----------------|----------------|----------------|-------------|
| `State G A C` | `(Intent (G × A × C)) × G × A × C` | `DelegadState` | Complete system state |
| `Intent S` | `{ phi : S → Prop, V : S → ℝ, Theta : Set S }` | `Intent` | Goal specification |
| `Ownership` | `Human \| System` | `OwnershipType` | Who has control |
| `OutcomeVal` | `Success \| Failure` | `Outcome` | Execution result |

### State Accessors

| Lean Definition | Implementation | Returns |
|-----------------|----------------|---------|
| `state_intent s` | `state.getIntent()` | The intent component |
| `state_subgoal s` | `state.getSubgoal()` | Current sub-goal G |
| `state_action s` | `state.getAction()` | Current action A |
| `state_context s` | `state.getContext()` | Current context C |
| `state_core s` | `state.getCore()` | Tuple (G, A, C) |

### Transition & Execution

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `T` | `State → State` | `engine.step(state)` | One execution step |
| `T^[n]` | `State → State` (n times) | `engine.runN(state, n)` | Execute n steps |
| `trajectory` | `T → s0 → ℕ → List State` | `engine.getHistory()` | Execution trace |
| `Halt` | `State → Prop` | `engine.isHalted(state)` | Termination check |

### Constraints & Safety

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `Theta` | `Set (G × A × C)` | `ConstraintSet` | Allowed states |
| `SafeState` | `State → Prop` | `safety.isSafe(state)` | Safety predicate |
| `ThetaPreserving` | `(State → State) → Prop` | Property, not code | T keeps states in Theta |
| `phi_safety` | `State → Prop` | `safety.phiSafety(state)` | Safety condition |

### Intent & Success

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `phi` | `(G × A × C) → Prop` | `intent.checkSuccess(core)` | Success predicate |
| `V` | `(G × A × C) → ℝ` | `intent.getValue(core)` | Value function |
| `Success s` | `phi(state_core s)` | `success.check(state)` | Is goal achieved? |
| `progress` | `phi → s → s' → Prop` | `progress.made(s, s')` | Progress toward goal |

### Confidence & Escalation

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `kappa` | `G → C → ℝ` | `confidence.score(g, c)` | Confidence function |
| `kappa_min` | `ℝ` | `config.minConfidence` | Threshold |
| `C_expected` | `Set C` | `config.expectedContexts` | Expected contexts |
| `EscalationCondition` | `State → Prop` | `escalation.shouldEscalate(s)` | Check triggers |
| `RequestHuman` | `State → Prop` | `escalation.notify(state)` | Request human |

### Sub-Goals

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `SubGoalGenerator` | `Intent → C → G` | `planner.generateSubgoal(intent, ctx)` | Sub-goal creation |
| `Consistent` | `G → Intent → Prop` | `planner.isConsistent(g, intent)` | Sub-goal validity (basic) |
| `achieve` | `G → State → Prop` | `subgoal.isAchieved(g, state)` | Sub-goal completion |

### Consistency (NEW: Not a Black Box)

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `ConsistentFull` | `T → achieve → V → G → Intent → Prop` | `consistency.checkFull(g, intent)` | Full consistency check |
| `AdvancesTowardPhi` | `G → achieve → Intent → V → s → s' → Prop` | `consistency.advancesToward(g, s, s')` | Progress toward phi |
| `ConsistencyChecker` | `G → Intent → Bool` | `consistency.checker(g, intent)` | Decidable consistency |
| `ValidConsistencyChecker` | `ConsistencyChecker → T → achieve → V → Prop` | Test property | Checker correctness |

**Implementation:**
```typescript
interface ConsistencyCheck {
  // 1. Constraint preservation
  staysInTheta: boolean;
  // 2. Progress toward phi
  advancesTowardPhi: boolean;
  // 3. Cannot redefine success
  preservesPhi: boolean;
}

function checkConsistentFull(g: Subgoal, intent: Intent): ConsistencyCheck {
  return {
    staysInTheta: simulateStaysInTheta(g, intent.theta),
    advancesTowardPhi: simulateAdvances(g, intent.phi, intent.V),
    preservesPhi: checkPhiPreserved(g, intent.phi),
  };
}
```

### Sub-goal Derivation (NEW: Sub-goals Serve Intent)

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `SubGoalDerivedFromIntent` | `G → achieve → Intent → V → s0 → Prop` | `subgoal.isDerived(g, intent, s0)` | Sub-goal serves root intent |
| `ValidSubGoalGenerator` | `gen → achieve → V → s0 → Prop` | Test property | Generator only produces derived sub-goals |
| `SubGoalsServeIntent` | `T → achieve → V → delta → Prop` | Test property | Sub-goals advance toward success |

**Implementation:**
```typescript
// Sub-goal is derived if achieving it advances toward phi
function isDerivedFromIntent(
  g: Subgoal,
  achieve: (g: Subgoal, s: State) => boolean,
  intent: Intent,
  V: (s: State) => number,
  s0: State
): boolean {
  // Check: achieving g increases value or achieves phi
  return simulateAllOutcomes(g, achieve, intent, V, s0)
    .every(s => V(s) > V(s0) || intent.phi(s.core));
}
```

### Low Presence (NEW: Explicit Autonomy)

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `HumanApproval` | `{ approved: Bool, reason?: String }` | `HumanApproval` | Approval structure |
| `RequiresHumanApproval` | `(State → Approval → State) → Prop` | N/A (for contrast) | Anti-pattern |
| `AutonomousTransition` | `(State → State) → Prop` | Trivially true for T | No approval needed |
| `LowPresenceExecution` | `T → s0 → n → Prop` | `engine.canExecute(s0, n)` | Can run n steps |
| `FullLowPresenceProperty` | `T → phi_safety → s0 → Prop` | `system.hasLowPresence()` | Full characterization |

**Implementation:**
```typescript
// This is the key structural difference from "Human-in-the-loop"
interface TransitionFunction {
  // Delegadist: Pure function, no human input
  step(state: DelegadState): DelegadState;
  
  // NOT this: step(state: DelegadState, approval: HumanApproval): DelegadState;
}

function hasFullLowPresence(T: TransitionFunction, s0: State): boolean {
  return (
    isAutonomous(T) &&           // No human input needed
    isDelegadistTransition(T) && // Preserves intent
    preservesSafety(T, s0)       // Maintains constraints
  );
}
```

### Failure Classification

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `IsSystemFailure` | `State → Prop` | `failure.isSystem(state)` | System fault |
| `IsHumanFailure` | `State → Prop` | `failure.isHuman(state)` | Human fault |
| `Outcome` | `State → Intent → OutcomeVal` | `outcome.evaluate(s, i)` | Result classification |

### Ownership

| Lean Definition | Signature | Implementation | Description |
|-----------------|-----------|----------------|-------------|
| `DelegadistConstraint` | `(ℝ → Ownership) → Prop` | Invariant | Ownership always Human |
| `ForbiddenZone` | `Set ℝ` | N/A (always empty) | States to avoid |

---

## Key Theorems → Implementation Guarantees

### Theorem 1: `intent_invariant_iterate`

```lean
state_intent (T^[n] s0) = state_intent s0
```

**Implementation Guarantee:**
```typescript
// In engine.step():
function step(state: DelegadState): DelegadState {
  const newState = computeNewState(state);
  
  // INVARIANT: Intent never changes
  assert(deepEqual(newState.intent, state.intent), 
    "Intent invariance violated");
  
  return newState;
}
```

---

### Theorem 2: `SafetyInduction`

```lean
h_init : state_core s0 ∈ Theta
──────────────────────────────────────
∀ n, state_core (T^[n] s0) ∈ Theta
```

**Implementation Guarantee:**
```typescript
// In engine.step():
function step(state: DelegadState): DelegadState {
  const newCore = computeNextCore(state);
  
  // INVARIANT: Must stay in constraints
  if (!state.intent.theta.contains(newCore)) {
    // Don't proceed - escalate instead
    return escalate(state, "constraint_violation");
  }
  
  return constructState(state.intent, newCore);
}
```

---

### Theorem 3: `NoSilentHalt`

```lean
h_halt : sys.Halt s
h_not_success : ¬Success s
────────────────────────────
sys_escalates sys s
```

**Implementation Guarantee:**
```typescript
// In engine.halt():
function halt(state: DelegadState): HaltResult {
  if (success.check(state)) {
    return { type: "success", value: state.output };
  }
  
  // INVARIANT: Cannot halt without escalating
  // If we reached here and didn't succeed, MUST escalate
  return escalate(state, "non_success_halt");
}
```

---

### Theorem 4: `EscalationCharacterization`

```lean
h_esc : EscalationCondition s
────────────────────────────────
sys.Halt s ∧ sys.RequestHuman s
```

**Implementation Guarantee:**
```typescript
// In escalation.check():
function check(state: DelegadState): boolean {
  const kappa = confidence.score(state.subgoal, state.context);
  
  return (
    kappa < config.minConfidence ||
    !state.intent.consistentSubgoal(state.subgoal) ||
    !config.expectedContexts.has(state.context)
  );
}

// When escalation condition is met:
function handleEscalation(state: DelegadState): void {
  halt(state);  // MUST halt
  notifyHuman(state);  // MUST request human
}
```

---

### Theorem 5: `BoundedExecution`

```lean
h_progress : ValueProgress V T delta
h_bounded : ValueBounded V M
────────────────────────────────────
V s0 + n * delta ≤ M
```

**Implementation Guarantee:**
```typescript
// In engine.run():
function run(state: DelegadState): ExecutionResult {
  const maxSteps = computeMaxSteps(state.intent.V, config.delta, config.maxValue);
  
  for (let step = 0; step < maxSteps; step++) {
    if (isHalted(state)) break;
    
    const prevValue = state.intent.V(state.core);
    state = this.step(state);
    const newValue = state.intent.V(state.core);
    
    // Progress check
    assert(newValue >= prevValue, "Value must not decrease");
  }
  
  // GUARANTEE: We will halt within maxSteps
  return finalize(state);
}
```

---

## Runtime Monitoring Points

Add monitoring at these locations:

| Location | What to Monitor | Alert Condition |
|----------|-----------------|-----------------|
| `engine.step()` entry | State before transition | Log state |
| `engine.step()` exit | State after transition | Log state |
| After each step | Intent equality | `intent ≠ initialIntent` |
| After each step | Constraint membership | `core ∉ Theta` |
| On halt | Success XOR escalation | `!success && !escalated` |
| On escalation | Human notification | `escalated && !notified` |
| Per execution | Step count | `steps > maxSteps` |
| Per execution | Value progression | `V decreasing` |

---

## Directory Structure Recommendation

```
delegad/
├── core/
│   ├── state.ts         # DelegadState, state_core, state_intent
│   ├── intent.ts        # Intent, phi, V, Theta
│   └── types.ts         # Outcome, Ownership
│
├── engine/
│   ├── transition.ts    # T (step function)
│   ├── executor.ts      # T^[n], trajectory
│   └── lifecycle.ts     # Halt, run
│
├── safety/
│   ├── constraints.ts   # Theta, ThetaPreserving
│   ├── validator.ts     # SafeState, phi_safety
│   └── monitor.ts       # Runtime checks
│
├── escalation/
│   ├── conditions.ts    # EscalationCondition
│   ├── handler.ts       # RequestHuman, escalate()
│   └── notification.ts  # Human notification
│
├── confidence/
│   ├── scorer.ts        # kappa function
│   └── threshold.ts     # kappa_min
│
├── planning/
│   ├── subgoals.ts      # SubGoalGenerator
│   ├── consistency.ts   # Consistent
│   └── progress.ts      # progress, achieve
│
├── outcome/
│   ├── success.ts       # Success check
│   ├── failure.ts       # IsSystemFailure, IsHumanFailure
│   └── classification.ts # Outcome evaluation
│
└── invariants/
    ├── assertions.ts    # Runtime invariant checks
    └── logging.ts       # State transition logging
```

---

## Audit Checklist

For each formal definition, verify:

- [ ] Implementation component exists
- [ ] Types match (modulo syntax)
- [ ] Behavior matches (via tests)
- [ ] Invariants are checked at runtime
- [ ] Violations are logged/alerted

For each theorem, verify:

- [ ] Property tests exist
- [ ] Edge cases covered
- [ ] CI runs tests on every commit
- [ ] Violations would be caught

---

## Version Compatibility

| Formal Spec Version | Implementation Version | Compatible? |
|--------------------|-----------------------|-------------|
| `Delegadism.lean` (commit abc123) | `delegad@1.0.0` | Yes |
| Future updates | TBD | Check mapping |

Keep this document updated when either the formal spec or implementation changes.
