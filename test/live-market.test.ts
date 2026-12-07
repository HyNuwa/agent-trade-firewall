import assert from "node:assert/strict";
import { test } from "node:test";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { createCoinGeckoPricingClient } from "../src/coingecko-pricing.ts";
import { createOfflineEvaluator, type TradeIntent } from "../src/evaluate.ts";
import { gatherEvidence } from "../src/gather-evidence.ts";
import { createJupiterClient } from "../src/jupiter.ts";
import { createOfflinePolicyLifecycle, type DraftPolicy } from "../src/policy.ts";

const inputMint = "So11111111111111111111111111111111111111112";
const outputMint = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const taker = "11111111111111111111111111111111";
const programIds = [
  "ComputeBudget111111111111111111111111111111",
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  taker,
  "SysvarRent111111111111111111111111111111111",
];
const intent: TradeIntent = {
  network: "solana", walletRef: "demo-wallet", inputMint, outputMint,
  amount: { unit: "atomic", value: "10000000" }, outputAsset: { coinGeckoId: "usd-coin" },
};
const clock = () => new Date("2026-12-06T00:00:00.000Z");
const coinEnv = { API_COINGECKO: "fixture-api-token" };
const pricePath = "/api/v3/onchain/simple/networks/solana/token_price/";
const decimalsPath = "/api/v3/onchain/networks/solana/tokens/multi/";
const tradersPath = `/api/v3/onchain/networks/solana/tokens/${outputMint}/top_traders`;
const buildPath = "/swap/v2/build";
const orderPath = "/swap/v2/order";
const common = { required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 } as const;

function approved(allowedProgramIds = programIds, maxSpendMicroUsd = 2_000_000) {
  const draft = {
    schemaVersion: 1, revision: "test-live-market",
    scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
    rules: [
      { id: "R-IDENTITY", ...common },
      { id: "R-PRICE", ...common, maxDeviationBps: 100 },
      { id: "R-TRADE-CAP", ...common, maxSpendMicroUsd },
      { id: "R-PROGRAMS", ...common, allowedProgramIds },
    ],
  } satisfies DraftPolicy;
  const lifecycle = createOfflinePolicyLifecycle();
  return lifecycle.approve(lifecycle.review(draft));
}

function build() {
  const [compute, setup, swap, cleanup, other, tip] = programIds.map((programId) => ({
    programId, accounts: [], data: "AA==",
  }));
  return {
    inputMint, outputMint, swapMode: "ExactIn", inAmount: intent.amount.value, outAmount: "2000000",
    computeBudgetInstructions: [compute], setupInstructions: [setup], swapInstruction: swap,
    cleanupInstruction: cleanup, otherInstructions: [other], tipInstruction: tip,
  };
}

function fakeFetch(url: URL | RequestInfo): Response {
  const { pathname } = new URL(String(url));
  if (pathname === buildPath) return Response.json(build());
  if (pathname === "/api/v3/coins/usd-coin") return Response.json({ platforms: { solana: outputMint } });
  if (pathname === tradersPath) return new Response(null, { status: 404 });
  if (pathname === pricePath + [inputMint, outputMint].join(",")) {
    return Response.json({ data: { attributes: { token_prices: { [inputMint]: "200", [outputMint]: "1" } } } });
  }
  if (pathname === decimalsPath + [inputMint, outputMint].join(",")) {
    return Response.json({ data: [
      { type: "token", attributes: { address: inputMint, decimals: 9 } },
      { type: "token", attributes: { address: outputMint, decimals: 6 } },
    ] });
  }
  assert.fail(`unexpected request: ${pathname}`);
}

async function run(fetch: typeof globalThis.fetch, options: {
  env?: Record<string, string>; takerPublicKey?: string; policy?: ReturnType<typeof approved>;
  clock?: () => Date;
} = {}) {
  const policy = options.policy ?? approved();
  const evidenceClock = options.clock ?? clock;
  const snapshot = await gatherEvidence(intent, policy, {
    coinGecko: createCoinGeckoClient({ clock: evidenceClock, env: coinEnv, fetch }), clock: evidenceClock,
    market: {
      jupiter: createJupiterClient({ clock: evidenceClock, fetch, env: options.env ?? {}, takerPublicKey: options.takerPublicKey ?? taker }),
      pricing: createCoinGeckoPricingClient({ clock: evidenceClock, fetch, env: coinEnv }),
    },
  });
  const decision = createOfflineEvaluator(snapshot)(intent, policy);
  return { snapshot, decision, status: Object.fromEntries(decision.ruleResults.map((r) => [r.ruleId, r.status])) };
}

test("R-PRICE / R-PROGRAMS: Build returns the Quote on api.jup.ag with an optional key", async () => {
  for (const key of [undefined, "fixture-jupiter-api-token"]) {
    const calls: { url: URL; headers: Headers }[] = [];
    const { snapshot } = await run(async (url, init) => {
      const request = new URL(String(url));
      if (request.hostname === "api.jup.ag") calls.push({ url: request, headers: new Headers(init?.headers) });
      return fakeFetch(url);
    }, { env: key ? { JUPITER_API_KEY: key } : {} });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url.origin + calls[0].url.pathname, "https://api.jup.ag" + buildPath);
    assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), {
      inputMint, outputMint, amount: intent.amount.value, taker,
    });
    assert.equal(calls[0].headers.get("x-api-key"), key ?? null);
    assert.equal(snapshot.quote?.status, "observed");
    assert.equal(snapshot.quote.source.locator, buildPath);
  }
});

