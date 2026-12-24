/**
 * tools/compare-balance/measure.ts — measure one checkout of the game.
 *
 * Usage: node --import tsx/esm tools/compare-balance/measure.ts <checkout>
 *          [--runs 2000] [--seeds 42,7,123,2026,99] [--e10-range 7,20]
 *
 * Plays runs × seeds games with uniform-random choices, using the engine and
 * content of <checkout>, and prints one JSON object. Rounds are read from the
 * last log entry: before a9c62b8 the engine advanced `state.cycle` once more
 * after the ending, so `state.cycle` is not comparable across versions.
 *
 * --e10-range overrides PF-E10's cycleRange, to test where it is placed
 * without changing its effects.
 */

import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Content, Event, GameState } from "../../engine/types.js";

type Engine = {
  runGame(content: Content, policy: (event: Event) => string, seed: number): GameState;
  makeRNG(seed: number): () => number;
};

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1] ?? fallback;
}

const checkout = process.argv[2];
if (!checkout || checkout.startsWith("--")) {
  console.error("Usage: measure.ts <checkout> [--runs N] [--seeds a,b] [--e10-range from,to]");
  process.exit(1);
}
const root = resolve(checkout);
const load = (path: string) => import(pathToFileURL(join(root, path)).href);
const { runGame, makeRNG } = (await load("engine/index.ts")) as Engine;
const { loadContent } = (await load("tools/simulator/index.ts")) as {
  loadContent(path: string): Content;
};

const runs = Number(option("--runs", "2000"));
const seeds = option("--seeds", "42,7,123,2026,99").split(",").map(Number);
if (!Number.isInteger(runs) || runs < 1 || seeds.some(s => !Number.isInteger(s))) {
  console.error("--runs must be a positive integer and --seeds a list of integers");
  process.exit(1);
}

const content = loadContent(join(root, "content/psi-field"));
const e10Range = option("--e10-range", "");
if (e10Range) {
  const event = content.events.find(e => e.id === "PF-E10");
  const [from, to] = e10Range.split(",").map(Number);
  if (!event || !Number.isInteger(from) || !Number.isInteger(to)) {
    console.error("--e10-range needs two integers and a PF-E10 event");
    process.exit(1);
  }
  event.cycleRange = [from, to];
}

const collapseEndings = new Set(
  content.endings.filter(e => e.condition.resourceCollapse != null).map(e => e.id),
);
const endings: Record<string, number> = {};
const collapseRounds: Record<number, number> = {};

for (const seed of seeds) {
  for (let i = 0; i < runs; i++) {
    // Same seeding scheme as tools/simulator.
    const runSeed = (seed * 10000 + i) >>> 0;
    const rng = makeRNG(runSeed ^ 0xdeadbeef);
    const state = runGame(
      content,
      event => event.choices[Math.floor(rng() * event.choices.length)].id,
      runSeed,
    );
    const ending = state.endingId ?? "none";
    endings[ending] = (endings[ending] ?? 0) + 1;
    if (collapseEndings.has(ending)) {
      const round = state.log.at(-1)?.cycle ?? 0;
      collapseRounds[round] = (collapseRounds[round] ?? 0) + 1;
    }
  }
}

const games = runs * seeds.length;
const percent = (count: number) => Math.round((1000 * count) / games) / 10;
const cutoff = content.instance.maxCycle - 3;
const collapsedBy = (round: number) =>
  percent(
    Object.entries(collapseRounds)
      .filter(([r]) => Number(r) <= round)
      .reduce((sum, [, count]) => sum + count, 0),
  );

console.log(
  JSON.stringify({
    games,
    collapsedBy: Object.fromEntries(
      [cutoff - 1, cutoff, cutoff + 1, content.instance.maxCycle].map(r => [r, collapsedBy(r)]),
    ),
    collapseRounds: Object.fromEntries(
      Object.entries(collapseRounds).map(([r, count]) => [r, percent(count)]),
    ),
    endings: Object.fromEntries(
      Object.entries(endings).sort().map(([id, count]) => [id, percent(count)]),
    ),
  }),
);
