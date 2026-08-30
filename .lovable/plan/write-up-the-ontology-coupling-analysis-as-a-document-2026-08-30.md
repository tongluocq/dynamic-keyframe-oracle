# Write up the ontology-coupling analysis as a document

Turn the analysis of how an ontology prior could influence causal discovery and
CVGG into a permanent document in the repository, alongside the existing
`KG_APPROACHES_COMPARISON.md`.

Documentation only. No code, UI, or backend changes.

## New file: `ONTOLOGY_COUPLING_ANALYSIS.md`

Sections:

0. **Current state** — an ASCII diagram of the one-way flow
   (simulator → discovery → CausalGraphRAG → SemanticLayerPanel), with the four
   verified facts: the ontology modules are pure, `CausalEdge.semantics` has no
   reader anywhere in the repo, and the panel writes only to `ontology_proposals`
   and localStorage. States plainly that the ontology currently has zero influence
   on discovery or CVGG.

1. **The four injection points**, each with file and line references, the
   mechanism, and the expected effect:
   - (a) edge orientation in `causalInference.ts` — including the finding that the
     `domainLags` table is an implicit duplicate of the ontology's
     `SUBSYSTEM_ORDER`
   - (b) correlation-threshold modulation
   - (c) the CVGG causal-metadata channel (`CausalMetadataEncoder`)
   - (d) the CVGG DAG-constraint loss — the only point that changes learned weights

2. **Two traps** — the tautology trap (agreement becomes circular once the prior
   seeds discovery, and the current `thermal_system_temp → mechanical_wear_level`
   violation would vanish rather than be resolved) and the confirmation ratchet
   (accepted axioms making themselves easier to re-discover).

3. **Ranked comparison table** of the four options by cost, whether they change
   learned weights, and whether a falsifiable claim is available.

4. **Recommended configuration** if the work is ever picked up: orientation-only
   plus a mandatory prior-on/prior-off ablation, because the simulator's ground
   truth is known.

5. **Confidence statement** — explicitly notes the effect sizes are reasoned from
   source and theory, not measured, and separates out the two claims that are
   directly verifiable in the code.

6. **Decision log** — 2026-08-26: analysis only, semantic layer stays read-only.

## Supporting edits

- `DOWNLOADS_INDEX.md` — add the new document to the repository-documents list.
- `README.md` — one line in the documentation index linking to it.

## Notes

No changes to `causalInference.ts`, `enhancedCausalVGG.ts`, `causalGraphRAG.ts`,
`ontologyValidation.ts`, `imschmOntology.ts` or any panel. The document records the
decision not to couple, so the semantic layer's independence is unchanged.
