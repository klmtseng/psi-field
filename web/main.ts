/**
 * web/main.ts — Ψ-Field: 漫遊者 Web UI
 *
 * Zero-framework visual novel UI built on the engine step API.
 * Target: Firefox (Chrome WebGL is broken on this machine, but we use SVG/CSS only).
 */

import { createGame, stepGame } from "../engine/index.js";
import type {
  Content,
  Event,
  PendingCycle,
  ConsequenceStep,
  GameOver,
  StepResult,
} from "../engine/index.js";

// ─── Content loading ──────────────────────────────────────────────────────────

async function loadContent(): Promise<Content> {
  const base = "/content/psi-field";
  const [instance, flags, endings] = await Promise.all([
    fetch(`${base}/instance.json`).then((r) => r.json()),
    fetch(`${base}/flags.json`).then((r) => r.json()),
    fetch(`${base}/endings.json`).then((r) => r.json()),
  ]);
  const eventIds = [
    "PF-E01","PF-E02","PF-E03","PF-E04","PF-E05",
    "PF-E06","PF-E07","PF-E08","PF-E09","PF-E10",
  ];
  const events = await Promise.all(
    eventIds.map((id) =>
      fetch(`${base}/events/${id}.json`).then((r) => r.json())
    )
  );
  return { instance, flags, events, endings };
}

// ─── Seed from URL ────────────────────────────────────────────────────────────

function getSeed(): number {
  const params = new URLSearchParams(window.location.search);
  const seedStr = params.get("seed");
  if (seedStr) {
    const n = parseInt(seedStr, 10);
    if (!isNaN(n)) return n;
  }
  return Math.floor(Math.random() * 1_000_000);
}

// ─── Resource names ───────────────────────────────────────────────────────────

const RESOURCE_NAMES: Record<string, string> = {
  reality: "現實感",
  resonance: "共振強度",
  strain: "身體負荷",
  insight: "線索",
};

// ─── Scene mapping ────────────────────────────────────────────────────────────

const SCENE_MAP: Record<string, string> = {
  "PF-E01": "/scenes/PF-E01.svg",
  "PF-E02": "/scenes/PF-E02.svg",
  "PF-E03": "/scenes/PF-E03.svg",
  "PF-E04": "/scenes/PF-E04.svg",
  "PF-E05": "/scenes/PF-E05.svg",
  "PF-E06": "/scenes/PF-E06.svg",
  "PF-E07": "/scenes/PF-E07.svg",
  "PF-E08": "/scenes/PF-E08.svg",
  "PF-E09": "/scenes/PF-E09.svg",
  "PF-E10": "/scenes/PF-E10.svg",
};

// ─── State ────────────────────────────────────────────────────────────────────

interface UIState {
  content: Content | null;
  session: ReturnType<typeof createGame> | null;
  seed: number;
  phase: "title" | "pending" | "consequence" | "ended";
  pendingStep: PendingCycle | null;
  consequenceStep: ConsequenceStep | null;
  gameOver: GameOver | null;
  log: Array<{ eventId: string; choiceId: string }>;
}

const ui: UIState = {
  content: null,
  session: null,
  seed: 0,
  phase: "title",
  pendingStep: null,
  consequenceStep: null,
  gameOver: null,
  log: [],
};

// ─── Typewriter effect ────────────────────────────────────────────────────────

