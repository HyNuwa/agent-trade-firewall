import { createHash } from "node:crypto";
import { type TradeIntent } from "./evaluate.ts";
import { isSolanaProgramId as isSolanaAddress, isVenueLabel } from "./policy.ts";
import { getProviderJson, object, positiveInteger, unavailable, type Retrieved } from "./provider-json.ts";

export const buildPath = "/swap/v2/build";
export const routeField = "routePlan[].swapInfo.ammKey";
const orderPath = "/swap/v2/order";
export const jupiterBaseUrl = "https://api.jup.ag";

export type JupiterInstruction = {
  programId: string;
  data: string;
  accounts: readonly { pubkey: string; isWritable: boolean; isSigner: boolean }[];
};

export type JupiterTransaction = {
  taker: string;
  instructions: readonly JupiterInstruction[];
  lookupTables: unknown;
  blockhashMetadata: unknown;
  version: unknown;
  minOutputAtomic: unknown;
  quotedOutputAtomic: unknown;
};

export type RoutedPool = { poolAddress: string; label?: string; outputMint?: string };

export type JupiterClient = {
  build(intent: TradeIntent, allowedVenues?: readonly string[]): Promise<{
    quote: Retrieved<string>;
    instructions: Retrieved<{ candidateRef: string; programIds: readonly string[]; transaction?: JupiterTransaction }>;
    route: Retrieved<readonly RoutedPool[]>;
    requestedVenues?: readonly string[];
  }>;
};

const arrayGroups = ["computeBudgetInstructions", "setupInstructions", "otherInstructions"] as const;
const singleGroups = ["swapInstruction", "cleanupInstruction", "tipInstruction"] as const;

function isInstruction(value: unknown, key?: string): value is JupiterInstruction {
  const instruction = object(value);
  return isSolanaAddress(instruction?.programId) && (!key || !instruction.programId.includes(key)) &&
    typeof instruction.data === "string" && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(instruction.data) &&
    Array.isArray(instruction.accounts) && instruction.accounts.every((value: unknown) => {
      const account = object(value);
      return isSolanaAddress(account?.pubkey) && typeof account.isWritable === "boolean" && typeof account.isSigner === "boolean";
    });
}

function readInstructions(payload: Record<string, unknown>, query: URLSearchParams, taker: string, key?: string) {
  const groups = new Map<string, JupiterInstruction[]>();
  for (const group of arrayGroups) {
    const instructions = payload[group];
    if (!Array.isArray(instructions) || !instructions.every((value) => isInstruction(value, key))) {
      return unavailable(`Jupiter Build instruction group ${group} is missing or malformed.`);
    }
    groups.set(group, instructions);
  }
  for (const group of singleGroups) {
    const instruction = payload[group];
    if (instruction === null && group !== "swapInstruction") groups.set(group, []);
    else if (isInstruction(instruction, key)) groups.set(group, [instruction]);
    else return unavailable(`Jupiter Build instruction group ${group} is missing or malformed.`);
  }

  const instructions = ["computeBudgetInstructions", "setupInstructions", "swapInstruction",
    "cleanupInstruction", "otherInstructions", "tipInstruction"].flatMap((group) => groups.get(group)!);
  const candidateRef = "jupiter-" + createHash("sha256").update(JSON.stringify([
    query.toString(), [...groups], payload.addressesByLookupTableAddress, payload.blockhashWithMetadata, payload.transactionVersion,
  ])).digest("hex");
  return {
    status: "observed" as const,
    value: {
      candidateRef,
      programIds: [...new Set(instructions.map(({ programId }) => programId))],
      transaction: {
        taker, instructions, lookupTables: payload.addressesByLookupTableAddress,
        blockhashMetadata: payload.blockhashWithMetadata, version: payload.transactionVersion,
        minOutputAtomic: payload.otherAmountThreshold, quotedOutputAtomic: payload.outAmount,
      },
    },
  };
}

function readRoute(value: unknown, key?: string) {
  const malformed = unavailable("Jupiter Build routePlan does not identify all routed Solana pools.");
  if (!Array.isArray(value) || value.length === 0) return malformed;
  const pools: RoutedPool[] = [];
  for (const step of value) {
    const info = object(object(step)?.swapInfo);
    if (!info || !isSolanaAddress(info.ammKey) || (key && info.ammKey.includes(key))) return malformed;
    const { ammKey: poolAddress, label, outputMint } = info;
    pools.push({
      poolAddress,
      ...(isVenueLabel(label) && (!key || !label.includes(key)) ? { label } : {}),
      ...(isSolanaAddress(outputMint) && (!key || !outputMint.includes(key)) ? { outputMint } : {}),
    });
  }
  return { status: "observed" as const, value: pools };
}

export function createJupiterClient({
  takerPublicKey,
  fetch = globalThis.fetch,
  clock = () => new Date(),
  env = process.env,
  buildOptions,
}: {
  takerPublicKey: string;
  fetch?: typeof globalThis.fetch;
  clock?: () => Date;
  env?: Readonly<Record<string, string | undefined>>;
  buildOptions?: Readonly<{ maxAccounts?: number }>;
}): JupiterClient {
  if (!isSolanaAddress(takerPublicKey)) throw new TypeError("Jupiter requires a valid Solana taker public key.");
  const key = env.JUPITER_API_KEY?.trim();
  const headers: Record<string, string> = key ? { "x-api-key": key } : {};
  const get = (path: string, query: URLSearchParams) =>
    getProviderJson(fetch, clock, "Jupiter", `${jupiterBaseUrl}${path}?${query}`, headers);

  return {
    async build(intent, requestedVenues) {
      const query = new URLSearchParams({
        inputMint: intent.inputMint, outputMint: intent.outputMint, amount: intent.amount.value, taker: takerPublicKey,
      });
      if (buildOptions?.maxAccounts !== undefined) query.set("maxAccounts", String(buildOptions.maxAccounts));
      if (requestedVenues !== undefined) query.set("dexes", requestedVenues.join(","));
      const result = await get(buildPath, query);
      if (result.status === "unavailable") return { quote: result, instructions: result, route: result, requestedVenues };
      const { retrievedAt } = result;
      const payload = object(result.value);
      if (!payload || payload.inputMint !== intent.inputMint || payload.outputMint !== intent.outputMint ||
        payload.inAmount !== intent.amount.value || payload.swapMode !== "ExactIn") {
        const mismatch = { ...unavailable("Jupiter Build did not match the requested Mints, input amount, and swap mode."), retrievedAt };
        return { quote: mismatch, instructions: mismatch, route: mismatch, requestedVenues };
      }
      const instructions = { ...readInstructions(payload, query, takerPublicKey, key), retrievedAt };
      const route = instructions.status === "observed" ? { ...readRoute(payload.routePlan, key), retrievedAt } : instructions;
      if (!Object.hasOwn(payload, "outAmount")) {
        query.delete("taker");
        query.delete("maxAccounts");
        query.delete("dexes");
        const order = await get(orderPath, query);
        const reason = order.status === "unavailable" ? `Jupiter Build outAmount is missing. ${order.reason}`
          : "Jupiter Build outAmount is missing; the separate Jupiter Order Quote is not bound to the Swap Candidate.";
        return { quote: { ...unavailable(reason), retrievedAt }, instructions, route, requestedVenues };
      }
      const quote = positiveInteger(payload.outAmount) && (!key || !payload.outAmount.includes(key))
        ? { status: "observed" as const, value: payload.outAmount, retrievedAt }
        : { ...unavailable("Jupiter Build outAmount is not a positive atomic amount."), retrievedAt };
      return { quote, instructions, route, requestedVenues };
    },
  };
}
