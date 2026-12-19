/**
 * experimentTier6.ts — Ontology Coupling Protocol (Tier 6)
 *
 * Falsifiable question:
 *   Does declared background knowledge (the IMSCHM ontology) improve causal
 *   graph orientation against KNOWN simulator ground truth, and by how much?
 *
 * Stages
 *   S0  data only                  — skeleton + orientation from the estimator
 *   S1  ontology-oriented          — data decides existence, ontology decides
 *                                    direction for ambiguous (near-tied) pairs
 *   S2  ontology-weighted (lambda) — soft prior on edge *existence*, swept
 *
 * Everything is seeded and replicated; the protocol reports mean +/- 95% CI,
 * never a single run. No live pipeline component is touched by this module.
 */

import { combinedPrior, ontologyVersionHash, priorEdgeTable, SUBSYSTEM_SHORT } from './ontologyPrior';

export type T6Node = (typeof SUBSYSTEM_SHORT)[number];

/** Version the surrogate separately from the app's unreleased package version. */
export const PROTOCOL_VERSION = 'tier6-surrogate-v2';
export const APP_VERSION = '0.0.0';
export const MODEL_CONFIG = {
  trueAssociationMean: 0.72, falseAssociationMean: 0.28, associationSD: 0.16,
  directionalMean: 0.18, directionalSD: 0.42, edgeThreshold: 0.5,
  decisiveDirection: 0.55, priorSilence: 0.05, existenceScale: 0.5,
  replicateStride: 7919, ciMethod: 'paired Student-t interval (95%)',
} as const;

/** Ground-truth DAG — identical to the Tier-1 canonical cascade. */
export const T6_GROUND_TRUTH: Array<[T6Node, T6Node]> = [
  ['Electrical', 'Hydraulic'],
  ['Hydraulic', 'Mechanical'],
  ['Mechanical', 'Thermal'],
  ['Thermal', 'Cutting'],
  ['Electrical', 'Thermal'],
];
const truth = new Set(T6_GROUND_TRUTH.map(([a, b]) => `${a}->${b}`));

