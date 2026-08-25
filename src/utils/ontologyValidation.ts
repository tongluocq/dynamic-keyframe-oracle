/**
 * Ontology-guided validation of discovered causal edges.
 *
 * Closes the knowledge loop:
 *   discover (PC / Granger / TE / CVGG)
 *     → ground   (bind each variable to ontology terms)
 *     → classify (confirmed / novel / violating / ungrounded)
 *     → review   (operator accepts or rejects novel edges)
 *     → accrete  (accepted edges become new `causallyAffects` axioms)
 *
 * No reasoner is involved: classification is bounded traversal over a closed
 * relation set, so every verdict is explainable in one sentence.
 */

import {
  bindVariable, SEED_AXIOMS, SUBSYSTEM_ORDER, FEEDBACK_PAIRS,
  termLabel, type OntologyAxiom, type VariableBinding,
} from '@/ontology/imschmOntology';

export type EdgeVerdict = 'confirmed' | 'novel' | 'violating' | 'ungrounded';

export interface DiscoveredEdge {
  from: string;
  to: string;
  weight: number;
  confidence?: number;
  lag?: number;
  discoveredBy?: string;
}

export interface GroundedEdge extends DiscoveredEdge {
  verdict: EdgeVerdict;
  /** One-sentence, human-readable justification for the verdict. */
  rationale: string;
  causeBinding?: VariableBinding;
  effectBinding?: VariableBinding;
  crossSubsystem: boolean;
  /** Ontology path used to confirm the edge, if any. */
  supportPath?: string[];
}

export interface OntologyScorecard {
  total: number;
  grounded: number;
  confirmed: number;
  novel: number;
  violating: number;
  ungrounded: number;
  /** Fraction of edges with both endpoints bound to ontology terms. */
  groundingCoverage: number;
  /** confirmed / (confirmed + violating) — 1 when nothing contradicts the prior. */
  ontologyAgreement: number;
  /** novel / grounded — how much candidate new knowledge this run produced. */
  noveltyRate: number;
}

// ---------- prior index ----------

interface Prior {
  forward: Set<string>;
  /** Quantity → quantities it directly affects, for 2-hop support paths. */
  adjacency: Map<string, Set<string>>;
}

const key = (a: string, b: string) => `${a}=>${b}`;

function buildPrior(extra: OntologyAxiom[]): Prior {
  const forward = new Set<string>();
  const adjacency = new Map<string, Set<string>>();
  [...SEED_AXIOMS, ...extra]
    .filter(a => a.relation === 'causallyAffects')
    .forEach(a => {
      forward.add(key(a.subject, a.object));
      if (!adjacency.has(a.subject)) adjacency.set(a.subject, new Set());
      adjacency.get(a.subject)!.add(a.object);
    });
  return { forward, adjacency };
}

const subsystemRank = (s?: string) => (s ? SUBSYSTEM_ORDER.indexOf(s) : -1);

const isFeedbackPair = (from: string, to: string) =>
  FEEDBACK_PAIRS.some(([a, b]) => a === from && b === to);

// ---------- classification ----------

