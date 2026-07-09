/**
 * engine/assembly — Four-Layer Text Assembler (§6.5 / §6.6)
 *
 * Layer 1: Frame — fixed context string, always included.
 * Layer 2: StateModifiers — sorted by priority (descending), max 3 appended;
 *          comboOverrides: if all flags in a combo are active, that combo's
 *          text replaces the individual modifier segments for those flags.
 * Layer 3: CharacterReactions — per-character template selected by relationship
 *          value + flags + memory (§6.6). Skipped if no characters defined.
 * Layer 4: Consequence — base + active-flag modifier appended.
 *
 * Zero runtime text generation — this module only concatenates pre-written
 * strings from the content bundle.
 */

import type {
  Event,
  Choice,
  StateModifier,
  CharacterMemory,
} from "../types.js";

export interface Character {
  id: string;
  name: string;
  reactions: Record<string, string>;
  memoryRules: {
    coldAfterRefusal?: boolean;
    warmAfterSupport?: number;
  };
}

export interface AssemblyInput {
  event: Event;
  choice: Choice;
  activeFlags: Set<string>;
  characters?: Character[];
  characterMemory?: Record<string, CharacterMemory>;
}

export interface AssembledText {
  frame: string;
  stateModifierTexts: string[];    // the chosen Layer 2 segments
  characterReactionTexts: string[]; // Layer 3 (may be empty)
  consequenceText: string;          // Layer 4
  full: string;                     // all parts joined with \n\n
}

const MAX_STATE_MODIFIERS = 3;

export function assembleText(input: AssemblyInput): AssembledText {
  const { event, choice, activeFlags, characters = [], characterMemory = {} } = input;

  // ── Layer 1: Frame ──────────────────────────────────────────────────────
  const frame = event.frame;

  // ── Layer 2: StateModifiers ──────────────────────────────────────────────
  //   a) Check comboOverrides first: if all flags in a combo are active,
  //      use the combo text and skip individual modifiers for those flags.
  //   b) Otherwise collect modifiers for active flags, sort by priority desc,
  //      take top MAX_STATE_MODIFIERS.
  const stateModifierTexts: string[] = [];

  // Find matching comboOverrides (all flags active)
  const matchedComboFlags = new Set<string>();
  for (const combo of event.comboOverrides) {
    if (combo.flags.every(f => activeFlags.has(f))) {
      stateModifierTexts.push(combo.text);
      for (const f of combo.flags) matchedComboFlags.add(f);
    }
  }

  // Individual modifiers — skip flags already covered by a combo
  const eligibleModifiers: StateModifier[] = event.stateModifiers
    .filter(sm => activeFlags.has(sm.flag) && !matchedComboFlags.has(sm.flag))
    .sort((a, b) => b.priority - a.priority); // highest priority first

  // Total budget: 3 segments minus however many combo texts already added
  const budget = MAX_STATE_MODIFIERS - stateModifierTexts.length;
  for (let i = 0; i < budget && i < eligibleModifiers.length; i++) {
    stateModifierTexts.push(eligibleModifiers[i].text);
  }

  // ── Layer 3: CharacterReactions (§6.6) ──────────────────────────────────
  const characterReactionTexts: string[] = [];
  for (const char of characters) {
    const mem = characterMemory[char.id];
    let reactionKey = "default";

    // Memory-based selection
    if (mem) {
      const warmThreshold = char.memoryRules.warmAfterSupport ?? Infinity;
      if (char.memoryRules.coldAfterRefusal && mem.lastOutcome === "refusal") {
        reactionKey = "low_trust";
      } else if (mem.consecutiveSupport >= warmThreshold) {
        reactionKey = "high_trust";
      }
    }

    // Flag-based reactions override memory-based (more specific)
    for (const flagId of activeFlags) {
      const flagKey = `flag:${flagId}`;
      if (flagKey in char.reactions) {
        reactionKey = flagKey;
        break; // take first matching flag reaction
      }
    }

    const reactionText = char.reactions[reactionKey] ?? char.reactions["default"];
    if (reactionText) {
      characterReactionTexts.push(`[${char.name}] ${reactionText}`);
    }
  }

  // ── Layer 4: Consequence ─────────────────────────────────────────────────
  let consequenceText = choice.consequence.base;
  for (const [flagId, modText] of Object.entries(choice.consequence.modifiers)) {
    if (activeFlags.has(flagId)) {
      consequenceText += " " + modText;
    }
  }

  // ── Assemble full text ───────────────────────────────────────────────────
  const parts = [
    frame,
    ...stateModifierTexts,
    ...characterReactionTexts,
    consequenceText,
  ].filter(Boolean);

  return {
    frame,
    stateModifierTexts,
    characterReactionTexts,
    consequenceText,
    full: parts.join("\n\n"),
  };
}
