import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { createOfflineEvaluator, type Decision, type TradeIntent } from "../src/evaluate.ts";
import { gatherEvidence } from "../src/gather-evidence.ts";
import { createProviderRecorder, loadProviderRecording } from "../src/provider-recording.ts";
import { loadReplayBundle } from "../src/replay.ts";

const intent: TradeIntent = {
  network: "solana",
  walletRef: "replay-wallet",
  inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  outputMint: "So11111111111111111111111111111111111111112",
  amount: { value: "25000000", unit: "atomic" },
  outputAsset: { coinGeckoId: "bonk" },
};
const canonicalMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const policy = loadReplayBundle().policy;
const fakeKey = "fake-provider-credential";
const retrievedAt = "2026-12-05T12:00:01.000Z";
const evaluatedAt = "2026-12-05T12:00:02.000Z";
const requestUrl = "https://pro-api.coingecko.com/api/v3/coins/bonk";
const infoPath = `/api/v3/onchain/networks/solana/tokens/${intent.outputMint}/info`;
const tradersPath = `/api/v3/onchain/networks/solana/tokens/${intent.outputMint}/top_traders`;
const serverPath = fileURLToPath(new URL("../src/mcp-server.ts", import.meta.url));
const noNetwork = 'globalThis.fetch = async () => { throw Error("unexpected network request"); };';

function recordingPath(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "firewall-recording-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return join(directory, "evaluation.json");
}

async function record(path: string, fetch: typeof globalThis.fetch) {
  const clock = () => new Date(retrievedAt);
  const recorder = createProviderRecorder({
    clock,
    fetch: (url, init) => String(url) === requestUrl ? fetch(url, init) : Promise.resolve(new Response(null, { status: 404 })),
  });
  const coinGecko = createCoinGeckoClient({ fetch: recorder.fetch, clock, env: { API_COINGECKO: fakeKey } });
  const snapshot = await gatherEvidence(intent, policy, { coinGecko, clock: () => new Date(evaluatedAt) });
  recorder.save(path, snapshot.evaluatedAt);
  return snapshot;
}

function replay(path: string, tradeIntent = intent) {
  const { createFetch, clock } = loadProviderRecording(path);
  const coinGecko = createCoinGeckoClient({ mode: "recorded", fetch: createFetch(), clock });
  return gatherEvidence(tradeIntent, policy, { coinGecko, clock, mode: "recorded" });
}

test("D-REPLAY / D-AUDIT: recording stores credential-free URL, status, body and retrieval time, not headers", async (t) => {
  const path = recordingPath(t);
  const body = { platforms: { solana: canonicalMint }, programId: "11111111111111111111111111111111", echoed: fakeKey };
  const snapshot = await record(path, async () => Response.json(body, { status: 429 }));
  const raw = readFileSync(path, "utf8");
  assert.ok(!raw.includes(fakeKey));
  assert.ok(!raw.includes("x-cg-pro-api-key"));
  const recording = JSON.parse(raw);
  assert.deepEqual({ ...recording, responses: recording.responses.sort((a: { url: string }, b: { url: string }) => a.url.localeCompare(b.url)) }, {
    version: 1,
    evaluatedAt,
    responses: [{
      url: requestUrl, status: 429, body: JSON.stringify({ ...body, echoed: "[REDACTED]" }),
      retrievedAt,
    }, {
      url: `https://pro-api.coingecko.com${infoPath}`, status: 404, body: "", retrievedAt,
    }, {
      url: `https://pro-api.coingecko.com${tradersPath}?sort=realized_pnl_usd_desc`,
      status: 404, body: "", retrievedAt,
    }],
  });
  assert.deepEqual((await replay(path)).identity, { ...snapshot.identity, provenance: "recorded" });
});

test("D-REPLAY / R-IDENTITY: replay preserves the snapshot, freshness and verdict with recorded provenance", async (t) => {
  const path = recordingPath(t);
  const live = await record(path, async () => Response.json({ platforms: { solana: canonicalMint } }));
  const recorded = await replay(path);
  assert.equal(live.evaluatedAt, evaluatedAt);
  assert.equal(recorded.identity?.timestamp.value, retrievedAt);
  const asRecorded = (entries: Record<string, object | null | undefined> = {}) => Object.fromEntries(
    Object.entries(entries).map(([field, evidence]) => [field, evidence == null ? evidence : { ...evidence, provenance: "recorded" }]),
  );
  assert.deepEqual(recorded, {
    ...live,
    candidate: { ...live.candidate, provenance: "recorded" },
    identity: { ...live.identity, provenance: "recorded" },
    tokenSecurity: asRecorded(live.tokenSecurity),
    tokenMetrics: asRecorded(live.tokenMetrics),
    traderObservations: { ...live.traderObservations, provenance: "recorded" },
  });
  const liveDecision = createOfflineEvaluator(live)(intent, policy);
  const recordedDecision = createOfflineEvaluator(recorded)(intent, policy);
  assert.equal(liveDecision.verdict, "block");
  assert.equal(recordedDecision.verdict, liveDecision.verdict);
  assert.equal(recordedDecision.mode, "recorded");
});

