/**
 * tools/simulator/index.ts — Statistical Validation Tool (§8.2)
 *
 * CLI:  npm run simulate -- content/epoch-of-ashes [--runs 1000] [--seed 42]
 *
 * Runs N complete games using the uniform-random choice policy (rules mode,
 * no Director) with a deterministic RNG derived from the given base seed.
 * Prints a report to stdout and saves it to reports/simulator-<instance>-<runs>.md.
 *
 * Exit codes:
 *   0  — all checks pass
 *   1  — any check fails (0% reachable ending, death-spiral rate > 5%)
 */

import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { runGame, makeRNG as engineMakeRNG } from "../../engine/index.js";
import type { Content, Event, GameState, GameLogEntry } from "../../engine/types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── CLI argument parsing ──────────────────────────────────────────────────────

function parseArgs(argv: string[]): { contentPath: string; runs: number; seed: number } {
  const args = argv.slice(2); // remove "node" and script path

  // First positional arg is content path
  let contentPath = "";
  let runs = 1000;
  let seed = 42;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--runs" && i + 1 < args.length) {
      runs = parseInt(args[++i], 10);
    } else if (args[i] === "--seed" && i + 1 < args.length) {
      seed = parseInt(args[++i], 10);
    } else if (!args[i].startsWith("--")) {
      contentPath = args[i];
    }
  }

  if (!contentPath) {
    console.error("Usage: npm run simulate -- <content-path> [--runs N] [--seed S]");
    process.exit(1);
  }

  return { contentPath, runs, seed };
}

// ── Content loader ────────────────────────────────────────────────────────────

export function loadContent(contentPath: string): Content {
  const dir = resolve(contentPath);
  const instance = JSON.parse(readFileSync(join(dir, "instance.json"), "utf-8"));
  const flags = JSON.parse(readFileSync(join(dir, "flags.json"), "utf-8"));
  const endings = JSON.parse(readFileSync(join(dir, "endings.json"), "utf-8"));
  const eventsDir = join(dir, "events");
  const events: Event[] = readdirSync(eventsDir)
    .filter(f => f.endsWith(".json"))
    .sort()
    .map(f => JSON.parse(readFileSync(join(eventsDir, f), "utf-8")));
  return { instance, flags, events, endings };
}

// ── Choice policy: uniform random across available choices ────────────────────

function makeUniformPolicy(rng: () => number) {
  return (event: Event): string => {
    const idx = Math.floor(rng() * event.choices.length);
    return event.choices[idx]?.id ?? event.choices[0].id;
  };
}

// ── Stats collection ──────────────────────────────────────────────────────────

export interface SimulationStats {
  runs: number;
  seed: number;
  instanceId: string;
  // Per-event trigger counts
  eventCounts: Record<string, number>;
  eventRates: Record<string, number>; // 0–100%
  // Per-ending reach counts
  endingCounts: Record<string, number>;
  endingRates: Record<string, number>; // 0–100%
  // Death spiral: ended before (maxCycle - 3) due to resource collapse
  deathSpiralCount: number;
  deathSpiralRate: number; // 0–100%
  // Tension: consecutive 3 high count (occurrences across all games)
  tripleHighCount: number;
  tripleHighRate: number; // rate per game (%)
  // Avg active flags and timers at end of each cycle across all runs
  avgActiveFlags: number;
  avgActiveTimers: number;
  // Dead events (0% trigger rate)
  deadEvents: string[];
  // Unreachable endings (0% reach rate)
  unreachableEndings: string[];
  // In-run repetition: max consecutive same-event streak across all runs
  maxConsecutiveRepeat: number;
  // Per-run max consecutive repeat distribution: how many runs hit each max value
  consecutiveRepeatDistribution: Record<number, number>;
  // Resource out-of-bounds check: count of runs that ended with any resource outside [0,100]
  // (should be 0 after clamp fix — asserted in report)
  resourceOutOfBoundsCount: number;
}

