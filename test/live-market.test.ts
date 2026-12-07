import assert from "node:assert/strict";
import { test } from "node:test";
import { ComputeBudgetProgram, PublicKey, VersionedTransaction } from "@solana/web3.js";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { createCoinGeckoPricingClient } from "../src/coingecko-pricing.ts";
import { createOfflineEvaluator, type TradeIntent } from "../src/evaluate.ts";
import { gatherEvidence } from "../src/gather-evidence.ts";
import { createJupiterClient } from "../src/jupiter.ts";
import { createOfflinePolicyLifecycle, type AdditionalRule, type DraftPolicy } from "../src/policy.ts";
import { createSolanaRpcClient } from "../src/solana-rpc.ts";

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

function approved(allowedProgramIds = programIds, maxSpendMicroUsd = 2_000_000, extraRules: readonly AdditionalRule[] = [], allowedVenues?: readonly string[]) {
  const draft = {
    schemaVersion: 1, revision: "test-live-market",
    scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
    rules: [
      { id: "R-IDENTITY", ...common },
      { id: "R-PRICE", ...common, maxDeviationBps: 100 },
      { id: "R-TRADE-CAP", ...common, maxSpendMicroUsd },
      { id: "R-PROGRAMS", ...common, allowedProgramIds, ...(allowedVenues ? { allowedVenues } : {}) },
      ...extraRules,
    ],
  } satisfies DraftPolicy;
  const lifecycle = createOfflinePolicyLifecycle();
  return lifecycle.approve(lifecycle.review(draft));
}

const poolPath = "/onchain/networks/solana/pools/multi/";
const pool = "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAWJ5egDHcoR";
const otherPool = "9W959DqEETiGZocYWCQPaJ6sBmUzgfxXfqGeTEdp3aQP";
const poolRuleIds = ["R-LIQUIDITY", "R-SIZE", "R-AGE"] as const;

function poolPolicy(subject: "pool" | "token" = "pool") {
  return approved(programIds, 2_000_000, [
    { id: "R-LIQUIDITY", ...common, minReserveMicroUsd: 100_000_000 },
    { id: "R-SIZE", ...common, maxOrderBpsOfReserve: 100 },
    { id: "R-AGE", ...common, subject, minAgeMs: 60_000 },
  ]);
}

function poolRow(address: string, reserve: unknown, createdAt: unknown = "2026-12-05T23:59:00Z") {
  return { id: `solana_${address}`, type: "pool", attributes: {
    address, reserve_in_usd: reserve, pool_created_at: createdAt,
  }, relationships: { quote_token: { data: { id: `solana_${outputMint}` } } } };
}

function poolFetch(route: unknown, poolResponse: () => Response = () => Response.json({ data: [
  poolRow(otherPool, "9000000"), poolRow(pool, "200.0000009"),
] })): typeof globalThis.fetch {
  return async (url) => {
    const { pathname } = new URL(String(url));
    if (pathname === buildPath) return Response.json({ ...build(), routePlan: route });
    if (pathname === "/api/v3" + poolPath + [...new Set((route as { swapInfo: { ammKey: string } }[]).map(({ swapInfo }) => swapInfo.ammKey))].join(",")) return poolResponse();
    return fakeFetch(url);
  };
}

const step = (ammKey: string, label = "Whirlpool") => ({ swapInfo: { ammKey, label } });