test("D-REPLAY: replay starts without keys and never calls the network, including on a missing response", async (t) => {
  const path = recordingPath(t);
  await record(path, async () => Response.json({ platforms: { solana: canonicalMint } }));
  const network = t.mock.method(globalThis, "fetch", async () => { throw new Error("unexpected network call"); });
  assert.equal((await replay(path)).identity?.status, "observed");
  const missing = await replay(path, { ...intent, outputAsset: { coinGeckoId: "unrecorded" } });
  assert.equal(missing.identity?.status, "unavailable");
  assert.equal(network.mock.callCount(), 0);
});

async function evaluateMcpCli(args: string[], preload: string, env: Record<string, string> = {}, count = 1) {
  const client = new Client({ name: "provider-recording-test", version: "0.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", `data:text/javascript,${encodeURIComponent(preload)}`, serverPath, ...args],
    env: { API_COINGECKO: "", JUPITER_API_KEY: "", JUPITER_TAKER_PUBLIC_KEY: "", ...env },
    stderr: "pipe",
  });
  await client.connect(transport);
  try {
    const decisions: Decision[] = [];
    for (let i = 0; i < count; i++) {
      const result = await client.callTool({ name: "evaluate", arguments: intent });
      assert.notEqual(result.isError, true, JSON.stringify(result.content));
      decisions.push(result.structuredContent as Decision);
    }
    return decisions;
  } finally {
    await client.close();
  }
}

test("D-REPLAY: the MCP CLI records one evaluation and replays it repeatedly without credentials", async (t) => {
  const path = recordingPath(t);
  const draftPath = join(path, "..", "draft.json");
  writeFileSync(draftPath, JSON.stringify(policy));
  const provider = `globalThis.fetch = async (_url, init) => {
    if (new Headers(init?.headers).get("x-cg-pro-api-key") !== ${JSON.stringify(fakeKey)}) throw Error("unexpected request");
    if (${JSON.stringify([infoPath, tradersPath])}.includes(new URL(_url).pathname)) return new Response(null, { status: 404 });
    return Response.json({ platforms: { solana: ${JSON.stringify(canonicalMint)} } });
  };`;
  const [live] = await evaluateMcpCli(["--live", "--policy", draftPath, "--record", path], provider, { API_COINGECKO: fakeKey });
  assert.equal(live.mode, "live");
  assert.equal(live.verdict, "block");
  const [first, second] = await evaluateMcpCli(["--replay", path, "--policy", draftPath], noNetwork, {}, 2);
  assert.equal(first.mode, "recorded");
  assert.equal(first.verdict, live.verdict);
  assert.equal(first.evaluatedAt, live.evaluatedAt);
  assert.equal(first.ruleResults[0].observations[1]?.provenance, "recorded");
  assert.deepEqual(second, first);
});

