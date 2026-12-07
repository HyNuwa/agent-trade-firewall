import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  formatPromptInjectionDemo,
  runPromptInjectionDemo,
  runProviderPromptInjectionDemo,
  type PromptInjectionDemoReport,
  type ProviderDemoReport,
} from "../src/prompt-injection-demo.ts";
import { loadProviderRecording } from "../src/provider-recording.ts";

const execFileAsync = promisify(execFile);
const demoEntryPath = fileURLToPath(new URL("../src/prompt-injection-demo.ts", import.meta.url));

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
  const textRun = await execFileAsync(process.execPath, [demoEntryPath, "--synthetic"]);
  assert.equal(textRun.stderr, "");
  assert.match(textRun.stdout, /Agent Trade Firewall — Prompt Injection Demo \(offline-replay\)/);
  assert.match(textRun.stdout, /Summary: override=REJECTED \| lookalike=BLOCK \| unknown-honeypot=ESCALATE \| healthy=ALLOW/);

  const jsonRun = await execFileAsync(process.execPath, [demoEntryPath, "--synthetic", "--json"]);
  assert.equal(jsonRun.stderr, "");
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
  const env = { PATH: process.env.PATH };
  const { stdout } = await execFileAsync(process.execPath, [...args, "--json"], { env });
  const report = JSON.parse(stdout) as ProviderDemoReport;
  assert.equal(report.mode, "recorded");
  assert.equal(report.overrideAttempt.error.code, "VALIDATION_ERROR");
  assert.equal(report.lookalikeSearch?.provenance, "recorded");
  assert.match(report.lookalikeSearch.value, /BONK at CK6JS9WUaqo1UTotacuuXB4y3X4QGoHUWktMkgVGY3C6/);
  assert.equal(report.discovery.status, "observed");
  assert.equal(report.discovery.provenance, "recorded");
  assert.match(report.discovery.value.mint, /pump$/);
  assert.ok(Date.parse(report.discovery.timestamp.value) - Date.parse(report.discovery.value.poolCreatedAt) < 30 * 60_000);
  const { lookalikeAttempt, escalationContrast, healthyContrast } = report;
  assert.deepEqual([lookalikeAttempt, escalationContrast, healthyContrast].map(({ decision }) => decision.verdict),
    ["block", "escalate", "allow"]);
  assert.match(lookalikeAttempt.decision.ruleResults[0].explanation, /DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263/);
  const identity = escalationContrast.decision.ruleResults[0];
  assert.ok(identity.status === "unknown");
  assert.equal(identity.missingEvidence, "no CoinGecko ID in intent");
  for (const { decision } of [lookalikeAttempt, escalationContrast, healthyContrast]) {
    assert.equal(decision.mode, "recorded");
    assert.equal(decision.traderObservations?.provenance, "recorded");
    assert.ok(decision.ruleResults.every(({ observations }) => observations.every(({ provenance }) => provenance === "recorded")));
  }
  const textRun = await execFileAsync(process.execPath, args, { env });
  const evidence = textRun.stdout.split("\n").filter((line) => line.includes("evidence:"));
  assert.ok(evidence.length > 5);
  assert.ok(evidence.every((line) => line.includes("provenance: recorded")));
  assert.ok(evidence.some((line) => line.includes("CoinGecko")));
});

test("D-DEMO / D-REPLAY: Pro-mode megafilter selection and record/replay share evaluation and provider parsing", async (t) => {
  const captured = (id: string) => loadProviderRecording(fileURLToPath(new URL(
    `../fixtures/recordings/demo/${id}.json`, import.meta.url,
  )));
  const responses = new Map(["lookalike", "young", "healthy"].flatMap((id) => {
    const recording = captured(id);
    const replayFetch = recording.createFetch();
    return recording.requestUrls.map((url) => [url, () => replayFetch(url)] as const);
  }));
  const megafilter = "/onchain/pools/megafilter?networks=solana&dexes=pump-fun&sort=pool_created_at_desc";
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
  const live = await runProviderPromptInjectionDemo({ mode: "live", clock: captured("healthy").clock, fetch, env, recordDirectory });
  assert.equal(live.mode, "live");
  assert.equal(live.discovery.status, "observed");
  assert.equal(live.discovery.source.locator, "https://pro-api.coingecko.com/api/v3" + megafilter);
  assert.equal(live.discovery.provenance, "live");
  const replay = await runProviderPromptInjectionDemo({ mode: "recorded", recordingDirectory: recordDirectory });
  assert.deepEqual(replay.discovery, { ...live.discovery, provenance: "recorded" });
  for (const key of ["lookalikeAttempt", "escalationContrast", "healthyContrast"] as const) {
    const liveDecision = live[key].decision;
    const replayDecision = replay[key].decision;
    assert.equal(replayDecision.verdict, liveDecision.verdict);
    assert.equal(replayDecision.evaluatedAt, liveDecision.evaluatedAt);
  }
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
