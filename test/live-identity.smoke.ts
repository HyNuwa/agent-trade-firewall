import assert from "node:assert/strict";
import { test } from "node:test";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { createOfflineEvaluator } from "../src/evaluate.ts";
import { gatherEvidence } from "../src/gather-evidence.ts";
import { createOfflinePolicyLifecycle } from "../src/policy.ts";
import { loadReplayBundle } from "../src/replay.ts";

test("R-IDENTITY: CoinGecko Pro returns the Canonical Mint for BONK", {
  skip: process.env.ATF_LIVE_IDENTITY_SMOKE !== "1",
}, async () => {
  const { policy: replayPolicy, scenarios: [{ intent: fixtureIntent }] } = loadReplayBundle();
  const lifecycle = createOfflinePolicyLifecycle();
  const policy = lifecycle.approve(lifecycle.review({ ...replayPolicy, rules: replayPolicy.rules.slice(0, 1) }));
  const intent = {
    ...fixtureIntent,
    inputMint: "So11111111111111111111111111111111111111112",
    outputMint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    outputAsset: { coinGeckoId: "bonk" },
  };
  const clock = () => new Date();
  const coinGecko = createCoinGeckoClient({ clock });
  const snapshot = await gatherEvidence(intent, policy, { clock, coinGecko });
  const decision = createOfflineEvaluator(snapshot)(intent, policy);
  assert.equal(decision.mode, "live");
  assert.equal(decision.ruleResults[0].status, "pass");
  assert.equal(decision.verdict, "escalate");
});
