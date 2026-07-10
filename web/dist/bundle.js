// engine/flags/index.ts
var FlagManager = class {
  active;
  flagDefs;
  constructor(flagDefs, initialFlags = []) {
    this.flagDefs = new Map(flagDefs.map((f) => [f.id, f]));
    this.active = new Set(initialFlags);
  }
  /** Return a copy of all currently active flag ids. */
  getActive() {
    return new Set(this.active);
  }
  /** True if the flag is currently active. */
  isActive(flagId) {
    return this.active.has(flagId);
  }
  /**
   * Plant a flag.
   * - Auto-removes any currently-active mutex partners (same-group, listed in
   *   flag.mutex or in the partner's mutex list targeting this flag).
   * - No-op if already active (idempotent).
   */
  plant(flagId) {
    const def = this.flagDefs.get(flagId);
    if (!def) {
      this.active.add(flagId);
      return;
    }
    for (const mutexId of def.mutex) {
      this.active.delete(mutexId);
    }
    for (const [otherId, otherDef] of this.flagDefs) {
      if (otherDef.mutex.includes(flagId) && this.active.has(otherId)) {
        this.active.delete(otherId);
      }
    }
    this.active.add(flagId);
  }
  /** Remove a flag. No-op if not active. */
  remove(flagId) {
    this.active.delete(flagId);
  }
  /**
   * Apply a batch of plants then removes (from a choice's effects).
   * Plants are applied first (so mutex removal happens before removals).
   */
  applyChoiceFlags(plantsFlags, removesFlags) {
    for (const f of plantsFlags) this.plant(f);
    for (const f of removesFlags) this.remove(f);
  }
};

// engine/probability/index.ts
function calcProbability(event, opts) {
  const { activeFlags, currentCycle, triggeredOnceOnly, resources } = opts;
  if (event.onceOnly && triggeredOnceOnly.has(event.id)) return 0;
  if (event.cycleRange != null) {
    const [lo, hi] = event.cycleRange;
    if (currentCycle < lo || currentCycle > hi) return 0;
  }
  for (const f of event.requiredFlags) {
    if (!activeFlags.has(f)) return 0;
  }
  if (event.requiredResources) {
    const res = resources ?? {};
    for (const [resId, constraint] of Object.entries(event.requiredResources)) {
      const val = res[resId] ?? 0;
      if (constraint.gte !== void 0 && val < constraint.gte) return 0;
      if (constraint.lte !== void 0 && val > constraint.lte) return 0;
    }
  }
  for (const f of event.forbiddenFlags) {
    if (activeFlags.has(f)) return 0;
  }
  let prob = event.baseProbability;
  for (const [flagId, delta] of Object.entries(event.probabilityModifiers)) {
    if (activeFlags.has(flagId)) {
      prob += delta;
    }
  }
  return clamp(prob, 0, 100);
}
function clamp(val, lo, hi) {
  return Math.max(lo, Math.min(hi, val));
}

// engine/assembly/index.ts
var MAX_STATE_MODIFIERS = 3;
function assembleText(input) {
  const { event, choice, activeFlags, characters = [], characterMemory = {} } = input;
  const frame = event.frame;
  const stateModifierTexts = [];
  const matchedComboFlags = /* @__PURE__ */ new Set();
  for (const combo of event.comboOverrides) {
    if (combo.flags.every((f) => activeFlags.has(f))) {
      stateModifierTexts.push(combo.text);
      for (const f of combo.flags) matchedComboFlags.add(f);
    }
  }
  const eligibleModifiers = event.stateModifiers.filter((sm) => activeFlags.has(sm.flag) && !matchedComboFlags.has(sm.flag)).sort((a, b) => b.priority - a.priority);
  const budget = MAX_STATE_MODIFIERS - stateModifierTexts.length;
  for (let i = 0; i < budget && i < eligibleModifiers.length; i++) {
    stateModifierTexts.push(eligibleModifiers[i].text);
  }
  const characterReactionTexts = [];
  for (const char of characters) {
    const mem = characterMemory[char.id];
    let reactionKey = "default";
    if (mem) {
      const warmThreshold = char.memoryRules.warmAfterSupport ?? Infinity;
      if (char.memoryRules.coldAfterRefusal && mem.lastOutcome === "refusal") {
        reactionKey = "low_trust";
      } else if (mem.consecutiveSupport >= warmThreshold) {
        reactionKey = "high_trust";
      }
    }
    for (const flagId of activeFlags) {
      const flagKey = `flag:${flagId}`;
      if (flagKey in char.reactions) {
        reactionKey = flagKey;
        break;
      }
    }
    const reactionText = char.reactions[reactionKey] ?? char.reactions["default"];
    if (reactionText) {
      characterReactionTexts.push(`[${char.name}] ${reactionText}`);
    }
  }
  let consequenceText = choice.consequence.base;
  for (const [flagId, modText] of Object.entries(choice.consequence.modifiers)) {
    if (activeFlags.has(flagId)) {
      consequenceText += " " + modText;
    }
  }
  const parts = [
    frame,
    ...stateModifierTexts,
    ...characterReactionTexts,
    consequenceText
  ].filter(Boolean);
  return {
    frame,
    stateModifierTexts,
    characterReactionTexts,
    consequenceText,
    full: parts.join("\n\n")
  };
}

