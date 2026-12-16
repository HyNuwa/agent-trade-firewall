import assert from "node:assert/strict";
import test from "node:test";
import { createWebApiHandler } from "../src/web-api.ts";

const wallet = "4kg8oh3jdNtn7j2wcS7TrUua31AgbLzDVkBZgTAe44aF";
const recipient = "62xLoHrgu91oyX1K78BEvaTrPHq1fuTkZeGT8Y2ZEqg1";
const endpoint = "https://rpc.example.test/private";
const transfer = { sender: wallet, recipient, amountAtomic: "100" };

function client(fetch: typeof globalThis.fetch) {
  const handle = createWebApiHandler({ env: { MAKO_GUARD: "1", SOLANA_RPC_URL: endpoint }, fetch });
  return async (name?: string, args?: unknown) => {
    const response = await handle({ method: "POST", url: "/mcp", body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: name ? "tools/call" : "tools/list", params: { name, arguments: args },
    }) });
    assert.equal(response.status, 200);
    assert.ok(!response.body.includes(endpoint));
    return JSON.parse(response.body).result;
  };
}

test("S3 D-GATE: configured HTTP RPC checks work without market keys and never replay", async () => {
  const methods: string[] = [];
  const call = client(async (url, init) => {
    assert.equal(String(url), endpoint);
    const { method, id } = JSON.parse(String(init?.body));
    methods.push(method);
    const account = { owner: "11111111111111111111111111111111", executable: false, space: 0, lamports: 1500000 };
    const result = method === "getMinimumBalanceForRentExemption" ? 890880 :
      { context: { slot: 9 }, value: method === "getAccountInfo" ? account : [] };
    return Response.json({ jsonrpc: "2.0", id, result });
  });
  const tools = (await call()).tools.map((t: {name: string}) => t.name);
  for (const name of ["agent_guard", "transfer_preflight", "transaction_preflight", "wallet_health"]) {
    assert.ok(tools.includes(name), name);
  }
  assert.equal((await call("wallet_health", { wallet })).structuredContent.verdict, "allow");
  assert.ok(methods.includes("getTokenAccountsByOwner"));
  const direct = (await call("transfer_preflight", transfer)).structuredContent;
  const guarded = (await call("agent_guard", { action: "transfer", input: transfer })).structuredContent;
  assert.equal(direct.verdict, "review");
  assert.deepEqual(guarded.evidence, direct.evidence);
  assert.equal(guarded.verdict, "review");
  assert.ok(guarded.receipt.signatureBase64);
  assert.ok(methods.every(m => m.startsWith("get")));
});
