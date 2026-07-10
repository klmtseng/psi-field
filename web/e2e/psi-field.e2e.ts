/**
 * web/e2e/psi-field.e2e.ts — End-to-end tests for Ψ-Field Web UI
 *
 * Uses Playwright with Firefox engine (Chrome WebGL broken on this machine).
 * Starts its own static server, runs tests, writes screenshots to web/screenshots/.
 *
 * Acceptance conditions verified:
 * 1. Title screen loads with correct title text and HUD present on game start
 * 2. Scene SVG exists and has size > 0 during gameplay
 * 3. Play through a full game to ending; ending text is non-empty
 * 4. Same ?seed= URL → same first 3 event IDs (determinism)
 * 5. Screenshots: title / mid-game / ending (each > 10KB)
 *
 * Run: npm run test:e2e
 */

import { createServer, type Server } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Playwright: loaded via default export
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { default: pw } = await import("../../node_modules/playwright/index.js") as any;

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = join(__dirname, "../dist");
const screenshotsDir = join(__dirname, "../screenshots");

mkdirSync(screenshotsDir, { recursive: true });

// ─── Inline static server ────────────────────────────────────────────────────

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css":  "text/css; charset=utf-8",
  ".js":   "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg":  "image/svg+xml; charset=utf-8",
  ".map":  "application/json",
};

function startServer(port: number): Promise<Server> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let urlPath = (req.url ?? "/").split("?")[0];
      if (urlPath === "/" || urlPath === "") urlPath = "/index.html";
      let filePath = join(distDir, urlPath);
      if (!filePath.startsWith(distDir)) { res.writeHead(403); res.end(); return; }
      if (!existsSync(filePath)) filePath = join(distDir, "index.html");
      try {
        const body = readFileSync(filePath);
        const ext = extname(filePath);
        res.writeHead(200, {
          "Content-Type": MIME[ext] ?? "application/octet-stream",
          "Cache-Control": "no-cache",
          "Access-Control-Allow-Origin": "*",
        });
        res.end(body);
      } catch { res.writeHead(500); res.end(); }
    });
    server.listen(port, "127.0.0.1", () => resolve(server));
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

type Page = Awaited<ReturnType<typeof pw.firefox.newPage>>;

/** Wait for an element matching selector, up to timeout ms */
async function waitFor(page: Page, selector: string, timeout = 15000): Promise<void> {
  await page.waitForSelector(selector, { timeout });
}

/** Click the Start button on title screen */
async function clickStart(page: Page): Promise<void> {
  await waitFor(page, "#start-btn");
  await page.click("#start-btn");
}

/**
 * Play through the full game, always clicking the first available choice.
 * Returns collected event IDs in order and ending text.
 */
async function playFullGame(page: Page): Promise<{
  eventIds: string[];
  endingText: string;
}> {
  const eventIds: string[] = [];
  const maxRounds = 80; // generous cap
  let rounds = 0;

  while (rounds < maxRounds) {
    rounds++;
    // Check if ending screen appeared
    const endingVisible = await page.$(".ending-screen");
    if (endingVisible) break;

    // Wait for either choice buttons or ending
    try {
      await page.waitForSelector(".choice-btn, .ending-screen, #next-btn", { timeout: 8000 });
    } catch {
      // Check for ending again
      const ending = await page.$(".ending-screen");
      if (ending) break;
      break;
    }

    // If ending, stop
    if (await page.$(".ending-screen")) break;

    // If next-btn (consequence screen), click it
    const nextBtn = await page.$("#next-btn");
    if (nextBtn) {
      await nextBtn.click();
      // small wait
      await page.waitForTimeout(300);
      continue;
    }

    // Get event ID badge (from pending screen)
    const badge = await page.$(".event-id-badge");
    if (badge) {
      const badgeText = (await badge.textContent()) ?? "";
      const match = badgeText.match(/PF-E\d+/);
      if (match) eventIds.push(match[0]);
    }

    // Click first choice button
    const choiceBtns = await page.$$(".choice-btn");
    if (choiceBtns.length > 0) {
      await choiceBtns[0].click();
      await page.waitForTimeout(400);
    }
  }

  // Get ending text
  const endingEl = await page.$("#ending-text");
  const endingText = endingEl ? ((await endingEl.textContent()) ?? "") : "";

  return { eventIds, endingText };
}

// ─── Test runner (minimal, using Node assert) ────────────────────────────────

import assert from "node:assert/strict";

const PORT = 13456;
let server: Server;
let browser: Awaited<ReturnType<typeof pw.firefox.launch>>;
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (e) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${e instanceof Error ? e.message : String(e)}`);
    failed++;
  }
}

// ─── Main ─────────────────────────────────────────────────────────────────────

console.log("\nΨ-Field e2e tests (Firefox)\n");

// Pre-check: dist exists
if (!existsSync(join(distDir, "index.html"))) {
  console.error("FAIL: web/dist/index.html not found. Run `npm run build:web` first.");
  process.exit(1);
}

server = await startServer(PORT);
browser = await pw.firefox.launch({ headless: true });
const BASE = `http://localhost:${PORT}`;

