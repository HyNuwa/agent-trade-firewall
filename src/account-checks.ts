import { PublicKey } from "@solana/web3.js";

type Fields = Record<string, unknown>;
type Rpc = (method: string, params: unknown[]) => Promise<unknown>;
type Report = { verdict: "review" | "deny" | "allow"; reasons: string[]; evidence: Fields };

const system = "11111111111111111111111111111111";
const classic = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const programs = [classic, "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"];
const config = { encoding: "jsonParsed", commitment: "finalized" };
const address = { type: "string", pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$" };
export const walletSchema = {
  type: "object", properties: { wallet: address }, required: ["wallet"], additionalProperties: false,
};

function key(input: unknown): string {
  if (typeof input === "string" && new RegExp(address.pattern).test(input)) {
    try {
      if (new PublicKey(input).toBase58() === input) return input;
    } catch { /* Invalid base58 key size. */ }
  }
  throw new Error("Expected a Solana public key.");
}

function fields(value: unknown): Fields {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Missing RPC fields.");
  return value as Fields;
}

function lamports(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error("Invalid lamports.");
  return value;
}

function units(value: unknown): string {
  if (typeof value !== "string" || !/^(0|[1-9][0-9]{0,19})$/.test(value) || BigInt(value) > 2n ** 64n - 1n) {
    throw new Error("Expected an unsigned 64-bit decimal amount.");
  }
  return value;
}

function parsed(account: Fields, type: string): Fields {
  const data = fields(fields(account.data).parsed);
  if (account.executable !== false || data.type !== type) throw new Error("Unexpected account data.");
  return fields(data.info);
}

async function observe(rpc: Rpc, method: string, params: unknown[], slots: number[]) {
  const response = fields(await rpc(method, [...params, config]));
  const slot = fields(response.context).slot;
  if (typeof slot !== "number" || !Number.isSafeInteger(slot) || slot < 0) throw new Error("Missing slot.");
  slots.push(slot);
  return response.value;
}

async function balances(rpc: Rpc, owner: string, programId: string, slots: number[], mint?: string) {
  const rows = await observe(rpc, "getTokenAccountsByOwner", [owner, mint ? { mint } : { programId }], slots);
  if (!Array.isArray(rows) || rows.length > 500) throw new Error("Incomplete token account coverage.");
  const seen = new Set<string>();
  return rows.map((row) => {
    const pubkey = key(fields(row).pubkey);
    const account = fields(fields(row).account);
    const info = parsed(account, "account");
    if (seen.has(pubkey) || account.owner !== programId || info.owner !== owner ||
        (mint && info.mint !== mint) || (info.state !== "initialized" && info.state !== "frozen")) {
      throw new Error("Inconsistent token account.");
    }
    seen.add(pubkey);
    return {
      pubkey, programId, mint: key(info.mint), amount: units(fields(info.tokenAmount).amount),
      frozen: info.state === "frozen", lamports: lamports(account.lamports),
      delegate: info.delegate == null ? null : key(info.delegate),
      delegatedAmount: info.delegate == null ? null : units(fields(info.delegatedAmount).amount),
      closeAuthority: info.closeAuthority == null ? null : key(info.closeAuthority),
    };
  });
}

function isWallet(account: Fields) {
  return account.owner === system && account.executable === false && account.space === 0;
}

export async function walletHealth(args: Fields, rpc: Rpc): Promise<Report> {
  if (Object.keys(args).some(k => k !== "wallet")) throw new Error("Unexpected wallet input.");
  const wallet = key(args.wallet);
  const slots: number[] = [];
  const reasons: string[] = [];
  const accounts: Awaited<ReturnType<typeof balances>> = [];
  const evidence: Fields = { wallet, slots, accounts };
  try {
    const account = fields(await observe(rpc, "getAccountInfo", [wallet], slots));
    const sol = lamports(account.lamports);
    evidence.lamports = sol;
    if (!isWallet(account) || !PublicKey.isOnCurve(wallet) || wallet === system) reasons.push("Not a standard wallet.");
    const minimum = lamports(await rpc("getMinimumBalanceForRentExemption", [0, { commitment: "finalized" }]));
    if (!minimum) throw new Error("Missing rent minimum.");
    evidence.minimumRentLamports = minimum;
    if (sol <= minimum) reasons.push("No SOL above rent for fees.");
  } catch {
    reasons.push("Wallet account or rent evidence unavailable.");
  }
  for (const programId of programs) {
    try {
      const rows = await balances(rpc, wallet, programId, slots);
      accounts.push(...rows);
      if (rows.some(r => r.delegate)) reasons.push("Open token delegate.");
      if (rows.some(r => r.frozen)) reasons.push("Frozen token account.");
      if (rows.some(r => r.closeAuthority && r.closeAuthority !== wallet)) reasons.push("External close authority.");
      if (programId !== classic && rows.length) reasons.push("Token-2022 extensions require review.");
    } catch {
      reasons.push("Token account coverage unavailable for " + programId + ".");
    }
  }
  evidence.emptyAccountRentLamports = accounts.reduce((total, r) =>
    r.amount === "0" && (!r.closeAuthority || r.closeAuthority === wallet) && !r.frozen && r.programId === classic
      ? total + BigInt(r.lamports) : total, 0n).toString();
  return { verdict: reasons.length ? "review" : "allow", reasons, evidence };
}

export const transferSchema = {
  type: "object",
  properties: {
    sender: address, recipient: address, mint: address,
    amountAtomic: { type: "string", pattern: "^[1-9][0-9]{0,19}$" },
  },
  required: ["sender", "recipient", "amountAtomic"], additionalProperties: false,
};

export async function transferPreflight(args: Fields, rpc: Rpc): Promise<Report> {
  if (Object.keys(args).some(k => !Object.hasOwn(transferSchema.properties, k))) {
    throw new Error("Unexpected transfer input.");
  }
  const sender = key(args.sender);
  const recipient = key(args.recipient);
  const mint = Object.hasOwn(args, "mint") ? key(args.mint) : undefined;
  const amount = BigInt(units(args.amountAtomic));
  if (!amount) throw new Error("Transfer amount must be positive.");

  const slots: number[] = [];
  const evidence: Fields = { sender, recipient, mint: mint ?? null, amountAtomic: amount.toString(), slots };
  const blockers: string[] = [];
  const reasons: string[] = [];
  if (sender === recipient) reasons.push("Self-transfer requires review.");
  if (recipient === system || !PublicKey.isOnCurve(recipient)) blockers.push("Recipient is not a standard wallet.");
  if (sender === system || !PublicKey.isOnCurve(sender)) blockers.push("Sender is not a standard wallet.");
  try {
    const from = await observe(rpc, "getAccountInfo", [sender], slots);
    if (from === null || !isWallet(fields(from))) blockers.push("Sender must be a funded system wallet.");
    const funds = from === null ? 0 : lamports(fields(from).lamports);
    evidence.senderLamports = funds;
    if (!mint && BigInt(funds) < amount) blockers.push("Insufficient SOL for transfer.");

    const dest = await observe(rpc, "getAccountInfo", [recipient], slots);
    evidence.recipientExists = dest !== null;
    if (dest !== null && !isWallet(fields(dest))) blockers.push("Recipient is not a plain system wallet.");
    const minimum = lamports(await rpc("getMinimumBalanceForRentExemption", [0, { commitment: "finalized" }]));
    if (!minimum) throw new Error("Missing rent minimum.");
    evidence.minimumRentLamports = minimum;
    if (!mint && dest === null && amount < BigInt(minimum)) blockers.push("New wallet would be below rent minimum.");
    if (BigInt(funds) - (mint ? 0n : amount) <= BigInt(minimum)) reasons.push("Check remaining rent and fees.");
  } catch {
    reasons.push("Wallet or rent evidence unavailable.");
  }
  if (mint) {
    try {
      const account = fields(await observe(rpc, "getAccountInfo", [mint], slots));
      const programId = key(account.owner);
      if (!programs.includes(programId)) throw new Error("Unsupported token program.");
      const info = parsed(account, "mint");
      evidence.tokenProgram = programId;
      if (info.isInitialized !== true) throw new Error("Uninitialized mint.");
      for (const control of ["mintAuthority", "freezeAuthority"]) {
        if (!(control in info)) {
          reasons.push(control + " unavailable.");
        } else {
          evidence[control] = info[control] === null ? null : key(info[control]);
          if (evidence[control]) blockers.push("Active " + control + ".");
        }
      }
      if (programId !== classic) {
        reasons.push("Token-2022 transfer fees, hooks and other controls require review.");
        if (Array.isArray(info.extensions)) {
          const extensions = info.extensions.map(extension => fields(extension).extension);
          evidence.extensions = extensions.filter(name => typeof name === "string");
          if (extensions.includes("nonTransferable")) blockers.push("Mint is non-transferable.");
        }
      }
      const sources = await balances(rpc, sender, programId, slots, mint);
      const available = sources.reduce((sum, r) => r.frozen ? sum : sum + BigInt(r.amount), 0n);
      evidence.unfrozenAmountAtomic = available.toString();
      if (available < amount) blockers.push("Insufficient unfrozen token balance.");
      if (sources.some(r => r.delegate)) reasons.push("Open source token delegate.");
      if (available >= amount && !sources.some(r => !r.frozen && BigInt(r.amount) >= amount)) {
        reasons.push("No single source account covers this amount.");
      }
      const targets = await balances(rpc, recipient, programId, slots, mint);
      evidence.recipientNeedsTokenAccount = !targets.length;
      if (!targets.length) reasons.push("Recipient needs a token account; check creation rent.");
      else if (targets.every(r => r.frozen)) blockers.push("All recipient token accounts are frozen.");
      if (targets.some(r => r.delegate)) reasons.push("Open recipient token delegate.");
    } catch {
      reasons.push("Mint or token balance evidence unavailable.");
    }
  }
  reasons.push("R-SIMULATION: exact candidate, fees and effects are not verified.");
  return { verdict: blockers.length ? "deny" : "review", reasons: [...blockers, ...reasons], evidence };
}