test("R-PROGRAMS / D-GATE: all six groups feed the rule, with only a public taker key", async () => {
  const { snapshot, decision, status } = await run(async (url) => fakeFetch(url), {
    policy: approved(programIds.slice(0, -1)),
  });
  assert.equal(snapshot.candidate.source.provider, "Jupiter");
  assert.equal(snapshot.programs?.status, "observed");
  assert.deepEqual(snapshot.programs.value, programIds);
  assert.equal(snapshot.programs.coverage, "complete");
  assert.equal(status["R-PROGRAMS"], "fail");
  assert.equal(decision.verdict, "block");
  await assert.rejects(run(async () => assert.fail("invalid taker reached fetch"), {
    takerPublicKey: "not-a-public-key",
  }), /public key/i);
});

test("R-PRICE: missing Build outAmount looks up a V2 Order without using an unbound Quote", async () => {
  const requests: string[] = [];
  const { snapshot, status } = await run(async (url) => {
    const { pathname } = new URL(String(url));
    if (pathname === buildPath) {
      requests.push(pathname);
      const { outAmount: _, ...withoutAmount } = build();
      return Response.json(withoutAmount);
    }
    if (pathname === orderPath) {
      requests.push(pathname);
      return Response.json({ ...build(), outAmount: "2000000" });
    }
    return fakeFetch(url);
  });
  assert.deepEqual(requests, [buildPath, orderPath]);
  assert.equal(snapshot.quote?.status, "unavailable");
  assert.match(snapshot.quote.reason, /not bound to the Swap Candidate/);
  assert.equal(status["R-PRICE"], "unknown");
  assert.equal(status["R-PROGRAMS"], "pass");
});

test("R-PRICE / R-TRADE-CAP: onchain price and Mint decimals give comparable micro-USD units", async () => {
  const { snapshot, status, decision } = await run(async (url, init) => {
    if (new URL(String(url)).pathname.startsWith(pricePath)) {
      assert.equal(new URL(String(url)).hostname, "pro-api.coingecko.com");
      assert.equal(new Headers(init?.headers).get("x-cg-pro-api-key"), coinEnv.API_COINGECKO);
    }
    return fakeFetch(url);
  });
  assert.deepEqual(status, { "R-IDENTITY": "pass", "R-PRICE": "pass", "R-TRADE-CAP": "pass", "R-PROGRAMS": "pass" });
  assert.equal(decision.verdict, "allow");
  for (const evidence of [snapshot.quote, snapshot.referencePrice]) {
    assert.equal(evidence?.status, "observed");
    assert.equal(evidence.unit, "micro-usd-per-output-token");
    assert.equal(evidence.value, "1000000");
  }
  assert.equal(snapshot.referencePrice?.source.field, `data.attributes.token_prices.${outputMint}`);
  assert.equal(snapshot.orderValue?.status, "observed");
  assert.equal(snapshot.orderValue.unit, "micro-usd");
  assert.equal(snapshot.orderValue.value, "2000000");
  assert.equal(snapshot.orderValue.source.provider, "CoinGecko");
  assert.equal(snapshot.orderValue.source.field, `data.attributes.token_prices.${inputMint}`);
  const belowCap = await run(async (url) => fakeFetch(url), { policy: approved(programIds, 1_999_999) });
  assert.equal(belowCap.status["R-TRADE-CAP"], "fail");
});

test("R-TRADERS / R-PRICE: slow trader Evidence cannot expire the live market rule inputs", async () => {
  const traders = Promise.withResolvers<Response>();
  let now = clock();
  const pending = run(
    async (url) => new URL(String(url)).pathname === tradersPath ? traders.promise : fakeFetch(url),
    { clock: () => now },
  );
  await new Promise<void>((resolve) => setImmediate(resolve));
  now = new Date(now.getTime() + common.maxEvidenceAgeMs + 1);
  traders.resolve(new Response(null, { status: 404 }));
  const { decision, status } = await pending;
  assert.equal(decision.verdict, "allow");
  assert.deepEqual(status, { "R-IDENTITY": "pass", "R-PRICE": "pass", "R-TRADE-CAP": "pass", "R-PROGRAMS": "pass" });
  assert.equal(decision.evaluatedAt, clock().toISOString());
  assert.equal(decision.traderObservations?.status, "unavailable");
  assert.equal(decision.traderObservations.timestamp.value, now.toISOString());
});

