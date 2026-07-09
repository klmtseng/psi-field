/**
 * Unit tests for engine/assembly — assembleText
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { assembleText } from "../assembly/index.js";
import type { Event, Choice } from "../types.js";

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
    frame: "The frame text.",
    stateModifiers: [],
    comboOverrides: [],
    choices: [],
    ...overrides,
  };
}

function makeChoice(overrides: Partial<Choice> = {}): Choice {
  return {
    id: "A",
    label: "Do it",
    effects: {},
    plantsFlags: [],
    removesFlags: [],
    timers: [],
    consequence: { base: "Consequence base.", modifiers: {} },
    ...overrides,
  };
}

test("assembly: frame always included", () => {
  const result = assembleText({
    event: makeEvent({ frame: "Frame text here." }),
    choice: makeChoice(),
    activeFlags: new Set(),
  });
  assert.ok(result.full.includes("Frame text here."));
  assert.strictEqual(result.frame, "Frame text here.");
});

test("assembly: consequence base always included", () => {
  const result = assembleText({
    event: makeEvent(),
    choice: makeChoice({ consequence: { base: "The outcome.", modifiers: {} } }),
    activeFlags: new Set(),
  });
  assert.ok(result.full.includes("The outcome."));
});

test("assembly: state modifier appended when its flag is active", () => {
  const result = assembleText({
    event: makeEvent({
      stateModifiers: [{ flag: "flag_a", priority: 1, text: "Modifier A text." }],
    }),
    choice: makeChoice(),
    activeFlags: new Set(["flag_a"]),
  });
  assert.ok(result.stateModifierTexts.includes("Modifier A text."), "modifier text in list");
  assert.ok(result.full.includes("Modifier A text."), "modifier text in full");
});

test("assembly: state modifier NOT appended when flag is inactive", () => {
  const result = assembleText({
    event: makeEvent({
      stateModifiers: [{ flag: "flag_a", priority: 1, text: "Modifier A text." }],
    }),
    choice: makeChoice(),
    activeFlags: new Set(),
  });
  assert.ok(!result.stateModifierTexts.includes("Modifier A text."));
  assert.ok(!result.full.includes("Modifier A text."));
});

test("assembly: modifiers sorted by priority descending", () => {
  const result = assembleText({
    event: makeEvent({
      stateModifiers: [
        { flag: "low_pri",  priority: 1, text: "Low priority." },
        { flag: "high_pri", priority: 3, text: "High priority." },
        { flag: "mid_pri",  priority: 2, text: "Mid priority." },
      ],
    }),
    choice: makeChoice(),
    activeFlags: new Set(["low_pri", "high_pri", "mid_pri"]),
  });
  assert.deepEqual(result.stateModifierTexts, [
    "High priority.",
    "Mid priority.",
    "Low priority.",
  ]);
});

test("assembly: max 3 state modifiers even when more are active", () => {
  const result = assembleText({
    event: makeEvent({
      stateModifiers: [
        { flag: "f1", priority: 4, text: "Text 1." },
        { flag: "f2", priority: 3, text: "Text 2." },
        { flag: "f3", priority: 2, text: "Text 3." },
        { flag: "f4", priority: 1, text: "Text 4." },
      ],
    }),
    choice: makeChoice(),
    activeFlags: new Set(["f1", "f2", "f3", "f4"]),
  });
  assert.strictEqual(result.stateModifierTexts.length, 3);
  // Top 3 by priority
  assert.ok(result.stateModifierTexts.includes("Text 1."));
  assert.ok(result.stateModifierTexts.includes("Text 2."));
  assert.ok(result.stateModifierTexts.includes("Text 3."));
  assert.ok(!result.stateModifierTexts.includes("Text 4."));
});

test("assembly: comboOverride used when all combo flags are active", () => {
  const result = assembleText({
    event: makeEvent({
      stateModifiers: [
        { flag: "f1", priority: 2, text: "Individual f1." },
        { flag: "f2", priority: 1, text: "Individual f2." },
      ],
      comboOverrides: [
        { flags: ["f1", "f2"], text: "Combo override text." },
      ],
    }),
    choice: makeChoice(),
    activeFlags: new Set(["f1", "f2"]),
  });
  assert.ok(result.stateModifierTexts.includes("Combo override text."), "combo text present");
  assert.ok(!result.stateModifierTexts.includes("Individual f1."), "individual replaced by combo");
  assert.ok(!result.stateModifierTexts.includes("Individual f2."), "individual replaced by combo");
});

test("assembly: comboOverride NOT used when not all combo flags active", () => {
  const result = assembleText({
    event: makeEvent({
      stateModifiers: [
        { flag: "f1", priority: 2, text: "Individual f1." },
      ],
      comboOverrides: [
        { flags: ["f1", "f2"], text: "Combo override text." },
      ],
    }),
    choice: makeChoice(),
    activeFlags: new Set(["f1"]), // f2 missing
  });
  assert.ok(!result.stateModifierTexts.includes("Combo override text."));
  assert.ok(result.stateModifierTexts.includes("Individual f1."));
});

test("assembly: consequence modifier appended when flag active", () => {
  const result = assembleText({
    event: makeEvent(),
    choice: makeChoice({
      consequence: {
        base: "Base.",
        modifiers: { flag_a: " Extra detail." },
      },
    }),
    activeFlags: new Set(["flag_a"]),
  });
  assert.ok(result.consequenceText.includes("Base."));
  assert.ok(result.consequenceText.includes("Extra detail."));
});

test("assembly: consequence modifier NOT appended when flag inactive", () => {
  const result = assembleText({
    event: makeEvent(),
    choice: makeChoice({
      consequence: {
        base: "Base.",
        modifiers: { flag_a: " Extra detail." },
      },
    }),
    activeFlags: new Set(),
  });
  assert.ok(result.consequenceText.includes("Base."));
  assert.ok(!result.consequenceText.includes("Extra detail."));
});

test("assembly: character reaction included with correct template", () => {
  const result = assembleText({
    event: makeEvent(),
    choice: makeChoice(),
    activeFlags: new Set(),
    characters: [{
      id: "char_x",
      name: "X",
      reactions: { default: "Default reaction." },
      memoryRules: {},
    }],
    characterMemory: {},
  });
  assert.ok(result.characterReactionTexts.some(t => t.includes("Default reaction.")));
  assert.ok(result.full.includes("Default reaction."));
});

test("assembly: character cold reaction after refusal", () => {
  const result = assembleText({
    event: makeEvent(),
    choice: makeChoice(),
    activeFlags: new Set(),
    characters: [{
      id: "char_x",
      name: "X",
      reactions: { default: "Default.", low_trust: "Cold response." },
      memoryRules: { coldAfterRefusal: true },
    }],
    characterMemory: {
      char_x: {
        lastInteractionCycle: 3,
        lastOutcome: "refusal",
        consecutiveSupport: 0,
        consecutiveRefusal: 1,
      },
    },
  });
  assert.ok(result.characterReactionTexts.some(t => t.includes("Cold response.")));
});

test("assembly: no characters → empty characterReactionTexts", () => {
  const result = assembleText({
    event: makeEvent(),
    choice: makeChoice(),
    activeFlags: new Set(),
  });
  assert.strictEqual(result.characterReactionTexts.length, 0);
});

test("assembly: full text joins all parts with double newline", () => {
  const result = assembleText({
    event: makeEvent({ frame: "Frame." }),
    choice: makeChoice({ consequence: { base: "Consequence.", modifiers: {} } }),
    activeFlags: new Set(),
  });
  // Should have frame + consequence joined by \n\n
  assert.ok(result.full.includes("Frame.\n\nConsequence."));
});
