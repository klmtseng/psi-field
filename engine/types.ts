/**
 * Shared types for the Ψ-Field engine (§7 Schema).
 * Mirrors tools/validator/index.ts types exactly — single source of truth is §7.
 */

export interface Flag {
  id: string;
  name: string;
  group: string;
  mutex: string[];
  description?: string;
}

export interface ResourceDef {
  name: string;
  initial: number;
  zeroConsequence: string | null;
  maxConsequence?: string | null;
}

export interface Instance {
  id: string;
  name: string;
  maxCycle: number;
  resources: Record<string, ResourceDef>;
  /** Ending id to return when maxCycle is reached with no ending satisfied. Absent = null (existing behaviour). */
  defaultEnding?: string;
}

export interface Timer {
  id: string;
  flag: string;
  delayCycles: number;
  spawnsEvent: string;
  cancelledByFlags: string[];
}

export interface Choice {
  id: string;
  label: string;
  effects: Record<string, number>;
  plantsFlags: string[];
  removesFlags: string[];
  timers: Timer[];
  consequence: Consequence;
}

export interface Consequence {
  base: string;
  modifiers: Record<string, string>;
}

export interface StateModifier {
  flag: string;
  priority: number;
  text: string;
}

export interface ComboOverride {
  flags: string[];
  text: string;
}

export interface Event {
  id: string;
  type: "seed" | "reactive" | "compound";
  baseProbability: number;
  cycleRange?: [number, number] | null;
  onceOnly: boolean;
  tension: "high" | "mid" | "low" | "rest";
  requiredFlags: string[];
  /** Resource threshold conditions; any unsatisfied constraint → probability 0 */
  requiredResources?: Record<string, { gte?: number; lte?: number }>;
  forbiddenFlags: string[];
  probabilityModifiers: Record<string, number>;
  frame: string;
  stateModifiers: StateModifier[];
  comboOverrides: ComboOverride[];
  choices: Choice[];
}

export interface EndingCondition {
  flags?: string[];
  resources?: Record<string, { gte?: number; lte?: number }>;
  resourceCollapse?: string;
  /** Any active flag in this list disqualifies this ending */
  forbiddenFlags?: string[];
}

export interface Ending {
  id: string;
  name: string;
  condition: EndingCondition;
  tone: string;
  text: string;
  _note?: string;
}

/** Full content bundle loaded for one instance. */
export interface Content {
  instance: Instance;
  flags: Flag[];
  events: Event[];
  endings: Ending[];
}

/** Active timer in-flight during a game session. */
export interface ActiveTimer {
  timerId: string;
  flag: string;
  spawnsEvent: string;
  cancelledByFlags: string[];
  expiresAtCycle: number;  // cycle on which it fires
}

/** Full game state passed through the engine. */
export interface GameState {
  cycle: number;
  resources: Record<string, number>;
  activeFlags: Set<string>;
  triggeredOnceOnly: Set<string>;   // event ids that have fired and are onceOnly
  activeTimers: ActiveTimer[];
  recentTensions: Array<"high" | "mid" | "low" | "rest">;  // last 3 cycle tensions
  characterMemory: Record<string, CharacterMemory>;
  ended: boolean;
  endingId: string | null;
  log: GameLogEntry[];
}

export interface CharacterMemory {
  lastInteractionCycle: number;
  lastOutcome: string;
  consecutiveSupport: number;
  consecutiveRefusal: number;
}

export interface GameLogEntry {
  cycle: number;
  eventId: string;
  choiceId: string;
  assembledText: string;
  tensionBefore: "high" | "mid" | "low" | "rest";
}