test("R-PRICE: low-priced Quote outside tolerance blocks even if both prices round to one micro-USD", async () => {
  const { snapshot, status, decision } = await run(async (url) => new URL(String(url)).pathname.startsWith(pricePath)
    ? Response.json({ data: { attributes: { token_prices: { [inputMint]: "0.00012", [outputMint]: "0.0000014" } } } })
    : fakeFetch(url));
  assert.equal(snapshot.quote?.status, "observed");
  assert.equal(snapshot.referencePrice?.status, "observed");
  assert.equal(snapshot.quote.value, "1");
  assert.equal(snapshot.referencePrice.value, "1");
  assert.equal(status["R-PRICE"], "fail");
  assert.equal(decision.verdict, "block");
});

for (const [name, response, reason] of [
  ["HTTP failure", () => new Response(null, { status: 503 }), /HTTP 503/],
  ["rate limit", () => new Response(null, { status: 429 }), /rate limit/],
  ["malformed JSON", () => new Response("{"), /malformed JSON/],
  ["wrong shape", () => Response.json([]), /unavailable|match|missing/],
  ["network failure", () => { throw new Error("untrusted upstream message"); }, /request failed/],
] as const) {
  test(`R-PRICE / R-PROGRAMS / R-TRADE-CAP: ${name} produces unavailable Evidence`, async () => {
    const { snapshot, status, decision } = await run(async (url) => {
      const { pathname } = new URL(String(url));
      return pathname === buildPath || pathname.startsWith(pricePath) ? response() : fakeFetch(url);
    });
    for (const evidence of [snapshot.quote, snapshot.programs, snapshot.referencePrice, snapshot.orderValue]) {
      assert.equal(evidence?.status, "unavailable");
      assert.match(evidence.reason, reason);
    }
    for (const rule of ["R-PRICE", "R-PROGRAMS", "R-TRADE-CAP"]) assert.equal(status[rule], "unknown");
    assert.equal(decision.verdict, "escalate");
    assert.doesNotMatch(JSON.stringify(decision), /untrusted upstream message/);
  });
}

for (const value of [null, "unknown"]) {
  test(`R-PRICE / R-PROGRAMS / R-TRADE-CAP: invalid fields (${value}) are not safe defaults`, async () => {
    const { snapshot, status } = await run(async (url) => {
      const { pathname } = new URL(String(url));
      if (pathname === buildPath) return Response.json({ ...build(), outAmount: value, otherInstructions: value });
      if (pathname.startsWith(pricePath)) return Response.json({ data: { attributes: {
        token_prices: { [inputMint]: value, [outputMint]: value },
      } } });
      return fakeFetch(url);
    });
    for (const evidence of [snapshot.quote, snapshot.programs, snapshot.referencePrice, snapshot.orderValue]) {
      assert.equal(evidence?.status, "unavailable");
      assert.ok(evidence.reason);
    }
    for (const rule of ["R-PRICE", "R-PROGRAMS", "R-TRADE-CAP"]) assert.equal(status[rule], "unknown");
  });
}

test("R-PROGRAMS: nullable optional instructions do not hide a missing mandatory group", async () => {
  for (const complete of [true, false]) {
    const { snapshot, status } = await run(async (url) => {
      if (new URL(String(url)).pathname !== buildPath) return fakeFetch(url);
      const payload = { ...build(), cleanupInstruction: null, tipInstruction: null };
      return Response.json(complete ? payload : { ...payload, computeBudgetInstructions: undefined });
    });
    assert.equal(snapshot.programs?.status, complete ? "observed" : "unavailable");
    assert.equal(status["R-PROGRAMS"], complete ? "pass" : "unknown");
  }
});

test("R-PRICE / R-TRADE-CAP: absent Mint decimals do not invent an atomic conversion", async () => {
  const { snapshot, status } = await run(async (url) => new URL(String(url)).pathname.startsWith(decimalsPath)
    ? Response.json({ data: [{ type: "token", attributes: { address: outputMint, decimals: 6 } }] })
    : fakeFetch(url));
  assert.equal(snapshot.referencePrice?.status, "observed");
  assert.equal(snapshot.orderValue?.status, "unavailable");
  assert.match(snapshot.orderValue.reason, /decimals/);
  assert.equal(status["R-TRADE-CAP"], "unknown");
});

test("R-PRICE / R-PROGRAMS / R-TRADE-CAP: stalled Build and pricing requests time out and abort without retries", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const signals: (AbortSignal | null | undefined)[] = [];
  const pending = run(async (url, init) => {
    const { pathname } = new URL(String(url));
    if (pathname !== buildPath && !pathname.startsWith(pricePath)) return fakeFetch(url);
    signals.push(init?.signal);
    return new Promise(() => {});
  });
  assert.equal(signals.length, 2);
  t.mock.timers.tick(4_999);
  assert.ok(signals.every((signal) => signal?.aborted === false));
  t.mock.timers.tick(1);
  const { snapshot } = await pending;
  assert.equal(signals.length, 2);
  assert.ok(signals.every((signal) => signal?.aborted === true));
  for (const evidence of [snapshot.quote, snapshot.programs, snapshot.referencePrice, snapshot.orderValue]) {
    assert.equal(evidence?.status, "unavailable");
    assert.match(evidence.reason, /timed out after 5 seconds/);
  }
});
