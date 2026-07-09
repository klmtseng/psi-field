/**
 * Unit tests for engine/probability — calcProbability
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { calcProbability } from "../probability/index.js";
import type { Event } from "../types.js";

function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "test",
    type: "reactive",
    baseProbability: 10,
    cycleRange: null,
    onceOnly: false,
    tension: "mid",
    requiredFlags: [],
    forbiddenFlags: [],
    probabilityModifiers: {},
    frame: "test frame",
    stateModifiers: [],
    comboOverrides: [],
    choices: [],
    ...overrides,
  };
}

test("probability: base probability with no flags", () => {
  const event = makeEvent({ baseProbability: 30 });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 30);
});

test("probability: modifier adds to base when flag active", () => {
  const event = makeEvent({
    baseProbability: 8,
    probabilityModifiers: { iron_expand: 55 },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(["iron_expand"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 63);
});

test("probability: modifier not applied when flag inactive", () => {
  const event = makeEvent({
    baseProbability: 8,
    probabilityModifiers: { iron_expand: 55 },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 8);
});

test("probability: negative modifier reduces probability", () => {
  const event = makeEvent({
    baseProbability: 30,
    probabilityModifiers: { council_scrutiny: -20 },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(["council_scrutiny"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 10);
});

test("probability: clamped to 0 when sum is negative", () => {
  const event = makeEvent({
    baseProbability: 5,
    probabilityModifiers: { flag_a: -50 },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(["flag_a"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 0);
});

test("probability: clamped to 100 when sum exceeds 100", () => {
  const event = makeEvent({
    baseProbability: 80,
    probabilityModifiers: { flag_a: 50 },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(["flag_a"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 100);
});

test("probability: requiredFlags not met → 0", () => {
  const event = makeEvent({
    baseProbability: 50,
    requiredFlags: ["must_have"],
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 0);
});

test("probability: requiredFlags all met → normal calc", () => {
  const event = makeEvent({
    baseProbability: 50,
    requiredFlags: ["must_have"],
  });
  const result = calcProbability(event, {
    activeFlags: new Set(["must_have"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 50);
});

test("probability: forbiddenFlag active → 0", () => {
  const event = makeEvent({
    baseProbability: 50,
    forbiddenFlags: ["blocked_by"],
  });
  const result = calcProbability(event, {
    activeFlags: new Set(["blocked_by"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 0);
});

test("probability: forbiddenFlag not active → normal calc", () => {
  const event = makeEvent({
    baseProbability: 50,
    forbiddenFlags: ["blocked_by"],
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 50);
});

test("probability: cycleRange outside → 0 (too early)", () => {
  const event = makeEvent({
    baseProbability: 50,
    cycleRange: [5, 10],
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 2,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 0);
});

test("probability: cycleRange outside → 0 (too late)", () => {
  const event = makeEvent({
    baseProbability: 50,
    cycleRange: [1, 5],
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 10,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 0);
});

test("probability: cycleRange inside → normal calc", () => {
  const event = makeEvent({
    baseProbability: 50,
    cycleRange: [1, 10],
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 50);
});

test("probability: onceOnly already triggered → 0", () => {
  const event = makeEvent({
    id: "E01",
    baseProbability: 100,
    onceOnly: true,
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(["E01"]),
  });
  assert.strictEqual(result, 0);
});

test("probability: onceOnly not yet triggered → normal calc", () => {
  const event = makeEvent({
    id: "E01",
    baseProbability: 100,
    onceOnly: true,
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 100);
});

test("probability: seed event (baseProbability=100) with no conditions → 100", () => {
  const event = makeEvent({ type: "seed", baseProbability: 100 });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 1,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 100);
});

test("probability: compound event (baseProbability=0) with requiredFlags all met → 0 (no modifiers)", () => {
  const event = makeEvent({
    type: "compound",
    baseProbability: 0,
    requiredFlags: ["flag_a"],
  });
  // base=0 + no modifiers = 0 even when required flags met
  const result = calcProbability(event, {
    activeFlags: new Set(["flag_a"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 0);
});

test("probability: multiple active modifiers all sum correctly", () => {
  const event = makeEvent({
    baseProbability: 5,
    probabilityModifiers: { a: 20, b: 15, c: -5 },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(["a", "b", "c"]),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
  });
  assert.strictEqual(result, 35);  // 5 + 20 + 15 - 5 = 35
});

// ── requiredResources (new §7.3 extension) ───────────────────────────────────

test("probability: requiredResources gte satisfied → normal calc", () => {
  const event = makeEvent({
    baseProbability: 50,
    requiredResources: { insight: { gte: 30 } },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
    resources: { insight: 35 },
  });
  assert.strictEqual(result, 50);
});

test("probability: requiredResources gte not met → 0", () => {
  const event = makeEvent({
    baseProbability: 50,
    requiredResources: { insight: { gte: 30 } },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
    resources: { insight: 20 },
  });
  assert.strictEqual(result, 0);
});

test("probability: requiredResources lte satisfied → normal calc", () => {
  const event = makeEvent({
    baseProbability: 40,
    requiredResources: { strain: { lte: 50 } },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
    resources: { strain: 30 },
  });
  assert.strictEqual(result, 40);
});

test("probability: requiredResources lte not met → 0", () => {
  const event = makeEvent({
    baseProbability: 40,
    requiredResources: { strain: { lte: 50 } },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
    resources: { strain: 80 },
  });
  assert.strictEqual(result, 0);
});

test("probability: requiredResources absent (no field) → no restriction", () => {
  const event = makeEvent({ baseProbability: 25 });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
    resources: { insight: 0 },
  });
  assert.strictEqual(result, 25);
});

test("probability: requiredResources resource missing from state defaults to 0", () => {
  // resource not present in state → treated as 0
  const event = makeEvent({
    baseProbability: 50,
    requiredResources: { insight: { gte: 30 } },
  });
  const result = calcProbability(event, {
    activeFlags: new Set(),
    currentCycle: 5,
    triggeredOnceOnly: new Set(),
    resources: {}, // insight absent
  });
  assert.strictEqual(result, 0);
});
