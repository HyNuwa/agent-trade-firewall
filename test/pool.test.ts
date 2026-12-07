import assert from "node:assert/strict";
import { test } from "node:test";
import { createOfflineEvaluator, type FixtureSnapshot, type TradeIntent } from "../src/evaluate.ts";
import { createOfflinePolicyLifecycle, type DraftPolicy } from "../src/policy.ts";

// A 1-USD input fixture with 6 decimals: 500000000 atomic units are valued at 500000000 micro-USD.
const intent = {
  network: "solana",
  walletRef: "fixture-wallet",
  inputMint: "fixture-input-mint",
  amount: { value: "500000000", unit: "atomic" },
  outputAsset: { coinGeckoId: "fixture-listed-token" },
  outputMint: "fixture-output-mint",
} as const satisfies TradeIntent;

const freshness = { required: true, onFailure: "block", maxEvidenceAgeMs: 60_000 } as const;

function approve(pool: { minReserveMicroUsd?: number; maxOrderBpsOfReserve?: number }) {
  const { minReserveMicroUsd, maxOrderBpsOfReserve } = pool;
  const draft = {
    schemaVersion: 1,
    revision: `fixture-pool-${minReserveMicroUsd ?? "none"}-${maxOrderBpsOfReserve ?? "none"}`,
    scope: { mode: "synthetic", network: "solana", walletRef: intent.walletRef },
    rules: [
      { id: "R-IDENTITY", ...freshness },
      ...minReserveMicroUsd === undefined ? [] : [{ id: "R-LIQUIDITY", ...freshness, minReserveMicroUsd } as const],
      ...maxOrderBpsOfReserve === undefined ? [] : [{ id: "R-SIZE", ...freshness, maxOrderBpsOfReserve } as const],
    ],
  } satisfies DraftPolicy;
  const lifecycle = createOfflinePolicyLifecycle();
  return lifecycle.approve(lifecycle.review(draft));
}

const candidate = {
  subject: { network: "solana", candidateRef: "fixture-pool-candidate" },
  source: { provider: "fixture", locator: "test/pool.test.ts#candidate" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "candidate-observed-at" },
  provenance: "synthetic",
  value: "fixture-output-mint",
  unit: "solana-mint",
} as const;

const route = {
  subject: {
    network: "solana",
    candidateRef: candidate.subject.candidateRef,
    inputMint: intent.inputMint,
    outputMint: candidate.value,
    inputAmountAtomic: intent.amount.value,
  },
  source: { provider: "fixture", locator: "test/pool.test.ts#route" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "route-observed-at" },
  provenance: "synthetic",
  status: "observed",
  value: ["fixture-routed-pool"],
  unit: "solana-pool-addresses",
} as const;

const poolObservation = {
  source: {
    provider: "CoinGecko",
    locator: "/onchain/networks/solana/tokens/fixture-output-mint/pools",
    field: "reserve_in_usd",
  },
  timestamp: { value: "2026-12-06T00:00:00.000Z", meaning: "fixture-retrieved-at" },
  provenance: "synthetic",
  status: "observed",
  unit: "micro-usd",
} as const;

// 50,000 USD of reserve in the routed pool; an unrelated pool for the same token is far deeper.
const reserve = {
  ...poolObservation,
  subject: { network: "solana", tokenAddress: candidate.value, poolAddress: "fixture-routed-pool" },
  value: "50000000000",
} as const;
const unrelatedDeepPool = {
  ...poolObservation,
  subject: { network: "solana", tokenAddress: candidate.value, poolAddress: "fixture-unrouted-deep-pool" },
  value: "900000000000",
} as const;

const orderValue = {
  subject: {
    network: "solana",
    candidateRef: candidate.subject.candidateRef,
    inputMint: intent.inputMint,
    inputAmountAtomic: intent.amount.value,
  },
  source: { provider: "fixture", locator: "test/pool.test.ts#orderValue" },
  timestamp: { value: "2026-12-06T00:00:05.000Z", meaning: "order-valued-at" },
  provenance: "synthetic",
  status: "observed",
  value: "500000000",
  unit: "micro-usd",
} as const;

const snapshot = {
  evaluatedAt: "2026-12-06T00:00:10.000Z",
  candidate,
  identity: {
    subject: { network: "solana", coinGeckoId: intent.outputAsset.coinGeckoId },
    source: { provider: "CoinGecko", locator: "/coins/fixture-listed-token", field: "platforms.solana" },
    timestamp: { value: "2026-12-06T00:00:00.000Z", meaning: "fixture-retrieved-at" },
    provenance: "synthetic",
    status: "observed",
    value: candidate.value,
    unit: "solana-mint",
  },
  route,
  poolReserves: [unrelatedDeepPool, reserve],
  orderValue,
} as const satisfies FixtureSnapshot;

