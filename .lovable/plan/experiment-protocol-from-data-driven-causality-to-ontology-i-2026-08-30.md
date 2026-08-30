# Experiment Protocol: From Data-Driven Causality to Ontology-Informed Causality

## Target

Add a formal, runnable **Tier 6 — Ontology Coupling Protocol** to the Experiment panel that answers one falsifiable question:

> Does declared background knowledge (the IMSCHM ontology) improve causal-graph
> orientation against known simulator ground truth, and by how much?

This turns the current read-only semantic layer (analysis in `ONTOLOGY_COUPLING_ANALYSIS.md`)
into a measured experiment — without permanently coupling the ontology into production discovery.

## What "evolution" would be demonstrated

| Stage | What the graph knows | Metric reported |
|---|---|---|
| S0 — current | data only (PC / Granger / TE) | SHD, orientation F1 vs ground truth |
| S1 — ontology-oriented | data decides *existence*, ontology decides *direction* for undirected pairs | delta orientation F1, delta SHD |
| S2 — ontology-weighted (optional) | soft prior on edge existence, strength lambda | F1 as a function of lambda (sweep) |
| S3 — CVGG-constrained (stretch) | ontology penalty in the DAG loss | ATE error, PEHE with penalty on/off |

Evolution claim = the S0 -> S1 delta, with S2 lambda sweep as the ablation that keeps the
claim honest. S3 is only reported if the sweep shows a non-flat effect.

## Guardrails (from the coupling analysis)

- Only `SEED_AXIOMS` may act as a discovery prior. Operator-accepted axioms stay scoring-only,
  so the agreement metric never becomes self-scoring.
- Ontology agreement is **not** reported as a success metric in S1/S2/S3 — only ground-truth
  metrics (SHD, orientation F1, precision/recall) are. Agreement is reported separately and
  explicitly labelled tautological under coupling.
- Coupling lives behind an experiment-scoped flag; the live pipeline stays S0.

## Reproducibility steps (shipped with the protocol)

1. Fixed integer seed field in the panel (default 42) driving simulator, noise, and estimator.
2. Frozen ground-truth DAG snapshot serialized into the report.
3. Protocol run = N replicates (default 20) per stage; report mean +/- 95% CI, not single runs.
4. Every run stamps: seed, replicate count, lambda grid, ontology version hash (hash of
   `SEED_AXIOMS` + `SUBSYSTEM_ORDER`), timestamp, app version.
5. Exports: protocol HTML (with method text), CSV (`# Section:` blocks per figure, matching
   the existing Tier 1–5 exporter convention), JSON (raw per-replicate records), and SVG figures.
6. A "Reproduce this run" block in the HTML with the exact parameter set to re-enter.

## Implementation outline

- `src/utils/ontologyPrior.ts` — derive an orientation prior from `SEED_AXIOMS` +
  `SUBSYSTEM_ORDER`; single source of truth, also removes the duplicated energy-flow
  assumption currently hardcoded as `domainLags` in `causalInference.ts`.
- `src/utils/experimentTier6.ts` — stage runner S0/S1/S2, replicate loop, metric computation
  (SHD, orientation F1, precision, recall), CI aggregation, seeded RNG.
- `src/components/ExperimentPanel.tsx` — new "Ontology Coupling" tab: seed / replicates /
  lambda-grid controls, stage comparison bar chart, lambda sweep line chart, verdict badge
  (improved / flat / degraded), and the protocol export buttons.
- SVG builders for the two new figures, following the existing `buildRocSVG` pattern.
- `EXPERIMENT_PROTOCOL_ONTOLOGY.md` — written protocol (hypothesis, variables, procedure,
  analysis plan, threats to validity), linked from `README.md` and `DOWNLOADS_INDEX.md`.

## Explicit non-goals

- No change to live discovery, CVGG training, do-calculus, counterfactual, or Prescriptive AI.
- No claim of accuracy improvement unless the sweep supports it; a flat result is reported as flat.
