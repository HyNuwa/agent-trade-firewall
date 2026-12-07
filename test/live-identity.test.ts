import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { createOfflineEvaluator, type Decision, type TradeIntent } from "../src/evaluate.ts";
import { gatherEvidence } from "../src/gather-evidence.ts";
import { createFirewallMcpServer } from "../src/mcp.ts";
import { createOfflinePolicyLifecycle } from "../src/policy.ts";
import { loadReplayBundle } from "../src/replay.ts";

const canonicalMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const otherMint = "So11111111111111111111111111111111111111112";
const intent: TradeIntent = {
  network: "solana",
  walletRef: "replay-wallet",
  inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  outputMint: canonicalMint,
  amount: { value: "25000000", unit: "atomic" },
  outputAsset: { coinGeckoId: "bonk" },
};
const { policy: replayPolicy } = loadReplayBundle();
const lifecycle = createOfflinePolicyLifecycle();
const policy = lifecycle.approve(lifecycle.review({
  ...replayPolicy,
  rules: replayPolicy.rules.filter(({ id }) => id !== "R-HONEYPOT"),
}));
const env = { API_COINGECKO: "fixture-not-a-real-api-key" };
const retrievedAt = "2026-12-05T12:00:01.000Z";
const clock = () => new Date(retrievedAt);
const canonicalResponse = () => Response.json({ platforms: { solana: canonicalMint } });
const identityMetadata = {
  subject: { network: "solana", coinGeckoId: "bonk" },
  source: { provider: "CoinGecko", locator: "/coins/bonk", field: "platforms.solana" },
  timestamp: { meaning: "retrieved-at", value: retrievedAt },
  provenance: "live",
};

function identityFetch(fetch: typeof globalThis.fetch): typeof globalThis.fetch {
  return (url, init) => new URL(String(url)).pathname.includes("/coins/")
    ? fetch(url, init)
    : Promise.resolve(new Response(null, { status: 404 }));
}

function gather(fetch: typeof globalThis.fetch, tradeIntent = intent) {
  return gatherEvidence(tradeIntent, policy, { coinGecko: createCoinGeckoClient({ fetch: identityFetch(fetch), clock, env }), clock });
}

