import { createHash } from "node:crypto";
import { VersionedTransaction } from "@solana/web3.js";
import { isSolanaProgramId as isAddress } from "./policy.ts";
import { object } from "./provider-json.ts";
import { simulationOperation } from "./solana-rpc.ts";

export const transactionSchema = {
  type: "object",
  additionalProperties: false,
  required: ["transactionBase64"],
  properties: {
    transactionBase64: {
      type: "string", minLength: 1, maxLength: 1644,
      description: "Canonical base64 unsigned Solana legacy or v0 transaction, including zero signature slots.",
    },
  },
};

type Inspection = {
  verdict: "review" | "deny" | "allow";
  reasons: string[];
  evidence: Record<string, unknown>;
};

function integer(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

function decode(encoded: string) {
  if (encoded.length > 1644) return;
  const wire = Buffer.from(encoded, "base64");
  if (wire.length > 1232 || wire.toString("base64") !== encoded || !wire[0] || wire[0] > 12) return;
  try {
    const tx = VersionedTransaction.deserialize(wire);
    if (tx.version !== 0 && tx.version !== "legacy") return;
    if (!wire.equals(tx.serialize()) || tx.signatures.some(bytes => bytes.some(byte => byte !== 0))) return;
    const { staticAccountKeys: keys, header, addressTableLookups, compiledInstructions } = tx.message;
    const count = keys.length + addressTableLookups.reduce(
      (n, table) => n + table.writableIndexes.length + table.readonlyIndexes.length, 0,
    );
    if (header.numReadonlySignedAccounts >= header.numRequiredSignatures ||
        header.numReadonlyUnsignedAccounts + header.numRequiredSignatures > keys.length ||
        new Set(keys.map(key => key.toBase58())).size !== keys.length || count > 256) return;
    for (const instruction of compiledInstructions) {
      if (!instruction.programIdIndex || instruction.programIdIndex >= keys.length ||
          instruction.accountKeyIndexes.some(index => index >= count)) return;
    }
    return { wire, message: tx.message, count };
  } catch {
    return;
  }
}

const tokenPrograms = new Set([
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
]);
const sensitive: Record<number, string> = {
  4: "Approve", 5: "Revoke", 6: "SetAuthority", 8: "Burn", 9: "CloseAccount",
  10: "FreezeAccount", 11: "ThawAccount", 13: "ApproveChecked", 15: "BurnChecked",
};

function readTokens(rows: unknown, count: number) {
  if (!Array.isArray(rows)) return;
  const tokens = new Map<number, { owner: string; mint: string; amount: bigint }>();
  for (const entry of rows) {
    const row = object(entry);
    const i = row?.accountIndex;
    const amount = object(row?.uiTokenAmount)?.amount;
    if (!integer(i) || !i || i >= count || tokens.has(i) ||
        !isAddress(row?.owner) || !isAddress(row?.mint) ||
        typeof amount !== "string" || !/^\d{1,20}$/.test(amount) || BigInt(amount) > 0xffffffffffffffffn) return;
    tokens.set(i, { owner: row.owner, mint: row.mint, amount: BigInt(amount) });
  }
  return tokens;
}

function effects(value: Record<string, unknown>, count: number, signers: string[]) {
  const { preBalances: before, postBalances: after } = value;
  if (!integer(value.fee) || !Array.isArray(before) || !Array.isArray(after) ||
      before.length !== count || after.length !== count || !before.every(integer) || !after.every(integer)) return;
  const pre = readTokens(value.preTokenBalances, count);
  const post = readTokens(value.postTokenBalances, count);
  if (!pre || !post) return;
  for (const i of pre.keys()) if (!post.has(i) && after[i] !== 0) return;
  for (const i of post.keys()) if (!pre.has(i) && before[i] !== 0) return;
  return signers.map((signer, i) => {
    const amounts = new Map<string, bigint>();
    for (const [tokens, direction] of [[pre, -1n], [post, 1n]] as const) {
      for (const { owner, mint, amount } of tokens.values()) {
        if (owner === signer) amounts.set(mint, (amounts.get(mint) ?? 0n) + direction * amount);
      }
    }
    return {
      signer,
      deltaLamports: String(after[i] - before[i]),
      tokenDeltas: [...amounts].map(([mint, delta]) => ({ mint, deltaAtomic: delta.toString() })),
    };
  });
}

function failureCode(err: unknown) {
  if (typeof err === "string") return /^[A-Z][A-Za-z0-9]{1,63}$/.test(err) ? err : undefined;
  const structured = object(err);
  if (!structured || Object.keys(structured).length !== 1) return;
  const ix = structured.InstructionError;
  if (Array.isArray(ix) && ix.length === 2 && integer(ix[0]) &&
      (typeof ix[1] === "string" || integer(object(ix[1])?.Custom) ||
       typeof object(ix[1])?.BorshIoError === "string")) return "InstructionError";
  if (integer(structured.DuplicateInstruction)) return "DuplicateInstruction";
  for (const name of ["InsufficientFundsForRent", "ProgramExecutionTemporarilyRestricted"]) {
    if (integer(object(structured[name])?.account_index)) return name;
  }
}

export async function transactionPreflight(
  args: Record<string, unknown>,
  rpc: (method: string, params: unknown[]) => Promise<unknown>,
): Promise<Inspection> {
  const transactionBase64 = object(args)?.transactionBase64;
  const candidate = typeof transactionBase64 === "string" && Object.keys(args).length === 1 &&
    Object.hasOwn(args, "transactionBase64") && decode(transactionBase64);
  if (!candidate) {
    return { verdict: "deny", reasons: ["Expected a canonical unsigned Solana legacy or v0 transaction."], evidence: {} };
  }
  const { wire, message, count } = candidate;
  const signers = message.staticAccountKeys.slice(0, message.header.numRequiredSignatures).map(k => k.toBase58());
  const evidence: Record<string, unknown> = {
    transactionSha256: createHash("sha256").update(wire).digest("hex"),
    version: message.version,
    signers,
  };
  const reasons = ["No authorized intent was supplied for comparison."];
  const programs = new Set<string>();
  for (const [index, ix] of message.compiledInstructions.entries()) {
    const program = message.staticAccountKeys[ix.programIdIndex].toBase58();
    programs.add(program);
    const action = tokenPrograms.has(program) && sensitive[ix.data[0]];
    if (action) reasons.push(`Instruction ${index}: token ${action} requires explicit review.`);
  }
  evidence.programs = [...programs];
  reasons.push("Top-level program IDs only; no approved allowlist or inner-instruction coverage.");
  const unavailable = (): Inspection => {
    evidence.simulation = "unknown";
    reasons.push("Simulation evidence unavailable.");
    return { verdict: "review", reasons, evidence };
  };
  let result;
  try {
    result = object(await rpc(simulationOperation, [transactionBase64, {
      encoding: "base64", commitment: "confirmed", replaceRecentBlockhash: false, sigVerify: false,
    }]));
  } catch {
    return unavailable();
  }
  const value = object(result?.value);
  const slot = object(result?.context)?.slot;
  if (!integer(slot) || !value) return unavailable();
  evidence.slot = slot;
  if (value.err !== null) {
    const code = failureCode(value.err);
    if (!code) return unavailable();
    evidence.simulation = "failed";
    evidence.failureType = code;
    return { verdict: "deny", reasons: ["The exact unsigned transaction failed simulation."], evidence };
  }
  evidence.simulation = "succeeded";
  if (integer(value.fee)) evidence.feeLamports = value.fee.toString();
  const signerEffects = effects(value, count, signers);
  if (signerEffects) evidence.signerEffects = signerEffects;
  else reasons.push("Simulation balance or fee evidence is incomplete.");
  return { verdict: "review", reasons, evidence };
}
