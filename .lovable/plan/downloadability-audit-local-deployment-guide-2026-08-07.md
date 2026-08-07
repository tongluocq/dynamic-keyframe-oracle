# Downloadability audit + local deployment guide

## What I verified in the project

**Documents/reports — all generated in the browser, downloadable now**
- Experiment panel: HTML report, CSV (multi-section, includes every figure's data series), JSON, 6 standalone SVG figures, Handbook (HTML) and Handbook (MD).
- Results panel: JSON, CSV, Markdown report, example-case report, dataset-simulation report, EDA report, thesis chapter, academic report, CVGG-vs-IMSCHM comparison, performance summary.
- Knowledge Base panel: Markdown exports (explicitly noted as browser-generated, not stored in the repo).
- Dataset demo panel: CSV/JSON of the simulated dataset.
- Real-Data panel: signed-URL download of uploaded rock images / CWRU CSVs.
- Static docs in the repo root: `README.md`, `TECHNICAL_REPORT_IMSCHM.md`, `NEURAL_CAUSAL_ARCHITECTURE.md`, `KG_APPROACHES_COMPARISON.md`.

**Codebase — fully downloadable**
- Whole app is standard Vite + React + TS. Via GitHub sync (Plus menu -> GitHub -> Connect project) or the code editor's "Download codebase".

**Dataset — partially downloadable, this is the real gap**
- Simulated data is *code*, not files: `physicsSimulator.ts`, `failureSimulator.ts`, `datasetSimulation.ts`. It ships with the repo and regenerates deterministically per seed — nothing to download separately.
- Real uploaded data (rock images, CWRU CSVs) lives in the cloud storage buckets `rock-images` / `cwru-signals` plus the `rock_samples` / `cwru_samples` tables. These are **not** in GitHub and are not exported by any current button.
- Third-party originals (CWRU, NASA IMS, MFPT) are never redistributed; only links are given.

## Proposed work

1. **`LOCAL_SETUP.md`** (repo root) — step-by-step local deployment:
   clone -> `npm i` -> create `.env` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID` -> `npm run dev` (port 8080) -> `npm run build` + `npm run preview` -> optional offline mode (everything except the Real-Data upload tab works with no backend) -> optional own-backend path (run the migrations for the two tables + two buckets) -> troubleshooting (Node 18+, TFJS/WebGL, CORS on storage).
2. **`DOWNLOADS_INDEX.md`** (repo root) — one table of every downloadable artifact: name, panel/button that produces it, file format, whether it needs a completed pipeline run first.
3. **Dataset export button** in the Real-Data panel — "Export dataset manifest": downloads a JSON/CSV listing every uploaded rock image and CWRU sample with its label, size, checksum and signed URL, so the cloud-side dataset can be reconstructed outside Lovable.
4. **README pointers** — short section linking to the two new docs.

## Technical notes
- Items 1, 2, 4 are markdown files only. Item 3 is a frontend-only addition in `src/components/RealDataUploadPanel.tsx` reusing the existing Supabase list + signed-URL calls and the existing blob-download helper pattern.
- No schema, RLS, or engine changes.
