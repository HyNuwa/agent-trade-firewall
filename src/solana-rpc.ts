import { AddressLookupTableAccount, ComputeBudgetProgram, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { type SimulationResult } from "./evaluate.ts";
import { type JupiterTransaction } from "./jupiter.ts";
import { isSolanaProgramId as isSolanaAddress } from "./policy.ts";
import { getProviderJson, object, positiveInteger, unavailable, type Retrieved } from "./provider-json.ts";

const mainnetEndpoint = "https://api.mainnet-beta.solana.com";
export const simulationOperation = "simulateTransaction";

export type SolanaRpcClient = {
  simulate(transaction: JupiterTransaction): Promise<Retrieved<SimulationResult>>;
};

function assemble(candidate: JupiterTransaction) {
  const blockhash = object(candidate.blockhashMetadata)?.blockhash;
  if (!Array.isArray(blockhash) || blockhash.length !== 32 ||
    !blockhash.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
    return unavailable("Jupiter Build blockhash is missing or malformed.");
  }
  if (candidate.version !== 0) return unavailable("Jupiter Build does not identify a supported v0 transaction.");
  const tables = candidate.lookupTables === null ? {} : object(candidate.lookupTables);
  if (!tables) return unavailable("Jupiter Build lookup tables are missing or malformed.");
  const lookupTables = [];
  for (const [key, addresses] of Object.entries(tables)) {
    if (!isSolanaAddress(key) || !Array.isArray(addresses) || addresses.length > 256 ||
      !addresses.every(isSolanaAddress)) return unavailable("Jupiter Build lookup tables are malformed.");
    lookupTables.push(new AddressLookupTableAccount({
      key: new PublicKey(key),
      state: { deactivationSlot: 0xffffffffffffffffn, lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0,
        addresses: addresses.map((address) => new PublicKey(address)) },
    }));
  }
  try {
    const message = new TransactionMessage({
      payerKey: new PublicKey(candidate.taker),
      recentBlockhash: new PublicKey(Uint8Array.from(blockhash)).toBase58(),
      instructions: candidate.instructions.map(({ programId, accounts, data }) => new TransactionInstruction({
        programId: new PublicKey(programId),
        keys: accounts.map(({ pubkey, isSigner, isWritable }) => ({ pubkey: new PublicKey(pubkey), isSigner, isWritable })),
        data: Buffer.from(data, "base64"),
      })),
    }).compileToV0Message(lookupTables);
    const loaded = message.resolveAddressTableLookups(lookupTables);
    const wire = new VersionedTransaction(message).serialize();
    if (wire.length > 1232) return unavailable("The unsigned Swap Candidate exceeds the Solana transaction size limit.");
    return {
      status: "observed" as const,
      value: {
        encoded: Buffer.from(wire).toString("base64"),
        writable: loaded.writable.map((key) => key.toBase58()),
        readonly: loaded.readonly.map((key) => key.toBase58()),
        accountCount: message.staticAccountKeys.length + loaded.writable.length + loaded.readonly.length,
      },
    };
  } catch {
    return unavailable("Could not assemble the unsigned Jupiter Swap Candidate.");
  }
}

type BuiltTransaction = Extract<ReturnType<typeof assemble>, { status: "observed" }>["value"];
function nonnegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function unsignedAmount(value: unknown): value is string {
  return typeof value === "string" && /^\d{1,20}$/.test(value) && BigInt(value) <= 0xffffffffffffffffn;
}

function tokenBalances(value: unknown, count: number) {
  if (!Array.isArray(value)) return;
  const balances = new Map<number, { owner: string; mint: string; amount: bigint }>();
  for (const entry of value as unknown[]) {
    const row = object(entry);
    const amount = object(row?.uiTokenAmount)?.amount;
    if (!nonnegativeInteger(row?.accountIndex) || row.accountIndex === 0 || row.accountIndex >= count ||
      balances.has(row.accountIndex) || !isSolanaAddress(row.owner) || !isSolanaAddress(row.mint) ||
      !unsignedAmount(amount)) return;
    balances.set(row.accountIndex, { owner: row.owner, mint: row.mint, amount: BigInt(amount) });
  }
  return balances;
}

function matchesAddresses(actual: unknown, expected: string[]) {
  return Array.isArray(actual) && actual.length === expected.length &&
    expected.every((address, index) => actual[index] === address);
}

function walletEffects(value: Record<string, unknown>, accountCount: number, taker: string) {
  const { fee, preBalances: before, postBalances: after } = value;
  if (!nonnegativeInteger(fee) || !Array.isArray(before) || !Array.isArray(after) ||
    before.length !== accountCount || after.length !== accountCount ||
    !before.every(nonnegativeInteger) || !after.every(nonnegativeInteger)) return;
  const pre = tokenBalances(value.preTokenBalances, accountCount);
  const post = tokenBalances(value.postTokenBalances, accountCount);
  if (!pre || !post) return;
  let nativeDelta = BigInt(after[0]) - BigInt(before[0]);
  const deltas = new Map<string, bigint>();
  for (const index of new Set([...pre.keys(), ...post.keys()])) {
    const from = pre.get(index);
    const to = post.get(index);
    const ownedBefore = from?.owner === taker;
    const ownedAfter = to?.owner === taker;
    if ((ownedBefore && !to && after[index] !== 0) || (ownedAfter && !from && before[index] !== 0)) return;
    if (ownedBefore) {
      nativeDelta -= BigInt(before[index]);
      deltas.set(from.mint, (deltas.get(from.mint) ?? 0n) - from.amount);
    }
    if (ownedAfter) {
      nativeDelta += BigInt(after[index]);
      deltas.set(to.mint, (deltas.get(to.mint) ?? 0n) + to.amount);
    }
  }
  return {
    feeLamports: fee.toString(),
    nativeDeltaLamports: nativeDelta.toString(),
    tokenDeltas: [...deltas].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([mint, delta]) => ({ mint, deltaAtomic: delta.toString() })),
  };
}

