# Ontology & Semantic Layer for IMSCHM (small-scale pilot)

## Why this is worth doing
Today IMSCHM has two disconnected knowledge tiers: a hand-coded FMEA taxonomy
(`KnowledgeGraphPanel`) and a statistically/neurally discovered causal graph
(PC / Granger / TE / CVGG). They are cross-highlighted in the UI but share no
data model, no vocabulary, and no validation loop. An ontology layer gives the
missing middle: a single controlled vocabulary that both tiers commit to, so a
discovered edge can be *checked against* domain knowledge instead of merely
drawn beside it.

## Honest constraint
Industrial semantics are messy — sensor tags are free-form, standards
(ISO-13374 / ISO-14224 / MIMOSA CRIS) are paywalled and partially incompatible,
and there is no public TBM ontology to import. So the pilot deliberately stays
small: a **hand-authored micro-ontology of ~40 terms** covering only the five
domains already simulated, with ISO-style codes as plain string annotations
(informative, not certified). No OWL reasoner, no triple store, no external
download.

## Scope: 4 increments

### 1. Micro-ontology (`src/ontology/imschmOntology.ts`)
A typed, in-repo vocabulary — no new dependency.
- `OntologyClass`: `Asset | Subsystem | Component | Process | Sensor | Quantity | FailureMode | Symptom | Action`.
- ~40 `OntologyTerm` records: `{ id, label, class, parent?, externalRefs?, unit?, definition }`,
  where `externalRefs` holds informative codes (e.g. `iso14224:MEC.BRG`, `qudt:DEG_C`).
- Relation vocabulary (typed, closed set): `isA`, `partOf`, `measures`,
  `hasFailureMode`, `manifestsAs`, `mitigatedBy`, `causallyAffects`.
- A `variableBindings` map: every causal variable string already used in the code
  (`hydraulic_pressure`, `mechanical_vibration_x`, …) → `{ sensorTerm, quantityTerm, componentTerm }`.
This map is the semantic layer: it turns anonymous statistical variables into
grounded concepts.

### 2. Semantic grounding of the two existing tiers
- Refactor `FMEA_NODES` to carry `ontologyId` instead of relying only on
  `causalRefs`; `causalRefs` becomes derived from `variableBindings` so the
  two tiers can no longer drift apart.
- Extend `CausalEdge` in `causalGraphRAG.ts` with an optional
  `semantics: { causeTerm, effectTerm, relation, crossSubsystem }` populated at
  edge insertion via the bindings map.

### 3. Ontology-guided validation (the "closed loop")
New `src/utils/ontologyValidation.ts` + a card in the KG panel. For every
discovered causal edge, classify it against the ontology:
- **Confirmed** — a domain path exists (same component, or a declared
  `causallyAffects` chain between subsystems).
- **Novel** — semantically plausible (both endpoints grounded, no cycle in the
  subsystem order) but not in the prior. Candidate new knowledge.
- **Violating** — contradicts the ontology (reversed direction against an
  irreversible physical order, or links two unrelated quantities).
Report three scores: **grounding coverage** (% edges with both endpoints bound),
**ontology agreement** (confirmed / (confirmed+violating)), **novelty rate**.

### 4. Human-in-the-loop knowledge accretion
The loop that makes it "closed":
`discover → ground → classify → operator accepts/rejects novel edges → accepted
edges are written back as ontology `causallyAffects` relations (persisted in the
backend, table `ontology_proposals`) → next run's prior is stronger.`
UI: a small review queue in the KG panel — each novel edge shows evidence
(`discoveredBy`, weight, confidence, lag) with Accept / Reject / Defer.
Accepted proposals are merged into the effective ontology at load time; the
seed file stays immutable so provenance is preserved.

## Where it lives in the UI
All inside the existing **KG** tab: a third column "Semantic layer" beside the
FMEA and causal graphs, plus the validation scorecard and the review queue.
No new top-level tab.

## Technical notes
- Pure TypeScript; no RDF/OWL library, no reasoner. Relations are a closed enum
  so validation is graph traversal, not inference.
- Backend: one table `ontology_proposals` (edge, verdict, evidence JSON,
  reviewer, timestamps) with authenticated-only RLS + GRANTs, following the
  pattern already used for `rock_samples` / `cwru_samples`.
- Export: the ontology + accepted proposals serialize to JSON-LD-shaped output
  from the existing download suite, so the KG is portable.

## Deliberately out of scope
Licensed standard imports, an OWL/SHACL reasoner, a triple store, LLM-based
term extraction, and any attempt to cover subsystems the simulator does not
model.