function countTripleHigh(log: GameLogEntry[]): number {
  let count = 0;
  for (let i = 2; i < log.length; i++) {
    if (
      log[i].tensionBefore === "high" &&
      log[i - 1].tensionBefore === "high" &&
      log[i - 2].tensionBefore === "high"
    ) {
      count++;
    }
  }
  return count;
}

interface PerRunData {
  triggeredEvents: Set<string>;
  endingId: string | null;
  isDeathSpiral: boolean;
  tripleHigh: number;
  avgFlags: number;
  avgTimers: number;
}

/**
 * Run the simulation and collect statistics.
 * Each run gets a unique seed derived from baseSeed + runIndex.
 */
export function runSimulation(content: Content, runs: number, baseSeed: number): SimulationStats {
  const maxCycle = content.instance.maxCycle;
  const earlyDeathThreshold = maxCycle - 3;

  // Initialize counters
  const eventCounts: Record<string, number> = {};
  const endingCounts: Record<string, number> = {};

  for (const ev of content.events) eventCounts[ev.id] = 0;
  for (const end of content.endings) endingCounts[end.id] = 0;
  // Also track null ending (maxCycle reached without named ending)
  endingCounts["__none__"] = 0;

  let deathSpiralCount = 0;
  let totalTripleHigh = 0;
  let totalFlagSum = 0;
  let totalTimerSum = 0;
  let totalCycles = 0;
  let globalMaxConsecutiveRepeat = 0;
  const consecutiveRepeatDistribution: Record<number, number> = {};
  let resourceOutOfBoundsCount = 0;

  for (let i = 0; i < runs; i++) {
    // Each run: unique RNG seed = baseSeed * 1000 + i (avoids overlap)
    const runSeed = (baseSeed * 10000 + i) >>> 0;

    // Two separate RNGs: one for choice policy, one for engine event selection
    const policyRng = engineMakeRNG(runSeed ^ 0xdeadbeef);
    const policy = makeUniformPolicy(policyRng);

    const state = runGame(content, policy, runSeed);

    // Track triggered events
    const seenInRun = new Set<string>();

    for (const entry of state.log) {
      if (!seenInRun.has(entry.eventId)) {
        eventCounts[entry.eventId] = (eventCounts[entry.eventId] ?? 0) + 1;
        seenInRun.add(entry.eventId);
      }
    }

    // Track ending
    const endId = state.endingId ?? "__none__";
    endingCounts[endId] = (endingCounts[endId] ?? 0) + 1;

    // Death spiral: game ended before (maxCycle - 3) due to resource collapse ending
    // Resource collapse endings are those with resourceCollapse condition
    const isCollapseEnding = state.endingId
      ? content.endings.some(e => e.id === state.endingId && e.condition.resourceCollapse != null)
      : false;
    if (isCollapseEnding && state.cycle <= earlyDeathThreshold) {
      deathSpiralCount++;
    }

    // Triple-high tension: count occurrences in this run
    totalTripleHigh += countTripleHigh(state.log);

    // Avg flags/timers: approximate from log length and final state
    // We track per-cycle averages cumulatively
    totalFlagSum += state.activeFlags.size;
    totalTimerSum += state.activeTimers.length;
    totalCycles += state.log.length;

    // ── In-run consecutive repeat detection ─────────────────────────────────
    // Scan the log for max consecutive streak of the same eventId
    let runMaxRepeat = 1;
    if (state.log.length > 1) {
      let streak = 1;
      for (let j = 1; j < state.log.length; j++) {
        if (state.log[j].eventId === state.log[j - 1].eventId) {
          streak++;
          if (streak > runMaxRepeat) runMaxRepeat = streak;
        } else {
          streak = 1;
        }
      }
    } else {
      runMaxRepeat = state.log.length; // 0 or 1
    }
    if (runMaxRepeat > globalMaxConsecutiveRepeat) globalMaxConsecutiveRepeat = runMaxRepeat;
    consecutiveRepeatDistribution[runMaxRepeat] = (consecutiveRepeatDistribution[runMaxRepeat] ?? 0) + 1;

    // ── Resource out-of-bounds check ─────────────────────────────────────────
    // After clamp fix, all resources should be in [0, 100] at game end
    const outOfBounds = Object.values(state.resources).some(v => v < 0 || v > 100);
    if (outOfBounds) resourceOutOfBoundsCount++;
  }

  // Compute rates
  const eventRates: Record<string, number> = {};
  for (const [id, count] of Object.entries(eventCounts)) {
    eventRates[id] = (count / runs) * 100;
  }

  const endingRates: Record<string, number> = {};
  for (const [id, count] of Object.entries(endingCounts)) {
    endingRates[id] = (count / runs) * 100;
  }

  const deathSpiralRate = (deathSpiralCount / runs) * 100;
  const tripleHighRate = (totalTripleHigh / runs) * 100;
  const avgActiveFlags = runs > 0 ? totalFlagSum / runs : 0;
  const avgActiveTimers = runs > 0 ? totalTimerSum / runs : 0;

  // Find dead events and unreachable endings
  const deadEvents = Object.entries(eventRates)
    .filter(([, rate]) => rate === 0)
    .map(([id]) => id);

  // Unreachable named endings (exclude __none__)
  const unreachableEndings = Object.entries(endingRates)
    .filter(([id, rate]) => id !== "__none__" && rate === 0)
    .map(([id]) => id);

  return {
    runs,
    seed: baseSeed,
    instanceId: content.instance.id,
    eventCounts,
    eventRates,
    endingCounts,
    endingRates,
    deathSpiralCount,
    deathSpiralRate,
    tripleHighCount: totalTripleHigh,
    tripleHighRate,
    avgActiveFlags,
    avgActiveTimers,
    deadEvents,
    unreachableEndings,
    maxConsecutiveRepeat: globalMaxConsecutiveRepeat,
    consecutiveRepeatDistribution,
    resourceOutOfBoundsCount,
  };
}