const transactionErrors = new Set([
  "AccountInUse", "AccountLoadedTwice", "AccountNotFound", "ProgramAccountNotFound", "InsufficientFundsForFee",
  "InvalidAccountForFee", "AlreadyProcessed", "BlockhashNotFound", "CallChainTooDeep", "MissingSignatureForFee",
  "InvalidAccountIndex", "SignatureFailure", "InvalidProgramForExecution", "SanitizeFailure", "ClusterMaintenance",
  "AccountBorrowOutstanding", "WouldExceedMaxBlockCostLimit", "UnsupportedVersion", "InvalidWritableAccount",
  "WouldExceedMaxAccountCostLimit", "WouldExceedAccountDataBlockLimit", "TooManyAccountLocks",
  "AddressLookupTableNotFound", "InvalidAddressLookupTableOwner", "InvalidAddressLookupTableData",
  "InvalidAddressLookupTableIndex", "InvalidRentPayingAccount", "WouldExceedMaxVoteCostLimit",
  "WouldExceedAccountDataTotalLimit", "MaxLoadedAccountsDataSizeExceeded", "InvalidLoadedAccountsDataSizeLimit",
  "ResanitizationNeeded", "UnbalancedTransaction", "ProgramCacheHitMaxLimit", "CommitCancelled",
]);

function failedTransaction(err: unknown) {
  if (typeof err === "string") return transactionErrors.has(err);
  const structured = object(err);
  if (!structured || Object.keys(structured).length !== 1) return false;
  const instruction = structured.InstructionError;
  if (Array.isArray(instruction) && instruction.length === 2 && nonnegativeInteger(instruction[0])) {
    const error = instruction[1];
    return (typeof error === "string" && /^[A-Z][A-Za-z0-9]+$/.test(error) && !/^unknown$/i.test(error)) ||
      nonnegativeInteger(object(error)?.Custom) || typeof object(error)?.BorshIoError === "string";
  }
  return nonnegativeInteger(structured.DuplicateInstruction) ||
    nonnegativeInteger(object(structured.InsufficientFundsForRent)?.account_index) ||
    nonnegativeInteger(object(structured.ProgramExecutionTemporarilyRestricted)?.account_index);
}

function hasComputeUnitLimit(candidate: JupiterTransaction) {
  return candidate.instructions.some(({ programId, data }) => {
    if (programId !== ComputeBudgetProgram.programId.toBase58()) return false;
    const bytes = Buffer.from(data, "base64");
    return bytes.length === 5 && bytes[0] === 2;
  });
}

