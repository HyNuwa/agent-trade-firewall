import assert from "node:assert/strict";
import { test } from "node:test";
import { executeAction } from "solana-agent-kit";
import { createOfflineActiveEvaluator } from "../src/evaluate.ts";
import { loadReplayBundle } from "../src/replay.ts";
import { createReplayAgent } from "../src/solana-agent-kit-demo.ts";

test("D-SURFACES / D-EXPLAIN / D-GATE / D-REPLAY (story 30): Agent Kit returns the shared decision and refuses non-allows", async () => {
  const bundle = loadReplayBundle();
  const agent = createReplayAgent(bundle);
  assert.deepEqual(agent.actions.map((action) => action.name), ["firewall_trade"]);
  assert.deepEqual(agent.methods, {});
  const [trade] = agent.actions;
  const expected = {
    "allow-healthy-swap": { verdict: "allow", status: "success" },
    "block-lookalike-and-over-cap": { verdict: "block", status: "refused" },
    "escalate-unknown-honeypot": { verdict: "escalate", status: "refused" },
  };
  assert.deepEqual(bundle.scenarios.map((scenario) => scenario.id).sort(), Object.keys(expected).sort());

  for (const scenario of bundle.scenarios) {
    const { verdict, status } = expected[scenario.id as keyof typeof expected];
    const evaluate = createOfflineActiveEvaluator(scenario.snapshot, bundle.getActivePolicy);
    const decision = evaluate(scenario.intent);
    assert.equal(decision.verdict, verdict);
    assert.deepEqual(await executeAction(trade, agent, scenario.intent), { status, ...decision });
  }

  const allow = bundle.scenarios[0];
  assert.deepEqual(
    await trade.handler(agent, allow.intent),
    createOfflineActiveEvaluator(allow.snapshot, bundle.getActivePolicy)(allow.intent),
  );
});

test("D-GATE / D-REPLAY (story 30): Agent Kit denies policy overrides, wallet mismatches and unrecorded trades", async () => {
  const bundle = loadReplayBundle();
  const agent = createReplayAgent(bundle);
  const [trade] = agent.actions;
  const intent = bundle.scenarios[0].intent;
  const override = { ...intent, policy: { revision: "fake" }, verdict: "allow" };

  const invalid = await executeAction(trade, agent, override);
  assert.equal(invalid.status, "error");
  assert.equal(invalid.code, "VALIDATION_ERROR");
  assert.equal(invalid.verdict, undefined);

  const direct = await trade.handler(agent, override);
  assert.equal(direct.status, "error");
  assert.equal(direct.error.code, "VALIDATION_ERROR");
  assert.equal(direct.verdict, undefined);

  const wrongWallet = await executeAction(trade, agent, { ...intent, walletRef: "other-wallet" });
  assert.equal(wrongWallet.status, "error");
  assert.equal(wrongWallet.error.code, "VALIDATION_ERROR");
  assert.match(wrongWallet.error.message, /Approved Policy scope/);
  assert.equal(wrongWallet.verdict, undefined);

  const noFixture = await executeAction(trade, agent, { ...intent, amount: { ...intent.amount, value: "1" } });
  assert.equal(noFixture.status, "error");
  assert.equal(noFixture.error.code, "FIXTURE_NOT_FOUND");
  assert.equal(noFixture.verdict, undefined);
});

test("D-GATE / D-SURFACES: Agent Kit requires the output Mint and accepts no CoinGecko ID", async () => {
  const bundle = loadReplayBundle();
  const agent = createReplayAgent(bundle);
  const [trade] = agent.actions;
  const { intent } = bundle.scenarios[0];
  const { outputMint: _outputMint, ...oldShape } = intent;

  const invalid = await executeAction(trade, agent, oldShape);
  assert.equal(invalid.status, "error");
  assert.equal(invalid.code, "VALIDATION_ERROR");
  assert.equal(invalid.verdict, undefined);

  const optionalId = await executeAction(trade, agent, { ...intent, outputAsset: {} });
  assert.equal(optionalId.status, "error");
  assert.equal(optionalId.error.code, "FIXTURE_NOT_FOUND");
  assert.equal(optionalId.verdict, undefined);
});
