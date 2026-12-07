import { z } from "zod";
import { createOfflineActiveEvaluator, type Decision, type TradeIntent } from "./evaluate.ts";
import { type LoadedReplayBundle } from "./replay.ts";

const nonEmptyTrimmed = z
  .string()
  .min(1, "expected a non-empty string")
  .refine((value) => value === value.trim(), "must not have surrounding whitespace");

export const evaluateInputSchema = z
  .object({
    network: z.literal("solana"),
    walletRef: nonEmptyTrimmed,
    inputMint: nonEmptyTrimmed,
    outputMint: nonEmptyTrimmed,
    amount: z
      .object({
        value: z.string().regex(/^[1-9]\d*$/, "expected a positive integer string"),
        unit: z.literal("atomic"),
      })
      .strict(),
    outputAsset: z
      .object({
        coinGeckoId: nonEmptyTrimmed.optional(),
      })
      .strict(),
  })
  .strict();

export type ReplayEvaluationError = Readonly<{
  error: Readonly<{
    code: "FIXTURE_NOT_FOUND" | "VALIDATION_ERROR";
    message: string;
  }>;
}>;

export function parseTradeIntent(input: unknown): TradeIntent | ReplayEvaluationError {
  const parsed = evaluateInputSchema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "$"}: ${issue.message}`)
      .join("; ");
    return { error: { code: "VALIDATION_ERROR", message: `Invalid TradeIntent arguments: ${issues}` } };
  }

  // Preserve the caller's validated key order so decisionRef matches direct evaluate() calls.
  return input as TradeIntent;
}

export function evaluateReplayTrade(bundle: LoadedReplayBundle, input: unknown): Decision | ReplayEvaluationError {
  const intent = parseTradeIntent(input);
  if ("error" in intent) return intent;
  const snapshot = bundle.resolveSnapshot(intent);
  if (!snapshot) {
    return {
      error: {
        code: "FIXTURE_NOT_FOUND",
        message: `No recorded offline fixture found for trade ${intent.inputMint} -> ${intent.outputMint} (${intent.amount.value}).`,
      },
    };
  }
  if (snapshot.candidate.value !== intent.outputMint) {
    return {
      error: {
        code: "VALIDATION_ERROR",
        message: "The replay Swap Candidate Mint does not match the Trade Intent output Mint.",
      },
    };
  }

  try {
    return createOfflineActiveEvaluator(snapshot, bundle.getActivePolicy)(intent);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { error: { code: "VALIDATION_ERROR", message } };
  }
}