function computeBudgetIssue({ err, logs }: Record<string, unknown>, candidate: JupiterTransaction) {
  const instructionError = object(err)?.InstructionError;
  if (!Array.isArray(instructionError)) return;
  if (instructionError[1] === "ComputationalBudgetExceeded" ||
    (instructionError[1] === "ProgramFailedToComplete" && Array.isArray(logs) &&
      logs.some((line) => typeof line === "string" &&
        /^Program [1-9A-HJ-NP-Za-km-z]{32,44} failed: exceeded CUs meter at BPF instruction$/.test(line)))) {
    return "Simulation exhausted the default compute budget; Jupiter Build did not supply a compute-unit limit.";
  }
  if (instructionError[1] !== "ProgramFailedToComplete") return;
  const failedProgram = candidate.instructions[instructionError[0]]?.programId;
  const prefix = `Program ${failedProgram} failed: `;
  const failure = failedProgram && Array.isArray(logs) && !logs.includes("Log truncated")
    ? logs.findLast((line): line is string => typeof line === "string" && line.startsWith(prefix))?.slice(prefix.length)
    : undefined;
  if (!failure?.trim() || /^program failed to complete[.!]?$/i.test(failure)) {
    return "Could not determine whether the VM failure was compute exhaustion; Jupiter Build did not supply a compute-unit limit.";
  }
}

function readResult(json: unknown, built: BuiltTransaction, candidate: JupiterTransaction) {
  const envelope = object(json);
  if (envelope?.jsonrpc !== "2.0" || envelope.id !== 1) return unavailable("Solana RPC returned a malformed response.");
  if (Object.hasOwn(envelope, "error")) return unavailable("Solana RPC returned an RPC error for simulation.");
  const result = object(envelope.result);
  const slot = object(result?.context)?.slot;
  const value = object(result?.value);
  if (!value || !nonnegativeInteger(slot)) return unavailable("Solana RPC returned incomplete simulation context.");
  const taker = candidate.taker;
  if (failedTransaction(value.err)) {
    const computeIssue = computeBudgetIssue(value, candidate);
    if (computeIssue && !hasComputeUnitLimit(candidate)) return unavailable(computeIssue);
    return { status: "observed" as const, value: { outcome: "failed" as const, slot, taker } };
  }
  if (value.err !== null) return unavailable("Solana RPC did not report a recognized simulation outcome.");
  const addresses = object(value.loadedAddresses);
  if (!matchesAddresses(addresses?.writable, built.writable) || !matchesAddresses(addresses?.readonly, built.readonly)) {
    return unavailable("Solana RPC lookup table addresses are missing or do not match Jupiter Build.");
  }
  const effects = walletEffects(value, built.accountCount, taker);
  if (!effects) return unavailable("Solana RPC returned incomplete or malformed balance effects.");
  const { minOutputAtomic, quotedOutputAtomic } = candidate;
  if (!positiveInteger(minOutputAtomic) || !unsignedAmount(minOutputAtomic) ||
    !positiveInteger(quotedOutputAtomic) || !unsignedAmount(quotedOutputAtomic) ||
    BigInt(minOutputAtomic) > BigInt(quotedOutputAtomic)) {
    return unavailable("Jupiter Build did not provide a valid minimum output amount.");
  }
  return {
    status: "observed" as const,
    value: { outcome: "succeeded" as const, slot, taker, minOutputAtomic, ...effects },
  };
}

export function createSolanaRpcClient({
  endpoint = mainnetEndpoint,
  fetch = globalThis.fetch,
  clock = () => new Date(),
}: {
  endpoint?: string;
  fetch?: typeof globalThis.fetch;
  clock?: () => Date;
} = {}): SolanaRpcClient {
  const url = URL.parse(endpoint);
  if (!url || url.protocol !== "https:" || url.username || url.password ||
    url.pathname !== "/" || url.search || url.hash) {
    throw new TypeError("Solana simulation requires a credential-free HTTPS RPC origin.");
  }
  return {
    async simulate(candidate) {
      const assembled = assemble(candidate);
      if (assembled.status === "unavailable") return { ...assembled, retrievedAt: clock().toISOString() };
      const { value } = assembled;
      const result = await getProviderJson(fetch, clock, "Solana RPC", url.origin, { "content-type": "application/json" }, {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0", id: 1, method: simulationOperation,
          params: [value.encoded, { encoding: "base64", sigVerify: false, commitment: "processed" }],
        }),
      });
      if (result.status === "unavailable") return result;
      return { ...readResult(result.value, value, candidate), retrievedAt: result.retrievedAt };
    },
  };
}
