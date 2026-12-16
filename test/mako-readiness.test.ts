import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPairSync, verify } from "node:crypto";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createWebServer } from "../src/web-server.ts";

test("S4 D-REPLAY: a fresh HTTP client discovers the guard and verifies a prior report after restart", async () => {
  const pem = generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const env = { MAKO_GUARD: "1", SOLANA_RPC_URL: "https://rpc.example.test",
    FIREWALL_ATTESTATION_PRIVATE_KEY_PEM: pem, FIREWALL_ATTESTATION_KEY_ID: "local-test" };
  let first: { receiptHash: string; signatureBase64: string } | undefined;
  let calls = 0;
  for (let i = 0; i < 2; i++) {
    const server = createWebServer({ api: { env, fetch: async () => { calls++; throw Error("No providers"); } } });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const client = new Client({ name: "mako-install-check", version: "1" });
    try {
      const address = server.address();
      assert.ok(address && typeof address === "object");
      const origin = "http://127.0.0.1:" + address.port;
      for (const path of ["/SKILL.md", "/llms.txt"]) {
        const guide = await (await fetch(origin + path)).text();
        assert.ok(guide.includes(origin + "/mcp"));
        assert.ok(guide.includes("agent_guard"));
        assert.ok(!guide.includes("PRIVATE KEY"));
      }
      const health = await (await fetch(origin + "/api/health")).json();
      assert.equal(health.liveAvailable, false);
      const key = await (await fetch(origin + "/.well-known/firewall-attestation.json")).json();
      assert.equal(key.keyId, "local-test");
      if (first) {
        assert.ok(verify(null, Buffer.from(first.receiptHash), key.publicKeyPem, Buffer.from(first.signatureBase64, "base64")));
      }
      await client.connect(new StreamableHTTPClientTransport(new URL(origin + "/mcp")));
      const { tools } = await client.listTools();
      assert.ok(tools.some(t => t.name === "agent_guard"));
      const result = await client.callTool({ name: "agent_guard", arguments: {
        action: "transaction", input: { transactionBase64: "AA==" },
      } });
      const report = result.structuredContent as { verdict: string; receipt: NonNullable<typeof first> };
      assert.equal(report.verdict, "deny");
      first = report.receipt;
      assert.ok(first);
    } finally {
      await client.close();
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  }
  assert.equal(calls, 0);
});
