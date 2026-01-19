# Delegadism: Formal Specification for Delegadistic Systems

[![Lean 4](https://img.shields.io/badge/Lean-4.24.0-blue)](https://leanprover.github.io/)
[![Mathlib](https://img.shields.io/badge/Mathlib-latest-green)](https://github.com/leanprover-community/mathlib4)

A machine-checked formalization of the **Delegadist system architecture** in Lean 4.

## What is Delegadism?

> **Delegadism is the discipline of designing systems where humans can disappear from execution without disappearing from responsibility.**

Delegadism is a formal framework for building **delegadistic systems** — systems where:
- Humans define an **intent** (what success looks like)
- Humans delegate **execution** to the system
- The system **cannot** redefine human intent
- The system **either succeeds or asks for human help** — never fails silently

### The Two Axes

| | Human-Owned Intent | System-Owned Intent |
|---|---|---|
| **High Presence** | Traditional supervision | N/A |
| **Low Presence** | ✅ **Delegadism** | ❌ **Forbidden Zone** |

Delegadism occupies a precise region: **Low user presence + permanently human-owned intent.**

## The 6 Structural Laws (All Proven)

A system is delegadistic **if and only if** it satisfies all of the following:

| # | Law | Theorem | Status |
|---|-----|---------|--------|
| 1 | Intent is human-authored and explicit | `Intent` structure | ✅ |
| 2 | Intent cannot be mutated by the system | `intent_invariant_iterate` | ✅ |
| 3 | Sub-goals may adapt but must be intent-consistent | `ConsistentFull` | ✅ |
| 4 | Sub-goals must serve (not just not-violate) intent | `SubGoalDerivedFromIntent` | ✅ |
| 5 | Execution may continue without user presence | `FullLowPresenceProperty` | ✅ |
| 6 | Escalation policies are pre-defined | `EscalationCondition` | ✅ |
| 7 | Forbidden Zone states are unreachable by design | `ForbiddenZoneImpossibility` | ✅ |

## Key Theorems (Complete List)

### Core Safety

| Theorem | What It Proves |
|---------|----------------|
| `intent_invariant_iterate` | Intent unchanged after n transitions |
| `SafetyInduction` | One-step safety ⟹ n-step safety |
| `TrajectorySafety` | All states in execution are safe |
| `NoSilentHalt` | Halt without success ⟹ escalation |
| `ForbiddenZoneImpossibility` | Forbidden Zone is empty |

### Accountability

| Theorem | What It Proves |
|---------|----------------|
| `DisjointAccountability` | Human/System failures are mutually exclusive |
| `ExhaustiveFailureClassification` | Every failure is exactly one type |
| `OwnershipInvariant` | Ownership is always Human |
| `NoOwnershipTransfer` | Ownership cannot change |

### Consistency & Sub-goals (NEW)

| Theorem | What It Proves |
|---------|----------------|
| `ConsistentFull` | Full definition of sub-goal consistency |
| `ConsistentFull_implies_Consistent` | Full consistency ⟹ basic consistency |
| `SubGoalDerivedFromIntent` | Sub-goals serve intent (not just avoid violating) |
| `DerivedSubGoalsImplyProgress` | Completed sub-goals advance toward success |
| `SubGoalCompletionLeadsToSuccess` | Enough sub-goals ⟹ success or max value |

### Low Presence (NEW)

| Theorem | What It Proves |
|---------|----------------|
| `AutonomousTransition` | No human approval needed per step |
| `LowPresenceExecution` | n steps possible without intervention |
| `DelegadistSupportsLowPresence` | Delegadist systems support low presence |
| `DelegadistHasFullLowPresence` | Full low presence characterization |

### Progress & Termination

| Theorem | What It Proves |
|---------|----------------|
| `ValueAfterNSteps` | Value increases by n×δ after n steps |
| `BoundedExecution` | Bounded value ⟹ bounded steps |
| `EscalationCharacterization` | Escalation condition ⟺ halt + request human |

### Composition

| Theorem | What It Proves |
|---------|----------------|
| `IntentPreservationComposition` | Intent-preserving functions compose |
| `CompleteDelegadistGuarantees` | All properties hold simultaneously |

## Building

```bash
# Install Lean 4 via elan
curl https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -sSf | sh

# Build the proofs
lake build
```

## File Structure

```
delegadism-formalism/
├── Delegadism.lean          # Main formalization (~970 lines, all proofs)
├── lakefile.lean            # Lake build configuration
├── lean-toolchain           # Lean version specification
├── ARCHITECTURE.md          # Maps formal defs → implementation
├── CONFORMANCE_TESTS.md     # Test specifications from theorems
├── README.md                # This file
│
└── delegad-impl/            # TypeScript implementation skeleton
    ├── src/
    │   ├── core/            # Types matching Lean definitions
    │   ├── engine/          # Transition function
    │   ├── escalation/      # Escalation logic
    │   └── invariants/      # Runtime assertions
    └── package.json
```

## Core Definitions

### Intent (What You Want)

```lean
structure Intent (S : Type) where
  phi : S → Prop       -- Success predicate
  V : S → Real         -- Value function (progress measure)
  Theta : Set S        -- Constraint set (allowed states)
```

### Consistency (NEW: Not a Black Box)

```lean
def ConsistentFull (T achieve V g i) : Prop :=
  -- 1. Pursuing g keeps us in constraints
  (∀ s, ... → state_core (T s) ∈ i.Theta) ∧
  -- 2. Achieving g advances toward or achieves phi
  (∀ s s', ... → AdvancesTowardPhi g achieve i V s s') ∧
  -- 3. g cannot redefine what success means
  (∀ s, ... → (state_intent (T s)).phi = i.phi)
```

### Sub-goal Derivation (NEW: Sub-goals Serve Intent)

```lean
def SubGoalDerivedFromIntent (g achieve i V s0) : Prop :=
  -- Achieving g is on the path to phi
  ∀ s, state_intent s = i →
    achieve g s →
      (V s > V s0) ∨ i.phi (state_core s)
```

### Low Presence (NEW: Explicit Autonomy)

```lean
def FullLowPresenceProperty (T phi_safety s0) : Prop :=
  -- 1. Autonomous: no human input required
  AutonomousTransition T ∧
  -- 2. Intent preserved: humans maintain ownership
  IsDelegadistTransition T ∧
  -- 3. Safety maintained: constraints respected
  (SafeState phi_safety s0 → ∀ n, SafeState phi_safety (T^[n] s0))
```

## Implementation Guide

This specification is designed to guide implementation. See:

- **[ARCHITECTURE.md](./ARCHITECTURE.md)** — Maps every Lean definition to implementation components
- **[CONFORMANCE_TESTS.md](./CONFORMANCE_TESTS.md)** — Test specifications derived from theorems
- **[delegad-impl/](./delegad-impl/)** — TypeScript implementation skeleton

### Closing the Verification Gap

To claim "verified implementation":

1. **Conformance Testing**: Implement tests from CONFORMANCE_TESTS.md
2. **Runtime Monitoring**: Add invariant checks at transition points
3. **Architecture Mapping**: Follow ARCHITECTURE.md structure
4. (Optional) **Verified Extraction**: Write core logic in Lean and extract

## What This Is (And Isn't)

### This IS:
- ✅ A **formal specification** for delegadistic systems
- ✅ **Machine-checked proofs** of all 6 structural laws
- ✅ A **complete formalization** of the Delegadism philosophy
- ✅ A **blueprint for implementation**
- ✅ A **communication tool** for precise guarantees

### This IS NOT:
- ❌ Verification of AI/ML models (we verify the *wrapper*, not the *intelligence*)
- ❌ Proof that any specific implementation is correct
- ❌ A substitute for testing and auditing
- ❌ A claim to have "solved" AI safety

## The Three-Layer Model

```
┌─────────────────────────────────────────────────────────────┐
│  ROOT INTENT (Non-Delegable)                                │
│  - phi: Success predicate                                   │
│  - V: Value function                                        │
│  - Theta: Constraint set                                    │
│  ⟹ Human-authored, immutable during execution              │
├─────────────────────────────────────────────────────────────┤
│  SUB-GOALS (Delegable)                                      │
│  - G: Sub-goal type                                         │
│  - Must satisfy ConsistentFull                              │
│  - Must satisfy SubGoalDerivedFromIntent                    │
│  ⟹ System may adapt, but must serve root intent            │
├─────────────────────────────────────────────────────────────┤
│  ACTIONS (Fully Delegated)                                  │
│  - A: Action type                                           │
│  - No human presence required                               │
│  ⟹ System executes autonomously                            │
└─────────────────────────────────────────────────────────────┘
```

## Related Work

This formalization relates to:

- **Software verification**: Similar approach to seL4, CompCert
- **AI safety**: Addresses corrigibility and human oversight
- **Formal methods**: Standard techniques (induction, invariant preservation)

## Contributing

Contributions welcome:

- Bug reports in proofs
- New theorems extending the framework
- Improved documentation
- Implementation conformance tools

## License

This entire project is licensed under the **Apache License 2.0**. See [LICENSE](./LICENSE).

You are free to use, modify, and distribute this work.

### ⚠️ Important: Example Implementation

The `delegad-impl/` directory contains an **example implementation for educational purposes only**.

- ✅ Use it to **learn** how to implement the Delegadism specification
- ✅ Use it as a **reference** when building your own implementation
- ✅ Use it for **conformance testing** ideas
- ⚠️ **NOT production-ready** — lacks error handling, security hardening, performance optimization
- ⚠️ **NOT the commercial product** — for production solutions, see [delegad.com](https://delegad.com)


## Citation

If you use this work, please cite:

```bibtex
@software{delegadism-formalism,
  title = {Delegadism: Formal Specification for Delegadistic Systems},
  author = {Delegad Team},
  year = {2026},
  url = {https://github.com/delegadism/delegadism-formalism}
}
```

---

Built with [Lean 4](https://leanprover.github.io/) and [Mathlib](https://github.com/leanprover-community/mathlib4).
