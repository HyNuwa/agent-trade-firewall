import { type EvidenceSnapshot } from "./evaluate.ts";
import { isSolanaProgramId as isSolanaAddress } from "./policy.ts";
import { ProviderRequestError, providerResponseTime } from "./provider-recording.ts";

const proBaseUrl = "https://pro-api.coingecko.com/api/v3";
const timeoutMs = 5_000;

type IdentityEvidence = NonNullable<EvidenceSnapshot["identity"]>;
type IdentityOutcome = ({ status: "observed"; value: string; unit: "solana-mint" }
  | { status: "unavailable"; reason: string }) & { retrievedAt?: string };
const timeoutReason = "CoinGecko request timed out after 5 seconds.";

export type CoinGeckoClient = {
  getCanonicalMint(coinGeckoId: string): Promise<IdentityEvidence>;
};

type CoinGeckoOptions = {
  clock?: () => Date;
} & (
  | { mode?: "live"; fetch?: typeof globalThis.fetch; env?: Readonly<Record<string, string | undefined>> }
  | { mode: "recorded"; fetch: typeof globalThis.fetch }
);

export function createCoinGeckoClient(options: CoinGeckoOptions = {}): CoinGeckoClient {
  const { fetch = globalThis.fetch, clock = () => new Date() } = options;
  const provenance = options.mode ?? "live";
  if (options.mode === "recorded" && !options.fetch) throw new TypeError("Recorded mode requires replay fetch.");
  const apiKey = options.mode === "recorded" ? undefined : (options.env ?? process.env).API_COINGECKO;
  if (provenance === "live" && !apiKey?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");

  async function readIdentity(locator: string, signal: AbortSignal): Promise<IdentityOutcome> {
    let response: Response;
    try {
      response = await fetch(`${proBaseUrl}${locator}`, {
        ...(apiKey && { headers: { "x-cg-pro-api-key": apiKey } }),
        redirect: "error",
        signal,
      });
    } catch (error) {
      if (error instanceof ProviderRequestError) {
        return {
          status: "unavailable",
          reason: error.kind === "timeout" ? timeoutReason : "CoinGecko request failed.",
          retrievedAt: error.retrievedAt,
        };
      }
      return { status: "unavailable", reason: "CoinGecko request failed." };
    }
    const retrievedAt = providerResponseTime(response);
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return {
        status: "unavailable",
        reason: response.status === 429 ? "CoinGecko rate limit (HTTP 429)." : `CoinGecko returned HTTP ${response.status}.`,
        retrievedAt,
      };
    }

    let payload: { platforms?: { solana?: unknown } } | null;
    try {
      payload = await response.json();
    } catch {
      return { status: "unavailable", reason: "CoinGecko returned malformed JSON.", retrievedAt };
    }
    const mint = payload?.platforms?.solana;
    if (!isSolanaAddress(mint) || (apiKey && mint.includes(apiKey))) {
      return { status: "unavailable", reason: "CoinGecko platforms.solana is missing or not a valid Solana Mint.", retrievedAt };
    }
    return { status: "observed", value: mint, unit: "solana-mint", retrievedAt };
  }

  return {
    async getCanonicalMint(coinGeckoId) {
      const locator = `/coins/${encodeURIComponent(coinGeckoId)}`;
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<IdentityOutcome>((resolve) => {
        timer = setTimeout(() => {
          const retrievedAt = clock().toISOString();
          resolve({ status: "unavailable", reason: timeoutReason, retrievedAt });
          controller.abort(new ProviderRequestError("timeout", retrievedAt));
        }, timeoutMs);
      });
      try {
        const { retrievedAt, ...outcome } = await Promise.race([readIdentity(locator, controller.signal), timeout]);
        return {
          ...outcome,
          subject: { network: "solana", coinGeckoId },
          source: { provider: "CoinGecko", locator, field: "platforms.solana" },
          timestamp: { meaning: "retrieved-at", value: retrievedAt ?? clock().toISOString() },
          provenance,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
