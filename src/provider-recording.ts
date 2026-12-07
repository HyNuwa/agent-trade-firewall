import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";

const keyHeader = /^(?:x-cg-(?:pro|demo)-api-key|x-api-key|authorization|proxy-authorization|cookie)$/i;
const credentialParameter = /^(?:x-cg-(?:pro|demo)-api-key|x-api-key|api[-_]?key|key|token|access_token|authorization)$/i;
const credentialPattern = /x-cg-(?:pro|demo)-api-key|x-api-key|\bCG-[A-Za-z0-9_-]{16,}\b|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b|\b(?!1{32}\b)[0-9a-f]{32}\b/gi;
const timestamp = z.string().datetime({ precision: 3 });
const entryFields = { url: z.string().url(), retrievedAt: timestamp };
const recordingSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  evaluatedAt: timestamp,
  responses: z.array(z.union([
    z.object({
      ...entryFields,
      status: z.number().int().min(200).max(599),
      body: z.string().nullable(),
    }).strict(),
    z.object({ ...entryFields, error: z.enum(["request", "timeout"]) }).strict(),
  ])),
}).strict();

type RecordedResponse = z.infer<typeof recordingSchema>["responses"][number];
const responseTimes = new WeakMap<Response, string>();
const bodylessStatuses = new Set([204, 205, 304]);

export class ProviderRequestError extends Error {
  readonly kind: "request" | "timeout";
  readonly retrievedAt: string;

  constructor(kind: "request" | "timeout", retrievedAt: string) {
    super(kind === "timeout" ? "Provider request timed out." : "Provider request failed.");
    this.kind = kind;
    this.retrievedAt = retrievedAt;
  }
}

export function providerResponseTime(response: Response): string | undefined {
  return responseTimes.get(response);
}

function safeRequest(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  const request = input instanceof Request ? input : undefined;
  if ((init?.method ?? request?.method ?? "GET").toUpperCase() !== "GET") {
    throw new TypeError("Provider recordings support GET requests only.");
  }
  const url = new URL(request?.url ?? String(input));
  const credentials = [decodeURIComponent(url.username), decodeURIComponent(url.password)];
  url.username = url.password = url.hash = "";
  for (const key of new Set(url.searchParams.keys())) {
    if (!credentialParameter.test(key)) continue;
    credentials.push(...url.searchParams.getAll(key));
    url.searchParams.delete(key);
  }
  for (const [name, value] of new Headers(init?.headers ?? request?.headers)) {
    if (keyHeader.test(name)) credentials.push(value, value.replace(/^(?:Bearer|Basic)\s+/i, ""));
  }
  function redact(value: string) {
    for (const credential of credentials.filter(Boolean).sort((a, b) => b.length - a.length)) {
      for (const variant of new Set([credential, encodeURIComponent(credential), JSON.stringify(credential).slice(1, -1)])) {
        value = value.replaceAll(variant, "[REDACTED]");
      }
    }
    return value.replace(credentialPattern, "[REDACTED]");
  }
  return { url: redact(url.href), redact, signal: init?.signal ?? request?.signal };
}

function toResponse(entry: Extract<RecordedResponse, { status: number }>, headers?: Headers) {
  const response = new Response(entry.body, { status: entry.status, ...(headers && { headers }) });
  responseTimes.set(response, entry.retrievedAt);
  return response;
}

export function createProviderRecorder({
  fetch = globalThis.fetch,
  clock = () => new Date(),
  version = 1,
}: { fetch?: typeof globalThis.fetch; clock?: () => Date; version?: z.infer<typeof recordingSchema>["version"] } = {}) {
  const responses: RecordedResponse[] = [];
  const recordingFetch: typeof globalThis.fetch = async (input, init) => {
    const { url, redact, signal } = safeRequest(input, init);
    const now = () => clock().toISOString();
    let aborted: ProviderRequestError | undefined;
    function onAbort() {
      aborted = signal?.reason instanceof ProviderRequestError ? signal.reason : new ProviderRequestError("request", now());
      responses.push({ url, error: aborted.kind, retrievedAt: aborted.retrievedAt });
    }
    if (signal?.aborted) {
      onAbort();
      throw aborted;
    }
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const response = await fetch(input, init);
      const body = bodylessStatuses.has(response.status) ? null : await response.text().catch(() => "");
      if (aborted) throw aborted;
      const entry = { url, status: response.status, body: body === null ? null : redact(body), retrievedAt: now() };
      const captured = toResponse(entry, response.headers);
      responses.push(entry);
      return captured;
    } catch {
      if (aborted) throw aborted;
      const retrievedAt = now();
      responses.push({ url, error: "request", retrievedAt });
      throw new ProviderRequestError("request", retrievedAt);
    } finally {
      signal?.removeEventListener("abort", onAbort);
    }
  };
  return {
    fetch: recordingFetch,
    save(path: string, evaluatedAt: string) {
      writeFileSync(path, JSON.stringify({ version, evaluatedAt, responses }, null, 2) + "\n", { mode: 0o600 });
    },
  };
}

export function loadProviderRecording(path: string) {
  const raw = readFileSync(path, "utf8");
  if (raw.search(credentialPattern) !== -1) throw new TypeError("Provider recording contains credential-like content.");
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new TypeError("Expected a JSON provider recording.");
  }
  const parsed = recordingSchema.safeParse(payload);
  if (!parsed.success || parsed.data.responses.some((entry) =>
    safeRequest(entry.url).url !== entry.url ||
    ("status" in entry && bodylessStatuses.has(entry.status) && entry.body !== null)
  )) throw new TypeError("Invalid provider recording.");
  const { version, evaluatedAt, responses } = parsed.data;
  const clock = () => new Date(evaluatedAt);
  return {
    version,
    clock,
    requestUrls: responses.map(({ url }) => url),
    createFetch(): typeof globalThis.fetch {
      const byUrl = new Map<string, RecordedResponse[]>();
      for (const entry of responses) {
        const entries = byUrl.get(entry.url) ?? [];
        entries.push(entry);
        byUrl.set(entry.url, entries);
      }
      return async (input, init) => {
        const { url } = safeRequest(input, init);
        const entry = byUrl.get(url)?.shift();
        if (!entry) throw new ProviderRequestError("request", evaluatedAt);
        if ("error" in entry) throw new ProviderRequestError(entry.error, entry.retrievedAt);
        return toResponse(entry);
      };
    },
  };
}
