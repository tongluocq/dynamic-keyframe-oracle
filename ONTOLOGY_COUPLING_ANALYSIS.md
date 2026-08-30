# Coupling the Ontology to Discovery and CVGG — Mechanism, Effect, and Risk

> Analysis document. No code changes accompany it. The semantic layer remains a
> read-only observer of the causal graph; this document records *how* it could
> be coupled to causal discovery and to the CVGG model, what each coupling
> would mechanically do, and what it would cost in evaluation validity.
>
> Status: analysis only, decided 2026-08-26. Companion to
> `KG_APPROACHES_COMPARISON.md` (§7 describes the semantic-layer pilot as built).

---

## 0. Current state (verified against source)

The semantic layer is one-directional:

```text
physics simulator --> PC / Granger / TE --> CausalGraphRAG --> SemanticLayerPanel
                                                 |                    |
                                                 | writes             | reads only
                                                 v                    v
                                         CausalEdge.semantics    ontology_proposals
                                          (nothing reads it)      (+ localStorage)
```

Verified facts:

- `src/ontology/imschmOntology.ts` — pure data and pure functions, with no
  inbound dependency on the simulator, the causal engine, or CVGG.
- `src/utils/ontologyValidation.ts` — pure classification functions; the prior
  is rebuilt per call from `SEED_AXIOMS` plus operator-accepted axioms.
- `src/utils/causalGraphRAG.ts:286` — writes an optional `semantics` field at
  edge creation. A repository-wide search finds **no reader** of `.semantics`.
- `src/components/SemanticLayerPanel.tsx` — reads the causal edges the KG panel
  has already computed; its only writes are the `ontology_proposals` table and
  its own `localStorage` key.

Consequence: the ontology currently has **zero influence** on discovery or on
CVGG. The reported ontology-agreement figure is therefore an *independent*
check, not a self-assessment.

---

## 1. The four possible injection points

There are exactly four places in the present code where an ontology prior could
attach. They differ sharply in cost and in epistemic risk.

### (a) Discovery — edge orientation

**Location:** `src/utils/causalInference.ts:107` (`removeIndependentEdges`),
`:128` (`convertToCausalRelations`), `:165` (`estimateTimeLag`).

Today an edge survives if `|rho| >= 0.1`, and its **direction** is assigned by
iteration order plus a hardcoded lookup:

```ts
const domainLags = {
  'electrical_hydraulic': 0.5,
  'hydraulic_mechanical': 1.0,
  'mechanical_thermal': 2.0,
  'thermal_electrical': 1.5,
  'default': 0.1,
};
```

That table *is already an implicit ontology* — the same energy-flow order that
`SUBSYSTEM_ORDER` in `imschmOntology.ts` states explicitly. The project
currently encodes this assumption twice, in two files, with no link between
them.

