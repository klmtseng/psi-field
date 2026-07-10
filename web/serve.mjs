/**
 * web/serve.mjs — Static file server for Ψ-Field Web UI
 * Usage: node web/serve.mjs [port]
 * Serves web/dist/ on http://localhost:<port> (default 3456)
 */
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = join(__dirname, "dist");
const port = parseInt(process.argv[2] ?? "3456", 10);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css":  "text/css; charset=utf-8",
  ".js":   "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg":  "image/svg+xml; charset=utf-8",
  ".png":  "image/png",
  ".jpg":  "image/jpeg",
  ".map":  "application/json",
};

const server = createServer((req, res) => {
  let urlPath = (req.url ?? "/").split("?")[0];
  if (urlPath === "/" || urlPath === "") urlPath = "/index.html";

  let filePath = join(distDir, urlPath);

  // Security: don't allow path traversal
  if (!filePath.startsWith(distDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (!existsSync(filePath)) {
    // SPA fallback: return index.html for unknown paths
    filePath = join(distDir, "index.html");
    if (!existsSync(filePath)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
  }

  const ext = extname(filePath);
  const mime = MIME[ext] ?? "application/octet-stream";

  try {
    const body = readFileSync(filePath);
    res.writeHead(200, {
      "Content-Type": mime,
      "Cache-Control": "no-cache",
      "Access-Control-Allow-Origin": "*",
    });
    res.end(body);
  } catch {
    res.writeHead(500);
    res.end("Server error");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Ψ-Field server running at http://localhost:${port}/`);
});

export {};