test("R-LIQUIDITY / R-SIZE / R-AGE: a single routed pool uses Evidence looked up by address", async () => {
  const { snapshot, decision, status } = await run(poolFetch([step(pool)]), { policy: poolPolicy() });
  const timestamp = { meaning: "retrieved-at", value: clock().toISOString() };
  assert.deepEqual(snapshot.route, {
    subject: { ...snapshot.candidate.subject, inputMint, outputMint, inputAmountAtomic: intent.amount.value },
    source: { provider: "Jupiter", locator: buildPath, field: "routePlan[].swapInfo.ammKey" },
    provenance: "live", timestamp, status: "observed", value: [pool], unit: "solana-pool-addresses",
  });
  const observation = {
    subject: { network: "solana", tokenAddress: outputMint, poolAddress: pool },
    provenance: "live", timestamp, status: "observed",
  };
  assert.deepEqual(snapshot.poolReserves, [{
    ...observation, source: { provider: "CoinGecko", locator: poolPath + pool, field: "reserve_in_usd" },
    value: "200000000", unit: "micro-usd",
  }]);
  assert.deepEqual(snapshot.poolCreations, [{
    ...observation, source: { provider: "CoinGecko", locator: poolPath + pool, field: "pool_created_at" },
    value: "2026-12-05T23:59:00.000Z",
  }]);
  for (const rule of poolRuleIds) assert.equal(status[rule], "pass");
  assert.equal(decision.verdict, "allow");

  const thin = await run(poolFetch([step(pool)], () => Response.json({ data: [
    poolRow(otherPool, "9000000"), poolRow(pool, "99", "2026-12-05T23:59:30Z"),
  ] })), { policy: poolPolicy() });
  for (const rule of poolRuleIds) assert.equal(thin.status[rule], "fail");
  assert.equal(thin.decision.verdict, "block");
});

test("R-LIQUIDITY / R-SIZE / R-AGE: multi-pool routes retain only matched route observations without a single-pool verdict", async () => {
  const unrelated = programIds[0];
  const { snapshot, status, decision } = await run(poolFetch([step(pool), step(otherPool)], () =>
    Response.json({ data: [poolRow(unrelated, "9000000"), poolRow(otherPool, "400"), poolRow(pool, "200")] }),
  ), { policy: poolPolicy() });
  assert.equal(snapshot.route?.status, "observed");
  assert.deepEqual(snapshot.route.value, [pool, otherPool]);
  for (const entries of [snapshot.poolReserves, snapshot.poolCreations]) {
    assert.deepEqual(entries?.map(({ subject, status }) => [subject.poolAddress, status]), [
      [pool, "observed"], [otherPool, "observed"],
    ]);
  }
  for (const rule of poolRuleIds) assert.equal(status[rule], "unknown");
  assert.equal(decision.verdict, "escalate");
});

test("R-LIQUIDITY / R-SIZE / R-AGE: an unmatched route pool produces unavailable Evidence, never a substitute", async () => {
  const { snapshot, status, decision } = await run(poolFetch([step(pool, "Scorch")], () =>
    Response.json({ data: [poolRow(otherPool, "9000000")] }),
  ), { policy: poolPolicy() });
  for (const entries of [snapshot.poolReserves, snapshot.poolCreations]) {
    assert.equal(entries?.length, 1);
    const evidence = entries[0];
    assert.equal(evidence.subject.poolAddress, pool);
    assert.equal(evidence.status, "unavailable");
    assert.match(evidence.reason, /not returned/);
    assert.match(evidence.reason, new RegExp(pool));
    assert.match(evidence.reason, /Scorch/);
  }
  for (const rule of poolRuleIds) assert.equal(status[rule], "unknown");
  assert.equal(decision.verdict, "escalate");
});

test("R-AGE: the routed pool creation timestamp cannot establish token age", async () => {
  const { snapshot, status, decision } = await run(poolFetch([step(pool)]), { policy: poolPolicy("token") });
  assert.equal(snapshot.poolCreations?.[0].status, "observed");
  assert.equal(snapshot.tokenCreation, undefined);
  const rule = decision.ruleResults.find(({ ruleId }) => ruleId === "R-AGE");
  assert.equal(rule?.status, "unknown");
  assert.match(rule.missingEvidence, /pool creation does not establish token age/);
  assert.deepEqual(rule.observations, []);
  assert.equal(status["R-LIQUIDITY"], "pass");
  assert.equal(decision.verdict, "escalate");
});

test("R-LIQUIDITY / R-SIZE / R-AGE: a matching address with a different Mint is unavailable", async () => {
  const row = poolRow(pool, "200");
  row.relationships.quote_token.data.id = `solana_${inputMint}`;
  const { snapshot, status, decision } = await run(poolFetch([step(pool)], () => Response.json({ data: [row] })),
    { policy: poolPolicy() });
  for (const evidence of [snapshot.poolReserves?.[0], snapshot.poolCreations?.[0]]) {
    assert.equal(evidence?.status, "unavailable");
    assert.match(evidence.reason, /does not identify the routed Mint/);
  }
  for (const rule of poolRuleIds) assert.equal(status[rule], "unknown");
  assert.equal(decision.verdict, "escalate");
});

