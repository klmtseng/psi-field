/**
 * engine/scheduler — Event Scheduler (§6.3 / §6.4 / §6.7)
 *
 * Each Cycle:
 *  1. Timer tick: expired timers whose flag is still active → force event into pool;
 *     cancelledByFlags hit → destroy timer.
 *  2. Build candidate pool: probability > 0 (after tension coefficient applied).
 *  3. Seed events (baseProbability=100) always enter pool.
 *  4. Compound events unlock when requiredFlags all satisfied.
 *  5. Tension coefficient (§6.7): after 2 consecutive high cycles,
 *     high events ×0.5, rest/low ×1.5.
 *  6. Weighted random selection (RNG injectable for deterministic replay).
 *  7. Execute chosen event's selected choice:
 *     apply resource effects, plant/remove flags, plant timers.
 *  8. Check resource zero/max endings, maxCycle ending, regular ending conditions.
 *
 * RNG contract: the injected rng() returns a float in [0,1).
 * Default: Math.random(). For seeded play use a seeded generator.
 */

import { FlagManager } from "../flags/index.js";
import { calcProbability } from "../probability/index.js";
import { assembleText, type Character } from "../assembly/index.js";
import type {
  Content,
  Event,
  Choice,
  GameState,
  ActiveTimer,
  GameLogEntry,
  CharacterMemory,
} from "../types.js";

export type ChoicePolicy = (event: Event, gameState: Readonly<GameState>) => string;
export type RNG = () => number;

// ── Simple seeded RNG (mulberry32) ──────────────────────────────────────────
// Pure function, no external deps, deterministic given same seed.
export function makeRNG(seed: number): RNG {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };
}

// ── Tension coefficient (§6.7) ──────────────────────────────────────────────
// Track last 3 Cycle tensions. After 2 consecutive high: high ×0.5, rest/low ×1.5.
function tensionCoefficient(
  tension: Event["tension"],
  recentTensions: GameState["recentTensions"]
): number {
  // Check last 2 cycles for consecutive high
  const last2 = recentTensions.slice(-2);
  const consecutiveHigh = last2.length >= 2 && last2.every(t => t === "high");
  if (!consecutiveHigh) return 1;
  if (tension === "high") return 0.5;
  if (tension === "rest" || tension === "low") return 1.5;
  return 1;
}

// ── Weighted random pick ─────────────────────────────────────────────────────
function weightedPick<T>(
  items: T[],
  weights: number[],
  rng: RNG
): T | null {
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0 || items.length === 0) return null;
  let r = rng() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

// ── Resource helpers ─────────────────────────────────────────────────────────
function applyEffects(
  resources: Record<string, number>,
  effects: Record<string, number>
): void {
  for (const [k, delta] of Object.entries(effects)) {
    if (k in resources) {
      resources[k] = (resources[k] ?? 0) + delta;
    }
  }
}

/**
 * Clamp all resources to [0, 100] after collapse conditions have been checked.
 * Called after checkResourceCollapse so that ≤0/≥100 boundary semantics are
 * evaluated on raw values before clamping.
 */
function clampResources(resources: Record<string, number>): void {
  for (const k of Object.keys(resources)) {
    if (resources[k] < 0) resources[k] = 0;
    if (resources[k] > 100) resources[k] = 100;
  }
}

// ── Initial game state ───────────────────────────────────────────────────────
export function makeInitialState(content: Content): GameState {
  const resources: Record<string, number> = {};
  for (const [k, def] of Object.entries(content.instance.resources)) {
    resources[k] = def.initial;
  }
  return {
    cycle: 1,
    resources,
    activeFlags: new Set(),
    triggeredOnceOnly: new Set(),
    activeTimers: [],
    recentTensions: [],
    characterMemory: {},
    ended: false,
    endingId: null,
    log: [],
  };
}

