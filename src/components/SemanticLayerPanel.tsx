/**
 * Semantic Layer — ontology grounding, validation scorecard and review queue.
 *
 * Third column of the Knowledge Graph tab. It takes the causal edges currently
 * drawn on the right-hand graph, grounds each endpoint in the IMSCHM
 * micro-ontology, classifies the edge against the domain prior, and offers the
 * operator a review queue so accepted discoveries become permanent axioms.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  BookOpen, Check, X, Clock, Download, ShieldCheck, ShieldAlert, Sparkles, HelpCircle,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import {
  ONTOLOGY_TERMS, bindVariable, termLabel, toJsonLd,
  type OntologyAxiom, type OntologyClass,
} from '@/ontology/imschmOntology';
import {
  validateEdges, edgeToAxiom, VERDICT_LABEL,
  type DiscoveredEdge, type EdgeVerdict, type GroundedEdge,
} from '@/utils/ontologyValidation';

const LOCAL_KEY = 'imschm_ontology_proposals_v1';

type Decision = 'accepted' | 'rejected' | 'deferred';

interface StoredDecision {
  cause_variable: string;
  effect_variable: string;
  cause_term?: string;
  effect_term?: string;
  verdict: string;
  status: Decision;
  evidence: Record<string, unknown>;
}

const VERDICT_STYLE: Record<EdgeVerdict, { color: string; Icon: React.ElementType }> = {
  confirmed:  { color: 'hsl(var(--chart-2))',    Icon: ShieldCheck },
  novel:      { color: 'hsl(var(--chart-4))',    Icon: Sparkles },
  violating:  { color: 'hsl(var(--destructive))', Icon: ShieldAlert },
  ungrounded: { color: 'hsl(var(--muted-foreground))', Icon: HelpCircle },
};

const CLASS_ORDER: OntologyClass[] = [
  'Asset', 'Subsystem', 'Component', 'Process', 'Sensor',
  'Quantity', 'FailureMode', 'Symptom', 'Action',
];

interface Props {
  edges: Array<{ from: string; to: string; w: number; src: string }>;
  selected: string | null;
  onSelect: (id: string) => void;
}

const SemanticLayerPanel: React.FC<Props> = ({ edges, selected, onSelect }) => {
  const { toast } = useToast();
  const [decisions, setDecisions] = useState<Record<string, StoredDecision>>({});
  const [remote, setRemote] = useState(false);

  const rowKey = (a: string, b: string) => `${a}=>${b}`;

  // ---- load persisted decisions (cloud when signed in, else local) ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = localStorage.getItem(LOCAL_KEY);
      const localMap: Record<string, StoredDecision> = local ? JSON.parse(local) : {};
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        if (!cancelled) { setDecisions(localMap); setRemote(false); }
        return;
      }
      const { data, error } = await supabase.from('ontology_proposals').select('*');
      if (cancelled) return;
      if (error) { setDecisions(localMap); setRemote(false); return; }
      const map: Record<string, StoredDecision> = { ...localMap };
      (data ?? []).forEach(r => {
        map[rowKey(r.cause_variable, r.effect_variable)] = {
          cause_variable: r.cause_variable, effect_variable: r.effect_variable,
          cause_term: r.cause_term ?? undefined, effect_term: r.effect_term ?? undefined,
          verdict: r.verdict, status: (r.status as Decision) ?? 'deferred',
          evidence: (r.evidence as Record<string, unknown>) ?? {},
        };
      });
      setDecisions(map);
      setRemote(true);
    })();
    return () => { cancelled = true; };
  }, []);

  const acceptedAxioms: OntologyAxiom[] = useMemo(() =>
    Object.values(decisions)
      .filter(d => d.status === 'accepted' && d.cause_term && d.effect_term)
      .map(d => ({
        subject: d.cause_term!, relation: 'causallyAffects' as const,
        object: d.effect_term!, origin: 'accepted' as const,
        note: `Promoted from ${d.cause_variable} → ${d.effect_variable}`,
      })),
    [decisions]);

  const discovered: DiscoveredEdge[] = useMemo(
    () => edges.map(e => ({ from: e.from, to: e.to, weight: e.w, discoveredBy: e.src })),
    [edges]);

  const { results, scorecard } = useMemo(
    () => validateEdges(discovered, acceptedAxioms),
    [discovered, acceptedAxioms]);

  const queue = useMemo(
    () => results
      .filter(r => r.verdict === 'novel' || r.verdict === 'violating')
      .sort((a, b) => b.weight - a.weight),
    [results]);

  // ---- review actions ----
  const decide = useCallback(async (edge: GroundedEdge, status: Decision) => {
    const axiom = edgeToAxiom(edge);
    const record: StoredDecision = {
      cause_variable: edge.from, effect_variable: edge.to,
      cause_term: axiom?.subject, effect_term: axiom?.object,
      verdict: edge.verdict, status,
      evidence: {
        discoveredBy: edge.discoveredBy, weight: edge.weight,
        confidence: edge.confidence, lag: edge.lag, rationale: edge.rationale,
      },
    };
    const next = { ...decisions, [rowKey(edge.from, edge.to)]: record };
    setDecisions(next);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      toast({
        title: `Edge ${status} (this browser only)`,
        description: 'Sign in to store the decision in the shared knowledge base.',
      });
      return;
    }
    const { error } = await supabase.from('ontology_proposals').upsert({
      cause_variable: edge.from, effect_variable: edge.to,
      cause_term: axiom?.subject ?? null, effect_term: axiom?.object ?? null,
      relation: 'causallyAffects', verdict: edge.verdict, status,
      evidence: record.evidence as never,
      reviewed_by: session.user.id, reviewed_at: new Date().toISOString(),
    }, { onConflict: 'cause_variable,effect_variable' });
    if (error) {
      toast({ title: 'Could not save decision', description: error.message, variant: 'destructive' });
    } else {
      setRemote(true);
      toast({ title: `Edge ${status}`, description: `${edge.from} → ${edge.to}` });
    }
  }, [decisions, toast]);

  const exportJsonLd = useCallback(() => {
    const payload = {
      ...toJsonLd(acceptedAxioms),
      'imschm:validation': scorecard,
      'imschm:edgeVerdicts': results.map(r => ({
        cause: r.from, effect: r.to, verdict: r.verdict, weight: r.weight,
        rationale: r.rationale, supportPath: r.supportPath ?? null,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/ld+json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `imschm_ontology_${new Date().toISOString().split('T')[0]}.jsonld`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, [acceptedAxioms, results, scorecard]);

  // ---- grounded terms for the selected variable / global ----
  const selectedBinding = selected ? bindVariable(selected) : undefined;

  const termsByClass = useMemo(() => {
    const map = new Map<OntologyClass, typeof ONTOLOGY_TERMS>();
    CLASS_ORDER.forEach(c => map.set(c, ONTOLOGY_TERMS.filter(t => t.ontClass === c)));
    return map;
  }, []);

  const pct = (v: number) => `${(v * 100).toFixed(0)}%`;

  return (
    <div className="space-y-4">
      {/* Scorecard */}
      <div className="border rounded-lg p-3 bg-muted/10">
        <div className="flex items-center justify-between mb-2">
          <div className="text-xs font-medium flex items-center gap-1">
            <BookOpen className="h-3 w-3" /> Ontology validation scorecard
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={remote ? 'default' : 'secondary'} className="text-[10px]">
              {remote ? 'Cloud knowledge base' : 'Local decisions only'}
            </Badge>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={exportJsonLd}>
              <Download className="h-3 w-3 mr-1" /> JSON-LD
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs">
          {[
            { label: 'Grounding coverage', value: scorecard.groundingCoverage,
              hint: `${scorecard.grounded}/${scorecard.total} edges bound to ontology terms` },
            { label: 'Ontology agreement', value: scorecard.ontologyAgreement,
              hint: `${scorecard.confirmed} confirmed vs ${scorecard.violating} violating` },
            { label: 'Novelty rate', value: scorecard.noveltyRate,
              hint: `${scorecard.novel} candidate new relations` },
          ].map(m => (
            <div key={m.label}>
              <div className="flex justify-between">
                <span className="text-muted-foreground">{m.label}</span>
                <span className="font-mono">{pct(m.value)}</span>
              </div>
              <Progress value={m.value * 100} className="h-1.5 mt-1" />
              <div className="text-[10px] text-muted-foreground mt-1">{m.hint}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 mt-3">
          {(['confirmed', 'novel', 'violating', 'ungrounded'] as EdgeVerdict[]).map(v => {
            const { color, Icon } = VERDICT_STYLE[v];
            const n = results.filter(r => r.verdict === v).length;
            return (
              <Badge key={v} variant="outline" className="text-[10px] gap-1">
                <Icon className="h-3 w-3" style={{ color }} />
                {VERDICT_LABEL[v]}: {n}
              </Badge>
            );
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Grounded vocabulary */}
        <div>
          <div className="text-xs font-medium mb-1">Controlled vocabulary ({ONTOLOGY_TERMS.length} terms)</div>
          <ScrollArea className="border rounded-lg bg-muted/10 p-2" style={{ height: 320 }}>
            {selectedBinding && (
              <div className="mb-3 p-2 rounded border bg-background text-[11px]">
                <div className="font-medium mb-1">{selected}</div>
                <div className="grid grid-cols-2 gap-1 text-muted-foreground">
                  <span>Sensor</span><span className="text-foreground">{termLabel(selectedBinding.sensorTerm)}</span>
                  <span>Quantity</span><span className="text-foreground">{termLabel(selectedBinding.quantityTerm)}</span>
                  <span>Component</span><span className="text-foreground">{termLabel(selectedBinding.componentTerm)}</span>
                  <span>Subsystem</span><span className="text-foreground">{termLabel(selectedBinding.subsystemTerm)}</span>
                </div>
              </div>
            )}
            {CLASS_ORDER.map(cls => {
              const terms = termsByClass.get(cls) ?? [];
              if (!terms.length) return null;
              return (
                <div key={cls} className="mb-2">
                  <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-1">{cls}</div>
                  <div className="flex flex-wrap gap-1">
                    {terms.map(t => {
                      const active = selectedBinding && (
                        selectedBinding.sensorTerm === t.id || selectedBinding.quantityTerm === t.id ||
                        selectedBinding.componentTerm === t.id || selectedBinding.subsystemTerm === t.id);
                      return (
                        <Badge
                          key={t.id}
                          variant={active ? 'default' : 'outline'}
                          className="text-[10px] cursor-default"
                          title={`${t.definition}${t.externalRefs?.length ? `\nRefs: ${t.externalRefs.join(', ')}` : ''}`}
                        >
                          {t.label}{t.unit ? ` (${t.unit})` : ''}
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </ScrollArea>
        </div>

        {/* Review queue */}
        <div>
          <div className="text-xs font-medium mb-1">
            Review queue — {queue.length} edge{queue.length === 1 ? '' : 's'} awaiting a decision
          </div>
          <ScrollArea className="border rounded-lg bg-muted/10 p-2" style={{ height: 320 }}>
            {queue.length === 0 && (
              <div className="text-xs text-muted-foreground p-2">
                Every discovered edge is already explained by the ontology prior. Run the pipeline
                with a fault injected to surface candidate new relations.
              </div>
            )}
            {queue.map(e => {
              const k = rowKey(e.from, e.to);
              const d = decisions[k];
              const { color, Icon } = VERDICT_STYLE[e.verdict];
              return (
                <div key={k} className="mb-2 p-2 rounded border bg-background text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      className="font-mono text-left hover:underline"
                      onClick={() => onSelect(e.from)}
                    >
                      {e.from} → {e.to}
                    </button>
                    <Badge variant="outline" className="text-[10px] gap-1 shrink-0">
                      <Icon className="h-3 w-3" style={{ color }} />
                      {VERDICT_LABEL[e.verdict]}
                    </Badge>
                  </div>
                  <div className="text-muted-foreground mt-1">{e.rationale}</div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    <Badge variant="secondary" className="text-[10px]">w={e.weight.toFixed(3)}</Badge>
                    {e.discoveredBy && <Badge variant="secondary" className="text-[10px]">{e.discoveredBy}</Badge>}
                    {e.crossSubsystem && <Badge variant="secondary" className="text-[10px]">cross-subsystem</Badge>}
                  </div>
                  <Separator className="my-2" />
                  {d ? (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Decision: <b className="text-foreground">{d.status}</b></span>
                      <Button size="sm" variant="ghost" className="h-6 text-[10px]"
                        onClick={() => decide(e, 'deferred')}>Reset</Button>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" className="h-6 text-[10px]"
                        onClick={() => decide(e, 'accepted')}>
                        <Check className="h-3 w-3 mr-1" /> Accept
                      </Button>
                      <Button size="sm" variant="outline" className="h-6 text-[10px]"
                        onClick={() => decide(e, 'rejected')}>
                        <X className="h-3 w-3 mr-1" /> Reject
                      </Button>
                      <Button size="sm" variant="ghost" className="h-6 text-[10px]"
                        onClick={() => decide(e, 'deferred')}>
                        <Clock className="h-3 w-3 mr-1" /> Defer
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </ScrollArea>
        </div>
      </div>

      <div className="text-[10px] text-muted-foreground leading-relaxed">
        Loop: discover → ground → classify → review → accrete. Accepted edges become
        <code className="mx-1">causallyAffects</code> axioms and strengthen the prior used on the next run.
        External codes (ISO-14224 / ISO-13374 / QUDT style) are informative annotations only.
      </div>
    </div>
  );
};

export default SemanticLayerPanel;