test("R-LIQUIDITY / R-SIZE / R-AGE: a malformed Jupiter route cannot partially match", async () => {
  const { snapshot, status } = await run(poolFetch([step(pool), step("unknown")], () =>
    assert.fail("an unusable route must not trigger a pools request"),
  ), { policy: poolPolicy() });
  assert.equal(snapshot.route?.status, "unavailable");
  assert.match(snapshot.route.reason, /routePlan/);
  for (const rule of poolRuleIds) assert.equal(status[rule], "unknown");
});

test("R-LIQUIDITY / R-SIZE / R-AGE: unknown fields and provider failures cannot satisfy pool rules", async () => {
  for (const [response, reason] of [
    [() => Response.json({ data: [poolRow(pool, null, "unknown")] }), /missing or invalid/],
    [() => new Response(null, { status: 429 }), /rate limit/],
  ] as const) {
    const { snapshot, status } = await run(poolFetch([step(pool)], response), { policy: poolPolicy() });
    for (const evidence of [snapshot.poolReserves?.[0], snapshot.poolCreations?.[0]]) {
      assert.equal(evidence?.status, "unavailable");
      assert.match(evidence.reason, reason);
    }
    for (const rule of poolRuleIds) assert.equal(status[rule], "unknown");
  }
});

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
  rpc?: ReturnType<typeof createSolanaRpcClient>;
  mode?: "live" | "recorded";
} = {}) {
  const policy = options.policy ?? approved();
  const evidenceClock = options.clock ?? clock;
  const snapshot = await gatherEvidence(intent, policy, {
    coinGecko: createCoinGeckoClient({ clock: evidenceClock, env: coinEnv, fetch }), clock: evidenceClock,
    rpc: options.rpc, mode: options.mode,
    market: {
      jupiter: createJupiterClient({ clock: evidenceClock, fetch, env: options.env ?? {}, takerPublicKey: options.takerPublicKey ?? taker }),
      pricing: createCoinGeckoPricingClient({ clock: evidenceClock, fetch, env: coinEnv }),
    },
  });
  const decision = createOfflineEvaluator(snapshot)(intent, policy);
  return { snapshot, decision, status: Object.fromEntries(decision.ruleResults.map((r) => [r.ruleId, r.status])) };
}

const rpcEndpoint = "https://rpc.example.test";
const rpcPayer = otherPool;
const blockhash = new PublicKey(Uint8Array.from({ length: 32 }, (_, index) => index + 1));
const simulationPolicy = () => approved(programIds, 2_000_000, [{ id: "R-SIMULATION", ...common }]);

function simulationRun(
  respond: (value: Record<string, unknown>) => Response | Promise<Response>,
  { withRpc = true, withBlockhash = true, withComputeLimit = false, mode = "live", policy = simulationPolicy() }: {
    withRpc?: boolean; withBlockhash?: boolean; withComputeLimit?: boolean;
    mode?: "live" | "recorded"; policy?: ReturnType<typeof approved>;
  } = {},
) {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetch: typeof globalThis.fetch = async (url) => {
    if (String(url).includes(buildPath)) {
      const payload = build();
      const compute = withComputeLimit ? ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 })
        : ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 });
      return Response.json({
        ...payload,
        computeBudgetInstructions: [{ ...payload.computeBudgetInstructions[0], data: compute.data.toString("base64") }],
        swapInstruction: { ...payload.swapInstruction, accounts: [
          { pubkey: rpcPayer, isSigner: true, isWritable: true },
          { pubkey: pool, isSigner: false, isWritable: true },
        ] },
        otherAmountThreshold: "1900000", transactionVersion: 0,
        addressesByLookupTableAddress: { [outputMint]: [inputMint, pool] },
        blockhashWithMetadata: withBlockhash ? { blockhash: [...blockhash.toBytes()] } : null,
      });
    }
    return fakeFetch(url);
  };
  const rpc = createSolanaRpcClient({ endpoint: rpcEndpoint, clock, fetch: async (url, init) => {
    requests.push({ url: String(url), init });
    const { params: [encoded] } = JSON.parse(String(init?.body));
    const tx = VersionedTransaction.deserialize(Buffer.from(encoded, "base64"));
    const preBalances = tx.message.staticAccountKeys.map((key) => key.toBase58() === rpcPayer ? 20_000_000 : 0);
    const postBalances = tx.message.staticAccountKeys.map<number>((key) => key.toBase58() === rpcPayer ? 7_995_000 : 0);
    const outputIndex = preBalances.length;
    preBalances.push(0);
    postBalances.push(2_000_000);
    return respond({
      err: null, fee: 5_000, preBalances, postBalances, preTokenBalances: [],
      postTokenBalances: [{
        accountIndex: outputIndex, owner: rpcPayer, mint: outputMint, uiTokenAmount: { amount: "2000000" },
      }],
      loadedAddresses: { writable: [pool], readonly: [] },
    });
  } });
  return { requests, result: run(fetch, {
    policy, takerPublicKey: rpcPayer, rpc: withRpc ? rpc : undefined, mode,
  }) };
}

