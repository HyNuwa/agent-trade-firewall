import { createHash } from "node:crypto";
import { type CoinGeckoClient } from "./coingecko.ts";
import { type EvidenceSnapshot, type TradeIntent } from "./evaluate.ts";
import { isSolanaProgramId as isSolanaAddress, requireApprovedPolicy, type ApprovedPolicy } from "./policy.ts";

export type EvidenceClients = {
  coinGecko: CoinGeckoClient;
  clock: () => Date;
};

const tokenInfoRuleIds = new Set([
  "R-HONEYPOT", "R-MINT-AUTHORITY", "R-FREEZE-AUTHORITY", "R-TRUST", "R-HOLDERS", "R-DEVELOPER",
]);

export async function gatherEvidence(
  intent: TradeIntent,
  policy: ApprovedPolicy,
  { coinGecko, clock }: EvidenceClients,
): Promise<EvidenceSnapshot> {
  const approved = requireApprovedPolicy(policy);
  if (approved.scope.network !== intent.network || approved.scope.walletRef !== intent.walletRef) {
    throw new TypeError("The Approved Policy scope must match the Trade Intent network and wallet.");
  }
  if (!isSolanaAddress(intent.inputMint) || !isSolanaAddress(intent.outputMint)) {
    throw new TypeError("Live Trade Intent requires valid Solana input and output Mints.");
  }
  const { coinGeckoId } = intent.outputAsset;
  if (coinGeckoId && (!coinGeckoId.isWellFormed() || coinGeckoId === "." || coinGeckoId === "..")) {
    throw new TypeError("Live Trade Intent requires a valid CoinGecko ID when one is supplied.");
  }
  const [identity, tokenInfo] = await Promise.all([
    coinGeckoId ? coinGecko.getCanonicalMint(coinGeckoId) : undefined,
    approved.rules.some(({ id }) => tokenInfoRuleIds.has(id)) ? coinGecko.getTokenInfo(intent.outputMint) : undefined,
  ]);
  const evaluatedAt = clock().toISOString();
  return {
    evaluatedAt,
    candidate: {
      subject: {
        network: intent.network,
        candidateRef: `intent-${createHash("sha256").update(JSON.stringify(intent)).digest("hex")}`,
      },
      source: { provider: "Trade Intent", locator: "outputMint" },
      timestamp: { meaning: "candidate-observed-at", value: evaluatedAt },
      provenance: "live",
      value: intent.outputMint,
      unit: "solana-mint",
    },
    identity: identity ?? {
      subject: { network: intent.network },
      source: { provider: "CoinGecko", locator: "/coins/{id}", field: "platforms.solana" },
      timestamp: { meaning: "not-requested-at", value: evaluatedAt },
      provenance: "live",
      status: "unavailable",
      reason: "no CoinGecko ID in intent",
    },
    ...tokenInfo,
    unavailableRuleEvidence: Object.fromEntries(approved.rules.slice(1)
      .filter(({ id }) => !tokenInfoRuleIds.has(id))
      .map(({ id }) => [id, "not gathered yet"])),
  };
}
