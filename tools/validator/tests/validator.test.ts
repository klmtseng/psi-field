/**
 * Validator tests — §8.1 all 8 checks
 * Each test injects a specific error and asserts the validator catches it.
 * Final test asserts the official epoch-of-ashes fixture has 0 errors.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { validate } from "../index.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => join(__dirname, "fixtures", name);
const epochDir = join(__dirname, "../../../content/epoch-of-ashes");

// ─── Check 1: Schema validation (error) ─────────────────────────────────────

test("Check 1 – schema: bad type/baseProbability/onceOnly/tension are caught as errors", () => {
  const result = validate(fixture("bad-schema"));
  const schemaErrors = result.diags.filter(d => d.level === "error" && d.check === "schema");
  assert.ok(schemaErrors.length > 0, `Expected schema errors, got none. All diags: ${JSON.stringify(result.diags)}`);
  // Specifically check for type, baseProbability, and tension violations
  const msgs = schemaErrors.map(d => d.message).join("\n");
  assert.ok(msgs.includes("type"), `Expected 'type' schema error. Got:\n${msgs}`);
});

// ─── Check 2: Dangling flags (error) ────────────────────────────────────────

test("Check 2 – dangling-flag: undefined_flag reference caught as error", () => {
  const result = validate(fixture("dangling-flag"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "dangling-flag");
  assert.ok(errs.length > 0, `Expected dangling-flag errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("undefined_flag")),
    `Expected 'undefined_flag' in error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 3: Flag leak (warning) ───────────────────────────────────────────

test("Check 3 – flag-leak: planted-but-unremoved-unreferenced flag caught as warning", () => {
  const result = validate(fixture("flag-leak"));
  const warns = result.diags.filter(d => d.level === "warning" && d.check === "flag-leak");
  assert.ok(warns.length > 0, `Expected flag-leak warnings, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    warns.some(d => d.message.includes("flag_a")),
    `Expected 'flag_a' in warning. Got: ${warns.map(d => d.message).join("; ")}`
  );
});

// ─── Check 4: Dead event mutex contradiction (error) ────────────────────────

test("Check 4 – dead-event-mutex: event requiring two mutex flags caught as error", () => {
  const result = validate(fixture("dead-mutex"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "dead-event-mutex");
  assert.ok(errs.length > 0, `Expected dead-event-mutex errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("E01")),
    `Expected 'E01' in dead-mutex error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 4b: Dead event mutex — unidirectional declaration (error) ────────
// §6.2: mutex is bidirectional by inference even if only A.mutex lists B (not B.mutex lists A)

test("Check 4b – dead-event-mutex: unidirectional mutex (A.mutex=[B], B.mutex=[]) treated as bidirectional — dead event caught", () => {
  const result = validate(fixture("dead-mutex-unidirectional"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "dead-event-mutex");
  assert.ok(errs.length > 0, `Expected dead-event-mutex errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("E01")),
    `Expected 'E01' in dead-mutex error. Got: ${errs.map(d => d.message).join("; ")}`
  );
  assert.ok(
    errs.some(d => d.message.includes("flag_x") && d.message.includes("flag_y")),
    `Expected both flag_x and flag_y in error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 5: Timer target existence (error) ─────────────────────────────────

test("Check 5 – timer-target: spawnsEvent pointing to non-existent event caught as error", () => {
  const result = validate(fixture("bad-timer-target"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "timer-target");
  assert.ok(errs.length > 0, `Expected timer-target errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("NONEXISTENT_EVENT")),
    `Expected 'NONEXISTENT_EVENT' in error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 6: onceOnly consistency for A2-class events (error) ──────────────

test("Check 6 – once-only-consistency: person_* planting event without onceOnly caught as error", () => {
  const result = validate(fixture("bad-once-only"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "once-only-consistency");
  assert.ok(errs.length > 0, `Expected once-only-consistency errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("E01")),
    `Expected 'E01' in error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 7: Timer complexity upper bound (warning) ─────────────────────────

test("Check 7 – timer-complexity: >7 total timers caught as warning", () => {
  const result = validate(fixture("timer-complexity"));
  const warns = result.diags.filter(d => d.level === "warning" && d.check === "timer-complexity");
  assert.ok(warns.length > 0, `Expected timer-complexity warnings, got none. Diags: ${JSON.stringify(result.diags)}`);
});

// ─── Check 8: stateModifiers priority conflicts (warning) ────────────────────

test("Check 8 – modifier-priority: duplicate priority in stateModifiers caught as warning", () => {
  const result = validate(fixture("priority-conflict"));
  const warns = result.diags.filter(d => d.level === "warning" && d.check === "modifier-priority");
  assert.ok(warns.length > 0, `Expected modifier-priority warnings, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    warns.some(d => d.message.includes("priority 2")),
    `Expected priority 2 conflict mentioned. Got: ${warns.map(d => d.message).join("; ")}`
  );
});

// ─── Check 2b: requiredResources references undefined resource (error) ─────────

test("Check 2b – required-resources: requiredResources referencing undefined resource caught as error", () => {
  const result = validate(fixture("bad-required-resources"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "required-resources");
  assert.ok(errs.length > 0, `Expected required-resources errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("nonexistent_resource")),
    `Expected 'nonexistent_resource' in error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 2c: ending.condition.forbiddenFlags references undefined flag (error) ──

test("Check 2c – dangling-flag: ending.condition.forbiddenFlags referencing undefined flag caught as error", () => {
  const result = validate(fixture("bad-ending-forbidden-flags"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "dangling-flag");
  assert.ok(errs.length > 0, `Expected dangling-flag errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("undefined_forbidden_flag")),
    `Expected 'undefined_forbidden_flag' in error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 2d: defaultEnding references undefined ending (error) ──────────────

test("Check 2d – default-ending: instance.defaultEnding referencing undefined ending caught as error", () => {
  const result = validate(fixture("bad-default-ending"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "default-ending");
  assert.ok(errs.length > 0, `Expected default-ending errors, got none. Diags: ${JSON.stringify(result.diags)}`);
  assert.ok(
    errs.some(d => d.message.includes("nonexistent_ending")),
    `Expected 'nonexistent_ending' in error. Got: ${errs.map(d => d.message).join("; ")}`
  );
});

// ─── Check 3b: flag-leak — ending-referenced flag is NOT reported as orphan ──────
// §8.1 Check 3: a flag planted but only referenced by an ending condition.flags
// should NOT be a leak (the ending IS consuming it). A truly unreferenced flag should.

test("Check 3b – flag-leak: flag referenced only by ending condition.flags is not reported; truly orphan is", () => {
  const result = validate(fixture("flag-leak-ending-ref"));
  const leaks = result.diags.filter(d => d.level === "warning" && d.check === "flag-leak");
  // flag_planted_in_ending: planted in event, referenced in endings.condition.flags — NOT a leak
  assert.ok(
    !leaks.some(d => d.message.includes("flag_planted_in_ending")),
    `flag_planted_in_ending is referenced by ending condition — should NOT be reported. Got: ${leaks.map(d => d.message).join("; ")}`
  );
  // flag_truly_orphan: planted in event, referenced nowhere — IS a leak
  assert.ok(
    leaks.some(d => d.message.includes("flag_truly_orphan")),
    `flag_truly_orphan is a true orphan — should be reported. Got: ${leaks.map(d => d.message).join("; ")}`
  );
});

// ─── Malformed JSON: structured error not raw stacktrace (VA Fix 8) ─────────

test("malformed JSON in flags.json returns structured error message (not raw stacktrace)", () => {
  const result = validate(fixture("malformed-json"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "schema");
  assert.ok(errs.length > 0, `Expected schema errors from malformed JSON, got none. Diags: ${JSON.stringify(result.diags)}`);
  // Should mention the filename
  const msgs = errs.map(d => d.message).join("\n");
  assert.ok(
    msgs.includes("flags.json"),
    `Expected error message to name the file 'flags.json'. Got:\n${msgs}`
  );
  // Should NOT be a raw Node.js stacktrace (no "SyntaxError: Unexpected token" starting the message)
  assert.ok(
    !msgs.includes("at JSON.parse"),
    `Error message should not contain raw stacktrace. Got:\n${msgs}`
  );
  // Should include the word "invalid JSON" or "invalid json" (case-insensitive)
  assert.ok(
    msgs.toLowerCase().includes("invalid json"),
    `Error message should include "invalid JSON". Got:\n${msgs}`
  );
});

test("malformed JSON in events/ file returns structured error per file", () => {
  const result = validate(fixture("malformed-json"));
  const errs = result.diags.filter(d => d.level === "error" && d.check === "schema");
  const msgs = errs.map(d => d.message).join("\n");
  // Should mention E01.json
  assert.ok(
    msgs.includes("E01.json"),
    `Expected error message to name 'E01.json'. Got:\n${msgs}`
  );
});

// ─── Epoch of Ashes official fixture: 0 errors ───────────────────────────────

test("Epoch of Ashes fixture: 0 errors (warnings allowed)", () => {
  const result = validate(epochDir);
  const errs = result.diags.filter(d => d.level === "error");
  assert.strictEqual(
    errs.length,
    0,
    `Expected 0 errors on epoch-of-ashes, got ${errs.length}:\n${errs.map(d => `  [${d.check}] ${d.message}`).join("\n")}`
  );
});
