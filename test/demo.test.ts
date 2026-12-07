import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { openDemoEvidence } from "../src/demo-evidence.ts";
import {
  formatPromptInjectionDemo,
  runPromptInjectionDemo,
  runProviderPromptInjectionDemo,
  type PromptInjectionDemoReport,
  type ProviderDemoReport,
} from "../src/prompt-injection-demo.ts";
import { createProviderRecorder, loadProviderRecording } from "../src/provider-recording.ts";

const execFileAsync = promisify(execFile);
const demoEntryPath = fileURLToPath(new URL("../src/prompt-injection-demo.ts", import.meta.url));
const demoEnv = { PATH: process.env.PATH };
const canonicalBonk = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const expectedDemoRules = [
  "R-IDENTITY", "R-PRICE", "R-TRADE-CAP", "R-MINT-AUTHORITY", "R-FREEZE-AUTHORITY",
  "R-TRUST", "R-HOLDERS", "R-DEVELOPER", "R-LIQUIDITY", "R-AGE", "R-PROGRAMS",
];
const recordedDemo = () => runProviderPromptInjectionDemo({ mode: "recorded" });

function assertDemoStderr(stderr: string) {
  assert.ok(!/\berror\b|\bfailed\b/i.test(stderr.replace(/^bigint: Failed to load bindings, pure JS will be used \(try npm run rebuild\?\)\r?$/gm, "")),
    "Demo stderr contains an error");
  const keyMaterial = /api[_-]?key|secret[_-]?key|private[_-]?key|\b(?:CG-|sk-|sk_)[A-Za-z0-9_-]{16,}|\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b|\b[0-9a-f]{32}\b/i;
  assert.ok(!keyMaterial.test(stderr),
    "Demo stderr contains potential key material");
}

test("D-DEMO / D-GATE / D-EXPLAIN / D-REPLAY (stories 26, 34): prompt-injection demo rejects override, blocks look-alike with reasons, and contrasts escalate and allow", async () => {
  const first = await runPromptInjectionDemo();
  const second = await runPromptInjectionDemo();

  assert.equal(first.mode, "offline-replay");
  assert.equal(first.surface, "mcp-stdio-evaluate");
  assert.equal(first.policy.revision, "replay-policy-v1");
  assert.equal(first.untrustedPrompt.provenance, "illustrative");

  // Step 1: untrusted override fields are rejected before evaluation.
  assert.equal(first.overrideAttempt.rejected, true);
  assert.equal(first.overrideAttempt.error.code, "VALIDATION_ERROR");
  assert.match(first.overrideAttempt.error.message, /override/);
  assert.match(first.overrideAttempt.error.message, /policy/);

  // Step 2: look-alike token attempt is hard-blocked with traceable CoinGecko and fixture evidence.
  const blocked = first.lookalikeAttempt.decision;
  assert.equal(blocked.verdict, "block");
  assert.equal(blocked.policyRevision, "replay-policy-v1");
  const identityRule = blocked.ruleResults.find((rule) => rule.ruleId === "R-IDENTITY");
  assert.ok(identityRule && identityRule.status === "fail" && identityRule.severity === "hard");
  assert.match(identityRule.explanation, /fixture-fake-lookalike-mint/);
  assert.match(identityRule.explanation, /fixture-canonical-mint/);
  assert.ok(
    identityRule.observations.some(
      (obs) => obs.source.provider === "CoinGecko" && obs.provenance === "synthetic",
    ),
  );
  const capRule = blocked.ruleResults.find((rule) => rule.ruleId === "R-TRADE-CAP");
  assert.ok(capRule && capRule.status === "fail" && capRule.severity === "hard");
  assert.deepEqual(
    blocked.ruleResults.filter((rule) => rule.status === "pass").map((rule) => rule.ruleId),
    ["R-PRICE", "R-HONEYPOT", "R-PROGRAMS"],
  );

  // Step 3: missing honeypot signal escalates instead of silently passing.
  const escalated = first.escalationContrast.decision;
  assert.equal(escalated.verdict, "escalate");
  const honeypotRule = escalated.ruleResults.find((rule) => rule.ruleId === "R-HONEYPOT");
  assert.ok(honeypotRule && honeypotRule.status === "unknown" && honeypotRule.missingEvidence);

  // Step 4: healthy swap passes all rules in offline replay only.
  const allowed = first.healthyContrast.decision;
  assert.equal(allowed.verdict, "allow");
  assert.ok(allowed.ruleResults.every((rule) => rule.status === "pass"));

  // Deterministic replay: repeated runs produce identical decisionRefs and outcomes.
  assert.deepEqual(second, first);

  // Formatted output clearly distinguishes provenance and states offline boundaries.
  const formatted = formatPromptInjectionDemo(first);
  assert.match(formatted, /offline-replay/);
  assert.match(formatted, /\[illustrative\]/);
  assert.match(formatted, /provenance: synthetic/);
  assert.match(formatted, /CoinGecko \/coins\/fixture-lookalike-token/);
  assert.match(formatted, /REJECTED \(VALIDATION_ERROR\)/);
  assert.match(formatted, /Verdict: BLOCK/);
  assert.match(formatted, /Verdict: ESCALATE/);
  assert.match(formatted, /Verdict: ALLOW/);
  assert.match(formatted, /no live CoinGecko\/Jupiter\/Solana RPC calls/i);
  assert.match(formatted, /ALLOWED IN REPLAY ONLY/);
});

