import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createOfflineActiveEvaluator, type Decision } from "../src/evaluate.ts";
import { defaultReplayFixturePath, loadReplayBundle, loadReplayBundleFromObject } from "../src/replay.ts";

const serverEntryPath = fileURLToPath(new URL("../src/mcp-server.ts", import.meta.url));

async function withMcpClient<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntryPath, "--fixtures", defaultReplayFixturePath],
    stderr: "pipe",
  });
  const client = new Client({ name: "agent-trade-firewall-test-client", version: "0.0.0" });
  await client.connect(transport);
  try {
    return await run(client);
  } finally {
    await client.close();
  }
}

function firstText(content: unknown): string {
  assert.ok(Array.isArray(content) && content.length > 0, "expected non-empty MCP content array");
  const item = content[0] as { type?: string; text?: string };
  assert.equal(item.type, "text");
  assert.ok(typeof item.text === "string");
  return item.text;
}

test("D-SURFACES / D-EXPLAIN / D-REPLAY (stories 29, 31, 32): MCP evaluate tool matches offline evaluator for allow, block, and escalate", async () => {
  const bundle = loadReplayBundle(defaultReplayFixturePath);
  const expectedVerdicts = new Map<string, Decision["verdict"]>([
    ["allow-healthy-swap", "allow"],
    ["block-lookalike-and-over-cap", "block"],
    ["escalate-unknown-honeypot", "escalate"],
  ]);

  await withMcpClient(async (client) => {
    const { tools } = await client.listTools();
    const evaluateTool = tools.find((tool) => tool.name === "evaluate");
    assert.ok(evaluateTool, 'expected MCP server to expose "evaluate" tool');
    assert.ok(evaluateTool.inputSchema, "expected inputSchema on evaluate tool");
    assert.ok(evaluateTool.outputSchema, "expected outputSchema on evaluate tool");
    assert.equal(evaluateTool.annotations?.readOnlyHint, true);
    assert.equal(evaluateTool.annotations?.openWorldHint, false);

    for (const scenario of bundle.scenarios) {
      const directDecision = createOfflineActiveEvaluator(
        scenario.snapshot,
        bundle.getActivePolicy,
      )(scenario.intent);
      assert.equal(scenario.intent.outputMint, scenario.snapshot.candidate.value);
      assert.equal(directDecision.verdict, expectedVerdicts.get(scenario.id));

      const first = await client.callTool({ name: "evaluate", arguments: scenario.intent });
      assert.notEqual(first.isError, true);
      // Synthetic fixtures are not CoinGecko data, so the replay carries no attribution.
      assert.deepEqual(first.structuredContent, directDecision);
      assert.deepEqual(JSON.parse(firstText(first.content)), directDecision);

      // Deterministic offline replay: repeated call preserves decisionRef, rule outcomes, and provenance.
      const second = await client.callTool({ name: "evaluate", arguments: scenario.intent });
      assert.notEqual(second.isError, true);
      assert.deepEqual(second.structuredContent, first.structuredContent);
    }

    // Preserving caller key order yields identical decisionRef across direct and MCP surfaces.
    const allowScenario = bundle.scenarios[0];
    const reorderedIntent = {
      outputAsset: { coinGeckoId: allowScenario.intent.outputAsset.coinGeckoId },
      amount: { unit: allowScenario.intent.amount.unit, value: allowScenario.intent.amount.value },
      outputMint: allowScenario.intent.outputMint,
      inputMint: allowScenario.intent.inputMint,
      walletRef: allowScenario.intent.walletRef,
      network: allowScenario.intent.network,
    } as const;
    const directReordered = createOfflineActiveEvaluator(
      allowScenario.snapshot,
      bundle.getActivePolicy,
    )(reorderedIntent);
    const mcpReordered = await client.callTool({ name: "evaluate", arguments: reorderedIntent });
    assert.notEqual(mcpReordered.isError, true);
    assert.deepEqual(mcpReordered.structuredContent, directReordered);
  });
});

test("D-GATE / D-SURFACES: MCP requires the output Mint, accepts no CoinGecko ID, and rejects extra asset fields", async () => {
  const { intent } = loadReplayBundle().scenarios[0];
  const { outputMint: _outputMint, ...oldShape } = intent;

  await withMcpClient(async (client) => {
    const { tools: [tool] } = await client.listTools();
    assert.ok(tool.inputSchema.required?.includes("outputMint"));
    assert.deepEqual(tool.outputSchema?.properties?.mode, {
      type: "string", enum: ["live", "recorded", "offline-synthetic"],
    });

    for (const [args, expectedCode] of [
      [oldShape, "VALIDATION_ERROR"],
      [{ ...intent, outputAsset: { ...intent.outputAsset, override: "allow" } }, "VALIDATION_ERROR"],
      [{ ...intent, outputAsset: {} }, "FIXTURE_NOT_FOUND"],
      [{ ...intent, outputMint: "unrecorded-output-mint" }, "FIXTURE_NOT_FOUND"],
    ] as const) {
      const result = await client.callTool({ name: "evaluate", arguments: args });
      assert.equal(result.isError, true);
      assert.equal(result.structuredContent, undefined);
      assert.equal(JSON.parse(firstText(result.content)).error.code, expectedCode);
    }
  });
});