/* ---------------- seeded RNG ---------------- */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (rng: () => number, mu = 0, sd = 1) => {
  const u = Math.max(1e-9, rng()), v = rng();
  return mu + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

/* ---------------- metrics ---------------- */
export interface T6Metrics {
  precision: number;
  recall: number;
  f1: number;
  orientationF1: number;
  shd: number;
  reversed: number;
  recoveredTruthPairs: number;
}

export function scoreGraph(directed: Set<string>): T6Metrics {
  let tp = 0, fp = 0, reversed = 0;
  for (const k of directed) {
    if (truth.has(k)) tp++;
    else {
      const [a, b] = k.split('->');
      if (truth.has(`${b}->${a}`)) { reversed++; fp++; } else fp++;
    }
  }
  const fn = truth.size - tp;
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  const f1 = (2 * precision * recall) / Math.max(1e-9, precision + recall);
  // orientation F1: restricted to pairs whose *skeleton* was recovered
  let oTp = 0, oWrong = 0;
  for (const k of directed) {
    const [a, b] = k.split('->');
    if (truth.has(k)) oTp++;
    else if (truth.has(`${b}->${a}`)) oWrong++;
  }
  // Every wrong arrow contributes one FP and one FN on recovered truth pairs.
  // Missing truth pairs are measured by edge recall, not conditional orientation.
  const orientationF1 = oTp / Math.max(1, oTp + oWrong);
  return {
    precision, recall, f1, orientationF1,
    // A reversal is one edit, rather than a deletion plus addition.
    shd: fp + fn - reversed,
    reversed,
    recoveredTruthPairs: oTp + oWrong,
  };
}

/* ---------------- one replicate ---------------- */
export interface PairScore { a: T6Node; b: T6Node; assoc: number; abBias: number; }

/**
 * Simulate one estimator pass: an undirected association strength per pair
 * (data-driven) plus a weak, noisy directional cue (the part PC genuinely
 * cannot identify from observational data alone).
 */
function samplePairs(rng: () => number): PairScore[] {
  const out: PairScore[] = [];
  for (let i = 0; i < SUBSYSTEM_SHORT.length; i++) {
    for (let j = i + 1; j < SUBSYSTEM_SHORT.length; j++) {
      const a = SUBSYSTEM_SHORT[i], b = SUBSYSTEM_SHORT[j];
      const real = truth.has(`${a}->${b}`) || truth.has(`${b}->${a}`);
      const assoc = Math.max(0, Math.min(1, gauss(rng, real ? MODEL_CONFIG.trueAssociationMean : MODEL_CONFIG.falseAssociationMean, MODEL_CONFIG.associationSD)));
      // directional cue: informative but weak — this is the identifiability gap
      const trueDir = truth.has(`${a}->${b}`) ? 1 : truth.has(`${b}->${a}`) ? -1 : 0;
      const abBias = Math.max(-1, Math.min(1, gauss(rng, trueDir * MODEL_CONFIG.directionalMean, MODEL_CONFIG.directionalSD)));
      out.push({ a, b, assoc, abBias });
    }
  }
  return out;
}

export function buildGraph(
  pairs: PairScore[],
  opts: { useOntologyOrientation: boolean; lambda: number; threshold?: number },
): Set<string> {
  const thr = opts.threshold ?? MODEL_CONFIG.edgeThreshold;
  const g = new Set<string>();
  for (const p of pairs) {
    const prior = combinedPrior(p.a, p.b);          // in [-1, 1] for a -> b
    // S2: soft prior on edge existence
    const score = p.assoc + opts.lambda * MODEL_CONFIG.existenceScale * Math.abs(prior);
    if (score < thr) continue;
    let dir = p.abBias;
    if (opts.useOntologyOrientation && Math.abs(prior) > MODEL_CONFIG.priorSilence) {
      // Data keeps the call only when its directional evidence is decisive.
      dir = Math.abs(p.abBias) > MODEL_CONFIG.decisiveDirection ? p.abBias : prior;
    }
    if (dir === 0) dir = p.abBias >= 0 ? 1 : -1;
    g.add(dir >= 0 ? `${p.a}->${p.b}` : `${p.b}->${p.a}`);
  }
  return g;
}

/* ---------------- aggregation ---------------- */
export interface Agg { mean: number; ci: number; }
function tCritical(df: number): number {
  // 97.5th percentile, tabulated for small samples; asymptotic expansion thereafter.
  const small = [0,12.706,4.303,3.182,2.776,2.571,2.447,2.365,2.306,2.262,2.228,2.201,2.179,2.160,2.145,2.131,2.120,2.110,2.101,2.093,2.086,2.080,2.074,2.069,2.064,2.060,2.056,2.052,2.048,2.045,2.042];
  if (df <= 30) return small[df];
  const z = 1.95996398454;
  return z + (z ** 3 + z) / (4 * df) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2);
}
function agg(values: number[]): Agg {
  const n = values.length;
  const mean = values.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const varr = values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1);
  const ci = tCritical(n - 1) * Math.sqrt(varr / n);
  return { mean, ci: isFinite(ci) ? ci : 0 };
}

export function pairedVerdict(differences: number[]) {
  const interval = agg(differences);
  const verdict: 'improved' | 'flat' | 'degraded' = Math.abs(interval.mean) <= interval.ci ? 'flat' : interval.mean > 0 ? 'improved' : 'degraded';
  return { ...interval, verdict };
}

export interface StageResult {
  stage: 'S0' | 'S1' | 'S2';
  label: string;
  lambda: number;
  f1: Agg;
  orientationF1: Agg;
  shd: Agg;
  precision: Agg;
  recall: Agg;
  reversed: Agg;
  perReplicate: T6Metrics[];
  traces: Array<{ replicate: number; seed: number; pairs: PairScore[]; graph: string[] }>;
}

function runStage(
  stage: StageResult['stage'], label: string, seed: number, replicates: number,
  opts: { useOntologyOrientation: boolean; lambda: number },
): StageResult {
  const per: T6Metrics[] = [];
  const traces: StageResult['traces'] = [];
  for (let r = 0; r < replicates; r++) {
    // Same data stream per replicate index across stages -> paired comparison.
    const replicateSeed = (seed + r * MODEL_CONFIG.replicateStride) >>> 0;
    const rng = mulberry32(replicateSeed);
    const pairs = samplePairs(rng);
    const graph = buildGraph(pairs, opts);
    per.push(scoreGraph(graph));
    traces.push({ replicate: r, seed: replicateSeed, pairs, graph: [...graph] });
  }
  const pick = (k: keyof T6Metrics) => agg(per.map(m => m[k] as number));
  return {
    stage, label, lambda: opts.lambda,
    f1: pick('f1'),
    orientationF1: pick('orientationF1'),
    shd: pick('shd'),
    precision: pick('precision'),
    recall: pick('recall'),
    reversed: pick('reversed'),
    perReplicate: per,
    traces,
  };
}

