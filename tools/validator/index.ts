#!/usr/bin/env node
/**
 * Ψ-Field Content Validator
 * Implements §8.1 all 8 checks.
 * Usage: npm run validate -- content/<instance-dir>
 */

import { readFileSync, readdirSync, statSync } from "fs";
import { join, resolve } from "path";

// ─── Types (mirroring §7 Schema) ───────────────────────────────────────────

interface Flag {
  id: string;
  name: string;
  group: string;
  mutex: string[];
  description?: string;
}

interface ResourceDef {
  name: string;
  initial: number;
  zeroConsequence: string | null;
  maxConsequence?: string | null;
}

interface Instance {
  id: string;
  name: string;
  maxCycle: number;
  resources: Record<string, ResourceDef>;
  defaultEnding?: string;
}

interface Timer {
  id: string;
  flag: string;
  delayCycles: number;
  spawnsEvent: string;
  cancelledByFlags: string[];
}

interface Choice {
  id: string;
  label: string;
  effects: Record<string, number>;
  plantsFlags: string[];
  removesFlags: string[];
  timers: Timer[];
  consequence: {
    base: string;
    modifiers: Record<string, string>;
  };
}

interface StateModifier {
  flag: string;
  priority: number;
  text: string;
}

interface ComboOverride {
  flags: string[];
  text: string;
}

interface Event {
  id: string;
  type: "seed" | "reactive" | "compound";
  baseProbability: number;
  cycleRange?: [number, number] | null;
  onceOnly: boolean;
  tension: "high" | "mid" | "low" | "rest";
  requiredFlags: string[];
  requiredResources?: Record<string, { gte?: number; lte?: number }>;
  forbiddenFlags: string[];
  probabilityModifiers: Record<string, number>;
  frame: string;
  stateModifiers: StateModifier[];
  comboOverrides: ComboOverride[];
  choices: Choice[];
}

interface EndingCondition {
  flags?: string[];
  resources?: Record<string, { gte?: number; lte?: number }>;
  resourceCollapse?: string;
  forbiddenFlags?: string[];
}

interface Ending {
  id: string;
  name: string;
  condition: EndingCondition;
  tone: string;
  text: string;
  _note?: string;  // fixture annotation field, not in schema but allowed in endings array
}

// ─── Diagnostic ────────────────────────────────────────────────────────────

interface Diag {
  level: "error" | "warning";
  check: string;
  message: string;
}

// ─── Schema validation (Check 1) ───────────────────────────────────────────

