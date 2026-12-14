import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createWebApiHandler,
  isWebApiPath,
  toNodeListener,
  type WebApiDependencies,
} from "./web-api.ts";

export const DEFAULT_WEB_PORT = 4173;
export const DEFAULT_WEB_HOST = "127.0.0.1";
export const defaultWebDistDirectory = fileURLToPath(new URL("../web/dist", import.meta.url));

const MIME_TYPES: Readonly<Record<string, string>> = Object.freeze({
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".map": "application/json; charset=utf-8",
});

export type WebServerOptions = Readonly<{
  distDirectory?: string;
  api?: WebApiDependencies;
}>;

function mimeTypeFor(filePath: string): string {
  return MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

function sendStaticFile(
  res: ServerResponse,
  filePath: string,
  method: string,
  isHashedAsset: boolean,
): void {
  const data = readFileSync(filePath);
  res.statusCode = 200;
  res.setHeader("content-type", mimeTypeFor(filePath));
  res.setHeader("content-length", String(data.byteLength));
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader(
    "cache-control",
    isHashedAsset ? "public, max-age=31536000, immutable" : "no-cache",
  );
  if (method === "HEAD") {
    res.end();
    return;
  }
  res.end(data);
}

function sendNotBuiltFallback(res: ServerResponse, method: string): void {
  const html = [
    "<!doctype html>",
    '<html lang="en">',
    "<head>",
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    "  <title>Agent Trade Firewall — Frontend Not Built</title>",
    "  <style>",
    "    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #090b0e; color: #e5e7eb; padding: 3rem 1.5rem; }",
    "    main { max-width: 42rem; margin: 0 auto; background: #10141b; border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 2rem; }",
    "    h1 { margin-top: 0; font-size: 1.35rem; color: #10b981; }",
    "    code { background: #181e28; padding: 0.15rem 0.4rem; border-radius: 4px; font-family: ui-monospace, monospace; }",
    "    a { color: #10b981; }",
    "  </style>",
    "</head>",
    "<body>",
    "  <main>",
    "    <h1>Agent Trade Firewall API is running</h1>",
    "    <p>The React frontend bundle under <code>web/dist/</code> has not been built yet.</p>",
    "    <p>Build it with <code>npm run web:build</code> and refresh, or run <code>npm run web:dev</code> for Vite HMR alongside <code>npm run ui</code>.</p>",
    "    <p>Live API &amp; discovery endpoints available now:</p>",
    "    <ul>",
    '      <li><a href="/api/health">/api/health</a></li>',
    '      <li><a href="/api/scenarios">/api/scenarios</a></li>',
    '      <li><a href="/.well-known/firewall-attestation.json">/.well-known/firewall-attestation.json</a></li>',
    '      <li><a href="/SKILL.md">/SKILL.md</a></li>',
    '      <li><a href="/llms.txt">/llms.txt</a></li>',
    "    </ul>",
    "  </main>",
    "</body>",
    "</html>",
  ].join("\n");

  const body = Buffer.from(html, "utf8");
  res.statusCode = 503;
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.setHeader("content-length", String(body.byteLength));
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  if (method === "HEAD") {
    res.end();
    return;
  }
  res.end(body);
}

export function createWebServer(options: WebServerOptions = {}): Server {
  const distDir = resolve(options.distDirectory ?? defaultWebDistDirectory);
  const apiHandler = createWebApiHandler(options.api);
  const apiListener = toNodeListener(apiHandler, { maxBodyBytes: options.api?.maxBodyBytes });

  return createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      let pathname: string;
      try {
        pathname = new URL(req.url ?? "/", "http://localhost").pathname;
      } catch {
        res.statusCode = 400;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: { code: "INVALID_URL", message: "Malformed request URL." } }));
        return;
      }

      if (isWebApiPath(pathname)) {
        await apiListener(req, res);
        return;
      }

      const method = (req.method ?? "GET").toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        res.statusCode = 405;
        res.setHeader("allow", "GET, HEAD");
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ error: { code: "METHOD_NOT_ALLOWED", message: "Method not allowed." } }));
        return;
      }

      let decodedPath: string;
      try {
        decodedPath = decodeURIComponent(pathname);
      } catch {
        res.statusCode = 400;
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end("Malformed URL path.");
        return;
      }

      const relativePath = decodedPath.replace(/^\/+/, "");
      const candidatePath = resolve(distDir, relativePath || "index.html");
      const withinDist = candidatePath === distDir || candidatePath.startsWith(distDir + sep);

      if (withinDist && existsSync(candidatePath)) {
        const stats = statSync(candidatePath);
        if (stats.isFile()) {
          sendStaticFile(res, candidatePath, method, decodedPath.startsWith("/assets/"));
          return;
        }
      }

      const indexPath = join(distDir, "index.html");
      if (existsSync(indexPath)) {
        sendStaticFile(res, indexPath, method, false);
        return;
      }

      sendNotBuiltFallback(res, method);
    })().catch(() => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("content-type", "application/json; charset=utf-8");
      }
      if (!res.writableEnded) {
        res.end(JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error." } }));
      }
    });
  });
}

function parsePort(raw: string | undefined): number {
  if (!raw || !raw.trim()) return DEFAULT_WEB_PORT;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65_535) {
    throw new RangeError(`Invalid PORT "${raw}". Expected an integer between 0 and 65535.`);
  }
  return parsed;
}

if (import.meta.main) {
  const port = parsePort(process.env.PORT);
  const host = process.env.HOST?.trim() || DEFAULT_WEB_HOST;
  const server = createWebServer();
  const liveMode = Boolean(process.env.API_COINGECKO?.trim()) ? "enabled" : "recorded-only";

  server.listen(port, host, () => {
    const address = server.address();
    const activePort = typeof address === "object" && address ? address.port : port;
    process.stdout.write(
      `Agent Trade Firewall web server listening on http://${host}:${activePort} (live=${liveMode})\n`,
    );
  });
}
