/**
 * engine/index.ts — Public entry point for the Ψ-Field engine.
 *
 * Exports the `runGame` function for Phase 4 simulator use:
 *   runGame(content, choicePolicy, rngSeed) → GameState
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
import type { Content, GameState } from "./types.js";
import type { Character } from "./assembly/index.js";

/**
 * Run a complete game from start to finish.
 *
 * @param content     - Loaded content bundle (instance + flags + events + endings)
 * @param choicePolicy - Function that picks a choice id for a given event
 * @param rngSeed     - Integer seed for deterministic replay (same seed → same trace)
 * @param characters  - Optional character definitions for Layer 3 assembly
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

  // Safety cap: never exceed maxCycle * 3 iterations (guards against infinite loops)
  const maxIterations = content.instance.maxCycle * 3;
  let iterations = 0;

  while (!state.ended && iterations < maxIterations) {
    runCycle(content, state, choicePolicy, rng, characters);
    iterations++;
  }

  if (!state.ended) {
    // Forced end at safety cap
    state.ended = true;
  }

  return state;
}
