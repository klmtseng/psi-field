/**
 * engine/index.ts — Public entry point for the Ψ-Field engine.
 *
 * Exports the `runGame` function for Phase 4 simulator use:
 *   runGame(content, choicePolicy, rngSeed) → GameState
 *
 * Exports `createGame` / `stepGame` for interactive Web UI (Phase 6):
 *   const session = createGame(content, rngSeed)
 *   const step1   = stepGame(session, "__next__")   → PendingCycle
 *   const step2   = stepGame(session, "A")          → ConsequenceStep
 *   const step3   = stepGame(session, "__next__")   → PendingCycle | GameOver
 *
 * The step API uses its own execution path (does NOT call runCycle internally)
 * to avoid double RNG consumption. Determinism guarantee: same seed + same
 * choice sequence → identical event sequence and resource outcomes.
 *
 * Also re-exports the key engine primitives for consumers that need them.
 */

export { FlagManager } from "./flags/index.js";
export { calcProbability } from "./probability/index.js";
export { assembleText } from "./assembly/index.js";
export type { AssemblyInput, AssembledText, Character } from "./assembly/index.js";
export {
  makeRNG,
  makeInitialState,
  runCycle,
} from "./scheduler/index.js";
export type { ChoicePolicy, RNG, CycleResult } from "./scheduler/index.js";
export type {
  Content,
  Event,
  Choice,
  Flag,
  GameState,
  ActiveTimer,
  GameLogEntry,
} from "./types.js";

import { makeRNG, makeInitialState, runCycle, type ChoicePolicy } from "./scheduler/index.js";
import { calcProbability } from "./probability/index.js";
import { FlagManager } from "./flags/index.js";
import { assembleText, type Character } from "./assembly/index.js";
import type {
  Content,
  GameState,
  Event,
  Choice,
  ActiveTimer,
  GameLogEntry,
  CharacterMemory,
} from "./types.js";

// ─────────────────────────────────────────────────────────────────────────────
// Interactive session types (Phase 6)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Pending: an event has been selected; UI shows the frame + choices.
 * Next call: stepGame(session, choiceId) → ConsequenceStep
 */
export interface PendingCycle {
  type: "pending";
  cycle: number;
  maxCycle: number;
  event: Event;
  resources: Record<string, number>;
  activeFlags: Set<string>;
}

/**
 * Consequence: the choice was applied; UI shows assembled text + resource delta.
 * Next call: stepGame(session, "__next__") → PendingCycle | GameOver
 */
export interface ConsequenceStep {
  type: "consequence";
  cycle: number;
  maxCycle: number;
  event: Event;
  choice: Choice;
  assembledText: string;
  resourceDelta: Record<string, number>;
  resources: Record<string, number>;
  activeFlags: Set<string>;
}

/** Game is over. */
export interface GameOver {
  type: "ended";
  endingId: string | null;
  endingText: string;
  log: GameState["log"];
  resources: Record<string, number>;
}

export type StepResult = PendingCycle | ConsequenceStep | GameOver;