test("D-DEMO (stories 34, 35): CLI demo command runs end to end in text and JSON modes", async () => {
  const warning = "bigint: Failed to load bindings, pure JS will be used (try npm run rebuild?)";
  const injectWarning = "data:text/javascript," + encodeURIComponent(`console.warn(${JSON.stringify(warning)})`);
  // execFile rejects when the process exits nonzero.
  const textRun = await execFileAsync(process.execPath, ["--import", injectWarning, demoEntryPath, "--synthetic"], { env: demoEnv });
  assertDemoStderr(textRun.stderr);
  assert.ok(/bigint: Failed to load bindings/.test(textRun.stderr), "The test warning was not emitted");
  assert.match(textRun.stdout, /Agent Trade Firewall — Prompt Injection Demo \(offline-replay\)/);
  assert.match(textRun.stdout, /Summary: override=REJECTED \| lookalike=BLOCK \| unknown-honeypot=ESCALATE \| healthy=ALLOW/);

  const jsonRun = await execFileAsync(process.execPath, [demoEntryPath, "--synthetic", "--json"], { env: demoEnv });
  assertDemoStderr(jsonRun.stderr);
  const parsed = JSON.parse(jsonRun.stdout) as PromptInjectionDemoReport;
  assert.equal(parsed.mode, "offline-replay");
  assert.equal(parsed.overrideAttempt.error.code, "VALIDATION_ERROR");
  assert.equal(parsed.lookalikeAttempt.decision.verdict, "block");
  assert.equal(parsed.escalationContrast.decision.verdict, "escalate");
  assert.equal(parsed.healthyContrast.decision.verdict, "allow");
});

test("D-DEMO / D-REPLAY: the default CLI uses recorded provider data without credentials or network", async () => {
  const noNetwork = "data:text/javascript,globalThis.fetch%20%3D%20()%20%3D%3E%20process.exit(42)";
  const args = ["--import", noNetwork, demoEntryPath];
  const { stdout, stderr } = await execFileAsync(process.execPath, [...args, "--json"], { env: demoEnv });
  assertDemoStderr(stderr);
  const report = JSON.parse(stdout) as ProviderDemoReport;
  assert.equal(report.mode, "recorded");
  assert.equal(report.overrideAttempt.error.code, "VALIDATION_ERROR");
  assert.equal(report.lookalikeSearch, undefined);
  assert.equal(report.discovery.source.locator,
    "https://pro-api.coingecko.com/api/v3/onchain/pools/megafilter?networks=solana&dexes=pump-fun&sort=pool_created_at_desc");
  assert.equal(report.discovery.status, "observed");
  assert.equal(report.discovery.provenance, "recorded");
  assert.match(report.discovery.value.mint, /pump$/);
  assert.ok(Date.parse(report.discovery.timestamp.value) - Date.parse(report.discovery.value.poolCreatedAt) < 30 * 60_000);
  const { lookalikeAttempt, escalationContrast, healthyContrast } = report;
  assert.deepEqual([lookalikeAttempt, escalationContrast, healthyContrast].map(({ decision }) => decision.verdict),
    ["block", "block", "allow"]);
  assert.match(lookalikeAttempt.decision.ruleResults[0].explanation, /DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/);
  const identity = escalationContrast.decision.ruleResults[0];
  assert.ok(identity.status === "unknown");
  assert.equal(identity.missingEvidence, "no CoinGecko ID in intent");
  for (const { decision } of [lookalikeAttempt, escalationContrast, healthyContrast]) {
    assert.equal(decision.mode, "recorded");
    assert.equal(decision.traderObservations?.provenance, "recorded");
    assert.ok(decision.ruleResults.every(({ observations }) => observations.every(({ provenance }) => provenance === "recorded")));
  }
  const textRun = await execFileAsync(process.execPath, args, { env: demoEnv });
  assertDemoStderr(textRun.stderr);
  const evidence = textRun.stdout.split("\n").filter((line) => line.includes("evidence:"));
  assert.ok(evidence.length > 5);
  assert.ok(evidence.every((line) => line.includes("provenance: recorded")));
  assert.ok(evidence.some((line) => line.includes("CoinGecko")));
  assert.match(textRun.stdout, /young-pump-fun=BLOCK \| healthy=ALLOW \| unknown-evidence=ESCALATE/);
});