function typewrite(el: HTMLElement, text: string, speed = 22): Promise<void> {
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

// ─── HUD update ──────────────────────────────────────────────────────────────

function updateHUD(
  resources: Record<string, number>,
  cycle: number,
  maxCycle: number,
  delta?: Record<string, number>
) {
  const hudEl = document.getElementById("hud");
  if (!hudEl) return;
  hudEl.innerHTML = `
    <div class="cycle-counter">Cycle <span class="cycle-num">${cycle}</span> / ${maxCycle}</div>
    ${Object.entries(RESOURCE_NAMES)
      .map(([key, name]) => {
        const val = resources[key] ?? 0;
        const d = delta?.[key];
        const deltaStr =
          d !== undefined && d !== 0
            ? `<span class="delta ${d > 0 ? "pos" : "neg"}">${d > 0 ? "+" : ""}${d}</span>`
            : "";
        const barClass = key === "strain" ? "bar-strain" : "bar-normal";
        return `
          <div class="resource" data-resource="${key}">
            <span class="res-name">${name}</span>
            <div class="bar-wrap">
              <div class="bar ${barClass}" style="width:${val}%"></div>
            </div>
            <span class="res-val">${val}</span>${deltaStr}
          </div>`;
      })
      .join("")}
  `;
}

// ─── Scene loader ─────────────────────────────────────────────────────────────

async function loadScene(eventId: string) {
  const sceneEl = document.getElementById("scene-container");
  if (!sceneEl) return;
  const path = SCENE_MAP[eventId];
  if (!path) {
    sceneEl.innerHTML = `<div class="scene-placeholder">
      <div class="scene-void">[ 觀測場景 ${eventId} ]</div>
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
      <div class="scene-void">[ 節點無法顯現 ]</div>
    </div>`;
  }
}

// ─── Flag atmosphere (CSS class switching) ────────────────────────────────────

function updateAtmosphere(activeFlags: Set<string>, resources: Record<string, number>) {
  const root = document.body;
  root.classList.remove("atm-reality-bleed", "atm-obsession", "atm-strain", "atm-stopped");

  if (activeFlags.has("reality_bleed")) root.classList.add("atm-reality-bleed");
  if (activeFlags.has("obsession")) root.classList.add("atm-obsession");
  if ((resources.strain ?? 0) > 70) root.classList.add("atm-strain");
  if (activeFlags.has("stopped_observing")) root.classList.add("atm-stopped");
}

// ─── Screens ──────────────────────────────────────────────────────────────────

function showTitleScreen() {
  const app = document.getElementById("app")!;
  app.innerHTML = `
    <div id="title-screen" class="screen">
      <div class="title-art" aria-hidden="true">Ψ</div>
      <h1 class="title-main">Ψ-Field：漫遊者</h1>
      <p class="title-sub">同一個節點的一次坍縮</p>
      <p class="seed-display">seed: <span id="seed-display">${ui.seed}</span></p>
      <button id="start-btn" class="btn-primary">開始觀測</button>
      <p class="title-hint">觀測即創造。每次坍縮都是獨立的、不可重複的。</p>
    </div>
  `;
  document.getElementById("start-btn")!.addEventListener("click", startGame);
}

async function showPendingScreen(step: PendingCycle) {
  ui.phase = "pending";
  ui.pendingStep = step;
  const app = document.getElementById("app")!;

  await loadScene(step.event.id);
  updateHUD(step.resources, step.cycle, step.maxCycle);
  updateAtmosphere(step.activeFlags, step.resources);

  app.innerHTML = `
    <div id="game-screen" class="screen">
      <div id="hud-bar"></div>
      <div id="scene-container" class="scene-box" data-scene="${step.event.id}" role="img" aria-label="場景插圖"></div>
      <div id="event-panel" class="event-panel">
        <div class="event-id-badge">${step.event.id} · Cycle ${step.cycle}</div>
        <div id="event-text" class="event-text"></div>
        <div id="choices-area" class="choices-area"></div>
      </div>
    </div>
  `;

  // Move HUD into hud-bar
  const hudBar = document.getElementById("hud-bar")!;
  hudBar.innerHTML = `<div id="hud" class="hud"></div>`;
  updateHUD(step.resources, step.cycle, step.maxCycle);

  // Load scene into scene-container
  await loadScene(step.event.id);

  // Assemble display text: frame + state modifiers
  const activeModifiers = step.event.stateModifiers
    .filter((m) => step.activeFlags.has(m.flag))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3);

  const fullText =
    step.event.frame +
    (activeModifiers.length > 0
      ? "\n\n" + activeModifiers.map((m) => m.text).join("\n\n")
      : "");

  const textEl = document.getElementById("event-text")!;

  // Typewriter with obsession speed mod
  const speed = step.activeFlags.has("obsession") ? 14 : 22;
  await typewrite(textEl, fullText, speed);

  // Show choices
  const choicesEl = document.getElementById("choices-area")!;
  choicesEl.innerHTML = step.event.choices
    .map(
      (c) =>
        `<button class="choice-btn" data-choice="${c.id}">
          <span class="choice-label">${c.label}</span>
        </button>`
    )
    .join("");

  choicesEl.querySelectorAll(".choice-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const choiceId = (btn as HTMLElement).dataset.choice!;
      applyChoice(choiceId);
    });
  });
}