const rpcResponse = (value: Record<string, unknown>) =>
  Response.json({ jsonrpc: "2.0", id: 1, result: { context: { slot: 123 }, value } });

test("R-SIMULATION: sends the same v0 Swap Candidate unsigned with only the public taker to fake RPC", async () => {
  const { requests, result } = simulationRun(rpcResponse);
  const { snapshot, decision, status } = await result;
  assert.equal(requests.length, 1);
  const [{ url, init }] = requests;
  assert.equal(new URL(url).origin, rpcEndpoint);
  assert.equal(init?.method, "POST");
  assert.equal(new Headers(init?.headers).get("authorization"), null);
  const { method, params: [encoded, config] } = JSON.parse(String(init?.body));
  assert.equal(method, "simulateTransaction");
  assert.deepEqual(config, { encoding: "base64", sigVerify: false, commitment: "processed" });
  const tx = VersionedTransaction.deserialize(Buffer.from(encoded, "base64"));
  assert.equal(tx.message.version, 0);
  assert.equal(tx.message.recentBlockhash, blockhash.toBase58());
  assert.equal(tx.message.staticAccountKeys[0].toBase58(), rpcPayer);
  assert.deepEqual(tx.signatures, [new Uint8Array(64)]);
  assert.deepEqual(tx.message.compiledInstructions.map(({ programIdIndex }) =>
    tx.message.staticAccountKeys[programIdIndex].toBase58()), programIds);
  const swap = tx.message.compiledInstructions[2];
  assert.deepEqual([...swap.data], [0]);
  assert.deepEqual(swap.accountKeyIndexes, [0, tx.message.staticAccountKeys.length]);
  assert.deepEqual(tx.message.addressTableLookups.map(({ accountKey, writableIndexes }) =>
    [accountKey.toBase58(), [...writableIndexes]]), [[outputMint, [1]]]);
  assert.equal(snapshot.simulation?.status, "observed");
  assert.deepEqual(snapshot.simulation.subject, {
    ...snapshot.candidate.subject, inputMint, outputMint, inputAmountAtomic: intent.amount.value,
  });
  assert.equal(snapshot.simulation.source.provider, "Solana RPC");
  assert.equal(snapshot.simulation.source.locator, "simulateTransaction");
  assert.equal(snapshot.simulation.provenance, "live");
  assert.deepEqual(snapshot.simulation.timestamp, { meaning: "retrieved-at", value: clock().toISOString() });
  assert.deepEqual(snapshot.simulation.value, {
    outcome: "succeeded", slot: 123, taker: rpcPayer, minOutputAtomic: "1900000",
    feeLamports: "5000", nativeDeltaLamports: "-10005000", tokenDeltas: [{ mint: outputMint, deltaAtomic: "2000000" }],
  });
  assert.equal(status["R-SIMULATION"], "pass");
  assert.equal(decision.verdict, "allow");
});

