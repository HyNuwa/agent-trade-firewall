import { setTimeout as delay } from "node:timers/promises";
import * as squads from "@sqds/multisig";
import { clusterApiUrl, Connection, Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { type Decision } from "./evaluate.ts";

const devnetGenesisHash = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const memoProgram = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const squadsUrl = "https://backup.app.squads.so/#/transactions";
const { Permission, Permissions } = squads.types;

export type ReviewProposal = {
  status: "created";
  cluster: "devnet";
  multisig: string;
  transactionIndex: string;
  proposal: string;
  signature: string;
  squadsUrl: string;
  explorerUrl: string;
};

export type ReviewWriter = (decision: Decision) => Promise<ReviewProposal>;

type Options = { env?: NodeJS.ProcessEnv; fetch?: typeof globalThis.fetch };

function proposerKeypair(env: NodeJS.ProcessEnv): Keypair {
  try {
    const bytes: unknown = JSON.parse(env.SQUADS_DEVNET_PROPOSER_KEYPAIR ?? "");
    if (!Array.isArray(bytes) || bytes.length !== 64 ||
      !bytes.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) throw new Error();
    return Keypair.fromSecretKey(Uint8Array.from(bytes));
  } catch {
    throw new Error("SQUADS_DEVNET_PROPOSER_KEYPAIR must be a dedicated devnet Solana keypair in JSON array format.");
  }
}

function publicKey(value: string | undefined, variable: string) {
  try {
    return new PublicKey(value ?? "");
  } catch {
    throw new Error(`${variable} must be a Solana public key.`);
  }
}

async function connectDevnet(fetch: typeof globalThis.fetch) {
  const connection = new Connection(clusterApiUrl("devnet"), {
    commitment: "confirmed",
    disableRetryOnRateLimit: true,
    fetch: (input, init) => fetch(input, { ...init, redirect: "error", signal: AbortSignal.timeout(5_000) }),
  });
  if (await connection.getGenesisHash() !== devnetGenesisHash) throw new Error("Expected Solana devnet.");
  return connection;
}

async function send(
  connection: Connection, instructions: TransactionInstruction[], blockhash: string, signers: Keypair[],
) {
  const message = new TransactionMessage({
    payerKey: signers[0].publicKey, recentBlockhash: blockhash, instructions,
  }).compileToV0Message();
  const tx = new VersionedTransaction(message);
  tx.sign(signers);
  const signature = await connection.sendRawTransaction(tx.serialize(), { preflightCommitment: "confirmed", maxRetries: 0 });
  const deadline = Date.now() + 15_000;
  do {
    const { value: [status] } = await connection.getSignatureStatuses([signature]);
    if (status?.err) throw new Error("Solana rejected the transaction.");
    if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") return signature;
    await delay(500);
  } while (Date.now() < deadline);
  throw new Error("Devnet did not confirm the transaction in time.");
}

export function createDevnetReviewWriter({ env = process.env, fetch = globalThis.fetch }: Options = {}): ReviewWriter | undefined {
  if (env.SQUADS_DEVNET_REVIEW !== "1") return undefined;
  return async (decision) => {
    if (decision.mode !== "live" || decision.verdict !== "escalate") throw new Error("Expected a live Escalation.");
    const proposer = proposerKeypair(env);
    const multisigPda = publicKey(env.SQUADS_DEVNET_MULTISIG, "SQUADS_DEVNET_MULTISIG");
    const connection = await connectDevnet(fetch);
    const account = await connection.getAccountInfo(multisigPda);
    if (!account?.owner.equals(squads.PROGRAM_ID)) throw new Error("Expected a devnet Squads multisig account.");
    const [multisig] = squads.accounts.Multisig.fromAccountInfo(account);
    const member = multisig.members.find(({ key }) => key.equals(proposer.publicKey));
    if (member?.permissions.mask !== Permission.Initiate) throw new Error("Expected an initiate-only proposer.");
    const transactionIndex = BigInt(multisig.transactionIndex.toString()) + 1n;
    const [vault] = squads.getVaultPda({ multisigPda, index: 0 });
    const { blockhash } = await connection.getLatestBlockhash();
    const memo = new TransactionInstruction({
      programId: memoProgram,
      keys: [],
      data: Buffer.from(JSON.stringify({
        decisionRef: decision.decisionRef,
        verdict: decision.verdict,
        candidateRef: decision.candidateRef,
        unknownRules: decision.ruleResults.filter(({ status }) => status === "unknown").map(({ ruleId }) => ruleId),
      })),
    });
    const signature = await send(connection, [
      squads.instructions.vaultTransactionCreate({
        multisigPda, transactionIndex, creator: proposer.publicKey, vaultIndex: 0, ephemeralSigners: 0,
        transactionMessage: new TransactionMessage({ payerKey: vault, recentBlockhash: blockhash, instructions: [memo] }),
      }),
      squads.instructions.proposalCreate({ multisigPda, transactionIndex, creator: proposer.publicKey, isDraft: true }),
    ], blockhash, [proposer]);
    const [proposal] = squads.getProposalPda({ multisigPda, transactionIndex });
    return {
      status: "created", cluster: "devnet", multisig: multisigPda.toBase58(),
      transactionIndex: transactionIndex.toString(), proposal: proposal.toBase58(), signature, squadsUrl,
      explorerUrl: `https://explorer.solana.com/address/${proposal}?cluster=devnet`,
    };
  };
}

export async function setupDevnetMultisig({ env = process.env, fetch = globalThis.fetch }: Options = {}) {
  if (env.SQUADS_DEVNET_REVIEW !== "1") throw new Error("Set SQUADS_DEVNET_REVIEW=1 to create a devnet multisig.");
  const proposer = proposerKeypair(env);
  const reviewer = publicKey(env.SQUADS_DEVNET_REVIEWER_PUBLIC_KEY, "SQUADS_DEVNET_REVIEWER_PUBLIC_KEY");
  if (reviewer.equals(proposer.publicKey) || !PublicKey.isOnCurve(reviewer.toBytes())) {
    throw new Error("Use a separate devnet reviewer wallet.");
  }
  const connection = await connectDevnet(fetch);
  const [config] = squads.getProgramConfigPda({});
  const { treasury } = await squads.accounts.ProgramConfig.fromAccountAddress(connection, config);
  const createKey = Keypair.generate();
  const [multisigPda] = squads.getMultisigPda({ createKey: createKey.publicKey });
  const instruction = squads.instructions.multisigCreateV2({
    multisigPda, treasury, createKey: createKey.publicKey, creator: proposer.publicKey,
    configAuthority: null, threshold: 1, timeLock: 0, rentCollector: null,
    members: [
      { key: proposer.publicKey, permissions: Permissions.fromPermissions([Permission.Initiate]) },
      { key: reviewer, permissions: Permissions.all() },
    ],
  });
  const { blockhash } = await connection.getLatestBlockhash();
  const signature = await send(connection, [instruction], blockhash, [proposer, createKey]);
  return { cluster: "devnet", multisig: multisigPda.toBase58(), signature, squadsUrl };
}