test("R-LIQUIDITY / D-EXPLAIN (7): the routed pool's reserve passes at the approved minimum and blocks below it", () => {
  const evaluate = createOfflineEvaluator(snapshot);
  const atMinimum = evaluate(intent, approve({ minReserveMicroUsd: 50_000_000_000 }));
  assert.equal(atMinimum.verdict, "allow");
  assert.deepEqual(atMinimum.ruleResults[1], {
    ruleId: "R-LIQUIDITY",
    status: "pass",
    explanation: "CoinGecko reserve 50000000000 micro-USD for routed pool fixture-routed-pool is at or above the approved minimum of 50000000000 micro-USD.",
    observations: [route, reserve],
  });

  const higherMinimum = evaluate(intent, approve({ minReserveMicroUsd: 50_000_000_001 }));
  assert.equal(higherMinimum.verdict, "block");
  assert.deepEqual(higherMinimum.ruleResults[1], {
    ruleId: "R-LIQUIDITY",
    status: "fail",
    severity: "hard",
    explanation: "CoinGecko reserve 50000000000 micro-USD for routed pool fixture-routed-pool is below the approved minimum of 50000000001 micro-USD.",
    observations: [route, reserve],
  });

  const emptyPool = createOfflineEvaluator({ ...snapshot, poolReserves: [{ ...reserve, value: "0" }] });
  assert.equal(emptyPool(intent, approve({ minReserveMicroUsd: 1 })).ruleResults[1]?.status, "fail");
});

test("R-SIZE / D-EXPLAIN (6): with a fixed reserve, only the order amount moves the relative rule outcome", () => {
  const policy = approve({ maxOrderBpsOfReserve: 100 });
  const atLimit = createOfflineEvaluator(snapshot)(intent, policy);
  assert.equal(atLimit.verdict, "allow");
  assert.deepEqual(atLimit.ruleResults[1], {
    ruleId: "R-SIZE",
    status: "pass",
    explanation: "Order value 500000000 micro-USD against CoinGecko reserve 50000000000 micro-USD for routed pool fixture-routed-pool is within the approved maximum of 100 bps of reserve.",
    observations: [route, reserve, orderValue],
  });

  const amountAtomic = "500000001";
  const largerIntent = { ...intent, amount: { value: amountAtomic, unit: "atomic" } } as const;
  const largerRoute = { ...route, subject: { ...route.subject, inputAmountAtomic: amountAtomic } };
  const largerOrder = {
    ...orderValue,
    subject: { ...orderValue.subject, inputAmountAtomic: amountAtomic },
    value: amountAtomic,
  };
  const aboveLimit = createOfflineEvaluator({ ...snapshot, route: largerRoute, orderValue: largerOrder })(largerIntent, policy);
  assert.equal(aboveLimit.verdict, "block");
  assert.deepEqual(aboveLimit.ruleResults[1], {
    ruleId: "R-SIZE",
    status: "fail",
    severity: "hard",
    explanation: "Order value 500000001 micro-USD against CoinGecko reserve 50000000000 micro-USD for routed pool fixture-routed-pool exceeds the approved maximum of 100 bps of reserve.",
    observations: [largerRoute, reserve, largerOrder],
  });
});

test("R-LIQUIDITY / R-SIZE (6–7, 15): a routed pool without a matched reserve is unknown, not zero or a deep pool", () => {
  const decision = createOfflineEvaluator({ ...snapshot, poolReserves: [unrelatedDeepPool] })(
    intent,
    approve({ minReserveMicroUsd: 0, maxOrderBpsOfReserve: 10_000 }),
  );
  assert.equal(decision.verdict, "escalate");
  for (const result of decision.ruleResults.slice(1)) {
    assert.equal(result.status, "unknown");
    assert.match(result.missingEvidence, /No CoinGecko reserve observation for the candidate token matches routed pool fixture-routed-pool; absence is not a zero reserve/);
    assert.ok(!result.observations.some((observation) => observation === unrelatedDeepPool));
  }
});

test("R-LIQUIDITY (7): the routed pool seen from the input token's pools query does not shadow the candidate token's reserve", () => {
  const inputTokenView = {
    ...reserve,
    subject: { ...reserve.subject, tokenAddress: intent.inputMint },
    source: { ...reserve.source, locator: `/onchain/networks/solana/tokens/${intent.inputMint}/pools` },
  } as const;
  const decision = createOfflineEvaluator({ ...snapshot, poolReserves: [inputTokenView, reserve] })(
    intent,
    approve({ minReserveMicroUsd: 50_000_000_001 }),
  );
  assert.equal(decision.verdict, "block");
  assert.equal(decision.ruleResults[1]?.status, "fail");
  assert.deepEqual(decision.ruleResults[1]?.observations, [route, reserve]);
});

