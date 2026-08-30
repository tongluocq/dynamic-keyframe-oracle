# IMSCHM — Index of Downloadable Artifacts

Every artifact this project can produce, where it comes from, and what must be run first.
All in-app exports are generated **in the browser** at click time and saved to your normal
Downloads folder. Nothing is stored back into the repository automatically.

Legend for "Prerequisite":
- **none** — works immediately after opening the dashboard
- **run** — requires Start → (optional) Inject Failure → Stop
- **CVGG** — requires a completed CVGG training + inference
- **experiment** — requires clicking *Run Experiments* in the Experiment panel
- **upload** — requires at least one file uploaded in the Real Data panel

---

## 1. Experiment panel (tab: *Experiment*)

| Artifact | Button | Format | Prerequisite |
|---|---|---|---|
| Full experiment report (figures embedded) | Report (HTML) | `.html` | experiment |
| All raw series behind every figure (multi-section) | CSV | `.csv` | experiment |
| Complete result object | JSON | `.json` | experiment |
| 6 standalone figures (DAG comparison, ROC, wavelet, ablation, counterfactual, latency) | SVG Figures | 6 × `.svg` | experiment |
| Entry-level Experiment Handbook (theory + architecture + results) | Handbook (HTML) | `.html` | experiment |
| Same handbook, plain text | Handbook (MD) | `.md` | experiment |

## 2. Results panel (tab: *Results*)

| Artifact | Format | Prerequisite |
|---|---|---|
| Operation results export | `.json` / `.csv` | run |
| Markdown operation report | `.md` | run |
| Example-case report | `.md` | none |
| Dataset-simulation report | `.md` | none |
| EDA report | `.md` | run |
| Thesis chapter draft | `.md` | run + CVGG |
| IMSCHM academic report | `.md` | run + CVGG |
| CVGG vs IMSCHM comparison report | `.md` | run + CVGG |
| Performance summary | `.md` | run |

## 3. Causal Knowledge Base panel

| Artifact | Format | Prerequisite |
|---|---|---|
| Knowledge-base / causal-edge export | `.md` | run |

Note: these documents are regenerated on demand from the live engines — they are
snapshots of the current session, not files kept in the repo.

## 4. Dataset Demo panel

| Artifact | Format | Prerequisite |
|---|---|---|
| Simulated dataset (per generation method) | `.csv` / `.json` | none |

## 5. Real Data panel (cloud storage)

| Artifact | Format | Prerequisite |
|---|---|---|
| Individual uploaded rock image / CWRU CSV | original file | upload |
| **Dataset manifest** — every sample with label, size, storage path, metadata and a 7-day signed URL | `.json` / `.csv` | upload |

The manifest is the way to move the cloud-side dataset out of Lovable: download it,
then fetch each `signed_url` (URLs expire after 7 days — re-export to refresh).

## 6. Static documents in the repository

These ship with the codebase, so a GitHub clone or "Download codebase" already includes them:

- `README.md`
- `TECHNICAL_REPORT_IMSCHM.md`
- `NEURAL_CAUSAL_ARCHITECTURE.md`
- `KG_APPROACHES_COMPARISON.md`
- `ONTOLOGY_COUPLING_ANALYSIS.md`
- `LOCAL_SETUP.md`
- `DOWNLOADS_INDEX.md` (this file)

## 7. Codebase

- **GitHub**: connect the project (chat + menu → GitHub → Connect project), then
  `git clone` or *Code → Download ZIP*.
- **Lovable**: code editor → *Download codebase* (paid workspaces).

## 8. What is NOT downloadable

- **Simulated data as files.** It is code, not a dataset: `src/utils/physicsSimulator.ts`,
  `failureSimulator.ts`, `datasetSimulation.ts`. It regenerates deterministically per seed,
  so the repo contains everything needed to reproduce it. Use the Dataset Demo panel if
  you want it materialised as CSV/JSON.
- **Cloud storage buckets via git.** `rock-images` / `cwru-signals` and the
  `rock_samples` / `cwru_samples` tables live in the backend, not in GitHub. Use the manifest export.
- **Third-party originals.** CWRU, NASA IMS and MFPT data are never redistributed here;
  only download links are provided in the Real Data panel's *How to prepare* tab.
- **Backend service credentials.** The service-role key and database password are not available.
