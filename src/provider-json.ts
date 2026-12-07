import { ProviderRequestError, providerResponseTime } from "./provider-recording.ts";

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
  request?: Pick<RequestInit, "method" | "body">,
): Promise<Retrieved<unknown>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  type Outcome = ({ status: "observed"; value: unknown } | Unavailable) & { retrievedAt?: string };
  const timeoutReason = `${provider} request timed out after 5 seconds.`;
  const timeout = new Promise<Outcome>((resolve) => {
    timer = setTimeout(() => {
      const retrievedAt = clock().toISOString();
      resolve({ ...unavailable(timeoutReason), retrievedAt });
      controller.abort(new ProviderRequestError("timeout", retrievedAt));
    }, 5_000);
  });
  async function read(): Promise<Outcome> {
    let response: Response;
    try {
      response = await fetch(url, { ...request, headers, redirect: "error", signal: controller.signal });
    } catch (error) {
      if (error instanceof ProviderRequestError) {
        return {
          ...unavailable(error.kind === "timeout" ? timeoutReason : `${provider} request failed.`),
          retrievedAt: error.retrievedAt,
        };
      }
      return unavailable(`${provider} request failed.`);
    }
    const retrievedAt = providerResponseTime(response);
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return {
        ...unavailable(response.status === 429 ? `${provider} rate limit (HTTP 429).`
          : `${provider} returned HTTP ${response.status}.`),
        retrievedAt,
      };
    }
    try {
      return { status: "observed", value: await response.json(), retrievedAt };
    } catch {
      return { ...unavailable(`${provider} returned malformed JSON.`), retrievedAt };
    }
  }
  try {
    const outcome = await Promise.race([read(), timeout]);
    return { ...outcome, retrievedAt: outcome.retrievedAt ?? clock().toISOString() };
  } finally {
    clearTimeout(timer);
  }
}