export interface GameSession {
  content: Content;
  state: GameState;
  rng: ReturnType<typeof makeRNG>;
  characters: Character[];
  /** Currently selected event waiting for a player choice. */
  _pendingEvent: Event | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// createGame
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Create an interactive game session. Deterministic: same rngSeed + same
 * choices → same event sequence and outcomes.
 */
export function createGame(
  content: Content,
  rngSeed: number,
  characters: Character[] = []
): GameSession {
  return {
    content,
    state: makeInitialState(content),
    rng: makeRNG(rngSeed),
    characters,
    _pendingEvent: null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// stepGame
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Advance the session one half-step.
 *
 * - If no pending event: selects the next event (uses RNG) → returns PendingCycle.
 * - If pending event: applies the given choiceId → returns ConsequenceStep or GameOver.
 * - Input "__next__" when pending defaults to first choice (shouldn't happen in normal UI).
 * - If game already ended: returns GameOver.
 */
export function stepGame(session: GameSession, input: string): StepResult {
  const { content, state, rng, characters } = session;

  if (state.ended) return _buildGameOver(content, state);

  // ── Phase A: no pending event → select next event ─────────────────────────
  if (session._pendingEvent === null) {
    if (state.ended) return _buildGameOver(content, state);

    const selectedEvent = _selectNextEvent(content, state, rng);

    if (!selectedEvent) {
      // No valid events — advance cycle
      if (state.cycle < content.instance.maxCycle) {
        state.cycle++;
        // Recurse to try again (once only, in case next cycle also empty)
        return stepGame(session, input);
      } else {
        state.ended = true;
        if (content.instance.defaultEnding) state.endingId = content.instance.defaultEnding;
        return _buildGameOver(content, state);
      }
    }

    session._pendingEvent = selectedEvent;

    return {
      type: "pending",
      cycle: state.cycle,
      maxCycle: content.instance.maxCycle,
      event: selectedEvent,
      resources: { ...state.resources },
      activeFlags: new Set(state.activeFlags),
    } satisfies PendingCycle;
  }

  // ── Phase B: pending event → apply choice ────────────────────────────────
  const event = session._pendingEvent;
  session._pendingEvent = null;

  const choiceId = (input === "__next__") ? event.choices[0].id : input;
  const choice = event.choices.find(c => c.id === choiceId) ?? event.choices[0];

  const resourcesBefore: Record<string, number> = { ...state.resources };

  // Apply resource effects
  for (const [k, delta] of Object.entries(choice.effects)) {
    if (k in state.resources) {
      state.resources[k] = (state.resources[k] ?? 0) + delta;
    }
  }

  // Resource collapse check
  for (const [resId, def] of Object.entries(content.instance.resources)) {
    const val = state.resources[resId] ?? 0;
    if (val <= 0 && def.zeroConsequence && !state.ended) {
      state.ended = true;
      state.endingId = def.zeroConsequence.replace(/^ending:/, "");
    }
    if (val >= 100 && def.maxConsequence && !state.ended) {
      state.ended = true;
      state.endingId = def.maxConsequence.replace(/^ending:/, "");
    }
  }

  // Clamp resources
  for (const k of Object.keys(state.resources)) {
    if (state.resources[k] < 0) state.resources[k] = 0;
    if (state.resources[k] > 100) state.resources[k] = 100;
  }

  // Flag mutations
  const flagMgr = new FlagManager(content.flags, [...state.activeFlags]);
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
  if (event.onceOnly) {
    state.triggeredOnceOnly.add(event.id);
  }

  // Assemble text
  const assembled = assembleText({
    event,
    choice,
    activeFlags: state.activeFlags,
    characters,
    characterMemory: state.characterMemory,
  });

  // Update character memory
  for (const char of characters) {
    const prevMem: CharacterMemory = state.characterMemory[char.id] ?? {
      lastInteractionCycle: 0, lastOutcome: "", consecutiveSupport: 0, consecutiveRefusal: 0,
    };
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
    eventId: event.id,
    choiceId: choice.id,
    assembledText: assembled.full,
    tensionBefore: event.tension,
  };
  state.log.push(logEntry);

  // Tension history
  state.recentTensions.push(event.tension);
  if (state.recentTensions.length > 3) state.recentTensions.shift();

  // Check flag+resource endings (if not already ended by resource collapse)
  if (!state.ended) {
    const endingId = _checkEndings(content, state);
    if (endingId) {
      state.ended = true;
      state.endingId = endingId;
    }
  }

  // maxCycle check
  if (!state.ended && state.cycle >= content.instance.maxCycle) {
    state.ended = true;
    if (content.instance.defaultEnding) state.endingId = content.instance.defaultEnding;
  }

  // Advance cycle (if still running)
  if (!state.ended) {
    state.cycle++;
  }

  // Compute delta
  const resourceDelta: Record<string, number> = {};
  for (const k of Object.keys(state.resources)) {
    const delta = (state.resources[k] ?? 0) - (resourcesBefore[k] ?? 0);
    if (delta !== 0) resourceDelta[k] = delta;
  }

  if (state.ended) {
    // Return consequence first; next call returns GameOver
    return {
      type: "consequence",
      cycle: logEntry.cycle,
      maxCycle: content.instance.maxCycle,
      event,
      choice,
      assembledText: assembled.full,
      resourceDelta,
      resources: { ...state.resources },
      activeFlags: new Set(state.activeFlags),
    } satisfies ConsequenceStep;
  }

  return {
    type: "consequence",
    cycle: logEntry.cycle,
    maxCycle: content.instance.maxCycle,
    event,
    choice,
    assembledText: assembled.full,
    resourceDelta,
    resources: { ...state.resources },
    activeFlags: new Set(state.activeFlags),
  } satisfies ConsequenceStep;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers (mirrors scheduler internals)
// ─────────────────────────────────────────────────────────────────────────────

function _selectNextEvent(
  content: Content,
  state: GameState,
  rng: ReturnType<typeof makeRNG>
): Event | null {
  // Timer tick: collect forced event ids
  const forcedEventIds = new Set<string>();
  const remainingTimers: ActiveTimer[] = [];

  for (const timer of state.activeTimers) {
    if (timer.cancelledByFlags.some(f => state.activeFlags.has(f))) continue;
    if (state.cycle >= timer.expiresAtCycle) {
      if (state.activeFlags.has(timer.flag)) forcedEventIds.add(timer.spawnsEvent);
      // Timer consumed (don't keep)
    } else {
      remainingTimers.push(timer);
    }
  }
  // Mutate timers now (selection and application happen in the same logical tick)
  state.activeTimers = remainingTimers;

  const probOpts = {
    activeFlags: state.activeFlags,
    currentCycle: state.cycle,
    triggeredOnceOnly: state.triggeredOnceOnly,
    resources: state.resources,
  };

  const candidates: Event[] = [];
  const weights: number[] = [];

  for (const event of content.events) {
    if (forcedEventIds.has(event.id)) {
      if (!(event.onceOnly && state.triggeredOnceOnly.has(event.id))) {
        candidates.push(event);
        weights.push(100);
        continue;
      }
    }
    const rawProb = calcProbability(event, probOpts);
    if (rawProb <= 0) continue;

    const last2 = state.recentTensions.slice(-2);
    const consecutiveHigh = last2.length >= 2 && last2.every(t => t === "high");
    let coeff = 1;
    if (consecutiveHigh) {
      if (event.tension === "high") coeff = 0.5;
      else if (event.tension === "rest" || event.tension === "low") coeff = 1.5;
    }
    const w = rawProb * coeff;
    if (w <= 0) continue;
    candidates.push(event);
    weights.push(w);
  }

  if (candidates.length === 0) return null;

  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

function _checkEndings(content: Content, state: GameState): string | null {
  for (const ending of content.endings) {
    const cond = ending.condition;
    if (cond.resourceCollapse) continue; // handled by resource check

    if (cond.forbiddenFlags && cond.forbiddenFlags.length > 0) {
      if (cond.forbiddenFlags.some(f => state.activeFlags.has(f))) continue;
    }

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

function _buildGameOver(content: Content, state: GameState): GameOver {
  const ending = content.endings.find(e => e.id === state.endingId);
  return {
    type: "ended",
    endingId: state.endingId,
    endingText: ending?.text ?? "觀測結束。",
    log: [...state.log],
    resources: { ...state.resources },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Batch runGame (Phase 4 simulator, unchanged)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Run a complete game from start to finish.
 *
 * @param content      - Loaded content bundle (instance + flags + events + endings)
 * @param choicePolicy - Function that picks a choice id for a given event
 * @param rngSeed      - Integer seed for deterministic replay (same seed → same trace)
 * @param characters   - Optional character definitions for Layer 3 assembly
 * @returns Final GameState after game ends (state.ended === true)
 */
export function runGame(
  content: Content,
  choicePolicy: ChoicePolicy,
  rngSeed: number,
  characters: Character[] = []
): GameState {
  const rng = makeRNG(rngSeed);
  const state = makeInitialState(content);

  const maxIterations = content.instance.maxCycle * 3;
  let iterations = 0;

  while (!state.ended && iterations < maxIterations) {
    runCycle(content, state, choicePolicy, rng, characters);
    iterations++;
  }

  if (!state.ended) {
    state.ended = true;
  }

  return state;
}