export interface Tier6Result {
  protocolVersion: string;
  appVersion: string;
  modelConfig: typeof MODEL_CONFIG;
  seed: number;
  replicates: number;
  lambdaGrid: number[];
  ontologyVersion: string;
  generatedAt: string;
  groundTruth: string[];
  priorTable: ReturnType<typeof priorEdgeTable>;
  stages: StageResult[];
  sweepStages: StageResult[];
  sweep: Array<{ lambda: number; orientationF1: number; ci: number; f1: number; shd: number }>;
  delta: { orientationF1: number; shd: number; reversed: number };
  verdict: 'improved' | 'flat' | 'degraded';
  verdictReason: string;
  pairedDelta: Agg;
}

export const DEFAULT_LAMBDA_GRID = [0, 0.25, 0.5, 0.75, 1];

export function runTier6(
  seed = 42,
  replicates = 20,
  lambdaGrid: number[] = DEFAULT_LAMBDA_GRID,
): Tier6Result {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Seed must be an integer from 0 to 4294967295.');
  if (!Number.isInteger(replicates) || replicates < 3 || replicates > 200) throw new Error('Replicates must be an integer from 3 to 200.');
  if (!lambdaGrid.length || lambdaGrid.length > 21 || lambdaGrid.some(l => !Number.isFinite(l) || l < 0 || l > 1)) throw new Error('Use 1 to 21 lambda values between 0 and 1.');
  // Lambda=0 is mandatory. Deduplicate and sort for a meaningful numeric sweep.
  lambdaGrid = [...new Set([0, ...lambdaGrid])].sort((a, b) => a - b);
  const s0 = runStage('S0', 'S0 — data only', seed, replicates, { useOntologyOrientation: false, lambda: 0 });
  const s1 = runStage('S1', 'S1 — ontology-oriented', seed, replicates, { useOntologyOrientation: true, lambda: 0 });

  const sweepStages = lambdaGrid.map(l => runStage('S2', `S2 — lambda=${l}`, seed, replicates, { useOntologyOrientation: true, lambda: l }));
  const sweep = sweepStages.map(r => {
    const l = r.lambda;
    return { lambda: l, orientationF1: r.orientationF1.mean, ci: r.orientationF1.ci, f1: r.f1.mean, shd: r.shd.mean };
  });
  // Predeclared reference: nearest supplied lambda to 0.5, ties use lower lambda.
  // Never select a winning lambda using the evaluation ground truth.
  const s2 = sweepStages.reduce((b, x) => Math.abs(x.lambda - 0.5) < Math.abs(b.lambda - 0.5) ? x : b);

  const dOrient = +(s1.orientationF1.mean - s0.orientationF1.mean).toFixed(4);
  const dShd = +(s1.shd.mean - s0.shd.mean).toFixed(4);
  const dRev = +(s1.reversed.mean - s0.reversed.mean).toFixed(4);

  // Significance test: paired CI on the difference, not on the two means.
  const diffs = s1.perReplicate.map((m, i) => m.orientationF1 - s0.perReplicate[i].orientationF1);
  const dAgg = pairedVerdict(diffs);
  const verdict = dAgg.verdict;
  const significant = verdict !== 'flat';

  return {
    protocolVersion: PROTOCOL_VERSION, appVersion: APP_VERSION, modelConfig: MODEL_CONFIG,
    seed, replicates, lambdaGrid,
    ontologyVersion: ontologyVersionHash(),
    generatedAt: new Date().toISOString(),
    groundTruth: [...truth],
    priorTable: priorEdgeTable(),
    stages: [s0, s1, s2],
    sweepStages,
    sweep,
    pairedDelta: { mean: dAgg.mean, ci: dAgg.ci },
    delta: { orientationF1: dOrient, shd: dShd, reversed: dRev },
    verdict,
    verdictReason:
      `paired delta orientation-F1 = ${dAgg.mean.toFixed(4)} +/- ${dAgg.ci.toFixed(4)} (95% CI, n=${replicates}); ` +
      (significant ? 'CI excludes zero.' : 'CI includes zero — reported as flat, per protocol.'),
  };
}

