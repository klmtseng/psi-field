/**
 * Integration tests — epoch-of-ashes fixture with runGame
 *
 * Verifies:
 *  1. Fixed seed 20 Cycle game can terminate (ending reached or maxCycle hit)
 *  2. Same seed → identical log trace (determinism)
 *  3. Different seeds → different traces
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runGame, makeRNG } from "../index.js";
import type { Content, Event, GameState } from "../types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const epochDir = join(__dirname, "../../content/epoch-of-ashes");

// ── Load epoch-of-ashes fixture ─────────────────────────────────────────────

function loadEpochContent(): Content {
  const instance = JSON.parse(readFileSync(join(epochDir, "instance.json"), "utf-8"));
  const flags = JSON.parse(readFileSync(join(epochDir, "flags.json"), "utf-8"));
  const endings = JSON.parse(readFileSync(join(epochDir, "endings.json"), "utf-8"));
  const eventsDir = join(epochDir, "events");
  const events: Event[] = readdirSync(eventsDir)
    .filter(f => f.endsWith(".json"))
    .sort()
    .map(f => JSON.parse(readFileSync(join(eventsDir, f), "utf-8")));
  return { instance, flags, events, endings };
}

// Choice policy: always pick choice "A" (deterministic, exercises all logic paths)
const alwaysA = () => "A";

// Choice policy that uses RNG to cycle through available choices
function makeRngPolicy(rng: () => number) {
  return (event: Event) => {
    const idx = Math.floor(rng() * event.choices.length);
    return event.choices[idx]?.id ?? "A";
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function traceKey(state: GameState): string {
  return state.log.map(e => `${e.cycle}:${e.eventId}:${e.choiceId}`).join(",");
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test("integration: epoch fixture loads without error", () => {
  const content = loadEpochContent();
  assert.ok(content.events.length === 10, `Expected 10 events, got ${content.events.length}`);
  assert.ok(content.flags.length === 8, `Expected 8 flags, got ${content.flags.length}`);
  assert.ok(content.endings.length >= 3, `Expected >= 3 endings`);
});

test("integration: fixed seed game terminates within maxCycle", () => {
  const content = loadEpochContent();
  const state = runGame(content, alwaysA, 42);
  assert.ok(state.ended, "game must end");
  assert.ok(state.cycle <= content.instance.maxCycle + 1,
    `game cycle ${state.cycle} exceeded maxCycle ${content.instance.maxCycle}`);
  assert.ok(state.log.length > 0, "must have at least one cycle logged");
});

test("integration: same seed → identical log trace (determinism)", () => {
  const content = loadEpochContent();

  const policy1 = makeRngPolicy(makeRNG(123));
  const policy2 = makeRngPolicy(makeRNG(123));

  const state1 = runGame(content, policy1, 42);
  const state2 = runGame(content, policy2, 42);

  assert.strictEqual(
    traceKey(state1),
    traceKey(state2),
    "same seed must produce identical event+choice sequence"
  );
  assert.strictEqual(state1.endingId, state2.endingId, "same ending");
});

test("integration: different seeds → different traces", () => {
  const content = loadEpochContent();

  const policy1 = makeRngPolicy(makeRNG(1));
  const policy2 = makeRngPolicy(makeRNG(2));

  const state1 = runGame(content, policy1, 1);
  const state2 = runGame(content, policy2, 2);

  // They almost certainly differ (statistical, not guaranteed for every seed pair,
  // but with distinct seeds and random choice policies the probability is negligible)
  const trace1 = traceKey(state1);
  const trace2 = traceKey(state2);
  assert.notEqual(trace1, trace2, "different seeds should produce different traces");
});

test("integration: game reaches an ending or hits maxCycle (20 cycles)", () => {
  const content = loadEpochContent();

  // Test multiple seeds to ensure we can terminate various ways
  const seeds = [1, 2, 3, 42, 100, 999];
  for (const seed of seeds) {
    const policy = makeRngPolicy(makeRNG(seed));
    const state = runGame(content, policy, seed);
    assert.ok(state.ended, `seed ${seed}: game must end`);
    assert.ok(
      state.log.length > 0,
      `seed ${seed}: game must have at least one logged event`
    );
  }
});

test("integration: compound events (E08/E09/E10) can trigger when required flags met", () => {
  const content = loadEpochContent();

  // Run many random games and check at least one compound fires across them
  const compoundIds = new Set(["E08", "E09", "E10"]);
  let compoundFired = false;

  for (let seed = 0; seed < 50 && !compoundFired; seed++) {
    const policy = makeRngPolicy(makeRNG(seed * 7));
    const state = runGame(content, policy, seed * 7);
    if (state.log.some(l => compoundIds.has(l.eventId))) {
      compoundFired = true;
    }
  }

  assert.ok(compoundFired, "at least one compound event should be reachable");
});

test("integration: determinism — alwaysA policy with seed 42 is perfectly reproducible", () => {
  const content = loadEpochContent();

  const state1 = runGame(content, alwaysA, 42);
  const state2 = runGame(content, alwaysA, 42);
  const state3 = runGame(content, alwaysA, 42);

  const trace1 = traceKey(state1);
  assert.strictEqual(traceKey(state2), trace1, "run 2 matches run 1");
  assert.strictEqual(traceKey(state3), trace1, "run 3 matches run 1");
  assert.strictEqual(state1.endingId, state2.endingId);
  assert.strictEqual(state1.endingId, state2.endingId);
});