// engine/scheduler/index.ts
function makeRNG(seed) {
  let s = seed >>> 0;
  return () => {
    s += 1831565813;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function makeInitialState(content) {
  const resources = {};
  for (const [k, def] of Object.entries(content.instance.resources)) {
    resources[k] = def.initial;
  }
  return {
    cycle: 1,
    resources,
    activeFlags: /* @__PURE__ */ new Set(),
    triggeredOnceOnly: /* @__PURE__ */ new Set(),
    activeTimers: [],
    recentTensions: [],
    characterMemory: {},
    ended: false,
    endingId: null,
    log: []
  };
}

// engine/index.ts
function createGame(content, rngSeed, characters = []) {
  return {
    content,
    state: makeInitialState(content),
    rng: makeRNG(rngSeed),
    characters,
    _pendingEvent: null
  };
}
function stepGame(session, input) {
  const { content, state, rng, characters } = session;
  if (state.ended) return _buildGameOver(content, state);
  if (session._pendingEvent === null) {
    if (state.ended) return _buildGameOver(content, state);
    const selectedEvent = _selectNextEvent(content, state, rng);
    if (!selectedEvent) {
      if (state.cycle < content.instance.maxCycle) {
        state.cycle++;
        return stepGame(session, input);
      } else {
        state.ended = true;
        if (content.instance.defaultEnding) state.endingId = content.instance.defaultEnding;
        return _buildGameOver(content, state);
      }
    }
    session._pendingEvent = selectedEvent;
    return {
      type: "pending",
      cycle: state.cycle,
      maxCycle: content.instance.maxCycle,
      event: selectedEvent,
      resources: { ...state.resources },
      activeFlags: new Set(state.activeFlags)
    };
  }
  const event = session._pendingEvent;
  session._pendingEvent = null;
  const choiceId = input === "__next__" ? event.choices[0].id : input;
  const choice = event.choices.find((c) => c.id === choiceId) ?? event.choices[0];
  const resourcesBefore = { ...state.resources };
  for (const [k, delta] of Object.entries(choice.effects)) {
    if (k in state.resources) {
      state.resources[k] = (state.resources[k] ?? 0) + delta;
    }
  }
  for (const [resId, def] of Object.entries(content.instance.resources)) {
    const val = state.resources[resId] ?? 0;
    if (val <= 0 && def.zeroConsequence && !state.ended) {
      state.ended = true;
      state.endingId = def.zeroConsequence.replace(/^ending:/, "");
    }
    if (val >= 100 && def.maxConsequence && !state.ended) {
      state.ended = true;
      state.endingId = def.maxConsequence.replace(/^ending:/, "");
    }
  }
  for (const k of Object.keys(state.resources)) {
    if (state.resources[k] < 0) state.resources[k] = 0;
    if (state.resources[k] > 100) state.resources[k] = 100;
  }
  const flagMgr = new FlagManager(content.flags, [...state.activeFlags]);
  flagMgr.applyChoiceFlags(choice.plantsFlags, choice.removesFlags);
  state.activeFlags = flagMgr.getActive();
  for (const t of choice.timers) {
    state.activeTimers.push({
      timerId: t.id,
      flag: t.flag,
      spawnsEvent: t.spawnsEvent,
      cancelledByFlags: t.cancelledByFlags,
      expiresAtCycle: state.cycle + t.delayCycles
    });
  }
  if (event.onceOnly) {
    state.triggeredOnceOnly.add(event.id);
  }
  const assembled = assembleText({
    event,
    choice,
    activeFlags: state.activeFlags,
    characters,
    characterMemory: state.characterMemory
  });
  for (const char of characters) {
    const prevMem = state.characterMemory[char.id] ?? {
      lastInteractionCycle: 0,
      lastOutcome: "",
      consecutiveSupport: 0,
      consecutiveRefusal: 0
    };
    const totalPositive = Object.values(choice.effects).filter((v) => v > 0).reduce((s, v) => s + v, 0);
    const outcome = totalPositive > 0 ? "support" : "refusal";
    state.characterMemory[char.id] = {
      lastInteractionCycle: state.cycle,
      lastOutcome: outcome,
      consecutiveSupport: outcome === "support" ? prevMem.consecutiveSupport + 1 : 0,
      consecutiveRefusal: outcome === "refusal" ? prevMem.consecutiveRefusal + 1 : 0
    };
  }
  const logEntry = {
    cycle: state.cycle,
    eventId: event.id,
    choiceId: choice.id,
    assembledText: assembled.full,
    tensionBefore: event.tension
  };
  state.log.push(logEntry);
  state.recentTensions.push(event.tension);
  if (state.recentTensions.length > 3) state.recentTensions.shift();
  if (!state.ended) {
    const endingId = _checkEndings(content, state);
    if (endingId) {
      state.ended = true;
      state.endingId = endingId;
    }
  }
  if (!state.ended && state.cycle >= content.instance.maxCycle) {
    state.ended = true;
    if (content.instance.defaultEnding) state.endingId = content.instance.defaultEnding;
  }
  if (!state.ended) {
    state.cycle++;
  }
  const resourceDelta = {};
  for (const k of Object.keys(state.resources)) {
    const delta = (state.resources[k] ?? 0) - (resourcesBefore[k] ?? 0);
    if (delta !== 0) resourceDelta[k] = delta;
  }
  if (state.ended) {
    return {
      type: "consequence",
      cycle: logEntry.cycle,
      maxCycle: content.instance.maxCycle,
      event,
      choice,
      assembledText: assembled.full,
      resourceDelta,
      resources: { ...state.resources },
      activeFlags: new Set(state.activeFlags)
    };
  }
  return {
    type: "consequence",
    cycle: logEntry.cycle,
    maxCycle: content.instance.maxCycle,
    event,
    choice,
    assembledText: assembled.full,
    resourceDelta,
    resources: { ...state.resources },
    activeFlags: new Set(state.activeFlags)
  };
}
function _selectNextEvent(content, state, rng) {
  const forcedEventIds = /* @__PURE__ */ new Set();
  const remainingTimers = [];
  for (const timer of state.activeTimers) {
    if (timer.cancelledByFlags.some((f) => state.activeFlags.has(f))) continue;
    if (state.cycle >= timer.expiresAtCycle) {
      if (state.activeFlags.has(timer.flag)) forcedEventIds.add(timer.spawnsEvent);
    } else {
      remainingTimers.push(timer);
    }
  }
  state.activeTimers = remainingTimers;
  const probOpts = {
    activeFlags: state.activeFlags,
    currentCycle: state.cycle,
    triggeredOnceOnly: state.triggeredOnceOnly,
    resources: state.resources
  };
  const candidates = [];
  const weights = [];
  for (const event of content.events) {
    if (forcedEventIds.has(event.id)) {
      if (!(event.onceOnly && state.triggeredOnceOnly.has(event.id))) {
        candidates.push(event);
        weights.push(100);
        continue;
      }
    }
    const rawProb = calcProbability(event, probOpts);
    if (rawProb <= 0) continue;
    const last2 = state.recentTensions.slice(-2);
    const consecutiveHigh = last2.length >= 2 && last2.every((t) => t === "high");
    let coeff = 1;
    if (consecutiveHigh) {
      if (event.tension === "high") coeff = 0.5;
      else if (event.tension === "rest" || event.tension === "low") coeff = 1.5;
    }
    const w = rawProb * coeff;
    if (w <= 0) continue;
    candidates.push(event);
    weights.push(w);
  }
  if (candidates.length === 0) return null;
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rng() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}
function _checkEndings(content, state) {
  for (const ending of content.endings) {
    const cond = ending.condition;
    if (cond.resourceCollapse) continue;
    if (cond.forbiddenFlags && cond.forbiddenFlags.length > 0) {
      if (cond.forbiddenFlags.some((f) => state.activeFlags.has(f))) continue;
    }
    let flagsOk = true;
    if (cond.flags && cond.flags.length > 0) {
      flagsOk = cond.flags.every((f) => state.activeFlags.has(f));
    }
    if (!flagsOk) continue;
    let resourcesOk = true;
    if (cond.resources) {
      for (const [resId, constraint] of Object.entries(cond.resources)) {
        const val = state.resources[resId] ?? 0;
        if (constraint.gte !== void 0 && val < constraint.gte) {
          resourcesOk = false;
          break;
        }
        if (constraint.lte !== void 0 && val > constraint.lte) {
          resourcesOk = false;
          break;
        }
      }
    }
    if (!resourcesOk) continue;
    return ending.id;
  }
  return null;
}
function _buildGameOver(content, state) {
  const ending = content.endings.find((e) => e.id === state.endingId);
  return {
    type: "ended",
    endingId: state.endingId,
    endingText: ending?.text ?? "\u89C0\u6E2C\u7D50\u675F\u3002",
    log: [...state.log],
    resources: { ...state.resources }
  };
}

// web/main.ts
async function loadContent() {
  const base = "/content/psi-field";
  const [instance, flags, endings] = await Promise.all([
    fetch(`${base}/instance.json`).then((r) => r.json()),
    fetch(`${base}/flags.json`).then((r) => r.json()),
    fetch(`${base}/endings.json`).then((r) => r.json())
  ]);
  const eventIds = [
    "PF-E01",
    "PF-E02",
    "PF-E03",
    "PF-E04",
    "PF-E05",
    "PF-E06",
    "PF-E07",
    "PF-E08",
    "PF-E09",
    "PF-E10"
  ];
  const events = await Promise.all(
    eventIds.map(
      (id) => fetch(`${base}/events/${id}.json`).then((r) => r.json())
    )
  );
  return { instance, flags, events, endings };
}
function getSeed() {
  const params = new URLSearchParams(window.location.search);
  const seedStr = params.get("seed");
  if (seedStr) {
    const n = parseInt(seedStr, 10);
    if (!isNaN(n)) return n;
  }
  return Math.floor(Math.random() * 1e6);
}
var RESOURCE_NAMES = {
  reality: "\u73FE\u5BE6\u611F",
  resonance: "\u5171\u632F\u5F37\u5EA6",
  strain: "\u8EAB\u9AD4\u8CA0\u8377",
  insight: "\u7DDA\u7D22"
};
var SCENE_MAP = {
  "PF-E01": "/scenes/PF-E01.svg",
  "PF-E02": "/scenes/PF-E02.svg",
  "PF-E03": "/scenes/PF-E03.svg",
  "PF-E04": "/scenes/PF-E04.svg",
  "PF-E05": "/scenes/PF-E05.svg",
  "PF-E06": "/scenes/PF-E06.svg",
  "PF-E07": "/scenes/PF-E07.svg",
  "PF-E08": "/scenes/PF-E08.svg",
  "PF-E09": "/scenes/PF-E09.svg",
  "PF-E10": "/scenes/PF-E10.svg"
};
var ui = {
  content: null,
  session: null,
  seed: 0,
  phase: "title",
  pendingStep: null,
  consequenceStep: null,
  gameOver: null,
  log: []
};
function typewrite(el, text, speed = 22) {
  el.textContent = "";
  let i = 0;
  return new Promise((resolve) => {
    const tick = () => {
      if (i < text.length) {
        el.textContent += text[i++];
        setTimeout(tick, speed);
      } else {
        resolve();
      }
    };
    tick();
  });
}
function updateHUD(resources, cycle, maxCycle, delta) {
  const hudEl = document.getElementById("hud");
  if (!hudEl) return;
  hudEl.innerHTML = `
    <div class="cycle-counter">Cycle <span class="cycle-num">${cycle}</span> / ${maxCycle}</div>
    ${Object.entries(RESOURCE_NAMES).map(([key, name]) => {
    const val = resources[key] ?? 0;
    const d = delta?.[key];
    const deltaStr = d !== void 0 && d !== 0 ? `<span class="delta ${d > 0 ? "pos" : "neg"}">${d > 0 ? "+" : ""}${d}</span>` : "";
    const barClass = key === "strain" ? "bar-strain" : "bar-normal";
    return `
          <div class="resource" data-resource="${key}">
            <span class="res-name">${name}</span>
            <div class="bar-wrap">
              <div class="bar ${barClass}" style="width:${val}%"></div>
            </div>
            <span class="res-val">${val}</span>${deltaStr}
          </div>`;
  }).join("")}
  `;
}
async function loadScene(eventId) {
  const sceneEl = document.getElementById("scene-container");
  if (!sceneEl) return;
  const path = SCENE_MAP[eventId];
  if (!path) {
    sceneEl.innerHTML = `<div class="scene-placeholder">
      <div class="scene-void">[ \u89C0\u6E2C\u5834\u666F ${eventId} ]</div>
    </div>`;
    return;
  }
  try {
    const resp = await fetch(path);
    const svg = await resp.text();
    sceneEl.innerHTML = svg;
    const svgEl = sceneEl.querySelector("svg");
    if (svgEl) {
      svgEl.setAttribute("width", "100%");
      svgEl.setAttribute("height", "100%");
      svgEl.style.width = "100%";
      svgEl.style.height = "100%";
    }
  } catch {
    sceneEl.innerHTML = `<div class="scene-placeholder">
      <div class="scene-void">[ \u7BC0\u9EDE\u7121\u6CD5\u986F\u73FE ]</div>
    </div>`;
  }
}
function updateAtmosphere(activeFlags, resources) {
  const root = document.body;
  root.classList.remove("atm-reality-bleed", "atm-obsession", "atm-strain", "atm-stopped");
  if (activeFlags.has("reality_bleed")) root.classList.add("atm-reality-bleed");
  if (activeFlags.has("obsession")) root.classList.add("atm-obsession");
  if ((resources.strain ?? 0) > 70) root.classList.add("atm-strain");
  if (activeFlags.has("stopped_observing")) root.classList.add("atm-stopped");
}
function showTitleScreen() {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div id="title-screen" class="screen">
      <div class="title-art" aria-hidden="true">\u03A8</div>
      <h1 class="title-main">\u03A8-Field\uFF1A\u6F2B\u904A\u8005</h1>
      <p class="title-sub">\u540C\u4E00\u500B\u7BC0\u9EDE\u7684\u4E00\u6B21\u574D\u7E2E</p>
      <p class="seed-display">seed: <span id="seed-display">${ui.seed}</span></p>
      <button id="start-btn" class="btn-primary">\u958B\u59CB\u89C0\u6E2C</button>
      <p class="title-hint">\u89C0\u6E2C\u5373\u5275\u9020\u3002\u6BCF\u6B21\u574D\u7E2E\u90FD\u662F\u7368\u7ACB\u7684\u3001\u4E0D\u53EF\u91CD\u8907\u7684\u3002</p>
    </div>
  `;
  document.getElementById("start-btn").addEventListener("click", startGame);
}
async function showPendingScreen(step) {
  ui.phase = "pending";
  ui.pendingStep = step;
  const app = document.getElementById("app");
  await loadScene(step.event.id);
  updateHUD(step.resources, step.cycle, step.maxCycle);
  updateAtmosphere(step.activeFlags, step.resources);
  app.innerHTML = `
    <div id="game-screen" class="screen">
      <div id="hud-bar"></div>
      <div id="scene-container" class="scene-box" data-scene="${step.event.id}" role="img" aria-label="\u5834\u666F\u63D2\u5716"></div>
      <div id="event-panel" class="event-panel">
        <div class="event-id-badge">${step.event.id} \xB7 Cycle ${step.cycle}</div>
        <div id="event-text" class="event-text"></div>
        <div id="choices-area" class="choices-area"></div>
      </div>
    </div>
  `;
  const hudBar = document.getElementById("hud-bar");
  hudBar.innerHTML = `<div id="hud" class="hud"></div>`;
  updateHUD(step.resources, step.cycle, step.maxCycle);
  await loadScene(step.event.id);
  const activeModifiers = step.event.stateModifiers.filter((m) => step.activeFlags.has(m.flag)).sort((a, b) => b.priority - a.priority).slice(0, 3);
  const fullText = step.event.frame + (activeModifiers.length > 0 ? "\n\n" + activeModifiers.map((m) => m.text).join("\n\n") : "");
  const textEl = document.getElementById("event-text");
  const speed = step.activeFlags.has("obsession") ? 14 : 22;
  await typewrite(textEl, fullText, speed);
  const choicesEl = document.getElementById("choices-area");
  choicesEl.innerHTML = step.event.choices.map(
    (c) => `<button class="choice-btn" data-choice="${c.id}">
          <span class="choice-label">${c.label}</span>
        </button>`
  ).join("");
  choicesEl.querySelectorAll(".choice-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const choiceId = btn.dataset.choice;
      applyChoice(choiceId);
    });
  });
}
async function showConsequenceScreen(step) {
  ui.phase = "consequence";
  ui.consequenceStep = step;
  ui.log.push({ eventId: step.event.id, choiceId: step.choice.id });
  updateHUD(step.resources, step.cycle, step.maxCycle, step.resourceDelta);
  updateAtmosphere(step.activeFlags, step.resources);
  const textEl = document.getElementById("event-text");
  if (textEl) {
    const speed = step.activeFlags.has("obsession") ? 14 : 22;
    await typewrite(textEl, step.assembledText, speed);
  }
  updateHUD(step.resources, step.cycle, step.maxCycle, step.resourceDelta);
  const choicesEl = document.getElementById("choices-area");
  if (choicesEl) {
    choicesEl.innerHTML = `
      <button id="next-btn" class="btn-next">\u7E7C\u7E8C\u89C0\u6E2C \u2192</button>
    `;
    document.getElementById("next-btn").addEventListener("click", advanceCycle);
  }
}
async function showEndingScreen(step) {
  ui.phase = "ended";
  ui.gameOver = step;
  const app = document.getElementById("app");
  const summary = ui.log.map((e, i) => `<li>${i + 1}. ${e.eventId} \u2192 \u9078\u64C7 ${e.choiceId}</li>`).join("");
  app.innerHTML = `
    <div id="ending-screen" class="screen ending-screen">
      <div class="ending-label">\u89C0\u6E2C\u7D50\u675F</div>
      <div id="ending-text" class="ending-text"></div>
      <div class="ending-resources">
        ${Object.entries(RESOURCE_NAMES).map(
    ([key, name]) => `<span class="end-res">${name}: ${step.resources[key] ?? 0}</span>`
  ).join("")}
      </div>
      <div class="trajectory">
        <div class="trajectory-title">\u672C\u8F2A\u8ECC\u8DE1</div>
        <ul class="trajectory-list">${summary}</ul>
      </div>
      <div class="replay-area">
        <button id="replay-btn" class="btn-primary">\u518D\u574D\u7E2E\u4E00\u6B21</button>
        <p class="seed-info">\u672C\u8F2A seed: ${ui.seed}</p>
      </div>
    </div>
  `;
  const textEl = document.getElementById("ending-text");
  await typewrite(textEl, step.endingText, 18);
  document.getElementById("replay-btn").addEventListener("click", () => {
    ui.seed = Math.floor(Math.random() * 1e6);
    const url = new URL(window.location.href);
    url.searchParams.set("seed", String(ui.seed));
    window.history.replaceState({}, "", url.toString());
    ui.log = [];
    startGame();
  });
}
async function startGame() {
  if (!ui.content || !ui.session) return;
  ui.session = createGame(ui.content, ui.seed);
  ui.log = [];
  const result = stepGame(ui.session, "__next__");
  await handleStepResult(result);
}
async function applyChoice(choiceId) {
  if (!ui.session) return;
  const result = stepGame(ui.session, choiceId);
  await handleStepResult(result);
}
async function advanceCycle() {
  if (!ui.session) return;
  const result = stepGame(ui.session, "__next__");
  await handleStepResult(result);
}
async function handleStepResult(result) {
  if (result.type === "pending") {
    await showPendingScreen(result);
  } else if (result.type === "consequence") {
    await showConsequenceScreen(result);
  } else if (result.type === "ended") {
    await showEndingScreen(result);
  }
}
async function boot() {
  ui.seed = getSeed();
  const seedCorner = document.getElementById("seed-corner");
  if (seedCorner) seedCorner.textContent = `seed: ${ui.seed}`;
  try {
    ui.content = await loadContent();
    ui.session = createGame(ui.content, ui.seed);
  } catch (e) {
    document.getElementById("app").innerHTML = `<div class="error-screen">\u5167\u5BB9\u8F09\u5165\u5931\u6557\uFF1A${String(e)}</div>`;
    return;
  }
  showTitleScreen();
}
boot();
//# sourceMappingURL=bundle.js.map