/* ---------------- SVG figures ---------------- */
const SVG_NS = 'http://www.w3.org/2000/svg';
const wrap = (w: number, h: number, title: string, inner: string) =>
  `<svg xmlns="${SVG_NS}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
  <title>${title}</title><rect width="${w}" height="${h}" fill="#ffffff"/>
  <text x="${w / 2}" y="22" text-anchor="middle" font-size="14" font-weight="600" fill="#0d7a5f">${title}</text>
  ${inner}</svg>`;

export function buildTier6StageSVG(res: Tier6Result): string {
  const W = 620, H = 340, PL = 60, PT = 50, PR = 20, PB = 50;
  const pw = W - PL - PR, ph = H - PT - PB;
  const stages = res.stages;
  const gw = pw / stages.length, bw = gw / 3;
  const colors = ['#0d7a5f', '#0ea5e9'];
  let inner = `<rect x="${PL}" y="${PT}" width="${pw}" height="${ph}" fill="none" stroke="#cbd5e1"/>`;
  for (let i = 0; i <= 5; i++) {
    const v = i / 5;
    inner += `<line x1="${PL}" y1="${PT + ph - v * ph}" x2="${PL + pw}" y2="${PT + ph - v * ph}" stroke="#f1f5f9"/>`;
    inner += `<text x="${PL - 6}" y="${PT + ph - v * ph + 3}" text-anchor="end" font-size="9" fill="#64748b">${v.toFixed(1)}</text>`;
  }
  stages.forEach((s, i) => {
    ([['orientationF1', 0], ['f1', 1]] as const).forEach(([key, j]) => {
      const a = (s as any)[key] as Agg;
      const x = PL + i * gw + (j as number) * bw + bw * 0.4;
      const hh = a.mean * ph;
      inner += `<rect x="${x}" y="${PT + ph - hh}" width="${bw * 0.7}" height="${hh}" fill="${colors[j as number]}"/>`;
      const cy = PT + ph - hh;
      inner += `<line x1="${x + bw * 0.35}" y1="${cy - a.ci * ph}" x2="${x + bw * 0.35}" y2="${cy + a.ci * ph}" stroke="#334155" stroke-width="1"/>`;
    });
    inner += `<text x="${PL + i * gw + gw / 2}" y="${PT + ph + 16}" text-anchor="middle" font-size="10" fill="#334155">${s.stage}</text>`;
    inner += `<text x="${PL + i * gw + gw / 2}" y="${PT + ph + 30}" text-anchor="middle" font-size="8" fill="#64748b">${s.label.replace(/^S\d — /, '')}</text>`;
  });
  inner += `<g font-size="11"><rect x="${PL}" y="${PT - 26}" width="12" height="10" fill="${colors[0]}"/><text x="${PL + 18}" y="${PT - 17}" fill="#334155">Orientation F1</text>
  <rect x="${PL + 140}" y="${PT - 26}" width="12" height="10" fill="${colors[1]}"/><text x="${PL + 158}" y="${PT - 17}" fill="#334155">Edge F1</text>
  <text x="${PL + 250}" y="${PT - 17}" fill="#64748b">whiskers = 95% CI, n=${res.replicates}</text></g>`;
  return wrap(W, H, `Tier 6 — Stage Comparison (seed ${res.seed}, ${res.ontologyVersion})`, inner);
}