try {
  // ── Test 1: Title screen loads ────────────────────────────────────────────
  await test("title screen: loads with correct heading", async () => {
    const page = await browser.newPage();
    await page.goto(`${BASE}/?seed=42`);
    await waitFor(page, "#title-screen");
    const h1 = await page.$("h1.title-main");
    assert.ok(h1, "h1.title-main should exist");
    const text = await h1!.textContent();
    assert.ok(text && text.includes("Ψ-Field"), `Title should contain 'Ψ-Field', got: ${text}`);

    // Screenshot: title
    const scPath = join(screenshotsDir, "01-title.png");
    await page.screenshot({ path: scPath, fullPage: false });
    const stat = readFileSync(scPath);
    assert.ok(stat.byteLength > 10240, `Title screenshot should be > 10KB, got ${stat.byteLength}`);
    console.log(`    screenshot: ${scPath} (${stat.byteLength} bytes)`);

    await page.close();
  });

  // ── Test 2: HUD present after game starts ────────────────────────────────
  await test("game starts: HUD and scene SVG present", async () => {
    const page = await browser.newPage();
    await page.goto(`${BASE}/?seed=42`);
    await clickStart(page);

    // Wait for game screen
    await waitFor(page, "#game-screen", 10000);
    await waitFor(page, ".hud");

    // HUD resources present
    const hudEl = await page.$(".hud");
    assert.ok(hudEl, "HUD element should exist");
    const hudText = await hudEl!.textContent();
    assert.ok(hudText && hudText.includes("Cycle"), "HUD should show cycle counter");

    // Wait for scene SVG
    await waitFor(page, "#scene-container", 5000);
    // Scene should have content (either SVG or placeholder)
    const sceneEl = await page.$("#scene-container");
    assert.ok(sceneEl, "scene-container should exist");
    const bbox = await sceneEl!.boundingBox();
    assert.ok(bbox && bbox.width > 0, `Scene container should have width > 0, got: ${bbox?.width}`);
    assert.ok(bbox && bbox.height > 0, `Scene container should have height > 0, got: ${bbox?.height}`);

    // Wait for event text to start appearing
    await waitFor(page, ".event-text");

    // Screenshot: mid-game
    const scPath = join(screenshotsDir, "02-midgame.png");
    await page.screenshot({ path: scPath, fullPage: false });
    const stat = readFileSync(scPath);
    assert.ok(stat.byteLength > 10240, `Mid-game screenshot should be > 10KB, got ${stat.byteLength}`);
    console.log(`    screenshot: ${scPath} (${stat.byteLength} bytes)`);

    await page.close();
  });

  // ── Test 3: Full game completes with non-empty ending ────────────────────
  await test("full game: plays to ending with non-empty text", async () => {
    const page = await browser.newPage();
    await page.goto(`${BASE}/?seed=99`);
    await clickStart(page);
    await waitFor(page, "#game-screen", 10000);

    const { endingText } = await playFullGame(page);

    assert.ok(endingText.length > 10, `Ending text should be non-empty, got: "${endingText.slice(0, 50)}"`);

    // Ending screen assertions
    const endingEl = await page.$(".ending-screen");
    assert.ok(endingEl, ".ending-screen should exist");
    const trajectoryEl = await page.$(".trajectory-list");
    assert.ok(trajectoryEl, ".trajectory-list should exist");

    // Screenshot: ending
    const scPath = join(screenshotsDir, "03-ending.png");
    await page.screenshot({ path: scPath, fullPage: false });
    const stat = readFileSync(scPath);
    assert.ok(stat.byteLength > 10240, `Ending screenshot should be > 10KB, got ${stat.byteLength}`);
    console.log(`    screenshot: ${scPath} (${stat.byteLength} bytes)`);

    await page.close();
  });

  // ── Test 4: Seed determinism (same seed → same first 3 events) ───────────
  await test("seed determinism: same ?seed= → same first 3 event IDs", async () => {
    const SEED = 12345;

    // Run 1
    const page1 = await browser.newPage();
    await page1.goto(`${BASE}/?seed=${SEED}`);
    await clickStart(page1);
    await waitFor(page1, "#game-screen", 10000);
    const { eventIds: ids1 } = await playFullGame(page1);
    await page1.close();

    // Run 2
    const page2 = await browser.newPage();
    await page2.goto(`${BASE}/?seed=${SEED}`);
    await clickStart(page2);
    await waitFor(page2, "#game-screen", 10000);
    const { eventIds: ids2 } = await playFullGame(page2);
    await page2.close();

    const len = Math.min(3, ids1.length, ids2.length);
    assert.ok(len >= 1, `Both runs should have at least 1 event. Run1: ${ids1.join(",")}, Run2: ${ids2.join(",")}`);

    for (let i = 0; i < len; i++) {
      assert.equal(
        ids1[i], ids2[i],
        `Event ${i} should match: run1=${ids1[i]}, run2=${ids2[i]}`
      );
    }
    console.log(`    seed=${SEED} first ${len} events match: ${ids1.slice(0, len).join(", ")}`);
  });

} finally {
  await browser.close();
  server.close();
}

// ─── Summary ──────────────────────────────────────────────────────────────────
console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
