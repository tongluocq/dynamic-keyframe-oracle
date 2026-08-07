# Running IMSCHM on a local PC

The whole dashboard is a static Vite + React + TypeScript single-page app.
No server-side code is required — the physics simulator, CVGG training (TensorFlow.js),
causal engines and all report generators run in the browser.

---

## 0. Prerequisites

- **Node.js 18 or newer** (20 LTS recommended) — <https://nodejs.org> or via `nvm`
- **git**
- A Chromium/Firefox/Safari browser with WebGL enabled (CVGG training uses it)
- ~500 MB free disk for `node_modules`

Check:

```sh
node -v   # v18+
npm -v
```

## 1. Get the code

Connect the project to GitHub first (chat + menu → GitHub → Connect project), then:

```sh
git clone <YOUR_GIT_URL>
cd <YOUR_PROJECT_NAME>
```

Alternatively use *Download codebase* in the Lovable code editor and unzip.

## 2. Install dependencies

```sh
npm install
```

(`bun install` or `pnpm install` also work — lockfiles for npm and bun are both present.)

## 3. Create the `.env` file

The backend client is configured at build time by Vite. Create a file named `.env`
in the project root:

```env
VITE_SUPABASE_URL="https://<your-project-ref>.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="<your-publishable-anon-key>"
VITE_SUPABASE_PROJECT_ID="<your-project-ref>"
```

Copy the values from the `.env` already present in the synced repository — these three
values are public by design (row-level security protects the data), so they are safe in a
local file. Never put a service-role key in this app.

## 4. Run the dev server

```sh
npm run dev
```

Open <http://localhost:8080>. Hot reload is active.

## 5. Production build

```sh
npm run build      # emits dist/
npm run preview    # serves dist/ locally for a final check
```

`dist/` is a plain static folder — deploy it to any static host (nginx, Apache,
GitHub Pages, Netlify, Vercel, or `python3 -m http.server` inside `dist`).
For client-side routing, configure the host to fall back to `index.html` on 404.

## 6. Offline mode (no backend at all)

Everything except the **Real Data Upload** tab works with no backend connection:
simulation, fault injection, CVGG training/inference, causal discovery, DAGs,
interventions, counterfactuals, knowledge graph, the Experiment panel and every
report download. If you do not need file uploads, you can leave the `.env` values as
they are — failing storage calls only affect that one panel.

## 7. Optional: point at your own backend

If you want your own database/storage instead of the shared one:

1. Create a Supabase project and put its URL / anon key in `.env`.
2. Create the two tables and two buckets used by the Real Data panel:
   - tables `public.rock_samples`, `public.cwru_samples`
   - private storage buckets `rock-images`, `cwru-signals`
   Mirror the columns listed in `src/components/RealDataUploadPanel.tsx`
   (`storage_path`, `filename`, `fault_class`, `size_bytes`, `created_at`, `source`, plus
   `fault_size_in`, `load_hp`, `rpm`, `sample_rate_hz`, `row_count` for CWRU).
3. Grant access to `anon` / `authenticated` and add RLS policies matching your access model.
4. Restart the dev server so Vite picks up the new `.env`.

## 8. Bringing the dataset with you

- Simulated data needs nothing — it is regenerated from the code with a fixed seed.
- For uploaded real data, use the **Manifest JSON / Manifest CSV** buttons in the Real Data
  panel, then download each `signed_url` (valid 7 days) and re-upload into your own bucket.
- Public source datasets (CWRU, NASA IMS, MFPT) must be fetched from their own sites; the
  *How to prepare* tab lists the links, the required `t,DE,FE,BA` CSV header and a Python
  `.mat` → `.csv` conversion script, plus the `<fault_class>/` folder convention for images.

See `DOWNLOADS_INDEX.md` for the full list of artifacts the app can export.

## 9. Troubleshooting

| Symptom | Fix |
|---|---|
| Blank page, console errors about `undefined` URL | `.env` missing or misnamed; it must be `.env` in the project root and the app restarted |
| Port 8080 already in use | `npm run dev -- --port 5173` |
| CVGG training extremely slow or freezes | WebGL unavailable/disabled — enable hardware acceleration; TFJS falls back to CPU otherwise |
| `EBADENGINE` / install failures | Node version too old, upgrade to 18+ |
| Upload tab errors, everything else fine | Backend not reachable — expected in offline mode |
| Deep link 404 after deploying `dist/` | Add an SPA fallback rewrite to `index.html` on your host |