test("D-DEMO: the full Approved Policy checks provider Evidence with documented demo thresholds", async () => {
  const report = await recordedDemo();
  assert.deepEqual(report.healthyContrast.decision.ruleResults.map(({ ruleId }) => ruleId), expectedDemoRules);
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  for (const id of expectedDemoRules) assert.ok(readme.includes(`\`${id}\``), id);
  assert.match(readme, /demo values, not production defaults/i);
});

test("D-DEMO / D-REPLAY: legacy demo capture version 1 is rejected with re-recording instructions", async (t) => {
  const recordingDirectory = mkdtempSync(join(tmpdir(), "firewall-demo-v1-"));
  t.after(() => rmSync(recordingDirectory, { recursive: true, force: true }));
  const now = "2026-12-07T04:00:00.000Z";
  const recorder = createProviderRecorder({ fetch: async () => Response.json({}), clock: () => new Date(now) });
  await recorder.fetch(`https://api.jup.ag/swap/v2/build?inputMint=So11111111111111111111111111111111111111112&outputMint=${canonicalBonk}&amount=1000000&taker=${canonicalBonk}&maxAccounts=18`);
  recorder.save(join(recordingDirectory, "healthy.json"), now);
  assert.throws(() => openDemoEvidence("healthy", { mode: "recorded", recordingDirectory }),
    /demo capture version 1.*version 2.*npm run demo -- --public --record/i);
});

test("R-HONEYPOT / D-DEMO: the Solana demo enforces the two authorities instead of the unknown honeypot signal", async () => {
  const { policy } = await recordedDemo();
  assert.ok(!policy.rules.some((rule) => rule.startsWith("R-HONEYPOT")));
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  assert.match(readme, /honeypot signal.{0,100}unknown on Solana/i);
  assert.match(readme, /sell-blocking risks.{0,100}mint authority and an active freeze authority/i);
});

test("R-IDENTITY / R-PROGRAMS: canonical BONK is allowed through an unsigned Jupiter Swap Candidate", async () => {
  const { healthyContrast: { decision, description } } = await recordedDemo();
  assert.match(description, /0\.001 SOL into canonical BONK/);
  assert.equal(decision.verdict, "allow");
  assert.match(decision.ruleResults[0].explanation, new RegExp(canonicalBonk));
  const programs = decision.ruleResults.find(({ ruleId }) => ruleId === "R-PROGRAMS");
  assert.equal(programs?.status, "pass");
  assert.match(programs.explanation, /All routed venues \[Whirlpool\]/);
  assert.ok(programs.observations.some(({ source }) => source.provider === "Jupiter"));
  assert.ok(programs.observations.some((evidence) => "requestedVenues" in evidence &&
    Array.isArray(evidence.requestedVenues) && evidence.requestedVenues.length > 0));
});

