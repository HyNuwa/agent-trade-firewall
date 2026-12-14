import assert from "node:assert/strict";
import { test } from "node:test";
import { createOfflinePolicyLifecycle } from "../src/policy.ts";
import {
  buildPolicyFromVisualControls,
  compileNaturalLanguagePolicy,
  getPolicyPreset,
  policyPresets,
  standardSolanaProgramIds,
} from "../src/policy-compiler.ts";

test("Policy presets (W-08): built-in presets are valid Draft Policies that pass review and approval", () => {
  const ids = policyPresets.map((preset) => preset.id);
  for (const requiredId of ["strict-treasury-v1", "balanced-trader-v1", "long-tail-scout-v1", "agent-demo-v1"]) {
    assert.ok(ids.includes(requiredId), `expected preset ${requiredId}`);
    const preset = getPolicyPreset(requiredId);
    assert.ok(preset);
    assert.ok(preset.name.length > 0);
    assert.ok(preset.description.length > 0);
    assert.ok(preset.naturalLanguageSummary.length > 0);

    const lifecycle = createOfflinePolicyLifecycle();
    const reviewed = lifecycle.review(preset.draft);
    const approved = lifecycle.approve(reviewed);
    assert.equal(approved.revision, preset.draft.revision);
    assert.equal(approved.rules[0].id, "R-IDENTITY");
  }

  const demo = getPolicyPreset("agent-demo-v1")!;
  const tradeCap = demo.draft.rules.find((r) => r.id === "R-TRADE-CAP");
  const liquidity = demo.draft.rules.find((r) => r.id === "R-LIQUIDITY");
  const programs = demo.draft.rules.find((r) => r.id === "R-PROGRAMS");
  assert.equal(tradeCap?.maxSpendMicroUsd, 2_000_000);
  assert.equal(liquidity?.minReserveMicroUsd, 50_000_000_000);
  assert.deepEqual(programs?.allowedVenues, ["Whirlpool", "Pump.fun"]);
  assert.deepEqual(programs?.allowedProgramIds, standardSolanaProgramIds);
});

