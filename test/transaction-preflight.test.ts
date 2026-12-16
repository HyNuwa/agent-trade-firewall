import assert from "node:assert/strict";
import test from "node:test";
import { createHash, verify } from "node:crypto";
import { canonicalizeJson } from "../src/receipt.ts";
import { createWebApiHandler } from "../src/web-api.ts";
import { PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { transactionPreflight } from "../src/transaction-preflight.ts";

const payer = new PublicKey(Buffer.alloc(32, 5));
const recipient = new PublicKey(Buffer.alloc(32, 7));
const transfer = SystemProgram.transfer({ fromPubkey: payer, toPubkey: recipient, lamports: 20_000 });

function candidate(instruction = transfer, legacy = false) {
  const builder = new TransactionMessage({
    payerKey: payer, recentBlockhash: new PublicKey(Buffer.alloc(32, 9)).toBase58(), instructions: [instruction],
  });
  const message = legacy ? builder.compileToLegacyMessage() : builder.compileToV0Message();
  return Buffer.from(new VersionedTransaction(message).serialize()).toString("base64");
}

const success = {
  err: null, fee: 5000, preBalances: [40000, 50000, 1], postBalances: [15000, 70000, 1],
  preTokenBalances: [], postTokenBalances: [],
};

test("S3 R-SIMULATION: HTTP guard binds the exact transaction and fails closed on mismatched RPC replies", async () => {
  const input = { transactionBase64: candidate() };
  const seen: string[] = [];
  const api = createWebApiHandler({
    env: { MAKO_GUARD: "1", SOLANA_RPC_URL: "https://rpc.example.test" },
    fetch: async (_, init) => {
      const { method, params, id } = JSON.parse(String(init?.body));
      seen.push(method, params[0]);
      return Response.json({ jsonrpc: "2.0", id: seen.length === 2 ? id : 999,
        result: { context: { slot: 34 }, value: { err: "BlockhashNotFound" } } });
    },
  });
  for (const name of ["agent_guard", "transaction_preflight"]) {
    const args = name === "agent_guard" ? { action: "transaction", input } : input;
    const response = await api({ method: "POST", url: "/mcp", body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args },
    }) });
    const { receipt, ...payload } = JSON.parse(response.body).result.structuredContent;
    assert.equal(payload.verdict, name === "agent_guard" ? "deny" : "review");
    assert.equal(payload.inputHash, createHash("sha256").update(canonicalizeJson(input)).digest("hex"));
    const hash = createHash("sha256").update(canonicalizeJson(payload)).digest("hex");
    assert.equal(hash, receipt.receiptHash);
    assert.ok(verify(null, Buffer.from(hash), receipt.publicKeyPem, Buffer.from(receipt.signatureBase64, "base64")));
  }
  assert.deepEqual(seen, ["simulateTransaction", input.transactionBase64, "simulateTransaction", input.transactionBase64]);
});

test("S2 R-SIMULATION: simulate unchanged unsigned wire and expose signer effects without permission", async () => {
  for (const transactionBase64 of [candidate(), candidate(transfer, true)]) {
    const requests: unknown[] = [];
    const result = await transactionPreflight({ transactionBase64 }, async (method, params) => {
      requests.push([method, params]);
      return { context: { slot: 34 }, value: success };
    });
    assert.deepEqual(requests, [["simulateTransaction", [transactionBase64, {
      encoding: "base64", commitment: "confirmed", replaceRecentBlockhash: false, sigVerify: false,
    }]]]);
    assert.equal(result.verdict, "review");
    assert.equal(result.evidence.slot, 34);
    assert.equal(result.evidence.feeLamports, "5000");
    assert.deepEqual(result.evidence.signerEffects, [{
      signer: payer.toBase58(), deltaLamports: "-25000", tokenDeltas: [],
    }]);
    assert.match(result.reasons.join(" "), /intent/);
  }
});