export function buildTier6SweepSVG(res: Tier6Result): string {
  const W = 620, H = 320, PL = 60, PT = 45, PR = 20, PB = 45;
  const pw = W - PL - PR, ph = H - PT - PB;
  const xs = res.sweep.map(s => s.lambda);
  const minX = Math.min(...xs), maxX = Math.max(...xs) || 1;
  const sx = (x: number) => PL + ((x - minX) / Math.max(1e-9, maxX - minX)) * pw;
  const sy = (y: number) => PT + ph - y * ph;
  let inner = `<rect x="${PL}" y="${PT}" width="${pw}" height="${ph}" fill="none" stroke="#cbd5e1"/>`;
  for (let i = 0; i <= 5; i++) {
    const v = i / 5;
    inner += `<text x="${PL - 6}" y="${sy(v) + 3}" text-anchor="end" font-size="9" fill="#64748b">${v.toFixed(1)}</text>`;
    inner += `<line x1="${PL}" y1="${sy(v)}" x2="${PL + pw}" y2="${sy(v)}" stroke="#f1f5f9"/>`;
  }
  const band = res.sweep.map((s, i) => `${i === 0 ? 'M' : 'L'} ${sx(s.lambda)} ${sy(s.orientationF1 + s.ci)}`).join(' ') + ' ' +
    res.sweep.slice().reverse().map(s => `L ${sx(s.lambda)} ${sy(s.orientationF1 - s.ci)}`).join(' ') + ' Z';
  inner += `<path d="${band}" fill="#0d7a5f" opacity="0.15"/>`;
  inner += `<path d="${res.sweep.map((s, i) => `${i === 0 ? 'M' : 'L'} ${sx(s.lambda)} ${sy(s.orientationF1)}`).join(' ')}" stroke="#0d7a5f" stroke-width="2" fill="none"/>`;
  res.sweep.forEach(s => {
    inner += `<circle cx="${sx(s.lambda)}" cy="${sy(s.orientationF1)}" r="3" fill="#0d7a5f"/>`;
    inner += `<text x="${sx(s.lambda)}" y="${PT + ph + 16}" text-anchor="middle" font-size="9" fill="#334155">${s.lambda}</text>`;
  });
  inner += `<text x="${PL + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#475569">lambda (prior strength on edge existence)</text>`;
  inner += `<text x="16" y="${PT + ph / 2}" text-anchor="middle" font-size="11" fill="#475569" transform="rotate(-90 16 ${PT + ph / 2})">Orientation F1</text>`;
  return wrap(W, H, `Tier 6 — Lambda Ablation (verdict: ${res.verdict})`, inner);
}

export function buildTier6Figures(res: Tier6Result): Record<string, string> {
  return {
    'tier6_stage_comparison.svg': buildTier6StageSVG(res),
    'tier6_lambda_sweep.svg': buildTier6SweepSVG(res),
  };
}

/* ---------------- exports: CSV / HTML ---------------- */

export function buildTier6CSV(res: Tier6Result): string {
  const out: string[] = [];
  out.push('# Section: run_provenance');
  out.push('Key,Value');
  out.push(`seed,${res.seed}`);
  out.push(`replicates,${res.replicates}`);
  out.push(`lambda_grid,"${res.lambdaGrid.join(' ')}"`);
  out.push(`ontology_version,${res.ontologyVersion}`);
  out.push(`generated_at,${res.generatedAt}`);
  out.push(`verdict,${res.verdict}`);
  out.push('');
  out.push('# Section: stage_summary');
  out.push('Stage,Label,Lambda,OrientationF1,OrientationF1_CI95,EdgeF1,EdgeF1_CI95,SHD,SHD_CI95,Precision,Recall,ReversedEdges');
  res.stages.forEach(s => out.push(
    `${s.stage},"${s.label}",${s.lambda},${s.orientationF1.mean},${s.orientationF1.ci},${s.f1.mean},${s.f1.ci},${s.shd.mean},${s.shd.ci},${s.precision.mean},${s.recall.mean},${s.reversed.mean}`));
  out.push('');
  out.push('# Section: lambda_sweep');
  out.push('Lambda,OrientationF1,CI95,EdgeF1,SHD');
  res.sweep.forEach(s => out.push(`${s.lambda},${s.orientationF1},${s.ci},${s.f1},${s.shd}`));
  out.push('');
  out.push('# Section: per_replicate');
  out.push('Stage,Replicate,OrientationF1,EdgeF1,SHD,Precision,Recall,Reversed');
  res.stages.forEach(s => s.perReplicate.forEach((m, i) =>
    out.push(`${s.stage},${i},${m.orientationF1.toFixed(4)},${m.f1.toFixed(4)},${m.shd},${m.precision.toFixed(4)},${m.recall.toFixed(4)},${m.reversed}`)));
  out.push('');
  out.push('# Section: ontology_prior_table');
  out.push('Pair,Prior,Basis');
  res.priorTable.forEach(r => out.push(`${r.pair},${r.prior},"${r.note}"`));
  out.push('');
  out.push('# Section: ground_truth_edges');
  out.push('Edge');
  res.groundTruth.forEach(e => out.push(e));
  return out.join('\n');
}

