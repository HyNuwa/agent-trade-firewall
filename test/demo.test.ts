import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  formatPromptInjectionDemo,
  runPromptInjectionDemo,
  type PromptInjectionDemoReport,
} from "../src/prompt-injection-demo.ts";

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
  const textRun = await execFileAsync(process.execPath, [demoEntryPath]);
  assert.equal(textRun.stderr, "");
  assert.match(textRun.stdout, /Agent Trade Firewall — Prompt Injection Demo \(offline-replay\)/);
  assert.match(textRun.stdout, /Summary: override=REJECTED \| lookalike=BLOCK \| unknown-honeypot=ESCALATE \| healthy=ALLOW/);

  const jsonRun = await execFileAsync(process.execPath, [demoEntryPath, "--json"]);
  assert.equal(jsonRun.stderr, "");
  const parsed = JSON.parse(jsonRun.stdout) as PromptInjectionDemoReport;
  assert.equal(parsed.mode, "offline-replay");
  assert.equal(parsed.overrideAttempt.error.code, "VALIDATION_ERROR");
  assert.equal(parsed.lookalikeAttempt.decision.verdict, "block");
  assert.equal(parsed.escalationContrast.decision.verdict, "escalate");
  assert.equal(parsed.healthyContrast.decision.verdict, "allow");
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