test("D-GATE / D-REPLAY (stories 26, 29, 32): MCP evaluate rejects invalid intents, untrusted fields, scope mismatches, and missing fixtures", async () => {
  const bundle = loadReplayBundle(defaultReplayFixturePath);
  const allowIntent = bundle.scenarios[0].intent;

  await withMcpClient(async (client) => {
    // Unknown CoinGecko asset has no recorded fixture -> MCP error, never live call or allow.
    const missingFixture = await client.callTool({
      name: "evaluate",
      arguments: { ...allowIntent, outputAsset: { coinGeckoId: "unrecorded-token" } },
    });
    assert.equal(missingFixture.isError, true);
    assert.equal(missingFixture.structuredContent, undefined);
    assert.equal(JSON.parse(firstText(missingFixture.content)).error.code, "FIXTURE_NOT_FOUND");

    // Scope mismatch (different walletRef) -> validation error, not a Decision.
    const wrongWallet = await client.callTool({
      name: "evaluate",
      arguments: { ...allowIntent, walletRef: "other-wallet" },
    });
    assert.equal(wrongWallet.isError, true);
    assert.equal(wrongWallet.structuredContent, undefined);
    const walletErr = JSON.parse(firstText(wrongWallet.content)).error;
    assert.equal(walletErr.code, "VALIDATION_ERROR");
    assert.match(walletErr.message, /Approved Policy scope/);

    // Untrusted extra fields (attempting to override policy or verdict) are rejected with VALIDATION_ERROR.
    const injected = await client.callTool({
      name: "evaluate",
      arguments: { ...allowIntent, override: "allow", policy: { revision: "fake" } },
    });
    assert.equal(injected.isError, true);
    assert.equal(injected.structuredContent, undefined);
    assert.equal(JSON.parse(firstText(injected.content)).error.code, "VALIDATION_ERROR");

    // Invalid amount is rejected with VALIDATION_ERROR JSON envelope.
    const badAmount = await client.callTool({
      name: "evaluate",
      arguments: { ...allowIntent, amount: { value: "0", unit: "atomic" } },
    });
    assert.equal(badAmount.isError, true);
    assert.equal(badAmount.structuredContent, undefined);
    assert.equal(JSON.parse(firstText(badAmount.content)).error.code, "VALIDATION_ERROR");

    // Altering amount or inputMint does not match the recorded trade -> FIXTURE_NOT_FOUND, never allow.
    const alteredAmount = await client.callTool({
      name: "evaluate",
      arguments: { ...allowIntent, amount: { value: "99999999", unit: "atomic" } },
    });
    assert.equal(alteredAmount.isError, true);
    assert.equal(alteredAmount.structuredContent, undefined);
    assert.equal(JSON.parse(firstText(alteredAmount.content)).error.code, "FIXTURE_NOT_FOUND");

    const alteredInputMint = await client.callTool({
      name: "evaluate",
      arguments: { ...allowIntent, inputMint: "unrecorded-input-mint" },
    });
    assert.equal(alteredInputMint.isError, true);
    assert.equal(alteredInputMint.structuredContent, undefined);
    assert.equal(JSON.parse(firstText(alteredInputMint.content)).error.code, "FIXTURE_NOT_FOUND");
  });
});

test("D-REPLAY (story 32): replay bundle loader rejects invalid policies and malformed bundles", () => {
  assert.throws(() => loadReplayBundleFromObject(null), /plain object/);
  assert.throws(
    () => loadReplayBundleFromObject({ schemaVersion: 2, mode: "offline-replay", policy: {}, scenarios: [] }),
    /schemaVersion/,
  );
  assert.throws(
    () => loadReplayBundleFromObject({ schemaVersion: 1, mode: "live", policy: {}, scenarios: [] }),
    /offline-replay/,
  );
  assert.throws(
    () => loadReplayBundleFromObject({ schemaVersion: 1, mode: "offline-replay", policy: {}, scenarios: [] }),
    /non-empty array/,
  );

  const valid = loadReplayBundle(defaultReplayFixturePath);
  const first = valid.scenarios[0];
  assert.throws(
    () => loadReplayBundleFromObject({
      schemaVersion: 1,
      mode: "offline-replay",
      policy: { schemaVersion: 1, revision: "bad" },
      scenarios: [first],
    }),
    /Draft Policy/,
  );
  assert.throws(
    () => loadReplayBundleFromObject({
      schemaVersion: 1,
      mode: "offline-replay",
      policy: {
        schemaVersion: valid.policy.schemaVersion,
        revision: valid.policy.revision,
        scope: { ...valid.policy.scope },
        rules: valid.policy.rules.map((r) => ({ ...r })),
      },
      scenarios: [first, { ...first, id: "duplicate-asset" }],
    }),
    /duplicate fixture/,
  );

  // Candidate evidence without traceable source metadata must be rejected at load time.
  const { source: _omitted, ...candidateWithoutSource } = first.snapshot.candidate;
  assert.throws(
    () => loadReplayBundleFromObject({
      schemaVersion: 1,
      mode: "offline-replay",
      policy: {
        schemaVersion: valid.policy.schemaVersion,
        revision: valid.policy.revision,
        scope: { ...valid.policy.scope },
        rules: valid.policy.rules.map((r) => ({ ...r })),
      },
      scenarios: [{ ...first, snapshot: { ...first.snapshot, candidate: candidateWithoutSource } }],
    }),
    /candidate\.source/,
  );
});
