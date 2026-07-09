/**
 * Unit tests for engine/scheduler — runCycle, makeRNG, tension coefficient
 * Covers: timer echo/cancel, tension coefficient, onceOnly, resource collapse.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { makeRNG, makeInitialState, runCycle } from "../scheduler/index.js";
import type { Content, Event, Choice } from "../types.js";

// ── Minimal content builder ──────────────────────────────────────────────────

function makeChoice(overrides: Partial<Choice> = {}): Choice {
  return {
    id: "A",
    label: "Do it",
    effects: {},
    plantsFlags: [],
    removesFlags: [],
    timers: [],
    consequence: { base: "Result.", modifiers: {} },
    ...overrides,
  };
}

function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "E01",
    type: "seed",
    baseProbability: 100,
    cycleRange: null,
    onceOnly: false,
    tension: "mid",
    requiredFlags: [],
    forbiddenFlags: [],
    probabilityModifiers: {},
    frame: "Frame.",
    stateModifiers: [],
    comboOverrides: [],
    choices: [makeChoice()],
    ...overrides,
  };
}

function makeContent(overrides: Partial<Content> = {}): Content {
  return {
    instance: {
      id: "test",
      name: "Test",
      maxCycle: 20,
      resources: {
        treasury: { name: "Treasury", initial: 60, zeroConsequence: "ending:bankruptcy" },
      },
    },
    flags: [
      { id: "flag_a", name: "A", group: "g", mutex: [] },
      { id: "flag_b", name: "B", group: "g", mutex: [] },
    ],
    events: [makeEvent()],
    endings: [
      {
        id: "bankruptcy",
        name: "Bankruptcy",
        condition: { resourceCollapse: "treasury" },
        tone: "tragic",
        text: "Broke.",
      },
    ],
    ...overrides,
  };
}

const alwaysA = () => "A";
const rng = makeRNG(42);

// ── makeRNG: determinism ─────────────────────────────────────────────────────

test("scheduler: makeRNG same seed produces same sequence", () => {
  const r1 = makeRNG(12345);
  const r2 = makeRNG(12345);
  const seq1 = Array.from({ length: 10 }, () => r1());
  const seq2 = Array.from({ length: 10 }, () => r2());
  assert.deepEqual(seq1, seq2);
});

test("scheduler: makeRNG different seeds produce different sequences", () => {
  const r1 = makeRNG(1);
  const r2 = makeRNG(2);
  const seq1 = Array.from({ length: 5 }, () => r1());
  const seq2 = Array.from({ length: 5 }, () => r2());
  assert.notDeepEqual(seq1, seq2);
});

test("scheduler: makeRNG values are in [0,1)", () => {
  const r = makeRNG(999);
  for (let i = 0; i < 100; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1, `value out of range: ${v}`);
  }
});

// ── runCycle: basic execution ────────────────────────────────────────────────

test("scheduler: runCycle executes event and advances cycle", () => {
  const content = makeContent();
  const state = makeInitialState(content);
  const result = runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(result !== null, "should return a result");
  assert.strictEqual(result!.selectedEvent.id, "E01");
  assert.strictEqual(state.cycle, 2, "cycle should advance to 2");
});

test("scheduler: runCycle logs the event", () => {
  const content = makeContent();
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.log.length, 1);
  assert.strictEqual(state.log[0].eventId, "E01");
});

// ── onceOnly ────────────────────────────────────────────────────────────────

test("scheduler: onceOnly event removed from pool after first trigger", () => {
  const content = makeContent({
    events: [
      makeEvent({ id: "E01", type: "seed", baseProbability: 100, onceOnly: true }),
    ],
  });
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(state.triggeredOnceOnly.has("E01"), "E01 marked as triggered");

  // Second cycle — no candidates left (only event is consumed)
  const result2 = runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(result2 === null, "no event selected when only event is onceOnly-consumed");
});

// ── Resource effects and collapse ────────────────────────────────────────────

test("scheduler: resource effects applied correctly", () => {
  const content = makeContent({
    events: [
      makeEvent({
        choices: [makeChoice({ effects: { treasury: -10 } })],
      }),
    ],
  });
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.resources.treasury, 50); // 60 - 10
});

test("scheduler: resource zero triggers ending", () => {
  const content = makeContent({
    events: [
      makeEvent({
        choices: [makeChoice({ effects: { treasury: -60 } })],
      }),
    ],
  });
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(state.ended, "game should end");
  assert.strictEqual(state.endingId, "bankruptcy");
});

// ── Flag planting via choice ──────────────────────────────────────────────────

test("scheduler: choice plants flags correctly", () => {
  const content = makeContent({
    events: [
      makeEvent({
        choices: [makeChoice({ plantsFlags: ["flag_a"] })],
      }),
    ],
  });
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(state.activeFlags.has("flag_a"), "flag_a should be active");
});

// ── Timer: echo event ─────────────────────────────────────────────────────────

test("scheduler: timer fires echo event after delay", () => {
  const content = makeContent({
    flags: [
      { id: "flag_a", name: "A", group: "g", mutex: [] },
    ],
    events: [
      // E01: plants flag_a and sets a 1-cycle timer → spawns E02
      makeEvent({
        id: "E01",
        type: "seed",
        baseProbability: 100,
        onceOnly: true,
        choices: [makeChoice({
          plantsFlags: ["flag_a"],
          timers: [{
            id: "t1",
            flag: "flag_a",
            delayCycles: 1,
            spawnsEvent: "E02",
            cancelledByFlags: [],
          }],
        })],
      }),
      // E02: reactive with 0 base — only fires via timer forcing
      makeEvent({
        id: "E02",
        type: "reactive",
        baseProbability: 0,
        onceOnly: false,
        requiredFlags: [],
        forbiddenFlags: [],
        probabilityModifiers: {},
        choices: [makeChoice()],
      }),
    ],
    endings: [],
  });

  const state = makeInitialState(content);

  // Cycle 1: E01 fires, plants flag_a, sets timer to expire at cycle 2
  const r1 = runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(r1!.selectedEvent.id, "E01");
  assert.strictEqual(state.activeTimers.length, 1);
  assert.strictEqual(state.activeTimers[0].expiresAtCycle, 2);

  // Cycle 2: timer expires, E02 should be forced into pool
  const r2 = runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(r2 !== null, "cycle 2 should produce a result");
  assert.strictEqual(r2!.selectedEvent.id, "E02", "E02 should be forced by timer");
  assert.strictEqual(state.activeTimers.length, 0, "timer consumed");
});

// ── Timer: cancellation ──────────────────────────────────────────────────────

test("scheduler: timer cancelled when cancelledByFlags flag is planted", () => {
  // Direct state manipulation approach: pre-load flag_a and a timer,
  // then plant flag_b (the cancellation flag) and run a cycle.
  // The timer tick should see flag_b and destroy the timer.
  const content = makeContent({
    flags: [
      { id: "flag_a", name: "A", group: "g", mutex: [] },
      { id: "flag_b", name: "B", group: "g", mutex: [] },
    ],
    // E_ECHO: the event that would be spawned — has 0 probability (only fires via timer)
    events: [
      makeEvent({
        id: "E_ECHO",
        type: "reactive",
        baseProbability: 0,
        onceOnly: false,
        choices: [makeChoice()],
      }),
      // A seed event to give the scheduler something to do each cycle
      makeEvent({
        id: "E_SEED",
        type: "seed",
        baseProbability: 100,
        onceOnly: false,
        choices: [makeChoice()],
      }),
    ],
    endings: [],
  });

  const state = makeInitialState(content);
  // Pre-plant flag_a (as if a previous choice planted it)
  state.activeFlags.add("flag_a");
  // Pre-load the timer (expires at cycle 3, cancelled by flag_b)
  state.activeTimers.push({
    timerId: "t1",
    flag: "flag_a",
    spawnsEvent: "E_ECHO",
    cancelledByFlags: ["flag_b"],
    expiresAtCycle: 3,
  });
  assert.strictEqual(state.activeTimers.length, 1, "timer pre-loaded");

  // Cycle 1: plant flag_b — timer should be cancelled in the next tick
  state.activeFlags.add("flag_b");

  // Cycle 2 (current cycle=1 internally, we just advance): timer tick sees flag_b → destroy
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.activeTimers.length, 0, "timer cancelled by flag_b");

  // E_ECHO should never appear in log
  const echoLogs = state.log.filter(l => l.eventId === "E_ECHO");
  assert.strictEqual(echoLogs.length, 0, "echo event should never fire when timer cancelled");
});

// ── Tension coefficient ──────────────────────────────────────────────────────

test("scheduler: tension history tracked correctly (last 3 cycles)", () => {
  const content = makeContent({
    events: [makeEvent({ tension: "high", onceOnly: false })],
    endings: [],
  });
  const state = makeInitialState(content);

  runCycle(content, state, alwaysA, makeRNG(1));
  runCycle(content, state, alwaysA, makeRNG(1));
  runCycle(content, state, alwaysA, makeRNG(1));
  runCycle(content, state, alwaysA, makeRNG(1));

  // Should keep only last 3
  assert.strictEqual(state.recentTensions.length, 3);
  assert.ok(state.recentTensions.every(t => t === "high"));
});

test("scheduler: after 2 consecutive high, high events get reduced weight (statistical)", () => {
  // We verify that tension coefficients are being applied by checking the
  // recentTensions array drives the coeff logic. We use a fixture where
  // we can observe the coefficient via indirection:
  // If tension coeff works, after 2 high cycles a rest/low event should
  // be picked more often than a high event.

  // Build content with one high + one rest event, equal base prob
  const content: Content = {
    instance: { id: "t", name: "T", maxCycle: 20, resources: {} },
    flags: [],
    events: [
      makeEvent({ id: "HIGH", tension: "high", baseProbability: 50, onceOnly: false }),
      makeEvent({ id: "REST", tension: "rest", baseProbability: 50, onceOnly: false }),
    ],
    endings: [],
  };

  // Seed state with 2 recent highs to activate the coeff
  const state = makeInitialState(content);
  state.recentTensions = ["high", "high"];

  // Run many trials with different rng seeds and count REST wins
  let restWins = 0;
  const trials = 500;
  for (let i = 0; i < trials; i++) {
    const s = makeInitialState(content);
    s.recentTensions = ["high", "high"];
    const r = runCycle(content, s, alwaysA, makeRNG(i));
    if (r?.selectedEvent.id === "REST") restWins++;
  }
  // REST should win ~75% (weight 50*1.5=75 vs HIGH 50*0.5=25)
  const ratio = restWins / trials;
  assert.ok(ratio > 0.65 && ratio < 0.90,
    `REST win ratio should be ~0.75, got ${ratio.toFixed(2)}`);
});

// ── forbiddenFlags on EndingCondition (new §7.5 extension) ───────────────────

test("scheduler: ending.condition.forbiddenFlags — ending fires when no forbidden flag active", () => {
  const content = makeContent({
    flags: [
      { id: "flag_a", name: "A", group: "g", mutex: [] },
      { id: "obsession", name: "Obsession", group: "g", mutex: [] },
    ],
    events: [
      makeEvent({
        id: "E01",
        type: "seed",
        baseProbability: 100,
        onceOnly: false,
        choices: [makeChoice({ plantsFlags: ["flag_a"] })],
      }),
    ],
    endings: [
      {
        id: "quiet_life",
        name: "Quiet Life",
        condition: { flags: ["flag_a"], forbiddenFlags: ["obsession"] },
        tone: "peaceful",
        text: "Peace.",
      },
      {
        id: "bankruptcy",
        name: "Bankruptcy",
        condition: { resourceCollapse: "treasury" },
        tone: "tragic",
        text: "Broke.",
      },
    ],
  });
  const state = makeInitialState(content);
  // flag_a active, obsession not active → quiet_life should trigger
  state.activeFlags.add("flag_a");
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.endingId, "quiet_life", "ending should fire when forbiddenFlag not active");
});

test("scheduler: ending.condition.forbiddenFlags — ending blocked when forbidden flag active", () => {
  const content = makeContent({
    flags: [
      { id: "flag_a", name: "A", group: "g", mutex: [] },
      { id: "obsession", name: "Obsession", group: "g", mutex: [] },
    ],
    events: [
      makeEvent({
        id: "E01",
        type: "seed",
        baseProbability: 100,
        onceOnly: false,
        choices: [makeChoice({ plantsFlags: ["flag_a"] })],
      }),
    ],
    endings: [
      {
        id: "quiet_life",
        name: "Quiet Life",
        condition: { flags: ["flag_a"], forbiddenFlags: ["obsession"] },
        tone: "peaceful",
        text: "Peace.",
      },
      {
        id: "bankruptcy",
        name: "Bankruptcy",
        condition: { resourceCollapse: "treasury" },
        tone: "tragic",
        text: "Broke.",
      },
    ],
  });
  const state = makeInitialState(content);
  // Both flag_a and obsession active → quiet_life blocked
  state.activeFlags.add("flag_a");
  state.activeFlags.add("obsession");
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.endingId, null, "ending should be blocked when forbiddenFlag is active");
  assert.strictEqual(state.ended, false, "game should still be running");
});

// ── defaultEnding on Instance (new §7.2 extension) ───────────────────────────

test("scheduler: instance.defaultEnding used when maxCycle reached with no ending", () => {
  const content: Content = {
    instance: {
      id: "test",
      name: "Test",
      maxCycle: 1,
      resources: {},
      defaultEnding: "timeout_ending",
    },
    flags: [],
    events: [makeEvent({ id: "E01", type: "seed", baseProbability: 100, onceOnly: false, choices: [makeChoice()] })],
    endings: [
      {
        id: "timeout_ending",
        name: "Timeout",
        condition: {},
        tone: "neutral",
        text: "Time ran out.",
      },
    ],
  };
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.ended, true, "game should end at maxCycle");
  assert.strictEqual(state.endingId, "timeout_ending", "defaultEnding should be applied at maxCycle");
});

test("scheduler: no defaultEnding → endingId remains null at maxCycle", () => {
  const content: Content = {
    instance: {
      id: "test",
      name: "Test",
      maxCycle: 1,
      resources: {},
      // no defaultEnding
    },
    flags: [],
    events: [makeEvent({ id: "E01", type: "seed", baseProbability: 100, onceOnly: false, choices: [makeChoice()] })],
    endings: [],
  };
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.ended, true, "game should end at maxCycle");
  assert.strictEqual(state.endingId, null, "endingId should remain null when no defaultEnding");
});

// ── Resource clamp [0, 100] (VA Fix 3) ──────────────────────────────────────

test("scheduler: negative overflow clamped to 0 (resource cannot go below 0)", () => {
  const content = makeContent({
    events: [
      makeEvent({
        choices: [makeChoice({ effects: { treasury: -9999 } })],
      }),
    ],
  });
  // treasury starts at 60; -9999 would give -9939 unclamped
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  // treasury should have triggered bankruptcy (≤0) then be clamped to 0
  assert.strictEqual(state.resources.treasury, 0, "treasury should be clamped to 0 after negative overflow");
  assert.ok(state.ended, "game should end via bankruptcy");
  assert.strictEqual(state.endingId, "bankruptcy");
});

test("scheduler: positive overflow clamped to 100 (resource cannot exceed 100)", () => {
  const content: Content = {
    instance: {
      id: "test",
      name: "Test",
      maxCycle: 20,
      resources: {
        stamina: { name: "Stamina", initial: 80, zeroConsequence: null },
      },
    },
    flags: [],
    events: [
      makeEvent({
        choices: [makeChoice({ effects: { stamina: 9999 } })],
      }),
    ],
    endings: [],
  };
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.resources.stamina, 100, "stamina should be clamped to 100 after positive overflow");
  assert.ok(!state.ended, "game should not end (no maxConsequence defined)");
});

test("scheduler: collapse detected on exact boundary (≤0) before clamp", () => {
  // treasury starts at 60; effect -60 → exactly 0 → should trigger bankruptcy
  const content = makeContent({
    events: [
      makeEvent({
        choices: [makeChoice({ effects: { treasury: -60 } })],
      }),
    ],
  });
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(state.ended, "game should end at exactly 0");
  assert.strictEqual(state.endingId, "bankruptcy", "collapse ending triggered at exactly 0");
  assert.strictEqual(state.resources.treasury, 0, "treasury clamped to 0 (already at boundary)");
});

test("scheduler: maxConsequence collapse at ≥100 then clamp to 100", () => {
  const content: Content = {
    instance: {
      id: "test",
      name: "Test",
      maxCycle: 20,
      resources: {
        strain: { name: "Strain", initial: 90, zeroConsequence: null, maxConsequence: "ending:overload" },
      },
    },
    flags: [],
    events: [
      makeEvent({
        choices: [makeChoice({ effects: { strain: 20 } })],
      }),
    ],
    endings: [
      { id: "overload", name: "Overload", condition: { resourceCollapse: "strain" }, tone: "tragic", text: "Too much." },
    ],
  };
  const state = makeInitialState(content);
  // strain starts at 90, +20 → 110 (≥100) → should trigger overload
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(state.ended, "game should end when strain reaches 100+");
  assert.strictEqual(state.endingId, "overload");
  assert.strictEqual(state.resources.strain, 100, "strain clamped to 100 after triggering maxConsequence");
});

// ── Cycle off-by-one fix (VA Fix 4) ─────────────────────────────────────────

test("scheduler: cycle does not increment after game ends (no off-by-one)", () => {
  // maxCycle=3: game ends on cycle 3 via resource collapse; state.cycle should be 3, not 4.
  // Use a resource that collapses on cycle 3 (initial=20, effect=-10 per cycle → 0 on cycle 3).
  const content: Content = {
    instance: {
      id: "test",
      name: "Test",
      maxCycle: 10,
      resources: {
        treasury: { name: "Treasury", initial: 20, zeroConsequence: "ending:bankruptcy" },
      },
    },
    flags: [],
    events: [
      makeEvent({
        id: "E01",
        type: "seed",
        baseProbability: 100,
        onceOnly: false,
        choices: [makeChoice({ effects: { treasury: -10 } })],
      }),
    ],
    endings: [
      { id: "bankruptcy", name: "Bankruptcy", condition: { resourceCollapse: "treasury" }, tone: "tragic", text: "Broke." },
    ],
  };
  const state = makeInitialState(content);
  // cycle 1: treasury 20→10
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.strictEqual(state.cycle, 2, "after cycle 1, state.cycle should be 2");
  // cycle 2: treasury 10→0 → collapses, game ends
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(state.ended, "game should end after treasury hits 0");
  assert.strictEqual(state.endingId, "bankruptcy");
  // cycle should be 2 (the cycle collapse happened on), not 3
  assert.strictEqual(state.cycle, 2, "cycle should stay at 2 (collapse cycle), not increment to 3");
});

test("scheduler: cycle off-by-one — resource collapse ending cycle equals actual cycle", () => {
  // treasury starts at 60; -60 on cycle 1 → collapses; state.cycle should be 1
  const content = makeContent({
    events: [
      makeEvent({
        choices: [makeChoice({ effects: { treasury: -60 } })],
      }),
    ],
  });
  const state = makeInitialState(content);
  runCycle(content, state, alwaysA, makeRNG(1));
  assert.ok(state.ended);
  assert.strictEqual(state.cycle, 1, "collapse cycle should be 1 (the cycle it happened on)");
});