test("D-REPLAY: the MCP CLI replays market, token info and informational trader Evidence with original source times", async (t) => {
  const path = recordingPath(t);
  const draftPath = join(path, "..", "draft.json");
  const rules = [...policy.rules, {
    id: "R-HOLDERS", required: true, onFailure: "block", maxEvidenceAgeMs: 60_000, maxTop10HolderPercentage: 50,
  }];
  writeFileSync(draftPath, JSON.stringify({ ...policy, rules }));
  const taker = "11111111111111111111111111111111";
  const { inputMint, outputMint } = intent;
  const mints = [inputMint, outputMint].join(",");
  const responses = {
    "/api/v3/coins/bonk": { platforms: { solana: outputMint } },
    [infoPath]: { data: { type: "token", attributes: {
      address: outputMint, is_honeypot: false,
      holders: { distribution_percentage: { top_10: "32.9547" }, last_updated: "2026-12-05T11:59:59Z" },
    } } },
    [tradersPath]: { data: { id: `solana_${outputMint}`, attributes: { traders: [{
      address: taker, realized_pnl_usd: "-1.5", total_buy_count: 2, total_sell_count: 1,
      average_buy_price_usd: "2", average_sell_price_usd: "0.5",
    }] } } },
    ["/api/v3/onchain/simple/networks/solana/token_price/" + mints]: {
      data: { attributes: { token_prices: { [inputMint]: "1", [outputMint]: "1" } } },
    },
    ["/api/v3/onchain/networks/solana/tokens/multi/" + mints]: {
      data: [inputMint, outputMint].map((address, i) => ({ type: "token", attributes: { address, decimals: i === 0 ? 6 : 9 } })),
    },
    "/swap/v2/build": {
      inputMint, outputMint, swapMode: "ExactIn", inAmount: intent.amount.value, outAmount: "25000000000",
      computeBudgetInstructions: [], setupInstructions: [], otherInstructions: [],
      swapInstruction: { programId: taker, accounts: [], data: "AA==" }, cleanupInstruction: null, tipInstruction: null,
    },
  };
  const provider = `
    const OriginalDate = Date;
    let now = OriginalDate.parse("2026-12-05T12:00:00.000Z");
    globalThis.Date = class extends OriginalDate { constructor(...args) { super(...(args.length ? args : [now++])); } };
    globalThis.fetch = async (url, init) => {
      const { pathname, searchParams } = new URL(url);
      const responses = ${JSON.stringify(responses)};
      if (!Object.hasOwn(responses, pathname)) throw Error("unexpected request");
      if (pathname === "/swap/v2/build" && searchParams.get("taker") !== ${JSON.stringify(taker)}) throw Error("no taker");
      if (pathname === ${JSON.stringify(tradersPath)}) await new Promise((resolve) => setImmediate(resolve));
      return Response.json(responses[pathname]);
    };
  `;
  const [live] = await evaluateMcpCli(["--live", "--policy", draftPath, "--record", path], provider, {
    API_COINGECKO: fakeKey, JUPITER_TAKER_PUBLIC_KEY: taker,
  });
  assert.equal(live.verdict, "allow");
  assert.ok(live.ruleResults.every((result) => result.status === "pass"));
  assert.equal(live.traderObservations?.status, "observed");
  assert.ok(live.traderObservations.timestamp.value > live.evaluatedAt);
  assert.equal(loadProviderRecording(path).requestUrls.length, Object.keys(responses).length);
  const [recorded] = await evaluateMcpCli(["--replay", path, "--policy", draftPath], noNetwork);
  const { decisionRef: _liveRef, ...liveDetails } = live;
  const { decisionRef: _recordedRef, ...recordedDetails } = recorded;
  assert.deepEqual(recordedDetails, {
    ...liveDetails,
    mode: "recorded",
    traderObservations: { ...live.traderObservations, provenance: "recorded" },
    ruleResults: live.ruleResults.map((result) => ({
      ...result,
      explanation: result.ruleId === "R-HONEYPOT"
        ? result.explanation.replace("in the live observation", "in the recorded observation")
        : result.explanation,
      observations: result.observations.map((observation) => ({ ...observation, provenance: "recorded" })),
    })),
  });
});

test("D-AUDIT: the MCP CLI rejects recording to the Approved Policy file at startup", (t) => {
  const draftPath = recordingPath(t);
  const draft = JSON.stringify(policy);
  writeFileSync(draftPath, draft);
  const alias = join(draftPath, "..", "policy-link.json");
  symlinkSync(draftPath, alias);
  for (const recordPath of ["./evaluation.json", alias]) {
    const startup = spawnSync(process.execPath, [
      serverPath, "--live", "--policy", draftPath, "--record", recordPath,
    ], {
      cwd: join(draftPath, ".."),
      encoding: "utf8",
      env: { API_COINGECKO: fakeKey },
    });
    assert.equal(startup.status, 1);
    assert.equal(startup.stdout, "");
    assert.match(startup.stderr, /--record and --policy must refer to different files/);
    assert.equal(readFileSync(draftPath, "utf8"), draft);
  }
});

test("D-REPLAY: replay reproduces a provider timeout as unavailable Evidence without waiting", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const path = recordingPath(t);
  const pending = record(path, () => new Promise(() => {}));
  t.mock.timers.tick(5_000);
  const live = await pending;
  assert.equal(live.identity?.status === "unavailable" && live.identity.reason, "CoinGecko request timed out after 5 seconds.");
  assert.deepEqual((await replay(path)).identity, { ...live.identity, provenance: "recorded" });
});

test("D-REPLAY / D-AUDIT: every tracked provider recording is free of key-shaped values and key headers", () => {
  const paths = execFileSync("git", ["ls-files", "-z", "--", "fixtures/recordings"], { encoding: "utf8" })
    .split("\0").filter(Boolean);
  for (const path of paths) {
    assert.doesNotThrow(() => loadProviderRecording(path), `Invalid or credential-bearing recording: ${path}`);
  }
});

test("D-REPLAY / D-AUDIT: the credential scan rejects fake key-shaped values and key headers", async (t) => {
  const path = recordingPath(t);
  await record(path, async () => Response.json({ platforms: { solana: canonicalMint } }));
  const document = JSON.parse(readFileSync(path, "utf8"));
  for (const marker of [
    "CG-" + "a".repeat(24),
    "0".repeat(32),
    "12345678-aaaa-bbbb-cccc-123456789012",
    "X-Cg-Pro-Api-Key",
    "X-Cg-Demo-Api-Key",
    "X-Api-Key",
  ]) {
    document.responses[0].body = JSON.stringify({ marker });
    writeFileSync(path, JSON.stringify(document));
    assert.throws(() => replay(path), /contains credential-like content/);
  }
});