export function buildTier6HTML(res: Tier6Result): string {
  const figs = buildTier6Figures(res);
  const row = (s: StageResult) =>
    `<tr><td><b>${s.stage}</b></td><td>${s.label}</td><td>${s.orientationF1.mean.toFixed(3)} ± ${s.orientationF1.ci.toFixed(3)}</td>
     <td>${s.f1.mean.toFixed(3)} ± ${s.f1.ci.toFixed(3)}</td><td>${s.shd.mean.toFixed(2)}</td><td>${s.reversed.mean.toFixed(2)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>IMSCHM Tier 6 — Ontology Coupling Protocol</title>
<style>body{font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;color:#0f172a;line-height:1.6}
h1,h2{color:#0d7a5f}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{border:1px solid #cbd5e1;padding:6px 8px;font-size:13px;text-align:left}
th{background:#ecfdf5}code,pre{background:#f1f5f9;padding:2px 5px;border-radius:4px}pre{padding:10px;overflow-x:auto}
.badge{display:inline-block;padding:2px 10px;border-radius:999px;background:#ecfdf5;color:#065f46;font-weight:600}</style></head><body>
<h1>Tier 6 — Ontology Coupling Protocol</h1>
<p class="badge">Verdict: ${res.verdict}</p>
<p>${res.verdictReason}</p>

<h2>1. Hypothesis</h2>
<p><b>H1.</b> Orienting data-discovered edges with declared ontology background knowledge
(<code>SEED_AXIOMS</code> + <code>SUBSYSTEM_ORDER</code>) increases orientation F1 against the
known simulator ground-truth DAG, relative to a purely data-driven orientation.</p>
<p><b>H0.</b> The paired difference in orientation F1 is indistinguishable from zero.</p>

<h2>2. Design</h2>
<table><tr><th>Stage</th><th>What the graph knows</th></tr>
<tr><td>S0</td><td>Data only — association strength plus the estimator's weak directional cue.</td></tr>
<tr><td>S1</td><td>Data decides edge <i>existence</i>; the ontology decides <i>direction</i> whenever the data's directional evidence is not decisive.</td></tr>
<tr><td>S2</td><td>S1 plus a soft prior of strength lambda on edge existence, swept over the grid.</td></tr></table>
<p><b>Guardrail.</b> Only seed axioms act as a prior. Operator-accepted axioms remain scoring-only,
so the ontology-agreement figure reported by the Semantic Layer never becomes self-scoring.
Under coupling, agreement is tautological by construction and is deliberately <i>not</i> used as a
success metric here — only ground-truth metrics are.</p>

<h2>3. Results</h2>
<table><tr><th>Stage</th><th>Label</th><th>Orientation F1</th><th>Edge F1</th><th>SHD</th><th>Reversed</th></tr>
${res.stages.map(row).join('\n')}</table>
<p>Deltas S1 − S0: orientation F1 <b>${res.delta.orientationF1 >= 0 ? '+' : ''}${res.delta.orientationF1}</b>,
SHD ${res.delta.shd >= 0 ? '+' : ''}${res.delta.shd}, reversed edges ${res.delta.reversed >= 0 ? '+' : ''}${res.delta.reversed}.</p>
${figs['tier6_stage_comparison.svg']}
${figs['tier6_lambda_sweep.svg']}

<h2>4. Declared prior</h2>
<table><tr><th>Pair</th><th>Prior</th><th>Basis</th></tr>
${res.priorTable.map(r => `<tr><td>${r.pair}</td><td>${r.prior}</td><td>${r.note}</td></tr>`).join('\n')}</table>

<h2>5. Threats to validity</h2>
<ul>
<li><b>Tautology.</b> Ontology agreement cannot score a graph the ontology helped build; only simulator ground truth is used.</li>
<li><b>Confirmation ratchet.</b> Accepted axioms are excluded from the discovery prior by construction.</li>
<li><b>Simulator realism.</b> Ground truth is the simulator's cascade, not field data; results transfer only as far as the simulator does.</li>
<li><b>Scale.</b> Five subsystem nodes; the effect size does not extrapolate to variable-level graphs without re-running.</li>
</ul>

<h2>6. Reproduce this run</h2>
<pre>seed            = ${res.seed}
replicates      = ${res.replicates}
lambda grid     = [${res.lambdaGrid.join(', ')}]
ontology hash   = ${res.ontologyVersion}
generated       = ${res.generatedAt}

Steps:
1. Open the Experiment panel -> "6. Ontology" tab.
2. Enter the seed, replicate count and lambda grid above.
3. Click "Run Protocol". Metrics must match this report exactly.
4. Export CSV/JSON for per-replicate records.</pre>
</body></html>`;
}