async function showConsequenceScreen(step: ConsequenceStep) {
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

  // Update HUD to show delta
  updateHUD(step.resources, step.cycle, step.maxCycle, step.resourceDelta);

  const choicesEl = document.getElementById("choices-area");
  if (choicesEl) {
    choicesEl.innerHTML = `
      <button id="next-btn" class="btn-next">繼續觀測 →</button>
    `;
    document.getElementById("next-btn")!.addEventListener("click", advanceCycle);
  }
}

async function showEndingScreen(step: GameOver) {
  ui.phase = "ended";
  ui.gameOver = step;

  const app = document.getElementById("app")!;
  const summary = ui.log
    .map((e, i) => `<li>${i + 1}. ${e.eventId} → 選擇 ${e.choiceId}</li>`)
    .join("");

  app.innerHTML = `
    <div id="ending-screen" class="screen ending-screen">
      <div class="ending-label">觀測結束</div>
      <div id="ending-text" class="ending-text"></div>
      <div class="ending-resources">
        ${Object.entries(RESOURCE_NAMES)
          .map(
            ([key, name]) =>
              `<span class="end-res">${name}: ${step.resources[key] ?? 0}</span>`
          )
          .join("")}
      </div>
      <div class="trajectory">
        <div class="trajectory-title">本輪軌跡</div>
        <ul class="trajectory-list">${summary}</ul>
      </div>
      <div class="replay-area">
        <button id="replay-btn" class="btn-primary">再坍縮一次</button>
        <p class="seed-info">本輪 seed: ${ui.seed}</p>
      </div>
    </div>
  `;

  const textEl = document.getElementById("ending-text")!;
  await typewrite(textEl, step.endingText, 18);

  document.getElementById("replay-btn")!.addEventListener("click", () => {
    // New random seed for replay
    ui.seed = Math.floor(Math.random() * 1_000_000);
    const url = new URL(window.location.href);
    url.searchParams.set("seed", String(ui.seed));
    window.history.replaceState({}, "", url.toString());
    ui.log = [];
    startGame();
  });
}

// ─── Game actions ─────────────────────────────────────────────────────────────

async function startGame() {
  if (!ui.content || !ui.session) return;
  ui.session = createGame(ui.content, ui.seed);
  ui.log = [];

  const result = stepGame(ui.session, "__next__");
  await handleStepResult(result);
}

async function applyChoice(choiceId: string) {
  if (!ui.session) return;
  const result = stepGame(ui.session, choiceId);
  await handleStepResult(result);
}

async function advanceCycle() {
  if (!ui.session) return;
  const result = stepGame(ui.session, "__next__");
  await handleStepResult(result);
}

async function handleStepResult(result: StepResult) {
  if (result.type === "pending") {
    await showPendingScreen(result);
  } else if (result.type === "consequence") {
    await showConsequenceScreen(result);
  } else if (result.type === "ended") {
    await showEndingScreen(result);
  }
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

async function boot() {
  ui.seed = getSeed();

  // Show seed in corner
  const seedCorner = document.getElementById("seed-corner");
  if (seedCorner) seedCorner.textContent = `seed: ${ui.seed}`;

  try {
    ui.content = await loadContent();
    ui.session = createGame(ui.content, ui.seed);
  } catch (e) {
    document.getElementById("app")!.innerHTML =
      `<div class="error-screen">內容載入失敗：${String(e)}</div>`;
    return;
  }

  showTitleScreen();
}

boot();