// ── Ending condition check ───────────────────────────────────────────────────
function checkEndings(
  content: Content,
  state: GameState,
  collapsedResource?: string
): string | null {
  for (const ending of content.endings) {
    const cond = ending.condition;

    // Resource collapse endings
    if (cond.resourceCollapse) {
      if (cond.resourceCollapse === collapsedResource) return ending.id;
      continue;
    }

    // forbiddenFlags: any active disqualifies this ending
    if (cond.forbiddenFlags && cond.forbiddenFlags.length > 0) {
      const blocked = cond.forbiddenFlags.some(f => state.activeFlags.has(f));
      if (blocked) continue;
    }

    // Flag + resource condition endings
    let flagsOk = true;
    if (cond.flags && cond.flags.length > 0) {
      flagsOk = cond.flags.every(f => state.activeFlags.has(f));
    }
    if (!flagsOk) continue;

    let resourcesOk = true;
    if (cond.resources) {
      for (const [resId, constraint] of Object.entries(cond.resources)) {
        const val = state.resources[resId] ?? 0;
        if (constraint.gte !== undefined && val < constraint.gte) { resourcesOk = false; break; }
        if (constraint.lte !== undefined && val > constraint.lte) { resourcesOk = false; break; }
      }
    }
    if (!resourcesOk) continue;

    return ending.id;
  }
  return null;
}

// ── Check resource zero/max collapse ────────────────────────────────────────
function checkResourceCollapse(
  content: Content,
  resources: Record<string, number>
): string | null {
  for (const [resId, def] of Object.entries(content.instance.resources)) {
    const val = resources[resId] ?? 0;
    if (val <= 0 && def.zeroConsequence) {
      // Extract ending id from "ending:<id>" format
      const endingId = def.zeroConsequence.replace(/^ending:/, "");
      return endingId;
    }
    if (val >= 100 && def.maxConsequence) {
      const endingId = def.maxConsequence.replace(/^ending:/, "");
      return endingId;
    }
  }
  return null;
}

// ── Main run-cycle function ──────────────────────────────────────────────────

export interface CycleResult {
  selectedEvent: Event;
  selectedChoice: Choice;
  assembledText: string;
  endingTriggered: string | null;
}