export function classifyEdge(edge: DiscoveredEdge, prior: Prior): GroundedEdge {
  const causeBinding = bindVariable(edge.from);
  const effectBinding = bindVariable(edge.to);

  if (!causeBinding || !effectBinding) {
    const missing = [!causeBinding && edge.from, !effectBinding && edge.to]
      .filter(Boolean).join(' and ');
    return {
      ...edge, verdict: 'ungrounded', crossSubsystem: false,
      causeBinding, effectBinding,
      rationale: `No ontology binding for ${missing}; the edge cannot be checked semantically.`,
    };
  }

  const q1 = causeBinding.quantityTerm;
  const q2 = effectBinding.quantityTerm;
  const s1 = causeBinding.subsystemTerm;
  const s2 = effectBinding.subsystemTerm;
  const crossSubsystem = s1 !== s2;

  // Self-loop on the same quantity and component: measurement autocorrelation.
  if (q1 === q2 && causeBinding.componentTerm === effectBinding.componentTerm) {
    return {
      ...edge, verdict: 'confirmed', crossSubsystem, causeBinding, effectBinding,
      supportPath: [q1],
      rationale: `Both endpoints measure ${termLabel(q1)} on ${termLabel(causeBinding.componentTerm)}; treated as the same physical quantity.`,
    };
  }

  // 1-hop support in the prior.
  if (prior.forward.has(key(q1, q2))) {
    return {
      ...edge, verdict: 'confirmed', crossSubsystem, causeBinding, effectBinding,
      supportPath: [q1, q2],
      rationale: `Ontology declares ${termLabel(q1)} causallyAffects ${termLabel(q2)}.`,
    };
  }

  // 2-hop support (mediated by a third quantity).
  for (const mid of prior.adjacency.get(q1) ?? []) {
    if (prior.adjacency.get(mid)?.has(q2)) {
      return {
        ...edge, verdict: 'confirmed', crossSubsystem, causeBinding, effectBinding,
        supportPath: [q1, mid, q2],
        rationale: `Supported by a two-step ontology path ${termLabel(q1)} → ${termLabel(mid)} → ${termLabel(q2)}.`,
      };
    }
  }

  // Direction contradicts an explicit prior.
  if (prior.forward.has(key(q2, q1))) {
    return {
      ...edge, verdict: 'violating', crossSubsystem, causeBinding, effectBinding,
      rationale: `Direction is reversed: the ontology states ${termLabel(q2)} causallyAffects ${termLabel(q1)}, not the other way round.`,
    };
  }

  // Direction contradicts the subsystem energy-flow order.
  const r1 = subsystemRank(s1), r2 = subsystemRank(s2);
  if (crossSubsystem && r1 >= 0 && r2 >= 0 && r2 < r1 && !isFeedbackPair(s1, s2)) {
    return {
      ...edge, verdict: 'violating', crossSubsystem, causeBinding, effectBinding,
      rationale: `Runs backwards along the energy-flow order (${termLabel(s1)} → ${termLabel(s2)}) and is not a recognised feedback path.`,
    };
  }

  return {
    ...edge, verdict: 'novel', crossSubsystem, causeBinding, effectBinding,
    rationale: `Both endpoints are grounded and the direction is physically admissible, but ${termLabel(q1)} → ${termLabel(q2)} is not in the prior — candidate new knowledge.`,
  };
}

export function validateEdges(
  edges: DiscoveredEdge[],
  acceptedAxioms: OntologyAxiom[] = [],
): { results: GroundedEdge[]; scorecard: OntologyScorecard } {
  const prior = buildPrior(acceptedAxioms);
  const results = edges.map(e => classifyEdge(e, prior));

  const count = (v: EdgeVerdict) => results.filter(r => r.verdict === v).length;
  const confirmed = count('confirmed');
  const novel = count('novel');
  const violating = count('violating');
  const ungrounded = count('ungrounded');
  const total = results.length;
  const grounded = total - ungrounded;

  return {
    results,
    scorecard: {
      total, grounded, confirmed, novel, violating, ungrounded,
      groundingCoverage: total ? grounded / total : 0,
      ontologyAgreement: confirmed + violating ? confirmed / (confirmed + violating) : 1,
      noveltyRate: grounded ? novel / grounded : 0,
    },
  };
}

/** Turn an accepted review decision into a permanent ontology axiom. */
export function edgeToAxiom(edge: GroundedEdge, note?: string): OntologyAxiom | null {
  if (!edge.causeBinding || !edge.effectBinding) return null;
  return {
    subject: edge.causeBinding.quantityTerm,
    relation: 'causallyAffects',
    object: edge.effectBinding.quantityTerm,
    origin: 'accepted',
    note: note ?? `Promoted from a discovered edge ${edge.from} → ${edge.to}` +
      (edge.discoveredBy ? ` (${edge.discoveredBy})` : ''),
  };
}

export const VERDICT_LABEL: Record<EdgeVerdict, string> = {
  confirmed: 'Confirmed',
  novel: 'Novel',
  violating: 'Violating',
  ungrounded: 'Ungrounded',
};
