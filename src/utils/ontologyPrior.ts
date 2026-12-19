/**
 * ontologyPrior.ts — single source of truth for the *declared* background
 * knowledge used by the Tier-6 ontology-coupling protocol.
 *
 * Scope discipline (see ONTOLOGY_COUPLING_ANALYSIS.md):
 *   - Only `SEED_AXIOMS` may act as a discovery prior. Operator-accepted axioms
 *     stay scoring-only, so the ontology-agreement metric never becomes
 *     self-scoring.
 *   - This module is pure. It contains no simulator, CVGG, or discovery state.
 *
 * It also removes the duplicated energy-flow assumption that previously lived
 * both here (`SUBSYSTEM_ORDER`) and as a hardcoded `domainLags` table inside
 * `causalInference.ts`.
 */

import {
  SEED_AXIOMS,
  SUBSYSTEM_ORDER,
  FEEDBACK_PAIRS,
  VARIABLE_BINDINGS,
} from '@/ontology/imschmOntology';

/* ------------------------------------------------------------------ */
/* Subsystem-level prior                                               */
/* ------------------------------------------------------------------ */

/** Short domain names as used by the simulator and the experiment panel. */
export const SUBSYSTEM_SHORT = ['Electrical', 'Hydraulic', 'Mechanical', 'Thermal', 'Cutting'] as const;
export type SubsystemShort = (typeof SUBSYSTEM_SHORT)[number];

const shortToTerm = (s: string): string => `sub:${s.charAt(0).toUpperCase()}${s.slice(1).toLowerCase()}`;

/** Position of a subsystem along the declared energy-flow chain, or -1. */
export function subsystemRank(name: string): number {
  return SUBSYSTEM_ORDER.indexOf(shortToTerm(name));
}

const feedbackSet = new Set(FEEDBACK_PAIRS.map(([a, b]) => `${a}->${b}`));

/** True when a backwards (against energy flow) edge is physically legitimate. */
export function isDeclaredFeedback(a: string, b: string): boolean {
  return feedbackSet.has(`${shortToTerm(a)}->${shortToTerm(b)}`);
}

/**
 * Orientation prior for an unordered subsystem pair.
 *
 * Returns a score in [-1, 1] for the direction `a -> b`:
 *   > 0  ontology supports `a -> b`
 *   < 0  ontology supports `b -> a`
 *   = 0  ontology is silent (pair unranked, or both directions declared)
 */
export function orientationPrior(a: string, b: string): number {
  const ra = subsystemRank(a);
  const rb = subsystemRank(b);
  if (ra < 0 || rb < 0 || ra === rb) return 0;

  const forward = ra < rb;                 // a -> b runs with the energy flow
  const fbAB = isDeclaredFeedback(a, b);   // a -> b declared as legitimate feedback
  const fbBA = isDeclaredFeedback(b, a);

  if (forward) {
    // Backwards direction (b -> a) is only credible if declared as feedback.
    return fbBA ? 0 : 0.85;
  }
  // a -> b runs against the flow
  if (fbAB) return 0;
  return -0.85;
}

/** Axiom-level (quantity) support, used to strengthen the subsystem prior. */
const quantityAxioms = new Set(
  SEED_AXIOMS.filter(x => x.relation === 'causallyAffects').map(x => `${x.subject}->${x.object}`),
);

const subsystemsOfQuantity = new Map<string, Set<string>>();
for (const b of VARIABLE_BINDINGS) {
  if (!subsystemsOfQuantity.has(b.quantityTerm)) subsystemsOfQuantity.set(b.quantityTerm, new Set());
  subsystemsOfQuantity.get(b.quantityTerm)!.add(b.subsystemTerm);
}

/** Number of seed axioms crossing from subsystem `a` to subsystem `b`. */
export function axiomSupportCount(a: string, b: string): number {
  const ta = shortToTerm(a), tb = shortToTerm(b);
  let n = 0;
  for (const key of quantityAxioms) {
    const [s, o] = key.split('->');
    if (subsystemsOfQuantity.get(s)?.has(ta) && subsystemsOfQuantity.get(o)?.has(tb)) n++;
  }
  return n;
}

/**
 * Combined prior in [-1, 1] used by the Tier-6 stages: energy-flow order,
 * corrected by declared feedback pairs and reinforced by quantity axioms.
 */
export function combinedPrior(a: string, b: string): number {
  const base = orientationPrior(a, b);
  const supAB = axiomSupportCount(a, b);
  const supBA = axiomSupportCount(b, a);
  const axiomTerm = Math.tanh((supAB - supBA) / 2);
  const combined = 0.6 * base + 0.4 * axiomTerm;
  return Math.max(-1, Math.min(1, combined));
}

/* ------------------------------------------------------------------ */
/* Lag prior (replaces the hardcoded domainLags table)                 */
/* ------------------------------------------------------------------ */

/** Declared propagation lag (seconds) between adjacent subsystems. */
const ADJACENT_LAG_S: Record<string, number> = {
  'sub:Electrical->sub:Hydraulic': 0.5,
  'sub:Hydraulic->sub:Mechanical': 1.0,
  'sub:Mechanical->sub:Thermal': 2.0,
  'sub:Thermal->sub:Electrical': 1.5,
};
const DEFAULT_LAG_S = 0.1;

/**
 * Lag prior for a cause/effect domain pair, derived from the ontology's
 * energy-flow order. `causalInference.ts` calls this instead of keeping its
 * own copy of the same assumption.
 */
export function subsystemLagSeconds(causeDomain: string, effectDomain: string): number {
  return ADJACENT_LAG_S[`${shortToTerm(causeDomain)}->${shortToTerm(effectDomain)}`] ?? DEFAULT_LAG_S;
}

/* ------------------------------------------------------------------ */
/* Provenance                                                          */
/* ------------------------------------------------------------------ */

/** Stable 32-bit hash of the prior's declared content — stamped into reports. */
export function ontologyVersionHash(): string {
  const payload = JSON.stringify({
    priorRuleVersion: '2',
    order: SUBSYSTEM_ORDER,
    feedback: FEEDBACK_PAIRS,
    axioms: SEED_AXIOMS.map(a => `${a.subject}|${a.relation}|${a.object}`).sort(),
    bindings: VARIABLE_BINDINGS.map(b => `${b.variable}|${b.quantityTerm}|${b.subsystemTerm}`).sort(),
  });
  let h = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `onto-${h.toString(16).padStart(8, '0')}`;
}

/** Human-readable dump of the prior, for the protocol report. */
export function priorEdgeTable(): Array<{ pair: string; prior: number; note: string }> {
  const rows: Array<{ pair: string; prior: number; note: string }> = [];
  for (let i = 0; i < SUBSYSTEM_SHORT.length; i++) {
    for (let j = 0; j < SUBSYSTEM_SHORT.length; j++) {
      if (i === j) continue;
      const a = SUBSYSTEM_SHORT[i], b = SUBSYSTEM_SHORT[j];
      const p = combinedPrior(a, b);
      if (p <= 0) continue;
      rows.push({
        pair: `${a}->${b}`,
        prior: +p.toFixed(3),
        note: isDeclaredFeedback(a, b)
          ? 'declared feedback edge'
          : subsystemRank(a) < subsystemRank(b) ? 'energy-flow order' : 'axiom-supported',
      });
    }
  }
  return rows.sort((x, y) => y.prior - x.prior);
}