test("R-SIMULATION: a reported transaction failure or prohibited balance effect hard-blocks", async () => {
  for (const modify of [
    (value: Record<string, unknown>) => ({ ...value, err: { InstructionError: [2, { Custom: 6001 }] }, preBalances: null }),
    (value: Record<string, unknown>) => ({ ...value, postBalances: [1, ...(value.postBalances as number[]).slice(1)] }),
    (value: Record<string, unknown>) => ({ ...value, postTokenBalances: (value.postTokenBalances as Record<string, unknown>[])
      .map((token) => ({ ...token, uiTokenAmount: { amount: "1899999" } })) }),
  ]) {
    const { snapshot, decision, status } = await simulationRun((value) => rpcResponse(modify(value))).result;
    assert.equal(snapshot.simulation?.status, "observed");
    assert.equal(status["R-SIMULATION"], "fail");
    assert.equal(decision.verdict, "block");
  }
});

test("R-SIMULATION: compute exhaustion without a Build-supplied limit is unknown", async () => {
  const respond = (value: Record<string, unknown>) =>
    rpcResponse({ ...value, err: { InstructionError: [2, "ComputationalBudgetExceeded"] } });
  const vmFailure = (...logs: string[]) => (value: Record<string, unknown>) =>
    rpcResponse({ ...value, err: { InstructionError: [2, "ProgramFailedToComplete"] }, logs });
  const meterExhausted = `Program ${programIds[2]} failed: exceeded CUs meter at BPF instruction`;
  for (const response of [respond, vmFailure(meterExhausted)]) {
    const { snapshot, status, decision } = await simulationRun(response).result;
    assert.equal(snapshot.simulation?.status, "unavailable");
    assert.match(snapshot.simulation.reason, /compute.*limit/i);
    assert.equal(status["R-SIMULATION"], "unknown");
    assert.equal(decision.verdict, "escalate");
  }

  const unrelatedFailure = await simulationRun(vmFailure(
    `Program log: ${meterExhausted}`,
    `Program ${programIds[2]} failed: divide by zero at BPF instruction`,
  )).result;
  assert.equal(unrelatedFailure.decision.verdict, "block");

  const explicit = simulationRun(respond, { withComputeLimit: true });
  const result = await explicit.result;
  assert.equal(result.status["R-SIMULATION"], "fail");
  assert.equal(result.decision.verdict, "block");
  const { params: [encoded] } = JSON.parse(String(explicit.requests[0].init?.body));
  const tx = VersionedTransaction.deserialize(Buffer.from(encoded, "base64"));
  assert.deepEqual([...tx.message.compiledInstructions[0].data],
    [...ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }).data]);
});

test("R-SIMULATION: an ambiguous VM failure without a Build-supplied limit is unknown", async () => {
  const runtimeFailure = `Program ${programIds[2]} failed:`;
  for (const logs of [null, [], ["Log truncated"], [`${runtimeFailure} Program failed to complete`]]) {
    const respond = (value: Record<string, unknown>) =>
      rpcResponse({ ...value, err: { InstructionError: [2, "ProgramFailedToComplete"] }, logs });
    const { snapshot, status, decision } = await simulationRun(respond).result;
    assert.equal(snapshot.simulation?.status, "unavailable");
    assert.match(snapshot.simulation.reason, /could not determine.*compute.*limit/i);
    assert.equal(status["R-SIMULATION"], "unknown");
    assert.equal(decision.verdict, "escalate");
  }
  const { decision } = await simulationRun((value) =>
    rpcResponse({ ...value, err: { InstructionError: [2, "ProgramFailedToComplete"] }, logs: ["Log truncated"] }),
  { withComputeLimit: true }).result;
  assert.equal(decision.verdict, "block");
});

test("R-SIMULATION: failed RPC requests and incomplete or unknown responses escalate", async () => {
  for (const [respond, reason] of [
    [() => new Response(null, { status: 404 }), /HTTP 404/],
    [() => new Response(null, { status: 429 }), /rate limit/],
    [() => new Response("not JSON"), /malformed JSON/],
    [() => Response.json({ jsonrpc: "2.0", id: 1, error: { code: -32002, message: "provider details" } }), /RPC error/],
    [() => { throw new Error("transport failure"); }, /request failed/],
    [(value: Record<string, unknown>) => rpcResponse({ ...value, preTokenBalances: null }), /balance/],
    [(value: Record<string, unknown>) => rpcResponse({ ...value, loadedAddresses: null }), /lookup table/],
    [(value: Record<string, unknown>) => rpcResponse({ ...value, err: "unknown" }), /outcome/],
  ] as const) {
    const { snapshot, decision, status } = await simulationRun(respond).result;
    assert.equal(snapshot.simulation?.status, "unavailable");
    assert.match(snapshot.simulation.reason, reason);
    assert.equal(status["R-SIMULATION"], "unknown");
    assert.equal(decision.verdict, "escalate");
  }
});

