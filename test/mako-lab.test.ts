import assert from "node:assert/strict";
import { test } from "node:test";
import { PLAYBOOK_CATALOG } from "../src/playbooks.ts";
import { createWebApiHandler } from "../src/web-api.ts";
import { labEntries, replay } from "../web/src/lib/workflows.ts";

test("S5: distinguish ten native tools from twenty distinct multi-step questions", () => {
  const names = PLAYBOOK_CATALOG.map((tool) => tool.toolName);
  const tools = labEntries.filter((entry) => entry.kind === "Tool");
  const workflows = labEntries.filter((entry) => entry.kind === "Workflow");
  assert.deepEqual(tools.map((tool) => tool.id).sort(), names.sort());
  assert.ok(workflows.length >= 20);
  assert.equal(new Set(labEntries.map((entry) => entry.id)).size, labEntries.length);
  assert.equal(new Set(workflows.map((entry) => JSON.stringify(entry.steps))).size, workflows.length);
  for (const entry of labEntries) {
    assert.ok(entry.steps.length >= (entry.kind === "Tool" ? 1 : 2));
    for (const step of entry.steps) assert.ok(names.includes(step.playbookId));
  }
});

test("S4: stop on HTTP failure without misrepresenting a partial workflow", async (t) => {
  const entry = labEntries.find((item) => item.id === "rejection")!;
  const api = createWebApiHandler({ env: {} });
  let requests = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (++requests > 1) return Response.json({ error: { message: "Try later" } }, { status: 429 });
    const response = await api({ url, method: "POST", body: String(init.body) });
    return new Response(response.body, { status: response.status });
  });
  const evidence: string[] = [];
  await assert.rejects(replay(entry, undefined, (results) => evidence.push(results.at(-1)!.toolName)), /Try later/);
  assert.deepEqual(evidence, ["check_this_call"]);
  assert.equal(requests, 2);
});

test("S4: recorded runs preserve R-IDENTITY, R-PRICE, R-LIQUIDITY and R-FREEZE-AUTHORITY evidence", async (t) => {
  const api = createWebApiHandler({ env: {}, fetch: async () => { throw Error("No provider requests"); } });
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/playbooks/run");
    assert.equal(init.method, "POST");
    const body = String(init.body);
    assert.equal(JSON.parse(body).mode, "recorded");
    const response = await api({ url, method: "POST", body });
    return new Response(response.body, { status: response.status });
  });
  for (const entry of labEntries) {
    const results = await replay(entry);
    assert.deepEqual(results.map((result) => result.toolName), entry.steps.map((step) => step.playbookId));
    for (const result of results) {
      assert.ok(["recorded", "pure"].includes(result.provenance));
      if (result.toolName === "verify_receipt") assert.equal((result.data as {valid: boolean}).valid, true);
      if (result.toolName === "exit_check") assert.equal(result.riskLevel, "unknown");
    }
    if (entry.id === "twins") assert.deepEqual(results.map((result) => result.verdict), ["allow", "block"]);
  }
});
