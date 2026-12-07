type Unavailable = { status: "unavailable"; reason: string };

export type Retrieved<T> = ({ status: "observed"; value: T } | Unavailable) & { retrievedAt: string };

export function unavailable(reason: string): Unavailable {
  return { status: "unavailable", reason };
}

export function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function positiveInteger(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d*$/.test(value);
}

export async function getProviderJson(
  fetch: typeof globalThis.fetch,
  clock: () => Date,
  provider: string,
  url: string,
  headers: HeadersInit,
): Promise<Retrieved<unknown>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Unavailable>((resolve) => {
    timer = setTimeout(() => {
      resolve(unavailable(`${provider} request timed out after 5 seconds.`));
      controller.abort();
    }, 5_000);
  });
  async function read(): Promise<{ status: "observed"; value: unknown } | Unavailable> {
    let response: Response;
    try {
      response = await fetch(url, { headers, redirect: "error", signal: controller.signal });
    } catch {
      return unavailable(`${provider} request failed.`);
    }
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return unavailable(response.status === 429 ? `${provider} rate limit (HTTP 429).`
        : `${provider} returned HTTP ${response.status}.`);
    }
    try {
      return { status: "observed", value: await response.json() };
    } catch {
      return unavailable(`${provider} returned malformed JSON.`);
    }
  }
  try {
    const outcome = await Promise.race([read(), timeout]);
    return { ...outcome, retrievedAt: clock().toISOString() };
  } finally {
    clearTimeout(timer);
  }
}
