# Keep the semantic layer isolated — and prove it

Answer to the question first: the ontology/semantic layer pilot is already
independent. It reads the causal graph, scores it, and writes only its own
review decisions. Nothing else in the app reads anything it produces, so no
existing panel can be disturbed by it.

This plan does not change that. It adds a documented, machine-checked
guarantee of the isolation, plus one clearly-labelled opt-in switch for users
who *do* want the loop to close at inference level.

## What will change

### 1. Coupling note in the docs (documentation only)
Add an "Isolation and coupling" section to `KG_APPROACHES_COMPARISON.md`
listing the exact touch points and their direction:

```text
imschmOntology.ts     pure data + pure functions      no inbound deps
ontologyValidation.ts pure functions                  reads ontology only
SemanticLayerPanel    reads causal edges              writes ontology_proposals + localStorage
causalGraphRAG.ts     writes optional `semantics`     nothing reads it
KnowledgeGraphPanel   FMEA nodes gain `ontologyId`    causalRefs derived, superset of before
```

Plus an explicit statement of what the semantic layer does **not** touch:
the physics simulator, CVGG training/inference, do-calculus, counterfactual
sweep, Prescriptive AI, Experiment panel and Results storage.

### 2. Guard tests
Add `src/ontology/__tests__/isolation.test.ts` asserting:
- `imschmOntology` and `ontologyValidation` are side-effect free (calling
  their functions twice with the same input returns the same result, and they
  never touch `localStorage` or the network).
- `groundEdgeSemantics` never throws for unknown variable names and returns a
  value that no other module consumes — checked by a source scan that fails if
  `.semantics` is read outside the semantic layer.
- `validateEdges([])` degrades cleanly (empty scorecard, no crash) so an empty
  or not-yet-run pipeline cannot break the KG tab.

### 3. Opt-in "apply ontology prior" switch (off by default)
A single toggle in the Semantic Layer panel header. When **off** (default,
and the state after every reload) behaviour is exactly today's. When **on**,
confirmed/accepted edges get a small confidence boost and `violating` edges
get flagged in the causal DAG legend — a display-level annotation only. The
underlying CVGG numbers, ATE values and stored results are never rewritten,
so turning the switch on and off is fully reversible and cannot corrupt a run.

## Technical notes

- The toggle lives in `SemanticLayerPanel` local state, lifted to
  `KnowledgeGraphPanel` so the causal SVG can render the annotation. No global
  store, no persistence, no backend write.
- The DAG annotation is a stroke-dash + badge on the edge; edge geometry,
  weight, lag and confidence labels stay driven by CVGG output.
- Tests run under the existing vitest setup; no new dependencies.
- No database migration, no schema change, no changes to
  `causalInference.ts`, `enhancedCausalVGG.ts`, `physicsSimulator.ts`,
  `causalInterventionEngine.ts`, `counterfactualEngine.ts` or
  `prescriptiveAI.ts`.