export function runCycle(
  content: Content,
  state: GameState,
  choicePolicy: ChoicePolicy,
  rng: RNG,
  characters: Character[] = []
): CycleResult | null {
  if (state.ended) return null;

  const flagMgr = new FlagManager(content.flags, [...state.activeFlags]);

  // ── Step 1: Timer tick ───────────────────────────────────────────────────
  const forcedEventIds = new Set<string>();
  const remainingTimers: ActiveTimer[] = [];

  for (const timer of state.activeTimers) {
    // Cancel check
    const cancelled = timer.cancelledByFlags.some(f => state.activeFlags.has(f));
    if (cancelled) continue; // destroy timer

    if (state.cycle >= timer.expiresAtCycle) {
      // Expired: force the event into pool if flag is still active
      if (state.activeFlags.has(timer.flag)) {
        forcedEventIds.add(timer.spawnsEvent);
      }
      // Timer consumed regardless
    } else {
      remainingTimers.push(timer);
    }
  }
  state.activeTimers = remainingTimers;

  // ── Step 2+3+4: Build candidate pool ────────────────────────────────────
  const probOpts = {
    activeFlags: state.activeFlags,
    currentCycle: state.cycle,
    triggeredOnceOnly: state.triggeredOnceOnly,
    resources: state.resources,
  };

  const candidates: Event[] = [];
  const weights: number[] = [];

  for (const event of content.events) {
    // Always add forced timer events (if they pass onceOnly guard)
    if (forcedEventIds.has(event.id)) {
      if (!(event.onceOnly && state.triggeredOnceOnly.has(event.id))) {
        candidates.push(event);
        weights.push(100); // forced = weight 100
        continue;
      }
    }

    const rawProb = calcProbability(event, probOpts);
    if (rawProb <= 0) continue;

    const coeff = tensionCoefficient(event.tension, state.recentTensions);
    const effectiveWeight = rawProb * coeff;
    if (effectiveWeight <= 0) continue;

    candidates.push(event);
    weights.push(effectiveWeight);
  }

  if (candidates.length === 0) {
    // No valid events this cycle — advance cycle and check for maxCycle end.
    if (state.cycle >= content.instance.maxCycle) {
      state.ended = true;
      if (content.instance.defaultEnding) {
        state.endingId = content.instance.defaultEnding;
      }
      // Do not advance cycle: state.cycle reflects the last cycle attempted.
    } else {
      state.cycle++;
    }
    return null;
  }

  // ── Step 6: Weighted random selection ───────────────────────────────────
  const selectedEvent = weightedPick(candidates, weights, rng)!;

  // ── Choice policy ────────────────────────────────────────────────────────
  const choiceId = choicePolicy(selectedEvent, state);
  const choice = selectedEvent.choices.find(c => c.id === choiceId)
    ?? selectedEvent.choices[0]; // fallback to first choice

  // ── Step 7: Execute choice ───────────────────────────────────────────────
  // Resource effects
  applyEffects(state.resources, choice.effects);

  // Resource collapse check (immediate — uses raw post-effect values)
  const collapseEndingId = checkResourceCollapse(content, state.resources);
  if (collapseEndingId) {
    state.ended = true;
    state.endingId = collapseEndingId;
  }

  // Clamp resources to [0, 100] after collapse detection (§7.2 schema invariant)
  clampResources(state.resources);

  // Flag mutations
  flagMgr.applyChoiceFlags(choice.plantsFlags, choice.removesFlags);
  state.activeFlags = flagMgr.getActive();

  // Plant timers
  for (const t of choice.timers) {
    state.activeTimers.push({
      timerId: t.id,
      flag: t.flag,
      spawnsEvent: t.spawnsEvent,
      cancelledByFlags: t.cancelledByFlags,
      expiresAtCycle: state.cycle + t.delayCycles,
    });
  }

  // Mark onceOnly
  if (selectedEvent.onceOnly) {
    state.triggeredOnceOnly.add(selectedEvent.id);
  }

  // Assemble text
  const assembled = assembleText({
    event: selectedEvent,
    choice,
    activeFlags: state.activeFlags,
    characters,
    characterMemory: state.characterMemory,
  });

  // Update character memory
  for (const char of characters) {
    const prevMem: CharacterMemory = state.characterMemory[char.id] ?? {
      lastInteractionCycle: 0,
      lastOutcome: "",
      consecutiveSupport: 0,
      consecutiveRefusal: 0,
    };
    // Simple heuristic: if effects include positive stability/resonance = support
    const totalPositive = Object.values(choice.effects).filter(v => v > 0).reduce((s, v) => s + v, 0);
    const outcome = totalPositive > 0 ? "support" : "refusal";
    state.characterMemory[char.id] = {
      lastInteractionCycle: state.cycle,
      lastOutcome: outcome,
      consecutiveSupport: outcome === "support" ? prevMem.consecutiveSupport + 1 : 0,
      consecutiveRefusal: outcome === "refusal" ? prevMem.consecutiveRefusal + 1 : 0,
    };
  }

  // Log entry
  const logEntry: GameLogEntry = {
    cycle: state.cycle,
    eventId: selectedEvent.id,
    choiceId: choice.id,
    assembledText: assembled.full,
    tensionBefore: selectedEvent.tension,
  };
  state.log.push(logEntry);

  // Update tension history (keep last 3)
  state.recentTensions.push(selectedEvent.tension);
  if (state.recentTensions.length > 3) state.recentTensions.shift();

  // ── Step 8: Check endings ────────────────────────────────────────────────
  if (!state.ended) {
    // Check flag+resource based endings
    const endingId = checkEndings(content, state);
    if (endingId) {
      state.ended = true;
      state.endingId = endingId;
    }
  }

  // maxCycle check
  if (!state.ended && state.cycle >= content.instance.maxCycle) {
    state.ended = true;
    // Use defaultEnding if specified; otherwise endingId stays null (existing behaviour)
    if (content.instance.defaultEnding) {
      state.endingId = content.instance.defaultEnding;
    }
  }

  // Only advance cycle counter if the game is still running.
  // This ensures state.cycle == the actual cycle number of the last event played
  // (no off-by-one overshoot when the game ends on this cycle).
  if (!state.ended) {
    state.cycle++;
  }

  return {
    selectedEvent,
    selectedChoice: choice,
    assembledText: assembled.full,
    endingTriggered: state.endingId,
  };
}
