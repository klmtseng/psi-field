/**
 * engine/probability — Probability Calculator
 *
 * §6.3 formula: prob = clamp(base + Σ modifiers[activeFlags], 0, 100)
 * Zero-out conditions (all checked before clamping the sum):
 *   - requiredFlags not all active → 0
 *   - any forbiddenFlag active → 0
 *   - current cycle outside cycleRange → 0
 *   - onceOnly already triggered → 0
 *
 * §6.7 tension coefficient applied externally by the Scheduler
 * (this module returns raw probability; Scheduler multiplies by tension factor).
 */

import type { Event } from "../types.js";

export interface ProbabilityOptions {
  activeFlags: Set<string>;
  currentCycle: number;
  triggeredOnceOnly: Set<string>;
  /** Current resource values for requiredResources check */
  resources?: Record<string, number>;
}

/**
 * Calculate effective probability for an event.
 * Returns 0 when any disqualifying condition is met.
 * Returns a clamped integer 0–100 otherwise.
 */
export function calcProbability(event: Event, opts: ProbabilityOptions): number {
  const { activeFlags, currentCycle, triggeredOnceOnly, resources } = opts;

  // onceOnly already triggered
  if (event.onceOnly && triggeredOnceOnly.has(event.id)) return 0;

  // cycleRange check
  if (event.cycleRange != null) {
    const [lo, hi] = event.cycleRange;
    if (currentCycle < lo || currentCycle > hi) return 0;
  }

  // requiredFlags: all must be active
  for (const f of event.requiredFlags) {
    if (!activeFlags.has(f)) return 0;
  }

  // requiredResources: any unsatisfied constraint → 0
  if (event.requiredResources) {
    const res = resources ?? {};
    for (const [resId, constraint] of Object.entries(event.requiredResources)) {
      const val = res[resId] ?? 0;
      if (constraint.gte !== undefined && val < constraint.gte) return 0;
      if (constraint.lte !== undefined && val > constraint.lte) return 0;
    }
  }

  // forbiddenFlags: none may be active
  for (const f of event.forbiddenFlags) {
    if (activeFlags.has(f)) return 0;
  }

  // Base + modifier sum
  let prob = event.baseProbability;
  for (const [flagId, delta] of Object.entries(event.probabilityModifiers)) {
    if (activeFlags.has(flagId)) {
      prob += delta;
    }
  }

  return clamp(prob, 0, 100);
}

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}