function validateFlagSchema(flag: unknown, idx: number): Diag[] {
  const diags: Diag[] = [];
  const f = flag as Record<string, unknown>;
  const loc = `flags[${idx}]`;
  if (typeof f.id !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: 'id' must be string` });
  if (typeof f.name !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: 'name' must be string` });
  if (typeof f.group !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: 'group' must be string` });
  if (!Array.isArray(f.mutex)) diags.push({ level: "error", check: "schema", message: `${loc}: 'mutex' must be array` });
  return diags;
}

function validateTimerSchema(t: unknown, loc: string): Diag[] {
  const diags: Diag[] = [];
  const timer = t as Record<string, unknown>;
  if (typeof timer.id !== "string") diags.push({ level: "error", check: "schema", message: `${loc}.id must be string` });
  if (typeof timer.flag !== "string") diags.push({ level: "error", check: "schema", message: `${loc}.flag must be string` });
  if (typeof timer.delayCycles !== "number" || timer.delayCycles < 1 || timer.delayCycles > 4)
    diags.push({ level: "error", check: "schema", message: `${loc}.delayCycles must be integer 1-4` });
  if (typeof timer.spawnsEvent !== "string") diags.push({ level: "error", check: "schema", message: `${loc}.spawnsEvent must be string` });
  if (!Array.isArray(timer.cancelledByFlags)) diags.push({ level: "error", check: "schema", message: `${loc}.cancelledByFlags must be array` });
  return diags;
}

function validateEventSchema(ev: unknown, idx: number): Diag[] {
  const diags: Diag[] = [];
  const e = ev as Record<string, unknown>;
  const loc = `events[${idx}](${e.id ?? "?"})`;

  const requiredStr = ["id", "type", "frame"];
  for (const k of requiredStr) {
    if (typeof e[k] !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: '${k}' must be string` });
  }
  const validTypes = ["seed", "reactive", "compound"];
  if (typeof e.type === "string" && !validTypes.includes(e.type))
    diags.push({ level: "error", check: "schema", message: `${loc}: 'type' must be seed|reactive|compound` });
  if (typeof e.baseProbability !== "number" || e.baseProbability < 0 || e.baseProbability > 100)
    diags.push({ level: "error", check: "schema", message: `${loc}: 'baseProbability' must be 0-100` });
  if (typeof e.onceOnly !== "boolean")
    diags.push({ level: "error", check: "schema", message: `${loc}: 'onceOnly' must be boolean` });
  const validTensions = ["high", "mid", "low", "rest"];
  if (typeof e.tension !== "string" || !validTensions.includes(e.tension))
    diags.push({ level: "error", check: "schema", message: `${loc}: 'tension' must be high|mid|low|rest` });
  const requiredArrays = ["requiredFlags", "forbiddenFlags", "stateModifiers", "comboOverrides", "choices"];
  for (const k of requiredArrays) {
    if (!Array.isArray(e[k])) diags.push({ level: "error", check: "schema", message: `${loc}: '${k}' must be array` });
  }
  if (typeof e.probabilityModifiers !== "object" || Array.isArray(e.probabilityModifiers) || e.probabilityModifiers === null)
    diags.push({ level: "error", check: "schema", message: `${loc}: 'probabilityModifiers' must be object` });

  // Validate stateModifiers
  if (Array.isArray(e.stateModifiers)) {
    (e.stateModifiers as unknown[]).forEach((sm, si) => {
      const s = sm as Record<string, unknown>;
      const sloc = `${loc}.stateModifiers[${si}]`;
      if (typeof s.flag !== "string") diags.push({ level: "error", check: "schema", message: `${sloc}.flag must be string` });
      if (typeof s.priority !== "number") diags.push({ level: "error", check: "schema", message: `${sloc}.priority must be number` });
      if (typeof s.text !== "string") diags.push({ level: "error", check: "schema", message: `${sloc}.text must be string` });
    });
  }

  // Validate choices
  if (Array.isArray(e.choices)) {
    (e.choices as unknown[]).forEach((ch, ci) => {
      const c = ch as Record<string, unknown>;
      const cloc = `${loc}.choices[${ci}]`;
      if (typeof c.id !== "string") diags.push({ level: "error", check: "schema", message: `${cloc}.id must be string` });
      if (typeof c.label !== "string") diags.push({ level: "error", check: "schema", message: `${cloc}.label must be string` });
      if (typeof c.effects !== "object" || Array.isArray(c.effects) || c.effects === null)
        diags.push({ level: "error", check: "schema", message: `${cloc}.effects must be object` });
      if (!Array.isArray(c.plantsFlags)) diags.push({ level: "error", check: "schema", message: `${cloc}.plantsFlags must be array` });
      if (!Array.isArray(c.removesFlags)) diags.push({ level: "error", check: "schema", message: `${cloc}.removesFlags must be array` });
      if (!Array.isArray(c.timers)) diags.push({ level: "error", check: "schema", message: `${cloc}.timers must be array` });
      if (typeof c.consequence !== "object" || Array.isArray(c.consequence) || c.consequence === null)
        diags.push({ level: "error", check: "schema", message: `${cloc}.consequence must be object` });
      else {
        const cons = c.consequence as Record<string, unknown>;
        if (typeof cons.base !== "string") diags.push({ level: "error", check: "schema", message: `${cloc}.consequence.base must be string` });
        if (typeof cons.modifiers !== "object" || Array.isArray(cons.modifiers))
          diags.push({ level: "error", check: "schema", message: `${cloc}.consequence.modifiers must be object` });
      }
      if (Array.isArray(c.timers)) {
        (c.timers as unknown[]).forEach((t, ti) =>
          diags.push(...validateTimerSchema(t, `${cloc}.timers[${ti}]`))
        );
      }
    });
  }

  return diags;
}

