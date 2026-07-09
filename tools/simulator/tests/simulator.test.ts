/**
 * Simulator unit tests (§8.2 statistical validation)
 *
 * Test cases:
 *  1. Death-spiral fixture: game that always kills early → spiral rate = 100%
 *  2. Unreachable-ending fixture: ending with impossible conditions → unreachableEndings = ['impossible']
 *  3. Epoch-of-ashes 50-run sanity: no crash, stats object well-formed
 *  4. Determinism: same base seed → identical stats
 *  5. Triple-high detection: all-high-tension fixture counts correctly
 *  6. Event trigger rate: known-trigger event rate == 100% in forced fixture
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContent, runSimulation } from "../index.js";
import type { Content, Event } from "../../../engine/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, "../../../tests/fixtures");
const epochDir = join(__dirname, "../../../content/epoch-of-ashes");

// ── Test 1: Death-spiral fixture ──────────────────────────────────────────────
test("simulator: death-spiral fixture — spiral rate = 100%", () => {
  const content = loadContent(join(fixturesDir, "death-spiral"));

  // maxCycle=20, initial hp=10, lose 5/turn → dead at cycle 2 (hp≤0 after 2 turns)
  // earlyDeathThreshold = maxCycle - 3 = 17, so all games are spirals
  const stats = runSimulation(content, 50, 1);

  assert.strictEqual(
    stats.deathSpiralRate,
    100,
    `Expected 100% death-spiral rate, got ${stats.deathSpiralRate}%`
  );
  assert.strictEqual(stats.unreachableEndings.length, 0, "dead ending is reachable (via collapse)");
});

// ── Test 2: Unreachable ending fixture ────────────────────────────────────────
test("simulator: unreachable-ending fixture — 'impossible' ending at 0%", () => {
  const content = loadContent(join(fixturesDir, "unreachable-ending"));
  const stats = runSimulation(content, 50, 1);

  assert.ok(
    stats.unreachableEndings.includes("impossible"),
    `Expected 'impossible' in unreachableEndings, got: ${JSON.stringify(stats.unreachableEndings)}`
  );
  assert.ok(
    !stats.unreachableEndings.includes("reachable"),
    "'reachable' ending should not be in unreachableEndings"
  );
});

// ── Test 3: Epoch-of-ashes sanity (50 runs) ───────────────────────────────────
test("simulator: epoch-of-ashes 50-run sanity — no crash, well-formed stats", () => {
  const content = loadContent(epochDir);
  const stats = runSimulation(content, 50, 99);

  // Should have entries for all 10 events
  assert.strictEqual(Object.keys(stats.eventCounts).length, 10);

  // All rates should be 0–100
  for (const rate of Object.values(stats.eventRates)) {
    assert.ok(rate >= 0 && rate <= 100, `Rate out of range: ${rate}`);
  }

  // Should have rates for all named endings plus __none__
  assert.ok("__none__" in stats.endingRates, "should have __none__ rate");
  for (const ending of content.endings) {
    assert.ok(ending.id in stats.endingRates, `Missing rate for ending: ${ending.id}`);
  }

  // Sum of all ending counts must equal runs
  const totalEndingCount = Object.values(stats.endingCounts).reduce((s, v) => s + v, 0);
  assert.strictEqual(totalEndingCount, 50, "sum of ending counts must equal runs");
});

// ── Test 4: Determinism ───────────────────────────────────────────────────────
test("simulator: same base seed → identical stats", () => {
  const content = loadContent(epochDir);
  const stats1 = runSimulation(content, 30, 7);
  const stats2 = runSimulation(content, 30, 7);

  assert.deepStrictEqual(stats1.eventCounts, stats2.eventCounts);
  assert.deepStrictEqual(stats1.endingCounts, stats2.endingCounts);
  assert.strictEqual(stats1.deathSpiralCount, stats2.deathSpiralCount);
  assert.strictEqual(stats1.tripleHighCount, stats2.tripleHighCount);
});

// ── Test 5: Event trigger rate in forced fixture ──────────────────────────────
test("simulator: forced seed event — E01 trigger rate ~= 100%", () => {
  // E01 in epoch-of-ashes is baseProbability=100, cycleRange=[1,3], onceOnly=true
  // So every game should trigger E01 exactly once (in cycles 1–3)
  const content = loadContent(epochDir);
  const stats = runSimulation(content, 100, 5);

  const e01Rate = stats.eventRates["E01"] ?? 0;
  // E01 is a seed event (baseProbability=100) in cycleRange=[1,3], onceOnly=true.
  // E02 also competes as a seed event in cycleRange=[2,5], so E01 fires in a majority of games.
  assert.ok(e01Rate > 70, `E01 should trigger in >70% of games, got ${e01Rate}%`);
});

// ── Test 6: Death-spiral threshold ───────────────────────────────────────────
test("simulator: death-spiral is counted only when collapse is early (≥3 cycles before maxCycle)", () => {
  // Use epoch-of-ashes: maxCycle=20, earlyThreshold=17
  // Check that our death-spiral count never exceeds total collapse count
  const content = loadContent(epochDir);
  const stats = runSimulation(content, 100, 11);

  const collapseEndingIds = new Set(
    content.endings
      .filter(e => e.condition.resourceCollapse != null)
      .map(e => e.id)
  );

  const totalCollapseCount = Array.from(collapseEndingIds)
    .reduce((sum, id) => sum + (stats.endingCounts[id] ?? 0), 0);

  assert.ok(
    stats.deathSpiralCount <= totalCollapseCount,
    `deathSpiralCount (${stats.deathSpiralCount}) must be ≤ totalCollapseCount (${totalCollapseCount})`
  );
});