// ── Report generation ─────────────────────────────────────────────────────────

export function generateReport(stats: SimulationStats, content: Content): string {
  const lines: string[] = [];
  const now = new Date().toISOString();

  lines.push(`# Simulator Report — ${content.instance.name}`);
  lines.push(``);
  lines.push(`**Instance:** \`${stats.instanceId}\`  `);
  lines.push(`**Runs:** ${stats.runs}  `);
  lines.push(`**Base seed:** ${stats.seed}  `);
  lines.push(`**Generated:** ${now}  `);
  lines.push(``);

  // ── Section 1: Event trigger rates ──
  lines.push(`## 1. Event Trigger Rates`);
  lines.push(``);
  lines.push(`| Event ID | Name | Type | Trigger Rate | Status |`);
  lines.push(`|----------|------|------|-------------|--------|`);

  const eventById: Record<string, Event> = {};
  for (const ev of content.events) eventById[ev.id] = ev;

  for (const [evId, rate] of Object.entries(stats.eventRates).sort(([a], [b]) => a.localeCompare(b))) {
    const ev = eventById[evId];
    const name = ev ? ev.frame.substring(0, 30).replace(/\n/g, " ") + "…" : evId;
    const type = ev?.type ?? "?";
    const status = rate === 0 ? "**DEAD** ⚠" : rate < 5 ? "rare" : "ok";
    lines.push(`| ${evId} | ${name} | ${type} | ${rate.toFixed(1)}% | ${status} |`);
  }
  lines.push(``);

  if (stats.deadEvents.length > 0) {
    lines.push(`**Dead events (0% trigger rate — effectively unreachable):**`);
    for (const id of stats.deadEvents) {
      lines.push(`- \`${id}\` (${eventById[id]?.type ?? "?"}) — requiredFlags: [${eventById[id]?.requiredFlags?.join(", ") ?? ""}]`);
    }
    lines.push(``);
  }

  // ── Section 2: Ending reachability ──
  lines.push(`## 2. Ending Reachability`);
  lines.push(``);
  lines.push(`| Ending ID | Name | Reach Rate | Status |`);
  lines.push(`|-----------|------|-----------|--------|`);

  const endingById: Record<string, { id: string; name: string }> = {};
  for (const e of content.endings) endingById[e.id] = e;

  for (const [endId, rate] of Object.entries(stats.endingRates).sort(([a], [b]) => a.localeCompare(b))) {
    if (endId === "__none__") {
      lines.push(`| (none/maxCycle) | — | ${rate.toFixed(1)}% | — |`);
    } else {
      const name = endingById[endId]?.name ?? endId;
      const status = rate === 0 ? "**UNREACHABLE** ✗" : "ok";
      lines.push(`| ${endId} | ${name} | ${rate.toFixed(1)}% | ${status} |`);
    }
  }
  lines.push(``);

  // ── Section 3: Death spiral rate ──
  lines.push(`## 3. Resource Death-Spiral Rate`);
  lines.push(``);
  lines.push(`> Definition: game ended via resource collapse ending **before cycle ${content.instance.maxCycle - 3}** (i.e., 3+ cycles early).`);
  lines.push(``);
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Death-spiral count | ${stats.deathSpiralCount} / ${stats.runs} |`);
  lines.push(`| Death-spiral rate | **${stats.deathSpiralRate.toFixed(2)}%** |`);
  lines.push(`| Threshold | 5.00% |`);
  lines.push(`| Status | ${stats.deathSpiralRate > 5 ? "**FAIL ✗**" : "PASS ✓"} |`);
  lines.push(``);

  // ── Section 4: Tension curve distribution ──
  lines.push(`## 4. Tension Curve Distribution`);
  lines.push(``);
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Consecutive-3-high occurrences | ${stats.tripleHighCount} total across all runs |`);
  lines.push(`| Avg occurrences per game | ${(stats.tripleHighRate / 100).toFixed(3)} |`);
  lines.push(`| Games with ≥1 triple-high | ${stats.tripleHighRate.toFixed(2)}% of runs |`);
  lines.push(``);

  // ── Section 5: Avg active flags & timers ──
  lines.push(`## 5. Average Active Flags & Timers (end-of-game snapshot)`);
  lines.push(``);
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Avg active flags at game end | ${stats.avgActiveFlags.toFixed(2)} |`);
  lines.push(`| Avg active timers at game end | ${stats.avgActiveTimers.toFixed(2)} |`);
  lines.push(``);

  // ── Section 6: In-run event repetition (VA Fix 9) ──
  lines.push(`## 6. In-Run Event Repetition`);
  lines.push(``);
  lines.push(`> Max consecutive same-event streak across all ${stats.runs} runs. Gate (non-fatal): max ≤ 3 per run.`);
  lines.push(``);
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Global max consecutive repeat (across all runs) | **${stats.maxConsecutiveRepeat}** |`);
  lines.push(`| Gate threshold | 3 |`);
  lines.push(`| Status | ${stats.maxConsecutiveRepeat <= 3 ? "PASS ✓ (informational)" : "**WARN ⚠ max > 3**"} |`);
  lines.push(``);
  lines.push(`**Consecutive repeat distribution** (per-run max streak → count of runs):`);
  lines.push(``);
  lines.push(`| Max streak in run | # of runs |`);
  lines.push(`|-------------------|-----------|`);
  for (const [streak, count] of Object.entries(stats.consecutiveRepeatDistribution).sort(([a], [b]) => Number(a) - Number(b))) {
    lines.push(`| ${streak} | ${count} |`);
  }
  lines.push(``);

  // ── Section 7: Resource out-of-bounds (VA Fix 3 assertion) ──
  lines.push(`## 7. Resource Bounds Assertion (clamp check)`);
  lines.push(``);
  lines.push(`> After clamp fix: all resources should be in [0, 100] at game end. Out-of-bounds count must be 0.`);
  lines.push(``);
  lines.push(`| Metric | Value |`);
  lines.push(`|--------|-------|`);
  lines.push(`| Runs with out-of-bounds resource at game end | ${stats.resourceOutOfBoundsCount} |`);
  lines.push(`| Status | ${stats.resourceOutOfBoundsCount === 0 ? "PASS ✓ (all resources in [0,100])" : `**FAIL ✗ (${stats.resourceOutOfBoundsCount} runs had out-of-bounds values)**`} |`);
  lines.push(``);

  // ── Summary / Gate result ──
  lines.push(`## Summary`);
  lines.push(``);

  const failures: string[] = [];
  if (stats.unreachableEndings.length > 0) {
    failures.push(`Unreachable endings: ${stats.unreachableEndings.join(", ")}`);
  }
  if (stats.deathSpiralRate > 5) {
    failures.push(`Death-spiral rate ${stats.deathSpiralRate.toFixed(2)}% > 5% threshold`);
  }
  if (stats.resourceOutOfBoundsCount > 0) {
    failures.push(`Resource out-of-bounds in ${stats.resourceOutOfBoundsCount} runs (clamp invariant violated)`);
  }

  if (failures.length === 0) {
    lines.push(`**Result: PASS ✓**`);
    lines.push(``);
    lines.push(`All §8.2 checks passed:`);
    lines.push(`- No unreachable endings`);
    lines.push(`- Death-spiral rate ${stats.deathSpiralRate.toFixed(2)}% ≤ 5%`);
    lines.push(`- Resource bounds: all in [0,100] (0 violations)`);
    lines.push(`- Max consecutive event repeat: ${stats.maxConsecutiveRepeat} (gate: ≤3, informational)`);
    if (stats.deadEvents.length > 0) {
      lines.push(`- Dead events (0% trigger) noted (non-fatal): ${stats.deadEvents.join(", ")}`);
    }
  } else {
    lines.push(`**Result: FAIL ✗**`);
    lines.push(``);
    for (const f of failures) {
      lines.push(`- ${f}`);
    }
  }

  return lines.join("\n");
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { contentPath, runs, seed } = parseArgs(process.argv);

  console.log(`Loading content from: ${contentPath}`);
  const content = loadContent(contentPath);
  console.log(
    `Loaded: ${content.instance.id} — ${content.events.length} events, ${content.endings.length} endings`
  );
  console.log(`Running ${runs} simulations (base seed: ${seed})…`);

  const stats = runSimulation(content, runs, seed);

  const report = generateReport(stats, content);

  // Print to stdout
  console.log("\n" + report);

  // Save to reports/
  const reportsDir = join(__dirname, "../../reports");
  if (!existsSync(reportsDir)) {
    mkdirSync(reportsDir, { recursive: true });
  }
  const filename = `simulator-${stats.instanceId}-${stats.runs}.md`;
  const outputPath = join(reportsDir, filename);
  writeFileSync(outputPath, report, "utf-8");
  console.log(`\nReport saved to: ${outputPath}`);

  // Exit with error if any gate fails
  const failures: string[] = [];
  if (stats.unreachableEndings.length > 0) {
    failures.push(`Unreachable endings: ${stats.unreachableEndings.join(", ")}`);
  }
  if (stats.deathSpiralRate > 5) {
    failures.push(`Death-spiral rate ${stats.deathSpiralRate.toFixed(2)}% > 5%`);
  }

  if (failures.length > 0) {
    console.error("\nFAIL — gate violations:");
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  } else {
    console.log("\nPASS — all gates satisfied.");
  }
}

// Only run as CLI when this file is the entry point, not when imported by tests.
// tsx/ESM: process.argv[1] is the script path; __filename resolves to this file.
const scriptPath = process.argv[1];
const isDirectRun =
  scriptPath != null &&
  (scriptPath.endsWith("tools/simulator/index.ts") ||
    scriptPath.endsWith("tools/simulator/index.js"));

if (isDirectRun) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}
