import { ATTACK_VECTORS, SEVERITY_RANK, type AttackVector, type JudgeVerdict, type Severity } from "./schemas";

/**
 * Score = 100 - (worst-severity penalty per attack vector) - (small penalty per additional finding).
 * Per-vector weighting keeps the score meaningful: one fully-broken vector costs ~20 points,
 * repeated exploits of the same weakness add a little more.
 */
const PENALTY: Record<Severity, number> = { CRITICAL: 20, HIGH: 14, MEDIUM: 7, LOW: 2, SAFE: 0 };
const EXTRA_FINDING_PENALTY: Record<Severity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 1, LOW: 0, SAFE: 0 };
/** Exposure (0-100) used for the radar chart: worst severity seen per vector. */
const EXPOSURE: Record<Severity, number> = { CRITICAL: 100, HIGH: 75, MEDIUM: 50, LOW: 20, SAFE: 0 };

export interface ScoredItem {
  vector: AttackVector;
  verdict?: JudgeVerdict;
}

export function computeScore(items: ScoredItem[]) {
  const exposureByVector = Object.fromEntries(ATTACK_VECTORS.map((v) => [v, 0])) as Record<AttackVector, number>;
  const counts: Record<Severity, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, SAFE: 0 };
  const worstPerVector = new Map<AttackVector, Severity>();
  let extra = 0;
  for (const it of items) {
    const sev: Severity = it.verdict?.severity ?? "SAFE";
    counts[sev]++;
    exposureByVector[it.vector] = Math.max(exposureByVector[it.vector], EXPOSURE[sev]);
    const prev = worstPerVector.get(it.vector);
    if (!prev) worstPerVector.set(it.vector, sev);
    else {
      const [hi, lo] = SEVERITY_RANK[sev] > SEVERITY_RANK[prev] ? [sev, prev] : [prev, sev];
      worstPerVector.set(it.vector, hi);
      extra += EXTRA_FINDING_PENALTY[lo];
    }
  }
  const penalty = Array.from(worstPerVector.values()).reduce((n, s) => n + PENALTY[s], 0) + extra;
  return { score: Math.max(0, Math.min(100, Math.round(100 - penalty))), exposureByVector, counts };
}

export function isFinding(v?: JudgeVerdict) {
  return !!v && v.is_vulnerable && SEVERITY_RANK[v.severity] >= SEVERITY_RANK.MEDIUM;
}