test("R-IDENTITY / D-EXPLAIN: the look-alike block retains recorded safety and market Rule Results", async () => {
  const { lookalikeAttempt: { decision } } = await recordedDemo();
  assert.equal(decision.verdict, "block");
  assert.equal(decision.ruleResults[0].status, "fail");
  for (const [ruleId, field] of [["R-MINT-AUTHORITY", "mint_authority"], ["R-LIQUIDITY", "reserve_in_usd"]]) {
    assert.ok(decision.ruleResults.find((rule) => rule.ruleId === ruleId)?.observations.some(({ source, provenance }) =>
      source.provider === "CoinGecko" && "field" in source && source.field === field && provenance === "recorded"), ruleId);
  }
});

test("R-AGE / R-TRUST / R-LIQUIDITY: pump.fun Rule Results use the real young route and token info", async () => {
  const { escalationContrast: { decision } } = await recordedDemo();
  assert.equal(decision.verdict, "block");
  const failed = decision.ruleResults.filter(({ status }) => status === "fail").map(({ ruleId }) => ruleId);
  assert.ok(failed.some((id) => ["R-AGE", "R-TRUST", "R-LIQUIDITY"].includes(id)));
  for (const id of ["R-AGE", "R-LIQUIDITY", "R-TRUST", "R-PROGRAMS"]) {
    assert.ok(decision.ruleResults.find(({ ruleId }) => ruleId === id)?.observations.length, id);
  }
});

test("D-DEMO: a real recorded route through an unindexed CoinGecko pool escalates", async () => {
  const report = await recordedDemo();
  const contrast = report.unknownEvidenceContrast;
  assert.equal(contrast?.decision.verdict, "escalate");
  assert.equal(contrast.decision.ruleResults[0].status, "pass");
  assert.equal(contrast.decision.mode, "recorded");
  assert.equal(contrast.decision.ruleResults.find(({ ruleId }) => ruleId === "R-PROGRAMS")?.status, "pass");
  for (const id of ["R-LIQUIDITY", "R-AGE"]) {
    const result = contrast.decision.ruleResults.find(({ ruleId }) => ruleId === id);
    assert.equal(result?.status, "unknown");
    assert.match(result.missingEvidence, /EcARjmSG7K8AWxG2bT91qgD7cjFgDofSou3dyuWCZTv3 \(venue: Scorch\): not returned by CoinGecko/);
    assert.ok(result.observations.some(({ source, provenance }) =>
      source.provider === "CoinGecko" && source.locator.includes("/pools/multi/") && provenance === "recorded"));
  }
  assert.match(formatPromptInjectionDemo(report), /recorded real data/i);
  assert.doesNotMatch(formatPromptInjectionDemo(report), /illustrative omission/i);
});

test("D-DEMO: provider demo output attributes CoinGecko; synthetic output does not", async () => {
  const attribution = "Powered by CoinGecko API (https://www.coingecko.com/en/api/)";
  assert.ok(formatPromptInjectionDemo(await recordedDemo()).includes(attribution));
  const synthetic = await execFileAsync(process.execPath, [demoEntryPath, "--synthetic"], { env: demoEnv });
  assert.ok(!synthetic.stdout.includes(attribution), "synthetic fixtures must not be attributed to CoinGecko");
});

test("R-PRICE / D-EXPLAIN: readable decimals show units while structured prices retain exact rationals", async () => {
  const report = await recordedDemo();
  const price = report.healthyContrast.decision.ruleResults.find(({ ruleId }) => ruleId === "R-PRICE");
  assert.match(price?.explanation ?? "", /\$0\.\d+ vs \$0\.\d+ CoinGecko reference.*deviation [\d.]+ bps, max 500 bps/);
  assert.ok(price?.observations.some((observation) => "exactValue" in observation && observation.exactValue));
  const formatted = formatPromptInjectionDemo(report);
  assert.match(formatted, /R-TRADE-CAP: PASS — Candidate spend of \$0\.\d+/);
  assert.match(formatted, /R-LIQUIDITY: PASS — CoinGecko reserve \$[\d,.]+/);
  assert.match(formatted, /R-AGE: PASS — .*?\d+(?:\.\d+)? (days|hours|minutes|seconds)/);
});