test("R-SIMULATION: an RPC timeout is unavailable even if fetch never settles", async ({ mock }) => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const { promise: started, resolve } = Promise.withResolvers<void>();
  const { result } = simulationRun(() => {
    resolve();
    return new Promise<Response>(() => {});
  });
  await started;
  mock.timers.tick(5_000);
  const { snapshot, status, decision } = await result;
  assert.equal(snapshot.simulation?.status, "unavailable");
  assert.match(snapshot.simulation.reason, /timed out after 5 seconds/);
  assert.equal(status["R-SIMULATION"], "unknown");
  assert.equal(decision.verdict, "escalate");
});

test("R-SIMULATION: no RPC call for unconfigured RPC, incomplete candidate, or replay", async () => {
  for (const [options, reason] of [
    [{ withRpc: false }, /not configured/],
    [{ withBlockhash: false }, /blockhash/],
    [{ mode: "recorded" }, /recorded/],
  ] as const) {
    const { requests, result } = simulationRun(rpcResponse, options);
    const { snapshot, decision, status } = await result;
    assert.equal(requests.length, 0);
    assert.equal(snapshot.simulation?.status, "unavailable");
    assert.match(snapshot.simulation.reason, reason);
    assert.equal(status["R-SIMULATION"], "unknown");
    assert.equal(decision.verdict, "escalate");
  }
  const { requests, result } = simulationRun(() => assert.fail("unexpected RPC request"), { policy: approved() });
  const { snapshot } = await result;
  assert.equal(requests.length, 0);
  assert.equal(snapshot.simulation, undefined);
});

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

test("R-PRICE: pump.fun-scale prices below one micro-USD compare as exact rationals", async () => {
  for (const [reference, expected] of [["0.0000001", "pass"], ["0.000000103", "fail"]] as const) {
    const { snapshot, status } = await run(async (url) => new URL(String(url)).pathname.startsWith(pricePath)
      ? Response.json({ data: { attributes: { token_prices: { [inputMint]: "0.00002", [outputMint]: reference } } } })
      : fakeFetch(url));
    assert.equal(snapshot.quote?.status, "observed");
    assert.deepEqual(snapshot.quote.exactValue, { numerator: "1", denominator: "10" });
    assert.equal(status["R-PRICE"], expected);
  }
});

test("R-PROGRAMS: Approved Policy requests Jupiter venues and never passes an outside or unclassified venue", async () => {
  for (const invalid of [[], ["Whirlpool,Scorch"], ["Whirlpool", "Whirlpool"]]) {
    assert.throws(() => approved(programIds, 2_000_000, [], invalid), /allowedVenues/);
  }
  for (const [routePlan, expected] of [
    [[step(pool)], "pass"],
    [[step(pool), step(otherPool, "Scorch")], "fail"],
    [[{ swapInfo: { ammKey: pool } }], "unknown"],
  ] as const) {
    let requested: string | null | undefined;
    const { snapshot, status, decision } = await run(async (url) => {
      const target = new URL(String(url));
      if (target.pathname !== buildPath) return fakeFetch(url);
      requested = target.searchParams.get("dexes");
      return Response.json({ ...build(), routePlan });
    }, { policy: approved(programIds, 2_000_000, [], ["Whirlpool", "Raydium"]) });
    assert.equal(requested, "Whirlpool,Raydium");
    assert.deepEqual(snapshot.programs?.requestedVenues, ["Whirlpool", "Raydium"]);
    assert.equal(status["R-PROGRAMS"], expected);
    assert.equal(decision.verdict, { pass: "allow", fail: "block", unknown: "escalate" }[expected]);
  }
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