test("Policy compiler (W-09, ADR 0003): compiles full natural-language policy into exact micro-USD, bps, percentage, and ms units", () => {
  const input = [
    "max $25 per trade",
    "max 3% price gap",
    "min $100,000 liquidity",
    "pool older than 48h",
    "max 2% of pool",
    "block mint and freeze authority",
    "min GT score 60",
    "max 45% top 10 holders",
    "max 2.5% dev holding",
    "only Whirlpool and Pump.fun",
  ].join(", ");

  const result = compileNaturalLanguagePolicy(input, {
    revision: "treasury-nl-v1",
    walletRef: "treasury-wallet-1",
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.validationErrors, []);
  assert.deepEqual(result.unsupportedClauses, []);
  assert.deepEqual(result.advisories, []);
  assert.equal(result.draft.revision, "treasury-nl-v1");
  assert.equal(result.draft.scope.walletRef, "treasury-wallet-1");
  assert.equal(result.draft.rules[0].id, "R-IDENTITY");

  const byId = new Map(result.draft.rules.map((rule) => [rule.id, rule]));
  assert.deepEqual(byId.get("R-TRADE-CAP"), {
    id: "R-TRADE-CAP",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    maxSpendMicroUsd: 25_000_000,
  });
  assert.deepEqual(byId.get("R-PRICE"), {
    id: "R-PRICE",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    maxDeviationBps: 300,
  });
  assert.deepEqual(byId.get("R-LIQUIDITY"), {
    id: "R-LIQUIDITY",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    minReserveMicroUsd: 100_000_000_000,
  });
  assert.deepEqual(byId.get("R-AGE"), {
    id: "R-AGE",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    subject: "pool",
    minAgeMs: 172_800_000,
  });
  assert.deepEqual(byId.get("R-SIZE"), {
    id: "R-SIZE",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    maxOrderBpsOfReserve: 200,
  });
  assert.ok(byId.has("R-MINT-AUTHORITY"));
  assert.ok(byId.has("R-FREEZE-AUTHORITY"));
  assert.deepEqual(byId.get("R-TRUST"), {
    id: "R-TRUST",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    minTrustScore: 60,
  });
  assert.deepEqual(byId.get("R-HOLDERS"), {
    id: "R-HOLDERS",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 86_400_000,
    maxTop10HolderPercentage: 45,
  });
  assert.deepEqual(byId.get("R-DEVELOPER"), {
    id: "R-DEVELOPER",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    maxDeveloperHoldingPercentage: 2.5,
  });
  assert.deepEqual(byId.get("R-PROGRAMS"), {
    id: "R-PROGRAMS",
    required: true,
    onFailure: "block",
    maxEvidenceAgeMs: 120_000,
    allowedProgramIds: standardSolanaProgramIds,
    allowedVenues: ["Whirlpool", "Pump.fun"],
  });

  const lifecycle = createOfflinePolicyLifecycle();
  const approved = lifecycle.approve(lifecycle.review(result.draft));
  assert.equal(approved.revision, "treasury-nl-v1");
});

test("Policy compiler (W-09): supports alternate phrasings, separators, and venue lists without destructive splitting", () => {
  const input = [
    "cap $2.50; price gap under 300 bps",
    "at least $50k reserve. min age 30m",
    "order size under 100 bps and trust score >= 50",
    "top 10 under 40% and developer <= 2%",
    "require revoked authorities",
    "allow Raydium, Whirlpool, Meteora",
  ].join("\n");

  const result = compileNaturalLanguagePolicy(input);
  assert.equal(result.valid, true);
  assert.deepEqual(result.unsupportedClauses, []);

  const byId = new Map(result.draft.rules.map((rule) => [rule.id, rule]));
  assert.equal((byId.get("R-TRADE-CAP") as { maxSpendMicroUsd: number }).maxSpendMicroUsd, 2_500_000);
  assert.equal((byId.get("R-PRICE") as { maxDeviationBps: number }).maxDeviationBps, 300);
  assert.equal((byId.get("R-LIQUIDITY") as { minReserveMicroUsd: number }).minReserveMicroUsd, 50_000_000_000);
  assert.equal((byId.get("R-AGE") as { minAgeMs: number }).minAgeMs, 1_800_000);
  assert.equal((byId.get("R-SIZE") as { maxOrderBpsOfReserve: number }).maxOrderBpsOfReserve, 100);
  assert.equal((byId.get("R-TRUST") as { minTrustScore: number }).minTrustScore, 50);
  assert.equal((byId.get("R-HOLDERS") as { maxTop10HolderPercentage: number }).maxTop10HolderPercentage, 40);
  assert.equal((byId.get("R-DEVELOPER") as { maxDeveloperHoldingPercentage: number }).maxDeveloperHoldingPercentage, 2);
  assert.ok(byId.has("R-MINT-AUTHORITY"));
  assert.ok(byId.has("R-FREEZE-AUTHORITY"));
  assert.deepEqual(
    (byId.get("R-PROGRAMS") as { allowedVenues?: readonly string[] }).allowedVenues,
    ["Raydium", "Whirlpool", "Meteora"],
  );
});

test("Policy compiler (W-09): parses individual phrasings for caps, slippage, liquidity, age, authorities, scores, and holders", () => {
  const result = compileNaturalLanguagePolicy(
    "no more than $100, max 250 bps slippage, liquidity >= $25k, pool age >= 1 day, block mint authority, no freeze authority, min score 55, holders <= 45%",
  );
  assert.equal(result.valid, true);
  assert.deepEqual(result.unsupportedClauses, []);

  const byId = new Map(result.draft.rules.map((rule) => [rule.id, rule]));
  assert.equal((byId.get("R-TRADE-CAP") as { maxSpendMicroUsd: number }).maxSpendMicroUsd, 100_000_000);
  assert.equal((byId.get("R-PRICE") as { maxDeviationBps: number }).maxDeviationBps, 250);
  assert.equal((byId.get("R-LIQUIDITY") as { minReserveMicroUsd: number }).minReserveMicroUsd, 25_000_000_000);
  assert.equal((byId.get("R-AGE") as { minAgeMs: number }).minAgeMs, 86_400_000);
  assert.ok(byId.has("R-MINT-AUTHORITY"));
  assert.ok(byId.has("R-FREEZE-AUTHORITY"));
  assert.equal((byId.get("R-TRUST") as { minTrustScore: number }).minTrustScore, 55);
  assert.equal((byId.get("R-HOLDERS") as { maxTop10HolderPercentage: number }).maxTop10HolderPercentage, 45);
});

test("Policy compiler (W-09): supports days/weeks durations and million-dollar liquidity suffixes", () => {
  const result = compileNaturalLanguagePolicy("min $1.5m liquidity, older than 7 days, spend cap $50");
  assert.equal(result.valid, true);
  assert.deepEqual(result.unsupportedClauses, []);

  const byId = new Map(result.draft.rules.map((rule) => [rule.id, rule]));
  assert.equal((byId.get("R-LIQUIDITY") as { minReserveMicroUsd: number }).minReserveMicroUsd, 1_500_000_000_000);
  assert.equal((byId.get("R-AGE") as { minAgeMs: number }).minAgeMs, 604_800_000);
  assert.equal((byId.get("R-TRADE-CAP") as { maxSpendMicroUsd: number }).maxSpendMicroUsd, 50_000_000);
});

test("Policy compiler (W-10, Story 25): surfaces unsupported clauses explicitly and never silently drops them", () => {
  const result = compileNaturalLanguagePolicy(
    "max $50 per trade, max 5% in memecoins, stop loss 10%, daily limit $500, only trade on Tuesdays",
  );

  assert.equal(result.valid, true);
  assert.equal(result.matchedClauses.length, 1);
  assert.equal(result.matchedClauses[0].ruleId, "R-TRADE-CAP");

  const unsupportedTexts = result.unsupportedClauses.map((entry) => entry.clause);
  assert.deepEqual(unsupportedTexts, [
    "max 5% in memecoins",
    "stop loss 10%",
    "daily limit $500",
    "only trade on Tuesdays",
  ]);
  for (const entry of result.unsupportedClauses) {
    assert.ok(entry.reason.length > 0);
  }
});

test("Policy compiler (W-09): enabling honeypot adds R-HONEYPOT and an explicit Solana escalation advisory", () => {
  const result = compileNaturalLanguagePolicy("max $20 per trade, block honeypot");
  assert.equal(result.valid, true);
  assert.ok(result.draft.rules.some((rule) => rule.id === "R-HONEYPOT"));
  assert.ok(result.advisories.some((note) => /is_honeypot/i.test(note) && /solana/i.test(note) && /escalat/i.test(note)));
});

test("Policy compiler (W-08, W-09): basePresetId applies preset defaults and overrides only specified clauses", () => {
  const result = compileNaturalLanguagePolicy("max $100 per trade", {
    basePresetId: "strict-treasury-v1",
    revision: "strict-custom-v2",
  });

  assert.equal(result.valid, true);
  assert.equal(result.draft.revision, "strict-custom-v2");
  const byId = new Map(result.draft.rules.map((rule) => [rule.id, rule]));
  assert.equal((byId.get("R-TRADE-CAP") as { maxSpendMicroUsd: number }).maxSpendMicroUsd, 100_000_000);
  assert.ok(byId.has("R-LIQUIDITY"));
  assert.ok(byId.has("R-MINT-AUTHORITY"));
});

test("Policy compiler (W-08): buildPolicyFromVisualControls compiles slider/toggle state through the same validated builder", () => {
  const built = buildPolicyFromVisualControls({
    revision: "studio-v1",
    walletRef: "studio-wallet",
    maxSpendUsd: 75,
    maxDeviationBps: 400,
    minLiquidityUsd: 60_000,
    minPoolAgeMs: 43_200_000,
    maxOrderBpsOfReserve: 150,
    blockMintAuthority: true,
    blockFreezeAuthority: false,
    blockHoneypot: true,
    minTrustScore: 65,
    maxTop10HolderPercentage: 35,
    maxDeveloperHoldingPercentage: 3,
    allowedVenues: ["Whirlpool", "Raydium"],
  });

  assert.equal(built.valid, true);
  assert.deepEqual(built.validationErrors, []);
  assert.equal(built.draft.revision, "studio-v1");
  assert.equal(built.draft.scope.walletRef, "studio-wallet");
  assert.ok(built.advisories.some((note) => /is_honeypot/i.test(note)));

  const byId = new Map(built.draft.rules.map((rule) => [rule.id, rule]));
  assert.equal((byId.get("R-TRADE-CAP") as { maxSpendMicroUsd: number }).maxSpendMicroUsd, 75_000_000);
  assert.equal((byId.get("R-LIQUIDITY") as { minReserveMicroUsd: number }).minReserveMicroUsd, 60_000_000_000);
  assert.ok(byId.has("R-MINT-AUTHORITY"));
  assert.ok(!byId.has("R-FREEZE-AUTHORITY"));
  assert.ok(byId.has("R-HONEYPOT"));

  const lifecycle = createOfflinePolicyLifecycle();
  assert.doesNotThrow(() => lifecycle.approve(lifecycle.review(built.draft)));
});

test("Policy compiler (W-08, Story 25): invalid bounds fail review and report validationErrors instead of passing", () => {
  const invalidTrust = buildPolicyFromVisualControls({
    revision: "invalid-v1",
    minTrustScore: 150,
  });
  assert.equal(invalidTrust.valid, false);
  assert.ok(invalidTrust.validationErrors.some((msg) => /minTrustScore/i.test(msg)));

  const invalidRevision = compileNaturalLanguagePolicy("max $10 per trade", { revision: "   " });
  assert.equal(invalidRevision.valid, false);
  assert.ok(invalidRevision.validationErrors.some((msg) => /revision/i.test(msg)));
});

test("Policy compiler: empty input produces a valid Draft Policy with mandatory R-IDENTITY", () => {
  const result = compileNaturalLanguagePolicy("   ");
  assert.equal(result.valid, true);
  assert.equal(result.draft.rules.length, 1);
  assert.equal(result.draft.rules[0].id, "R-IDENTITY");
  assert.deepEqual(result.matchedClauses, []);
  assert.deepEqual(result.unsupportedClauses, []);
});

test("Policy compiler: handles chained 'and' clauses after venues/authorities, Oxford commas, slash authorities, and duplicate rule advisories", () => {
  const chained = compileNaturalLanguagePolicy(
    "only Whirlpool and Pump.fun and block mint and freeze authority and min 60 trust score",
  );
  assert.equal(chained.valid, true);
  assert.deepEqual(chained.unsupportedClauses, []);
  const byId = new Map(chained.draft.rules.map((r) => [r.id, r]));
  assert.deepEqual((byId.get("R-PROGRAMS") as { allowedVenues?: readonly string[] }).allowedVenues, ["Whirlpool", "Pump.fun"]);
  assert.ok(byId.has("R-MINT-AUTHORITY"));
  assert.ok(byId.has("R-FREEZE-AUTHORITY"));
  assert.equal((byId.get("R-TRUST") as { minTrustScore: number }).minTrustScore, 60);

  const oxford = compileNaturalLanguagePolicy("allow Raydium, Whirlpool, and Meteora, no mint/freeze authority, no honeypot");
  assert.equal(oxford.valid, true);
  assert.deepEqual(oxford.unsupportedClauses, []);
  const oxfordById = new Map(oxford.draft.rules.map((r) => [r.id, r]));
  assert.deepEqual(
    (oxfordById.get("R-PROGRAMS") as { allowedVenues?: readonly string[] }).allowedVenues,
    ["Raydium", "Whirlpool", "Meteora"],
  );
  assert.ok(oxfordById.has("R-MINT-AUTHORITY"));
  assert.ok(oxfordById.has("R-FREEZE-AUTHORITY"));
  assert.ok(oxfordById.has("R-HONEYPOT"));
  assert.ok(oxford.advisories.some((a) => /is_honeypot/i.test(a)));

  const duplicate = compileNaturalLanguagePolicy("max $50 per trade, max $20 per trade");
  assert.equal(duplicate.valid, true);
  assert.equal(
    (duplicate.draft.rules.find((r) => r.id === "R-TRADE-CAP") as { maxSpendMicroUsd: number }).maxSpendMicroUsd,
    20_000_000,
  );
  assert.ok(duplicate.advisories.some((a) => /R-TRADE-CAP/.test(a)));

  const unknownPreset = compileNaturalLanguagePolicy("max $10 per trade", { basePresetId: "does-not-exist" });
  assert.equal(unknownPreset.valid, false);
  assert.ok(unknownPreset.validationErrors.some((msg) => /does-not-exist/.test(msg)));

  const outOfRangeTrust = compileNaturalLanguagePolicy("min GT score 120");
  assert.equal(outOfRangeTrust.valid, false);
  assert.ok(outOfRangeTrust.validationErrors.some((msg) => /minTrustScore/.test(msg)));
});
