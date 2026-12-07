import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { demoPolicy } from "../src/demo-evidence.ts";
import { createOfflinePolicyLifecycle, isSolanaProgramId } from "../src/policy.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const readJson = (path: string) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));

test("D-SURFACES: the agent demo policy approves and enforces the same rules as the recorded demo", () => {
  const draft = readJson("fixtures/policies/agent-demo-policy.json");
  const lifecycle = createOfflinePolicyLifecycle();
  const approved = lifecycle.approve(lifecycle.review(draft));
  assert.equal(approved.revision, "agent-demo-v1");
  assert.deepEqual(approved.scope, demoPolicy.scope);
  assert.deepEqual(approved.rules, demoPolicy.rules);
});

test("D-SURFACES: the project MCP config starts the live firewall without embedding credentials", () => {
  const server = readJson(".mcp.json").mcpServers["trade-firewall"];
  assert.equal(server.command, "node");
  assert.deepEqual(server.args, [
    "--env-file-if-exists=.env", "src/mcp-server.ts", "--live", "--policy", "fixtures/policies/agent-demo-policy.json",
  ]);
  for (const path of ["src/mcp-server.ts", "fixtures/policies/agent-demo-policy.json"]) {
    assert.ok(existsSync(`${root}${path}`), path);
  }
  assert.deepEqual(Object.keys(server.env), ["JUPITER_TAKER_PUBLIC_KEY"]);
  const fallback = /^\$\{JUPITER_TAKER_PUBLIC_KEY:-(.+)\}$/.exec(server.env.JUPITER_TAKER_PUBLIC_KEY)?.[1];
  assert.ok(isSolanaProgramId(fallback), "the fallback taker must be a public key, not a secret");
});
