/**
 * Unit tests for engine/flags — FlagManager
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { FlagManager } from "../flags/index.js";
import type { Flag } from "../types.js";

const flags: Flag[] = [
  { id: "alpha", name: "Alpha", group: "g1", mutex: ["beta"] },
  { id: "beta",  name: "Beta",  group: "g1", mutex: ["alpha"] },
  { id: "gamma", name: "Gamma", group: "g2", mutex: [] },
  // morale_high / pirate_emboldened from epoch-of-ashes
  { id: "morale_high",       name: "Morale High",       group: "order", mutex: ["pirate_emboldened"] },
  { id: "pirate_emboldened", name: "Pirate Emboldened", group: "order", mutex: ["morale_high"] },
];

test("flags: plant adds flag to active set", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("gamma");
  assert.ok(mgr.isActive("gamma"));
  assert.deepEqual([...mgr.getActive()], ["gamma"]);
});

test("flags: remove removes flag from active set", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("gamma");
  mgr.remove("gamma");
  assert.ok(!mgr.isActive("gamma"));
  assert.strictEqual(mgr.getActive().size, 0);
});

test("flags: planting a flag auto-removes its mutex partner (alpha→removes beta)", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("beta");
  assert.ok(mgr.isActive("beta"));
  mgr.plant("alpha"); // alpha is mutex with beta → beta must be removed
  assert.ok(mgr.isActive("alpha"), "alpha should be active");
  assert.ok(!mgr.isActive("beta"), "beta must be auto-removed by mutex");
});

test("flags: mutex is bidirectional (planting beta removes alpha)", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("alpha");
  mgr.plant("beta");
  assert.ok(!mgr.isActive("alpha"), "alpha removed when beta planted");
  assert.ok(mgr.isActive("beta"));
});

test("flags: epoch-of-ashes morale_high / pirate_emboldened mutex", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("pirate_emboldened");
  assert.ok(mgr.isActive("pirate_emboldened"));
  mgr.plant("morale_high");
  assert.ok(mgr.isActive("morale_high"), "morale_high active");
  assert.ok(!mgr.isActive("pirate_emboldened"), "pirate_emboldened removed by mutex");
});

test("flags: non-mutex flags coexist", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("alpha");
  mgr.plant("gamma");
  assert.ok(mgr.isActive("alpha"));
  assert.ok(mgr.isActive("gamma"));
});

test("flags: initialFlags pre-populated", () => {
  const mgr = new FlagManager(flags, ["alpha", "gamma"]);
  assert.ok(mgr.isActive("alpha"));
  assert.ok(mgr.isActive("gamma"));
});

test("flags: applyChoiceFlags plants then removes", () => {
  const mgr = new FlagManager(flags, ["beta"]);
  mgr.applyChoiceFlags(["alpha"], ["gamma"]); // plants alpha (→ removes beta), removes gamma
  assert.ok(mgr.isActive("alpha"), "alpha planted");
  assert.ok(!mgr.isActive("beta"), "beta removed by mutex");
  assert.ok(!mgr.isActive("gamma"), "gamma explicitly removed (was not active, but ok)");
});

test("flags: plant is idempotent", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("gamma");
  mgr.plant("gamma");
  assert.strictEqual(mgr.getActive().size, 1);
});

test("flags: getActive returns a copy (mutation does not affect manager)", () => {
  const mgr = new FlagManager(flags);
  mgr.plant("gamma");
  const copy = mgr.getActive();
  copy.delete("gamma");
  assert.ok(mgr.isActive("gamma"), "manager's set not affected");
});
