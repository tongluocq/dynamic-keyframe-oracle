# Experiment Protocol — Tier 6: Ontology Coupling

> Companion to `ONTOLOGY_COUPLING_ANALYSIS.md` (which is analysis-only).
> This document is the *protocol*: hypothesis, variables, procedure, analysis
> plan, and reproducibility contract for the runnable Tier-6 experiment.
>
> Implementation: `src/utils/ontologyPrior.ts`, `src/utils/experimentTier6.ts`,
> `src/components/Tier6OntologyPanel.tsx` (Experiment panel → tab "6. Ontology").

---

## 1. Target

One falsifiable question:

> Does declared background knowledge (the IMSCHM ontology) improve causal-graph
> **orientation** against known simulator ground truth, and by how much?

Everything else the ontology could do — grounding, agreement scoring, JSON-LD
export — is already covered by the semantic-layer pilot. Tier 6 measures the one
thing that pilot deliberately cannot: whether the prior *helps*.

### Hypotheses

- **H1** — orienting data-discovered edges with `SEED_AXIOMS` + `SUBSYSTEM_ORDER`
  raises orientation F1 against the ground-truth DAG relative to data-only orientation.
- **H0** — the paired difference in orientation F1 is indistinguishable from zero.

---

## 2. Evolution being demonstrated

| Stage | What the graph knows | Primary metric |
|---|---|---|
| **S0** — current | data only (association + weak directional cue) | orientation F1, edge F1, SHD |
| **S1** — ontology-oriented | data decides *existence*, ontology decides *direction* for non-decisive pairs | Δ orientation F1, Δ SHD, Δ reversed edges |
| **S2** — ontology-weighted | soft prior of strength λ on edge existence | orientation F1 as a function of λ |
| **S3** — CVGG-constrained *(not built)* | ontology penalty inside the DAG loss | ATE error, PEHE with penalty on/off |

The evolution claim is the **S0 → S1 delta**. S2 is the ablation that keeps that
claim honest: if the curve is flat across λ, the protocol says so. S3 is only
worth building if S2 is non-flat.

---

## 3. Variables

- **Independent:** stage (S0 / S1 / S2), prior strength λ.
- **Dependent:** orientation F1, edge F1, SHD, precision, recall, reversed-edge count.
- **Controlled:** node set (5 TBM subsystems), ground-truth DAG, estimator noise
  model, replicate seed sequence. Replicate *i* sees the identical data stream in
  every stage, so stage comparisons are **paired**.

---

## 4. Guardrails

1. **Only seed axioms may act as a discovery prior.** Operator-accepted axioms
   from the Semantic Layer review queue remain scoring-only. This blocks the
   confirmation ratchet described in the analysis document.
2. **Ontology agreement is not a success metric.** Under coupling it is
   tautological by construction. Only ground-truth metrics are reported.
3. **Experiment-scoped.** The live pipeline stays at S0. Nothing in
   `experimentTier6.ts` is imported by discovery, CVGG, do-calculus,
   counterfactual, or prescriptive code.
4. **Negative results are published.** A flat λ sweep is reported as `flat`,
   not quietly dropped.

---

## 5. Procedure

1. Open **Experiment → 6. Ontology**.
2. Set seed (default 42), replicates (default 20), λ grid (default `0, 0.25, 0.5, 0.75, 1`).
3. Click **Run Protocol**.
4. For each stage, N replicates are drawn; the panel reports mean ± 95% CI.
5. Export HTML (method + figures), CSV (`# Section:` blocks), JSON (per-replicate
   records), and the two SVG figures.

### Analysis plan

The verdict is decided by a **paired** 95% CI on the per-replicate difference
`orientationF1(S1) − orientationF1(S0)` — never by comparing two independent CIs:

- CI excludes zero and mean > 0 → `improved`
- CI excludes zero and mean < 0 → `degraded`
- CI includes zero → `flat`

---

## 6. Reproducibility contract

Every run stamps and exports:

- integer seed and replicate count,
- λ grid,
- **ontology version hash** — FNV-1a over `SUBSYSTEM_ORDER`, `FEEDBACK_PAIRS` and
  the sorted `causallyAffects` seed axioms, so a prior edit changes the hash,
- frozen ground-truth edge list,
- generation timestamp,
- full per-replicate metric table.

The HTML report ends with a *Reproduce this run* block containing the exact
parameter set. Re-entering it must reproduce the numbers bit-for-bit: all
randomness flows from `mulberry32(seed + replicate * 7919)`.

---

## 7. Threats to validity

- **Tautology** — neutralised by scoring only against simulator ground truth.
- **Confirmation ratchet** — neutralised by excluding accepted axioms from the prior.
- **Simulator realism** — ground truth is the simulator's cascade, not field data.
- **Scale** — 5 subsystem nodes; results do not extrapolate to the 20-variable
  graph without re-running at that resolution.
- **Estimator surrogate** — the directional cue is a parameterised noise model
  standing in for PC's genuine identifiability gap, not PC itself.

---

## 8. Side effect of this work

`domainLags` in `causalInference.ts` previously duplicated the energy-flow
assumption held by `SUBSYSTEM_ORDER`. Lag estimation now calls
`subsystemLagSeconds()` in `src/utils/ontologyPrior.ts`, so the assumption is
declared once. Numeric values are unchanged — live behaviour is identical.

---

## 9. Decision log

| Date | Decision |
|---|---|
| 2026-08-26 | Analysis only; semantic layer stays read-only (`ONTOLOGY_COUPLING_ANALYSIS.md`). |
| 2026-08-30 | Tier-6 protocol implemented as an experiment-scoped measurement. Live pipeline remains S0. |