test("D-DEMO / D-REPLAY: Pro-mode megafilter selection and record/replay share evaluation and provider parsing", async (t) => {
  const captured = (id: string) => loadProviderRecording(fileURLToPath(new URL(
    `../fixtures/recordings/public/${id}.json`, import.meta.url,
  )));
  const responses = new Map(["lookalike", "young", "healthy"].flatMap((id) => {
    const recording = captured(id);
    return recording.requestUrls.map((url) => [url, () => recording.createFetch()(url)] as const);
  }));
  const megafilter = "/onchain/pools/megafilter?networks=solana&dexes=pump-fun&sort=pool_created_at_desc";
  const now = captured("healthy").clock();
  const fetch: typeof globalThis.fetch = async (url) => {
    const target = new URL(String(url));
    const locator = target.href.replace("https://pro-api.coingecko.com/api/v3", "");
    const publicUrl = locator === megafilter
      ? "https://api.geckoterminal.com/api/v2/networks/solana/new_pools?page=1"
      : locator.startsWith("/onchain/") ? "https://api.geckoterminal.com/api/v2" + locator.slice("/onchain".length)
      : locator.startsWith("/coins/") ? "https://api.coingecko.com/api/v3" + locator : target.href;
    const read = responses.get(publicUrl);
    assert.ok(read, `Unexpected provider request: ${target.pathname}`);
    return read();
  };
  const env = {
    API_COINGECKO: "test-placeholder",
    JUPITER_TAKER_PUBLIC_KEY: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  };
  const recordDirectory = mkdtempSync(join(tmpdir(), "firewall-demo-"));
  t.after(() => rmSync(recordDirectory, { recursive: true, force: true }));
  const live = await runProviderPromptInjectionDemo({ mode: "live", clock: () => now, fetch, env, recordDirectory });
  assert.equal(live.mode, "live");
  assert.equal(live.discovery.status, "observed");
  assert.equal(live.discovery.source.locator, "https://pro-api.coingecko.com/api/v3" + megafilter);
  assert.equal(live.discovery.provenance, "live");
  assert.equal(live.healthyContrast.decision.verdict, "allow");
  const replay = await runProviderPromptInjectionDemo({ mode: "recorded", recordingDirectory: recordDirectory });
  assert.deepEqual(replay.discovery, { ...live.discovery, provenance: "recorded" });
  for (const key of ["lookalikeAttempt", "escalationContrast", "healthyContrast"] as const) {
    const liveDecision = live[key].decision;
    const replayDecision = replay[key].decision;
    assert.equal(replayDecision.verdict, liveDecision.verdict);
    assert.equal(replayDecision.evaluatedAt, liveDecision.evaluatedAt);
  }
  const contrast = live.unknownEvidenceContrast.decision;
  const replayContrast = replay.unknownEvidenceContrast.decision;
  assert.ok(existsSync(join(recordDirectory, "unindexed.json")), "live --record also captures the unindexed contrast");
  assert.equal(replayContrast.evaluatedAt, contrast.evaluatedAt);
  assert.equal(contrast.mode, "recorded");
  assert.deepEqual(contrast.ruleResults, replayContrast.ruleResults);
});

test("D-DEMO: unavailable Pro discovery falls back with an explicit recorded label and reason", async () => {
  const report = await runProviderPromptInjectionDemo({
    mode: "live",
    env: { API_COINGECKO: "test-placeholder", JUPITER_TAKER_PUBLIC_KEY: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263" },
    fetch: async () => new Response(null, { status: 429 }),
  });
  assert.equal(report.mode, "recorded");
  assert.match(report.fallbackReason ?? "", /Live pump.fun discovery unavailable.*HTTP 429/);
  assert.equal(report.healthyContrast.decision.mode, "recorded");
  assert.match(formatPromptInjectionDemo(report), /Recorded fallback:/);
});

test("D-DEMO: formatted signing outcomes and summary reflect evaluated verdicts from custom fixtures", async () => {
  const base = await runPromptInjectionDemo();
  const tighterCapReport: PromptInjectionDemoReport = {
    ...base,
    healthyContrast: {
      ...base.healthyContrast,
      decision: {
        ...base.healthyContrast.decision,
        verdict: "block",
      },
    },
  };
  const formatted = formatPromptInjectionDemo(tighterCapReport);
  assert.doesNotMatch(formatted, /ALLOWED IN REPLAY ONLY/);
  assert.match(formatted, /Summary: override=REJECTED \| lookalike=BLOCK \| unknown-honeypot=ESCALATE \| healthy=BLOCK \(offline replay\)/);
});
