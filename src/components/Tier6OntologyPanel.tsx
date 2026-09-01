/**
 * Tier6OntologyPanel — Ontology Coupling Protocol (Tier 6)
 *
 * Runs the S0 / S1 / S2 stage comparison from `experimentTier6.ts` and exports
 * the protocol as HTML / CSV / JSON / SVG. Experiment-scoped only: nothing here
 * feeds the live discovery, CVGG, do-calculus or prescriptive pipelines.
 */

import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, Legend, CartesianGrid,
  ResponsiveContainer, ErrorBar, Area, ComposedChart,
} from 'recharts';
import { Play, FileText, TableIcon, FileJson, ImageDown, Network } from 'lucide-react';
import {
  runTier6, buildTier6CSV, buildTier6HTML, buildTier6Figures,
  DEFAULT_LAMBDA_GRID, type Tier6Result,
} from '@/utils/experimentTier6';

const downloadBlob = (filename: string, content: string, mime: string) => {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
};

const Tier6Panel: React.FC = () => {
  const [seed, setSeed] = useState(42);
  const [replicates, setReplicates] = useState(20);
  const [gridText, setGridText] = useState(DEFAULT_LAMBDA_GRID.join(', '));
  const [res, setRes] = useState<Tier6Result | null>(null);
  const [running, setRunning] = useState(false);

  const grid = useMemo(
    () => gridText.split(',').map(s => parseFloat(s.trim())).filter(v => isFinite(v)),
    [gridText],
  );

  const run = async () => {
    setRunning(true);
    await new Promise(r => setTimeout(r, 60));
    setRes(runTier6(seed, Math.max(3, replicates), grid.length ? grid : DEFAULT_LAMBDA_GRID));
    setRunning(false);
  };

  const stageChart = res?.stages.map(s => ({
    stage: s.stage,
    orientationF1: s.orientationF1.mean,
    orientationErr: s.orientationF1.ci,
    edgeF1: s.f1.mean,
    shd: s.shd.mean,
  })) ?? [];

  const verdictTone = res?.verdict === 'improved'
    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
    : res?.verdict === 'degraded'
      ? 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-200'
      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200';

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Network className="h-4 w-4 text-primary" />
                Tier 6 — Ontology Coupling Protocol
              </CardTitle>
              <CardDescription>
                Falsifiable question: does declared background knowledge improve causal-graph
                <em> orientation</em> against known simulator ground truth — and by how much?
                Stages: S0 data-only → S1 ontology-oriented → S2 ontology-weighted (lambda ablation).
              </CardDescription>
            </div>
            <div className="flex items-end gap-2 flex-wrap">
              <label className="text-xs text-muted-foreground flex flex-col gap-1">
                Seed
                <input type="number" value={seed}
                  onChange={e => setSeed(parseInt(e.target.value || '1', 10))}
                  className="w-20 px-2 py-1 border rounded text-xs bg-background" />
              </label>
              <label className="text-xs text-muted-foreground flex flex-col gap-1">
                Replicates
                <input type="number" value={replicates}
                  onChange={e => setReplicates(parseInt(e.target.value || '3', 10))}
                  className="w-20 px-2 py-1 border rounded text-xs bg-background" />
              </label>
              <label className="text-xs text-muted-foreground flex flex-col gap-1">
                Lambda grid
                <input value={gridText} onChange={e => setGridText(e.target.value)}
                  className="w-36 px-2 py-1 border rounded text-xs bg-background" />
              </label>
              <Button onClick={run} disabled={running} size="sm">
                <Play className="h-3 w-3 mr-1" />{running ? 'Running…' : 'Run Protocol'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid md:grid-cols-3 gap-2">
            <div className="p-2 rounded border bg-muted/30">
              <div className="font-semibold text-primary mb-1">S0 — data only</div>
              Association strength plus the estimator's weak directional cue. This is the live pipeline.
            </div>
            <div className="p-2 rounded border bg-muted/30">
              <div className="font-semibold text-primary mb-1">S1 — ontology-oriented</div>
              Data decides edge <em>existence</em>; the ontology decides <em>direction</em> when the data's
              directional evidence is not decisive (Meek-style background knowledge).
            </div>
            <div className="p-2 rounded border bg-muted/30">
              <div className="font-semibold text-primary mb-1">S2 — ontology-weighted</div>
              S1 plus a soft prior of strength lambda on edge existence, swept as a mandatory ablation.
            </div>
          </div>
          <p className="text-muted-foreground">
            <strong>Guardrail.</strong> Only seed axioms act as a prior; operator-accepted axioms stay
            scoring-only. Ontology <em>agreement</em> is tautological under coupling and is deliberately not
            used as a success metric — only ground-truth metrics (orientation F1, edge F1, SHD) are.
          </p>
        </CardContent>
      </Card>

      {!res && (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">
          Set the seed, replicate count and lambda grid, then run the protocol.
        </CardContent></Card>
      )}

      {res && (
        <>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <CardTitle className="text-base">Result</CardTitle>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge className={verdictTone}>Verdict: {res.verdict}</Badge>
                  <Button size="sm" variant="outline" onClick={() => downloadBlob(
                    `imschm_tier6_protocol_seed${res.seed}.html`, buildTier6HTML(res), 'text/html')}>
                    <FileText className="h-3 w-3 mr-1" /> HTML
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadBlob(
                    `imschm_tier6_seed${res.seed}.csv`, buildTier6CSV(res), 'text/csv')}>
                    <TableIcon className="h-3 w-3 mr-1" /> CSV
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadBlob(
                    `imschm_tier6_seed${res.seed}.json`, JSON.stringify(res, null, 2), 'application/json')}>
                    <FileJson className="h-3 w-3 mr-1" /> JSON
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => {
                    Object.entries(buildTier6Figures(res)).forEach(([n, svg], i) =>
                      setTimeout(() => downloadBlob(`imschm_seed${res.seed}_${n}`, svg, 'image/svg+xml'), i * 200));
                  }}>
                    <ImageDown className="h-3 w-3 mr-1" /> SVG
                  </Button>
                </div>
              </div>
              <CardDescription className="text-xs">{res.verdictReason}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid md:grid-cols-4 gap-2 text-xs">
                <div className="p-2 border rounded flex justify-between">
                  <span>Δ Orientation F1 (S1−S0)</span>
                  <span className="font-semibold">{res.delta.orientationF1 >= 0 ? '+' : ''}{res.delta.orientationF1}</span>
                </div>
                <div className="p-2 border rounded flex justify-between">
                  <span>Δ SHD</span><span className="font-semibold">{res.delta.shd >= 0 ? '+' : ''}{res.delta.shd}</span>
                </div>
                <div className="p-2 border rounded flex justify-between">
                  <span>Δ Reversed edges</span><span className="font-semibold">{res.delta.reversed >= 0 ? '+' : ''}{res.delta.reversed}</span>
                </div>
                <div className="p-2 border rounded flex justify-between">
                  <span>Ontology version</span><span className="font-mono">{res.ontologyVersion}</span>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold mb-1">Stage comparison (whiskers = 95% CI, n={res.replicates})</div>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={stageChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="orientationF1" name="Orientation F1" fill="#0d7a5f">
                      <ErrorBar dataKey="orientationErr" width={4} strokeWidth={1} stroke="#334155" />
                    </Bar>
                    <Bar dataKey="edgeF1" name="Edge F1" fill="#0ea5e9" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div>
                <div className="text-xs font-semibold mb-1">Lambda ablation (prior strength on edge existence)</div>
                <ResponsiveContainer width="100%" height={240}>
                  <ComposedChart data={res.sweep}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="lambda" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="orientationF1" name="Orientation F1" stroke="#0d7a5f" strokeWidth={2} />
                    <Line type="monotone" dataKey="f1" name="Edge F1" stroke="#0ea5e9" strokeWidth={1.5} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead><tr className="bg-muted/50">
                    <th className="border p-1 text-left">Stage</th>
                    <th className="border p-1 text-left">Label</th>
                    <th className="border p-1">Orientation F1</th>
                    <th className="border p-1">Edge F1</th>
                    <th className="border p-1">SHD</th>
                    <th className="border p-1">Reversed</th>
                  </tr></thead>
                  <tbody>
                    {res.stages.map(s => (
                      <tr key={s.label}>
                        <td className="border p-1 font-semibold">{s.stage}</td>
                        <td className="border p-1">{s.label}</td>
                        <td className="border p-1 text-center">{s.orientationF1.mean.toFixed(3)} ± {s.orientationF1.ci.toFixed(3)}</td>
                        <td className="border p-1 text-center">{s.f1.mean.toFixed(3)} ± {s.f1.ci.toFixed(3)}</td>
                        <td className="border p-1 text-center">{s.shd.mean.toFixed(2)}</td>
                        <td className="border p-1 text-center">{s.reversed.mean.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Reproduce this run</CardTitle>
              <CardDescription className="text-xs">
                Every export carries the same stamp; re-entering these values must reproduce the numbers exactly.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="p-3 rounded bg-slate-900 text-slate-100 text-[11px] overflow-x-auto">{
`seed          = ${res.seed}
replicates    = ${res.replicates}
lambda grid   = [${res.lambdaGrid.join(', ')}]
ontology hash = ${res.ontologyVersion}
generated     = ${res.generatedAt}
ground truth  = ${res.groundTruth.join(' | ')}`}</pre>
              <div className="mt-3 overflow-x-auto">
                <div className="text-xs font-semibold mb-1">Declared prior (seed axioms + energy-flow order)</div>
                <table className="w-full text-xs border-collapse">
                  <thead><tr className="bg-muted/50">
                    <th className="border p-1 text-left">Pair</th>
                    <th className="border p-1">Prior</th>
                    <th className="border p-1 text-left">Basis</th>
                  </tr></thead>
                  <tbody>
                    {res.priorTable.map(r => (
                      <tr key={r.pair}>
                        <td className="border p-1 font-mono">{r.pair}</td>
                        <td className="border p-1 text-center">{r.prior}</td>
                        <td className="border p-1">{r.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default Tier6Panel;