async function withLiveMcp<T>(fetch: typeof globalThis.fetch, run: (client: Client) => Promise<T>): Promise<T> {
  const coinGecko = createCoinGeckoClient({ fetch, clock, env });
  const server = createFirewallMcpServer({ mode: "live", policy, clients: { coinGecko, clock } });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "live-identity-test", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    return await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

test("R-IDENTITY: gatherer uses injected Pro fetch and retrieval clock, without caching", async () => {
  const id = "listed+token";
  let requests = 0;
  let time = new Date("2026-12-05T12:00:00.000Z");
  const testClock = () => time;
  const coinGecko = createCoinGeckoClient({
    env,
    clock: testClock,
    fetch: identityFetch(async (url, init) => {
      requests++;
      assert.equal(String(url), "https://pro-api.coingecko.com/api/v3/coins/listed%2Btoken");
      assert.equal(new Headers(init?.headers).get("x-cg-pro-api-key"), env.API_COINGECKO);
      assert.ok(init?.signal);
      time = new Date(retrievedAt);
      return canonicalResponse();
    }),
  });
  const namedIntent = { ...intent, outputAsset: { coinGeckoId: id } };
  for (let i = 0; i < 2; i++) {
    const snapshot = await gatherEvidence(namedIntent, policy, { coinGecko, clock: testClock });
    assert.deepEqual(snapshot.identity, {
      ...identityMetadata,
      subject: { network: "solana", coinGeckoId: id },
      source: { ...identityMetadata.source, locator: "/coins/listed%2Btoken" },
      status: "observed",
      value: canonicalMint,
      unit: "solana-mint",
    });
  }
  assert.equal(requests, 2);
});

test("R-IDENTITY / D-EXPLAIN: gathered snapshot drives the pure evaluator and cites live Canonical Mint Evidence", async () => {
  const snapshot = await gather(async () => canonicalResponse());
  assert.equal(snapshot.candidate.value, intent.outputMint);
  assert.deepEqual(snapshot.identity, {
    ...identityMetadata, status: "observed", value: canonicalMint, unit: "solana-mint",
  });
  const decision = createOfflineEvaluator(snapshot)(intent, policy);
  assert.equal(decision.mode, "live");
  assert.equal(decision.policyRevision, policy.revision);
  assert.equal(decision.verdict, "escalate");
  const [identityResult, ...others] = decision.ruleResults;
  assert.equal(identityResult.ruleId, "R-IDENTITY");
  assert.equal(identityResult.status, "pass");
  assert.deepEqual(identityResult.observations, [snapshot.candidate, snapshot.identity]);
  assert.deepEqual(others.map(({ ruleId }) => ruleId), policy.rules.slice(1).map(({ id }) => id));
  for (const result of others) {
    assert.equal(result.status, "unknown");
    assert.equal(result.status === "unknown" && result.missingEvidence, "not gathered yet");
  }
});

test("R-IDENTITY / D-SURFACES: live MCP blocks a look-alike Mint and escalates a matching Mint", async () => {
  await withLiveMcp(async () => canonicalResponse(), async (client) => {
    const { tools: [tool] } = await client.listTools();
    assert.equal(tool.annotations?.readOnlyHint, true);
    assert.equal(tool.annotations?.openWorldHint, true);
    for (const [outputMint, verdict, status] of [
      [otherMint, "block", "fail"],
      [canonicalMint, "escalate", "pass"],
    ] as const) {
      const response = await client.callTool({ name: "evaluate", arguments: { ...intent, outputMint } });
      assert.notEqual(response.isError, true);
      const decision = response.structuredContent as Decision;
      assert.equal(decision.mode, "live");
      assert.equal((response.structuredContent as { attribution?: string }).attribution,
        "Powered by CoinGecko API (https://www.coingecko.com/en/api/)");
      assert.equal(decision.verdict, verdict);
      assert.equal(decision.ruleResults[0].status, status);
      assert.deepEqual(decision.ruleResults[0].observations[1], {
        ...identityMetadata, status: "observed", value: canonicalMint, unit: "solana-mint",
      });
    }
  });
});

test("D-GATE: live MCP rejects malformed intents and policy scope mismatches before fetch", async () => {
  let calls = 0;
  await withLiveMcp(async () => {
    calls++;
    return canonicalResponse();
  }, async (client) => {
    const { outputMint: _missing, ...oldIntent } = intent;
    for (const input of [
      oldIntent, { ...intent, override: "allow" }, { ...intent, walletRef: "out-of-scope" },
      { ...intent, outputMint: "not-a-mint" }, { ...intent, outputAsset: { coinGeckoId: ".." } },
    ]) {
      const result = await client.callTool({ name: "evaluate", arguments: input });
      assert.equal(result.isError, true);
      assert.match(JSON.stringify(result.content), /VALIDATION_ERROR/);
    }
  });
  assert.equal(calls, 0);
});

test("D-GATE: matching identity alone cannot allow when no Swap Candidate has been built", async () => {
  const lifecycle = createOfflinePolicyLifecycle();
  const identityOnly = lifecycle.approve(lifecycle.review({ ...policy, rules: policy.rules.slice(0, 1) }));
  const coinGecko = createCoinGeckoClient({ fetch: async () => canonicalResponse(), clock, env });
  const snapshot = await gatherEvidence(intent, identityOnly, { coinGecko, clock });
  assert.equal(createOfflineEvaluator(snapshot)(intent, identityOnly).verdict, "escalate");
});

function expectUnavailable(snapshot: Awaited<ReturnType<typeof gatherEvidence>>, reason: string, trade = intent) {
  assert.deepEqual(snapshot.identity, { ...identityMetadata, status: "unavailable", reason });
  const { verdict, ruleResults: [identity] } = createOfflineEvaluator(snapshot)(trade, policy);
  assert.equal(verdict, "escalate");
  assert.equal(identity.status, "unknown");
  assert.equal(identity.status === "unknown" && identity.missingEvidence, reason);
  assert.deepEqual(identity.observations[1], snapshot.identity);
}

test("R-IDENTITY: a stalled response body times out and is aborted at 5 seconds with no retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let requests = 0;
  let signal: AbortSignal | null | undefined;
  let beginBody!: () => void;
  const bodyStarted = new Promise<void>((resolve) => { beginBody = resolve; });
  const pending = gather(async (_url, init) => {
    requests++;
    signal = init?.signal;
    return new Response(new ReadableStream({ pull: () => {
      beginBody();
      return new Promise(() => {});
    } }));
  });
  await bodyStarted;
  t.mock.timers.tick(4_999);
  assert.equal(signal?.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(signal?.aborted, true);
  expectUnavailable(await pending, "CoinGecko request timed out after 5 seconds.");
  assert.equal(requests, 1);
});

test("R-IDENTITY: a non-2xx response cancels its unread body without waiting for cancellation", { timeout: 1_000 }, async () => {
  let cancellations = 0;
  const body = new ReadableStream({
    cancel() {
      cancellations++;
      return new Promise<void>(() => {});
    },
  });

  expectUnavailable(await gather(async () => new Response(body, { status: 503 })), "CoinGecko returned HTTP 503.");
  assert.equal(cancellations, 1);
});

for (const [failure, response, reason] of [
  ["non-2xx", () => new Response("not found", { status: 404 }), "CoinGecko returned HTTP 404."],
  ["429", () => new Response("slow down", { status: 429 }), "CoinGecko rate limit (HTTP 429)."],
  ["malformed JSON", () => new Response("{"), "CoinGecko returned malformed JSON."],
  ["missing platforms.solana", () => Response.json({ platforms: {} }), "CoinGecko platforms.solana is missing or not a valid Solana Mint."],
  ["null platforms.solana", () => Response.json({ platforms: { solana: null } }), "CoinGecko platforms.solana is missing or not a valid Solana Mint."],
  ['"unknown" platforms.solana', () => Response.json({ platforms: { solana: "unknown" } }), "CoinGecko platforms.solana is missing or not a valid Solana Mint."],
] as const) {
  test(`R-IDENTITY: ${failure} is unavailable Evidence, with no retry`, async () => {
    let calls = 0;
    expectUnavailable(await gather(async () => {
      calls++;
      return response();
    }), reason);
    assert.equal(calls, 1);
  });
}

test("R-IDENTITY: no CoinGecko ID in intent is unavailable Evidence and makes no identity request", async () => {
  const unnamed = { ...intent, outputAsset: {} };
  let calls = 0;
  const snapshot = await gather(async () => {
    calls++;
    return canonicalResponse();
  }, unnamed);
  const decision = createOfflineEvaluator(snapshot)(unnamed, policy);
  assert.equal(decision.verdict, "escalate");
  const [result] = decision.ruleResults;
  assert.equal(result.status, "unknown");
  assert.equal(result.status === "unknown" && result.missingEvidence, "no CoinGecko ID in intent");
  assert.deepEqual(snapshot.identity, {
    subject: { network: "solana" },
    source: { provider: "CoinGecko", locator: "/coins/{id}", field: "platforms.solana" },
    timestamp: { meaning: "not-requested-at", value: snapshot.evaluatedAt },
    provenance: "live",
    status: "unavailable",
    reason: "no CoinGecko ID in intent",
  });
  assert.deepEqual(result.observations[1], snapshot.identity);
  assert.equal(calls, 0);
});

test("D-AUDIT: live mode fails startup without API_COINGECKO; provider errors and responses cannot leak it", async () => {
  const startup = spawnSync(process.execPath, [
    fileURLToPath(new URL("../src/mcp-server.ts", import.meta.url)),
    "--live", "--policy", "not-read-without-live-configuration.json",
  ], { env: { API_COINGECKO: "" }, encoding: "utf8" });
  assert.equal(startup.status, 1);
  assert.equal(startup.stdout, "");
  assert.match(startup.stderr, /API_COINGECKO is required/);

  for (const fetch of [
    async () => { throw new Error(env.API_COINGECKO); },
    async () => new Response(env.API_COINGECKO, { status: 401 }),
    async () => new Response(env.API_COINGECKO),
    async () => Response.json({ platforms: { solana: env.API_COINGECKO } }),
  ]) {
    await withLiveMcp(fetch, async (client) => {
      const response = await client.callTool({ name: "evaluate", arguments: intent });
      assert.notEqual(response.isError, true);
      assert.equal((response.structuredContent as Decision).verdict, "escalate");
      assert.ok(!JSON.stringify(response).includes(env.API_COINGECKO));
    });
  }
});