function validateEndingSchema(en: unknown, idx: number): Diag[] {
  const diags: Diag[] = [];
  const e = en as Record<string, unknown>;
  const loc = `endings[${idx}](${e.id ?? "?"})`;
  if (typeof e.id !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: 'id' must be string` });
  if (typeof e.name !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: 'name' must be string` });
  if (typeof e.tone !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: 'tone' must be string` });
  if (typeof e.text !== "string") diags.push({ level: "error", check: "schema", message: `${loc}: 'text' must be string` });
  if (typeof e.condition !== "object" || Array.isArray(e.condition) || e.condition === null)
    diags.push({ level: "error", check: "schema", message: `${loc}: 'condition' must be object` });
  return diags;
}

// ─── Load instance data ─────────────────────────────────────────────────────

function loadJson<T>(path: string): T {
  const raw = readFileSync(path, "utf-8");
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Throw a structured error that loadInstance can catch and convert to a Diag
    throw new JsonParseError(path, msg);
  }
}

class JsonParseError extends Error {
  constructor(public readonly filePath: string, public readonly parseMessage: string) {
    super(`Invalid JSON in '${filePath}': ${parseMessage}`);
    this.name = "JsonParseError";
  }
}

function loadInstance(dir: string): {
  instance: Instance;
  flags: Flag[];
  events: Event[];
  endings: Ending[];
  diags: Diag[];
} {
  const diags: Diag[] = [];
  let instance!: Instance;
  let flagsRaw: unknown[] = [];
  let endingsRaw: unknown[] = [];

  // Helper: load a single file, push structured error on parse failure
  function tryLoad<T>(filePath: string, fallback: T): T {
    try {
      return loadJson<T>(filePath);
    } catch (err) {
      if (err instanceof JsonParseError) {
        const relPath = filePath.replace(dir + "/", "");
        diags.push({
          level: "error",
          check: "schema",
          message: `ERROR [schema] ${relPath}: invalid JSON — ${err.parseMessage}`,
        });
      } else {
        const relPath = filePath.replace(dir + "/", "");
        diags.push({ level: "error", check: "schema", message: `ERROR [schema] ${relPath}: file unreadable` });
      }
      return fallback;
    }
  }

  instance = tryLoad<Instance>(join(dir, "instance.json"), {} as Instance);
  flagsRaw = tryLoad<unknown[]>(join(dir, "flags.json"), []);
  endingsRaw = tryLoad<unknown[]>(join(dir, "endings.json"), []);

  // Load events from events/ directory
  const eventsDir = join(dir, "events");
  let eventsRaw: unknown[] = [];
  try {
    const files = readdirSync(eventsDir).filter(f => f.endsWith(".json")).sort();
    for (const f of files) {
      try {
        eventsRaw.push(loadJson(join(eventsDir, f)));
      } catch (err) {
        if (err instanceof JsonParseError) {
          diags.push({
            level: "error",
            check: "schema",
            message: `ERROR [schema] events/${f}: invalid JSON — ${err.parseMessage}`,
          });
        } else {
          diags.push({ level: "error", check: "schema", message: `ERROR [schema] events/${f}: file unreadable` });
        }
      }
    }
  } catch {
    diags.push({ level: "error", check: "schema", message: "events/ directory missing or unreadable" });
  }

  // Schema validation
  flagsRaw.forEach((f, i) => diags.push(...validateFlagSchema(f, i)));
  eventsRaw.forEach((e, i) => diags.push(...validateEventSchema(e, i)));
  // Filter out _note fields from endings before schema check
  endingsRaw.forEach((e, i) => {
    const stripped = { ...(e as Record<string, unknown>) };
    delete stripped._note;
    diags.push(...validateEndingSchema(stripped, i));
  });

  return {
    instance,
    flags: flagsRaw as Flag[],
    events: eventsRaw as Event[],
    endings: endingsRaw as Ending[],
    diags,
  };
}

// ─── Check 2: Dangling flags (error) ────────────────────────────────────────

function checkDanglingFlags(flags: Flag[], events: Event[], endings: Ending[]): Diag[] {
  const defined = new Set(flags.map(f => f.id));
  const diags: Diag[] = [];

  function checkRef(flagId: string, loc: string) {
    if (!defined.has(flagId)) {
      diags.push({ level: "error", check: "dangling-flag", message: `Flag '${flagId}' referenced in ${loc} is not defined` });
    }
  }

  for (const ev of events) {
    const eloc = `event '${ev.id}'`;
    for (const f of ev.requiredFlags) checkRef(f, `${eloc}.requiredFlags`);
    for (const f of ev.forbiddenFlags) checkRef(f, `${eloc}.forbiddenFlags`);
    for (const f of Object.keys(ev.probabilityModifiers)) checkRef(f, `${eloc}.probabilityModifiers`);
    for (const sm of ev.stateModifiers) checkRef(sm.flag, `${eloc}.stateModifiers`);
    for (const co of (ev.comboOverrides ?? [])) {
      for (const f of co.flags) checkRef(f, `${eloc}.comboOverrides`);
    }
    for (const ch of ev.choices) {
      const cloc = `${eloc}.choice '${ch.id}'`;
      for (const f of ch.plantsFlags) checkRef(f, `${cloc}.plantsFlags`);
      for (const f of ch.removesFlags) checkRef(f, `${cloc}.removesFlags`);
      for (const f of Object.keys(ch.consequence.modifiers ?? {})) checkRef(f, `${cloc}.consequence.modifiers`);
      for (const t of ch.timers) {
        checkRef(t.flag, `${cloc}.timers[${t.id}].flag`);
        for (const f of t.cancelledByFlags) checkRef(f, `${cloc}.timers[${t.id}].cancelledByFlags`);
      }
    }
  }

  // Check ending.condition.forbiddenFlags
  for (const en of endings) {
    const eloc = `ending '${en.id}'`;
    for (const f of (en.condition.forbiddenFlags ?? [])) {
      checkRef(f, `${eloc}.condition.forbiddenFlags`);
    }
  }

  return diags;
}

// ─── Check 2b: requiredResources resource names exist in instance (error) ────

function checkRequiredResources(instance: Instance, events: Event[]): Diag[] {
  const defined = new Set(Object.keys(instance.resources));
  const diags: Diag[] = [];
  for (const ev of events) {
    if (!ev.requiredResources) continue;
    for (const resId of Object.keys(ev.requiredResources)) {
      if (!defined.has(resId)) {
        diags.push({
          level: "error",
          check: "required-resources",
          message: `Event '${ev.id}'.requiredResources references resource '${resId}' which is not defined in instance.resources`,
        });
      }
    }
  }
  return diags;
}

// ─── Check 2c: defaultEnding must reference a defined ending (error) ─────────

function checkDefaultEnding(instance: Instance, endings: Ending[]): Diag[] {
  const diags: Diag[] = [];
  if (!instance.defaultEnding) return diags;
  const endingIds = new Set(endings.map(e => e.id));
  if (!endingIds.has(instance.defaultEnding)) {
    diags.push({
      level: "error",
      check: "default-ending",
      message: `instance.defaultEnding '${instance.defaultEnding}' is not defined in endings`,
    });
  }
  return diags;
}

// ─── Check 3: Flag leak (warning) ───────────────────────────────────────────

function checkFlagLeak(flags: Flag[], events: Event[], endings: Ending[]): Diag[] {
  const diags: Diag[] = [];
  const planted = new Set<string>();
  const removed = new Set<string>();
  const referenced = new Set<string>();

  for (const ev of events) {
    for (const f of ev.requiredFlags) referenced.add(f);
    for (const f of ev.forbiddenFlags) referenced.add(f);
    for (const f of Object.keys(ev.probabilityModifiers)) referenced.add(f);
    for (const sm of ev.stateModifiers) referenced.add(sm.flag);
    for (const ch of ev.choices) {
      for (const f of ch.plantsFlags) planted.add(f);
      for (const f of ch.removesFlags) removed.add(f);
      for (const f of Object.keys(ch.consequence.modifiers ?? {})) referenced.add(f);
      for (const t of ch.timers) {
        referenced.add(t.flag);
        for (const f of t.cancelledByFlags) referenced.add(f);
      }
    }
  }

  // Also count ending condition flags and forbiddenFlags as references
  for (const en of endings) {
    for (const f of (en.condition.flags ?? [])) referenced.add(f);
    for (const f of (en.condition.forbiddenFlags ?? [])) referenced.add(f);
  }

  for (const flag of flags) {
    if (planted.has(flag.id) && !removed.has(flag.id) && !referenced.has(flag.id)) {
      diags.push({
        level: "warning",
        check: "flag-leak",
        message: `Flag '${flag.id}' is planted but never removed and never referenced by any event or ending — potential orphan`,
      });
    }
  }
  return diags;
}

// ─── Check 4: Dead event mutex contradiction (error) ────────────────────────

function checkDeadEventMutex(flags: Flag[], events: Event[]): Diag[] {
  const diags: Diag[] = [];
  // Build mutex map: flagId -> set of mutually exclusive flagIds
  const mutexMap = new Map<string, Set<string>>();
  for (const flag of flags) {
    if (!mutexMap.has(flag.id)) mutexMap.set(flag.id, new Set());
    for (const m of flag.mutex) {
      mutexMap.get(flag.id)!.add(m);
      if (!mutexMap.has(m)) mutexMap.set(m, new Set());
      mutexMap.get(m)!.add(flag.id);
    }
  }

  for (const ev of events) {
    if (ev.requiredFlags.length < 2) continue;
    // Check every pair in requiredFlags for mutex contradiction
    for (let i = 0; i < ev.requiredFlags.length; i++) {
      for (let j = i + 1; j < ev.requiredFlags.length; j++) {
        const a = ev.requiredFlags[i];
        const b = ev.requiredFlags[j];
        const aExcludes = mutexMap.get(a);
        if (aExcludes?.has(b)) {
          diags.push({
            level: "error",
            check: "dead-event-mutex",
            message: `Event '${ev.id}' requires both '${a}' and '${b}', but they are mutex — event can never trigger`,
          });
        }
      }
    }
  }
  return diags;
}

// ─── Check 5: Timer target exists (error) ───────────────────────────────────

function checkTimerTargets(events: Event[]): Diag[] {
  const eventIds = new Set(events.map(e => e.id));
  const diags: Diag[] = [];
  for (const ev of events) {
    for (const ch of ev.choices) {
      for (const t of ch.timers) {
        if (!eventIds.has(t.spawnsEvent)) {
          diags.push({
            level: "error",
            check: "timer-target",
            message: `Timer '${t.id}' in event '${ev.id}'.choice '${ch.id}' spawns event '${t.spawnsEvent}' which does not exist`,
          });
        }
      }
    }
  }
  return diags;
}

// ─── Check 6: onceOnly consistency for A2-class events (error) ──────────────
// A2-class = events that have 'person_encountered' in their plantsFlags
// (character encounter events must be onceOnly per §8.1 rule 6 and §11.1 design)

function checkOnceOnlyConsistency(events: Event[]): Diag[] {
  const diags: Diag[] = [];
  // An event is "A2-class" if any of its choices plant a flag in the 'node' group
  // or if the event's forbiddenFlags imply it's a character encounter type.
  // Per §8.1: "A2 類事件（角色遭遇）必須 onceOnly"
  // We identify A2-class by the presence of person_* flags in plantsFlags,
  // OR by events that have forbiddenFlags that are 'node' group flags
  // (since PF-E04 plants 'person_encountered' and must be onceOnly).
  // For the general validator, we check: if any choice plants a flag
  // whose name contains "person_" OR whose effects suggest a one-time character meeting,
  // the event should be onceOnly.
  // More robustly: we check events that have 'person_encountered' in plantsFlags of any choice.
  for (const ev of events) {
    const plantsPersonFlag = ev.choices.some(ch =>
      ch.plantsFlags.some(f => f.startsWith("person_"))
    );
    // Also check if event is in forbiddenFlags of other events with person_ flags (encounter guard)
    if (plantsPersonFlag && !ev.onceOnly) {
      diags.push({
        level: "error",
        check: "once-only-consistency",
        message: `Event '${ev.id}' plants a 'person_*' flag (A2-class character encounter) but is not marked onceOnly`,
      });
    }
  }
  return diags;
}

// ─── Check 7: Timer complexity upper bound (warning) ────────────────────────
// §6.2: simultaneous active timers ≤ 7; single timer delay ≤ 4 Cycles
// We check: in any single event's choices, total timers plantable ≤ 7
// (static upper bound — dynamic tracking belongs in the engine)

function checkTimerComplexity(events: Event[]): Diag[] {
  const diags: Diag[] = [];
  // Count max timers that could be active at once across all choices of all events
  // (pessimistic: all timers from all choices ever taken)
  let totalMaxTimers = 0;
  const allTimers: { eventId: string; choiceId: string; timer: Timer }[] = [];

  for (const ev of events) {
    for (const ch of ev.choices) {
      for (const t of ch.timers) {
        allTimers.push({ eventId: ev.id, choiceId: ch.id, timer: t });
        totalMaxTimers++;
        // Note: delayCycles > 4 is already caught as an ERROR in Check 1 (validateTimerSchema),
        // so no duplicate warning is needed here.
      }
    }
  }

  if (totalMaxTimers > 7) {
    diags.push({
      level: "warning",
      check: "timer-complexity",
      message: `Instance has ${totalMaxTimers} total timer slots across all choices; if many fire simultaneously active timers could exceed §6.2 limit of 7 — review timer concentration`,
    });
  }
  return diags;
}

// ─── Check 8: stateModifiers priority conflicts (warning) ───────────────────

function checkModifierPriorityConflicts(events: Event[]): Diag[] {
  const diags: Diag[] = [];
  for (const ev of events) {
    const prioritySeen = new Map<number, string[]>();
    for (const sm of ev.stateModifiers) {
      if (sm.priority === undefined || sm.priority === null) {
        diags.push({
          level: "warning",
          check: "modifier-priority",
          message: `Event '${ev.id}' has stateModifier for flag '${sm.flag}' with missing priority`,
        });
        continue;
      }
      if (!prioritySeen.has(sm.priority)) prioritySeen.set(sm.priority, []);
      prioritySeen.get(sm.priority)!.push(sm.flag);
    }
    for (const [pri, flags] of prioritySeen) {
      if (flags.length > 1) {
        diags.push({
          level: "warning",
          check: "modifier-priority",
          message: `Event '${ev.id}' has stateModifiers with duplicate priority ${pri} for flags: [${flags.join(", ")}] — ordering is ambiguous`,
        });
      }
    }
  }
  return diags;
}

// ─── Main validate function ──────────────────────────────────────────────────

function validate(instanceDir: string): { diags: Diag[]; errorCount: number; warningCount: number } {
  const dir = resolve(instanceDir);
  console.log(`\nValidating: ${dir}\n`);

  let { instance, flags, events, endings, diags } = loadInstance(dir);

  // Run all checks (original 8 + new 2b/2c for schema extensions)
  diags.push(...checkDanglingFlags(flags, events, endings));
  diags.push(...checkRequiredResources(instance, events));
  diags.push(...checkDefaultEnding(instance, endings));
  diags.push(...checkFlagLeak(flags, events, endings));
  diags.push(...checkDeadEventMutex(flags, events));
  diags.push(...checkTimerTargets(events));
  diags.push(...checkOnceOnlyConsistency(events));
  diags.push(...checkTimerComplexity(events));
  diags.push(...checkModifierPriorityConflicts(events));

  // Report
  const errors = diags.filter(d => d.level === "error");
  const warnings = diags.filter(d => d.level === "warning");

  for (const d of errors) {
    console.log(`ERROR  [${d.check}] ${d.message}`);
  }
  for (const d of warnings) {
    console.log(`WARN   [${d.check}] ${d.message}`);
  }

  console.log(`\nResult: ${errors.length} error(s), ${warnings.length} warning(s)`);
  return { diags, errorCount: errors.length, warningCount: warnings.length };
}

export { validate, type Diag };

// ─── CLI entry point ─────────────────────────────────────────────────────────
// Only run when invoked directly (not when imported by tests)

const isMain = process.argv[1] != null &&
  (process.argv[1].endsWith("validator/index.ts") || process.argv[1].endsWith("validator/index.js"));

if (isMain) {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error("Usage: npm run validate -- <content/instance-dir>");
    process.exit(1);
  }
  const { errorCount } = validate(args[0]);
  process.exit(errorCount > 0 ? 1 : 0);
}
