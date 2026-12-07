import { type EvidenceSnapshot } from "./evaluate.ts";
import { isSolanaProgramId as isSolanaAddress } from "./policy.ts";

const proBaseUrl = "https://pro-api.coingecko.com/api/v3";
const timeoutMs = 5_000;

type IdentityEvidence = NonNullable<EvidenceSnapshot["identity"]>;
type IdentityOutcome = { status: "observed"; value: string; unit: "solana-mint" }
  | { status: "unavailable"; reason: string };

export type CoinGeckoClient = {
  getCanonicalMint(coinGeckoId: string): Promise<IdentityEvidence>;
};

export function createCoinGeckoClient({
  fetch = globalThis.fetch,
  clock = () => new Date(),
  env = process.env,
}: {
  fetch?: typeof globalThis.fetch;
  clock?: () => Date;
  env?: Readonly<Record<string, string | undefined>>;
} = {}): CoinGeckoClient {
  const configuredKey = env.API_COINGECKO;
  if (!configuredKey?.trim()) throw new TypeError("API_COINGECKO is required in live mode.");
  const apiKey = configuredKey;

  async function readIdentity(locator: string, signal: AbortSignal): Promise<IdentityOutcome> {
    let response: Response;
    try {
      response = await fetch(`${proBaseUrl}${locator}`, {
        headers: { "x-cg-pro-api-key": apiKey },
        redirect: "error",
        signal,
      });
    } catch {
      return { status: "unavailable", reason: "CoinGecko request failed." };
    }
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return {
        status: "unavailable",
        reason: response.status === 429 ? "CoinGecko rate limit (HTTP 429)." : `CoinGecko returned HTTP ${response.status}.`,
      };
    }

    let payload: { platforms?: { solana?: unknown } } | null;
    try {
      payload = await response.json();
    } catch {
      return { status: "unavailable", reason: "CoinGecko returned malformed JSON." };
    }
    const mint = payload?.platforms?.solana;
    if (!isSolanaAddress(mint) || mint.includes(apiKey)) {
      return { status: "unavailable", reason: "CoinGecko platforms.solana is missing or not a valid Solana Mint." };
    }
    return { status: "observed", value: mint, unit: "solana-mint" };
  }

  return {
    async getCanonicalMint(coinGeckoId) {
      const locator = `/coins/${encodeURIComponent(coinGeckoId)}`;
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const timeout = new Promise<IdentityOutcome>((resolve) => {
        timer = setTimeout(() => {
          resolve({ status: "unavailable", reason: "CoinGecko request timed out after 5 seconds." });
          controller.abort();
        }, timeoutMs);
      });
      try {
        const outcome = await Promise.race([readIdentity(locator, controller.signal), timeout]);
        return {
          ...outcome,
          subject: { network: "solana", coinGeckoId },
          source: { provider: "CoinGecko", locator, field: "platforms.solana" },
          timestamp: { meaning: "retrieved-at", value: clock().toISOString() },
          provenance: "live",
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