test("R-LIQUIDITY / R-SIZE (6–7): unattributable routes and unusable reserves retain their evidence and escalate", () => {
  const cases = [
    [{ route: undefined }, /route is missing/i, []],
    [{ route: { ...route, status: "unavailable", reason: "Quote omitted route plan." } }, /Quote omitted route plan/, ["route"]],
    [{ route: { ...route, value: ["fixture-routed-pool", "fixture-second-pool"] } }, /2 pools; split-route.*open/, ["route"]],
    [{ route: { ...route, value: [] } }, /route must list.*pool addresses/i, ["route"]],
    [{ route: { ...route, subject: { ...route.subject, candidateRef: "other-candidate" } } }, /route does not match/i, ["route"]],
    [{ route: { ...route, timestamp: { ...route.timestamp, value: "2026-12-06T00:00:11.000Z" } } }, /route.*future/i, ["route"]],
    [{ poolReserves: [reserve, reserve] }, /Multiple CoinGecko reserve observations/, ["route", "reserve", "reserve"]],
    [{ poolReserves: [{ ...reserve, status: "unavailable", reason: "Provider omitted reserve_in_usd." }] }, /Provider omitted reserve_in_usd/, ["route", "reserve"]],
    [{ poolReserves: [{ ...reserve, value: "50000.5" }] }, /pool reserve must be an integer amount of micro-USD/, ["route", "reserve"]],
    [{ poolReserves: [{ ...reserve, unit: "usd" }] }, /pool reserve must be an integer amount of micro-USD/, ["route", "reserve"]],
    [{ poolReserves: [{ ...reserve, timestamp: { ...reserve.timestamp, value: "2026-12-05T23:59:09.999Z" } }] }, /pool reserve.*stale/i, ["route", "reserve"]],
    [{ poolReserves: [{ ...reserve, source: { ...reserve.source, locator: "/onchain/networks/solana/tokens/other-mint/pools" } }] }, /does not come from the candidate token's CoinGecko pools query/, ["route", "reserve"]],
    [{ poolReserves: [{ ...reserve, subject: { ...reserve.subject, tokenAddress: "other-mint" } }] }, /No CoinGecko reserve observation for the candidate token matches/, ["route"]],
  ] as const;
  const policy = approve({ minReserveMicroUsd: 0, maxOrderBpsOfReserve: 10_000 });
  for (const [override, reason, cited] of cases) {
    const input = { ...snapshot, ...override } as FixtureSnapshot;
    const decision = createOfflineEvaluator(input)(intent, policy);
    assert.equal(decision.verdict, "escalate", String(reason));
    assert.equal(decision.ruleResults[0].status, "pass");
    const expected = cited.map((kind) => kind === "route" ? input.route : input.poolReserves?.[0]);
    const [liquidity, size] = decision.ruleResults.slice(1);
    for (const [result, observations] of [[liquidity, expected], [size, [...expected, orderValue]]] as const) {
      assert.equal(result?.status, "unknown", String(reason));
      assert.match(result.missingEvidence, reason);
      assert.deepEqual(result.observations, observations);
    }
  }
});

test("R-SIZE (6): a missing or mismatched order valuation is unknown even when the reserve is known", () => {
  const cases = [
    [{ orderValue: null }, /order valuation is missing/i],
    [{ orderValue: { ...orderValue, subject: { ...orderValue.subject, inputAmountAtomic: "1" } } }, /order valuation does not match/i],
    [{ orderValue: { ...orderValue, value: "0" } }, /order valuation must be an integer amount of micro-USD/],
    [{ orderValue: { ...orderValue, status: "unavailable", reason: "No input token valuation." } }, /No input token valuation/],
  ] as const;
  const policy = approve({ minReserveMicroUsd: 50_000_000_000, maxOrderBpsOfReserve: 100 });
  for (const [override, reason] of cases) {
    const decision = createOfflineEvaluator({ ...snapshot, ...override } as FixtureSnapshot)(intent, policy);
    assert.equal(decision.verdict, "escalate", String(reason));
    assert.deepEqual(decision.ruleResults.map(({ status }) => status), ["pass", "pass", "unknown"]);
    const size = decision.ruleResults[2];
    assert.equal(size?.status, "unknown");
    assert.match(size.missingEvidence, reason);
  }
});

test("R-LIQUIDITY / R-SIZE (15): a known liquidity failure blocks while an unknown size result is retained", () => {
  const decision = createOfflineEvaluator({ ...snapshot, orderValue: null })(
    intent,
    approve({ minReserveMicroUsd: 50_000_000_001, maxOrderBpsOfReserve: 100 }),
  );
  assert.equal(decision.verdict, "block");
  assert.deepEqual(decision.ruleResults.map(({ ruleId, status }) => [ruleId, status]), [
    ["R-IDENTITY", "pass"],
    ["R-LIQUIDITY", "fail"],
    ["R-SIZE", "unknown"],
  ]);
});