**Mechanism.** PC on observational data returns a CPDAG whose undirected edges
are genuinely unidentifiable from the data alone. Orienting them with declared
background knowledge (Meek's rules) is the textbook-legitimate use of a prior.

**Effect.** Fewer arbitrary directions; `violating` verdicts fall toward zero
*by construction*; the duplicated energy-flow assumption collapses into one
declaration.

### (b) Discovery — threshold modulation

A prior-supported pair could pass at a lower correlation threshold, and an
ontology-contradicted pair at a higher one.

**Mechanism.** A per-edge prior on edge *existence* — equivalent to a soft
Bayesian prior over graph structure.

**Effect.** Recall up on known physics; precision up against the spurious
cross-domain correlations the simulator generates through shared load drivers.
Unfalsifiable unless shipped with a lambda=0 ablation (see §3).

### (c) CVGG — the causal-metadata channel

**Location:** `src/utils/enhancedCausalVGG.ts:203` (`CausalMetadataEncoder`),
`:246` (`encode`).

The encoder currently flattens 5 interventions × 5 fields + 2 confounders + 10
instrumental-variable slots = 37 numbers. Ontology features append trivially:
subsystem rank of treatment and of outcome, hop distance in the ontology graph,
cross-subsystem flag, prior-supported flag.

**Mechanism.** The ATE head receives structural context it presently has to
infer from raw signals.

**Effect.** Plausibly faster convergence — but *soft*: the network may ignore
the extra channels, and at in-browser batch counts you could not distinguish a
real gain from noise. Worth including for architectural completeness, not for a
claimed accuracy improvement.

### (d) CVGG — the DAG-constraint loss

**Location:** `src/utils/enhancedCausalVGG.ts:909`.

The only structural regulariser today is mediation consistency:

```ts
const dagConstraint = tf.square(tf.sub(ateValue, tf.add(directValue, indirectValue)));
const causalLoss   = tf.add(dagConstraint, outcomeLoss).mean();
```

i.e. `|ATE - (DE + IE)|^2`. It constrains *magnitudes*, and says nothing about
**which** variables may mediate.

**Mechanism.** An added penalty on effects asserted across ontology-forbidden
directions — a masked-adjacency term in the NOTEARS spirit. The prior enters
the objective rather than the data.

**Effect.** This is the **only** injection point that actually changes learned
weights. It is also the only one that would justify describing IMSCHM as
*ontology-constrained causal learning* rather than *ontology-checked causal
discovery*.

---

## 2. Two traps

### 2.1 The tautology trap

The semantic layer currently reports ~91% ontology agreement, and that number
is informative *precisely because* discovery has never seen the ontology.

The moment the prior seeds discovery, agreement becomes circular: the ontology
would be scored against a graph built from the ontology. The metric would read
near 100% and mean nothing.

Concretely, the current `violating` verdict on
`thermal_system_temp -> mechanical_wear_level` is a real finding — the
data-driven pass disagrees with the seed axiom, and physically both directions
exist (wear generates heat; heat accelerates wear). Under coupling that finding
does not get *resolved*; it simply disappears.

### 2.2 The confirmation ratchet

Operator-accepted novel axioms feed `buildPrior` in `ontologyValidation.ts:67`.
If the same prior also seeds discovery, then:

```text
accept edge --> prior grows --> edge easier to re-discover -->
looks better supported --> invites re-acceptance --> prior grows ...
```

That is a confirmation ratchet, not a knowledge loop. Any implementation must
keep the **scoring prior** and the **discovery prior** as provably distinct
objects — for example, only `SEED_AXIOMS` may seed discovery, while
operator-accepted axioms remain scoring-only until independently re-derived on
held-out data.

---

## 3. What each option buys, ranked

| Option | Cost | Changes learned weights | Falsifiable claim available | Verdict |
|---|---|---|---|---|
| (a) Orientation only | Low | No | Yes — orientation F1 vs. simulator ground truth | **Best value per unit of risk** |
| (b) Threshold modulation | Low–medium | No | Only with a lambda=0 ablation | Defensible if ablated |
| (c) CVGG metadata channel | Low | Yes (weakly) | No, at this data scale | Architectural completeness only |
| (d) CVGG DAG-loss term | High | Yes | Yes, with a lambda sweep | Strongest claim, highest cost |

---

## 4. Recommended configuration (if this is ever revisited)

Because the simulator's ground truth is **known**, the scientifically strongest
configuration is not the deepest coupling. It is:

> **(a) orientation-only, plus a mandatory prior-on / prior-off ablation.**

Orient with the ontology; keep edge *existence* purely data-driven; report the
existing five-tier validation with the prior enabled and disabled.

This yields a falsifiable claim —

> "background knowledge improves orientation F1 against ground truth by X"

— instead of an unfalsifiable one —

> "the ontology closes the loop."

Options (c) and (d) are worth building only if you are prepared to run the
lambda sweep and publish the negative result if it comes out flat.

---

## 5. Confidence statement

None of the effect sizes above were measured empirically. They are reasoned
from the source code and from standard causal-discovery theory.

Two claims are held unconditionally, because both are directly visible in the
source:

1. **`domainLags` (`causalInference.ts:167`) and `SUBSYSTEM_ORDER`
   (`imschmOntology.ts:301`) encode the same energy-flow assumption in two
   unlinked places** — a latent inconsistency risk, independent of any coupling
   work.
2. **Coupling without separating the discovery prior from the scoring prior
   makes the agreement metric tautological** and converts the accretion loop
   into a confirmation ratchet.

---

## 6. Decision log

| Date | Decision |
|---|---|
| 2026-08-26 | Analysis only. Semantic layer stays read-only; no coupling to discovery or CVGG implemented. |
