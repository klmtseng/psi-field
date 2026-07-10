/**
 * web/build.mjs — esbuild bundler for Ψ-Field Web UI
 * Usage: node web/build.mjs [--watch]
 */
import * as esbuild from "esbuild";
import { copyFileSync, mkdirSync, cpSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const webDir = __dirname;
const distDir = join(webDir, "dist");

// Ensure dist directories exist
mkdirSync(distDir, { recursive: true });
mkdirSync(join(distDir, "scenes"), { recursive: true });
mkdirSync(join(distDir, "content", "psi-field", "events"), { recursive: true });

// Bundle JS: esbuild handles .ts natively, including .js→.ts resolution
const ctx = await esbuild.context({
  entryPoints: [join(webDir, "main.ts")],
  bundle: true,
  format: "esm",
  outfile: join(distDir, "bundle.js"),
  platform: "browser",
  target: ["firefox100"],
  sourcemap: true,
  // Resolve .js imports from TypeScript as .ts
  plugins: [
    {
      name: "resolve-ts-js",
      setup(build) {
        build.onResolve({ filter: /\.js$/ }, async (args) => {
          const tsPath = args.path.replace(/\.js$/, ".ts");
          const full = join(args.resolveDir, tsPath);
          if (existsSync(full)) return { path: full };
          return null;
        });
      },
    },
  ],
});

await ctx.rebuild();

// Copy static assets
copyFileSync(join(webDir, "index.html"), join(distDir, "index.html"));
copyFileSync(join(webDir, "style.css"), join(distDir, "style.css"));

// Copy scenes
const scenesDir = join(webDir, "scenes");
if (existsSync(scenesDir)) {
  cpSync(scenesDir, join(distDir, "scenes"), { recursive: true });
}

// Copy psi-field content
const contentDir = join(root, "content", "psi-field");
cpSync(contentDir, join(distDir, "content", "psi-field"), { recursive: true });

console.log("✓ Build complete → web/dist/");

const isWatch = process.argv.includes("--watch");
if (isWatch) {
  await ctx.watch();
  console.log("Watching for changes...");
} else {
  await ctx.dispose();
}
