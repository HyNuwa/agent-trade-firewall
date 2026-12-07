import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import * as squads from "@sqds/multisig";
import { Keypair, PublicKey, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { createCoinGeckoClient } from "../src/coingecko.ts";
import { type TradeIntent } from "../src/evaluate.ts";
import { createFirewallMcpServer, evaluateOutputSchema } from "../src/mcp.ts";
import { createOfflinePolicyLifecycle } from "../src/policy.ts";
import { loadReplayBundle } from "../src/replay.ts";
import { createDevnetReviewWriter } from "../src/squads-review.ts";

const bundle = loadReplayBundle();
const outputMint = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const inputMint = "So11111111111111111111111111111111111111112";
const intent = { ...bundle.scenarios[0].intent, inputMint, outputMint, outputAsset: { coinGeckoId: "bonk" } };
const lifecycle = createOfflinePolicyLifecycle();
const policy = lifecycle.approve(lifecycle.review({ ...bundle.policy, rules: bundle.policy.rules.slice(0, 1) }));
const clock = () => new Date("2026-12-05T12:00:00.000Z");
const proposer = Keypair.fromSeed(new Uint8Array(32).fill(1));
const createKey = Keypair.fromSeed(new Uint8Array(32).fill(2)).publicKey;
const [multisig, bump] = squads.getMultisigPda({ createKey });
const signature = "1".repeat(64);
const reviewEnv = {
  SQUADS_DEVNET_REVIEW: "1",
  SQUADS_DEVNET_PROPOSER_KEYPAIR: JSON.stringify(Array.from(proposer.secretKey)),
  SQUADS_DEVNET_MULTISIG: multisig.toBase58(),
};

function evidenceClients(mode: "live" | "recorded" = "live", canonicalMint = outputMint) {
  const fetch: typeof globalThis.fetch = async (url) => new URL(String(url)).pathname.includes("/coins/")
    ? Response.json({ platforms: { solana: canonicalMint } })
    : new Response(null, { status: 404 });
  return {
    mode, clock, coinGecko: createCoinGeckoClient({ mode, clock, fetch, env: { API_COINGECKO: "fake" } }),
  };
}

function mockRpc({ wrongCluster = false, failedWrite = false } = {}) {
  const methods: string[] = [];
  const sent: VersionedTransaction[] = [];
  const fetch: typeof globalThis.fetch = async (url, init) => {
    assert.equal(String(url), "https://api.devnet.solana.com");
    const { id, method, params } = JSON.parse(String(init?.body));
    methods.push(method);
    const value = (value: unknown) => ({ context: { slot: 1 }, value });
    const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
    switch (method) {
      case "getGenesisHash":
        return reply(wrongCluster ? "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp" : "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
      case "getAccountInfo": {
        assert.equal(params[0], multisig.toBase58());
        const [data] = squads.accounts.Multisig.fromArgs({
          createKey, bump, configAuthority: PublicKey.default, threshold: 1, timeLock: 0,
          transactionIndex: 4, staleTransactionIndex: 0, rentCollector: null,
          members: [{ key: proposer.publicKey, permissions: { mask: squads.types.Permission.Initiate } }],
        }).serialize();
        return reply(value({
          data: [data.toString("base64"), "base64"], owner: squads.PROGRAM_ID.toBase58(),
          executable: false, lamports: 1, rentEpoch: 0,
        }));
      }
      case "getLatestBlockhash":
        return reply(value({ blockhash: PublicKey.default.toBase58(), lastValidBlockHeight: 100 }));
      case "sendTransaction":
        sent.push(VersionedTransaction.deserialize(Buffer.from(params[0], "base64")));
        return reply(signature);
      case "getSignatureStatuses":
        assert.deepEqual(params[0], [signature]);
        return reply(value([{
          slot: 1, confirmations: 1, confirmationStatus: "confirmed",
          err: failedWrite ? { InstructionError: [0, { Custom: 1 }] } : null,
        }]));
      default:
        assert.fail(`Unexpected RPC method ${method}`);
    }
  };
  return { fetch, sent, methods };
}

async function withMcp<T>(options: Parameters<typeof createFirewallMcpServer>[0], run: (client: Client) => Promise<T>) {
  const server = createFirewallMcpServer(options);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "squads-review-test", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    return await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

async function evaluate(client: Client, args: TradeIntent = intent) {
  const result = await client.callTool({ name: "evaluate", arguments: args });
  assert.notEqual(result.isError, true, JSON.stringify(result.content));
  return evaluateOutputSchema.parse(result.structuredContent);
}

test("D-REVIEW / O-06: opted-in live escalation submits a memo-only Squads draft on devnet and returns the UI link", async () => {
  const rpc = mockRpc();
  const review = createDevnetReviewWriter({ env: reviewEnv, fetch: rpc.fetch });
  await withMcp({ mode: "live", policy, clients: evidenceClients(), review }, async (client) => {
    const { tools: [tool] } = await client.listTools();
    assert.equal(tool.annotations?.readOnlyHint, false);
    const result = await evaluate(client, { ...intent, outputAsset: {} });
    assert.equal(result.verdict, "escalate");
    const [proposal] = squads.getProposalPda({ multisigPda: multisig, transactionIndex: 5n });
    assert.deepEqual(result.reviewProposal, {
      status: "created", cluster: "devnet", multisig: multisig.toBase58(), transactionIndex: "5",
      proposal: proposal.toBase58(), signature, squadsUrl: "https://backup.app.squads.so/#/transactions",
      explorerUrl: `https://explorer.solana.com/address/${proposal}?cluster=devnet`,
    });
    assert.equal(rpc.sent.length, 1);
    const tx = TransactionMessage.decompile(rpc.sent[0].message);
    assert.ok(tx.payerKey.equals(proposer.publicKey));
    assert.ok(rpc.sent[0].signatures[0].some((byte) => byte !== 0));
    assert.deepEqual(tx.instructions.map(({ programId }) => programId.toBase58()), [
      squads.PROGRAM_ID.toBase58(), squads.PROGRAM_ID.toBase58(),
    ]);
    const [{ args: { transactionMessage } }] = squads.generated.vaultTransactionCreateStruct.deserialize(tx.instructions[0].data);
    const [message] = squads.types.transactionMessageBeet.deserialize(Buffer.from(transactionMessage));
    assert.equal(message.instructions.length, 1);
    const [memo] = message.instructions;
    assert.equal(message.accountKeys[memo.programIdIndex].toBase58(), "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
    assert.deepEqual(memo.accountIndexes, []);
    const summary = JSON.parse(Buffer.from(memo.data).toString("utf8"));
    assert.deepEqual(summary, {
      decisionRef: result.decisionRef, verdict: "escalate", candidateRef: result.candidateRef,
      unknownRules: ["R-IDENTITY"],
    });
    const [{ args }] = squads.generated.proposalCreateStruct.deserialize(tx.instructions[1].data);
    assert.ok(args.draft);
  });
});

test("D-REVIEW: a non-devnet RPC cannot receive a proposal write", async () => {
  const rpc = mockRpc({ wrongCluster: true });
  const review = createDevnetReviewWriter({ env: reviewEnv, fetch: rpc.fetch });
  await withMcp({ mode: "live", policy, clients: evidenceClients(), review }, async (client) => {
    const result = await evaluate(client);
    assert.equal(result.verdict, "escalate");
    assert.deepEqual(rpc.methods, ["getGenesisHash"]);
    assert.equal(result.reviewProposal?.status, "failed");
  });
});

test("D-REVIEW: a failed proposal write is reported separately from the original Decision", async () => {
  const rpc = mockRpc({ failedWrite: true });
  const clients = evidenceClients();
  const expected = await withMcp({ mode: "live", policy, clients }, evaluate);
  const review = createDevnetReviewWriter({ env: reviewEnv, fetch: rpc.fetch });
  await withMcp({ mode: "live", policy, clients, review }, async (client) => {
    const { reviewProposal, ...decision } = await evaluate(client);
    assert.equal(decision.verdict, "escalate");
    assert.deepEqual(decision, expected);
    assert.deepEqual(reviewProposal, { status: "failed", reason: "Squads devnet proposal creation failed." });
    assert.equal(rpc.sent.length, 1);
  });
});

test("D-REPLAY / D-GATE: no write for recorded or synthetic escalation, a live block, or without opt-in", async () => {
  const rpc = mockRpc();
  const review = createDevnetReviewWriter({ env: reviewEnv, fetch: rpc.fetch });
  const disabled = createDevnetReviewWriter({ env: { ...reviewEnv, SQUADS_DEVNET_REVIEW: "0" }, fetch: rpc.fetch });
  assert.equal(disabled, undefined);
  const recorded = { mode: "recorded" as const, policy, replayClients: () => evidenceClients("recorded"), review };
  await withMcp(recorded, async (client) => {
    const result = await evaluate(client);
    assert.equal(result.verdict, "escalate");
    assert.equal(result.reviewProposal, undefined);
  });
  const synthetic = { ...bundle, review };
  await withMcp(synthetic, async (client) => {
    const result = await evaluate(client, bundle.scenarios.find(({ id }) => id === "escalate-unknown-honeypot")!.intent);
    assert.equal(result.verdict, "escalate");
    assert.equal(result.reviewProposal, undefined);
  });
  await withMcp({ mode: "live", policy, clients: evidenceClients("live", inputMint), review }, async (client) => {
    const result = await evaluate(client);
    assert.equal(result.verdict, "block");
    assert.equal(result.reviewProposal, undefined);
  });
  await withMcp({ mode: "live", policy, clients: evidenceClients(), review: disabled }, async (client) => {
    const result = await evaluate(client);
    assert.equal(result.verdict, "escalate");
    assert.equal(result.reviewProposal, undefined);
  });
  assert.deepEqual(rpc.methods, []);
});