test("S2 D-GATE: reject noncanonical, signed, malformed or oversized input before any RPC", async () => {
  const wire = Buffer.from(candidate(), "base64");
  const signed = Buffer.from(wire);
  signed[1] = 1;
  const invalid = [
    candidate() + "\n", signed.toString("base64"), wire.subarray(0, -1).toString("base64"),
    Buffer.concat([wire, Buffer.of(0)]).toString("base64"), Buffer.alloc(1233).toString("base64"), "",
  ];
  let calls = 0;
  const rpc = async () => ++calls;
  for (const transactionBase64 of invalid) {
    assert.equal((await transactionPreflight({ transactionBase64 }, rpc)).verdict, "deny");
  }
  assert.equal((await transactionPreflight({ transactionBase64: candidate(), extra: true }, rpc)).verdict, "deny");
  assert.equal(calls, 0);
});

test("S2 R-SIMULATION: failures deny; missing context, data or RPC require review without fabricated deltas", async () => {
  const args = { transactionBase64: candidate() };
  const inspect = (value: unknown) => transactionPreflight(args, async () => ({ context: { slot: 19 }, value }));
  for (const err of ["BlockhashNotFound", { InstructionError: [0, { Custom: 3 }] }]) {
    const result = await inspect({ ...success, err });
    assert.equal(result.verdict, "deny");
    assert.equal(result.evidence.simulation, "failed");
    assert.ok(!("signerEffects" in result.evidence));
  }
  for (const result of [
    await inspect({ err: { InstructionError: null } }), await inspect({}),
    await inspect({ ...success, preBalances: [] }),
    await inspect({ ...success, preTokenBalances: undefined }), await inspect({ ...success, fee: -1 }),
    await transactionPreflight(args, async () => ({ value: success })),
    await transactionPreflight(args, async () => { throw Error("do-not-echo"); }),
  ]) {
    assert.equal(result.verdict, "review");
    assert.ok(!("signerEffects" in result.evidence));
    assert.doesNotMatch(JSON.stringify(result), /do-not-echo/);
    assert.match(result.reasons.join(" "), /unavailable|incomplete/i);
  }
});

test("S2 R-PROGRAMS R-SIMULATION: flag approvals and authority changes; retain atomic precision", async () => {
  const programId = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
  const mint = new PublicKey(Buffer.alloc(32, 21)).toBase58();
  const token = (amount: string) => ({
    accountIndex: 1, owner: payer.toBase58(), mint, uiTokenAmount: { amount, decimals: 6 },
  });
  for (const [name, data] of [
    ["Approve", Buffer.of(4, 1, 0, 0, 0, 0, 0, 0, 0)],
    ["SetAuthority", Buffer.of(6, 3, 0)],
    ["Burn", Buffer.of(8, 2, 0, 0, 0, 0, 0, 0, 0)],
  ] as const) {
    const keys = [
      { pubkey: recipient, isSigner: false, isWritable: true },
      { pubkey: payer, isSigner: true, isWritable: false },
    ];
    if (name === "Approve") keys.push(keys[1]);
    if (name === "Burn") keys.splice(1, 0, { pubkey: new PublicKey(mint), isSigner: false, isWritable: true });
    const transactionBase64 = candidate(new TransactionInstruction({ keys, programId, data }));
    const value = {
      ...success,
      preBalances: name === "Burn" ? [40000, 50000, 20000, 1] : success.preBalances,
      postBalances: name === "Burn" ? [35000, 50000, 20000, 1] : [35000, 50000, 1],
      preTokenBalances: [token("9007199254740993")],
      postTokenBalances: [token(name === "Burn" ? "9007199254740991" : "9007199254740993")],
    };
    const result = await transactionPreflight({ transactionBase64 }, async () => ({ context: { slot: 1 }, value }));
    assert.equal(result.verdict, "review");
    assert.deepEqual(result.evidence.programs, [programId.toBase58()]);
    assert.match(result.reasons.join(" "), new RegExp(name));
    assert.deepEqual(result.evidence.signerEffects, [{
      signer: payer.toBase58(), deltaLamports: "-5000",
      tokenDeltas: [{ mint, deltaAtomic: name === "Burn" ? "-2" : "0" }],
    }]);
  }
});
