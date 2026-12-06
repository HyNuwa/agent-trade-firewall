import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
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
    amount: z
      .object({
        value: z.string().regex(/^[1-9]\d*$/, "expected a positive integer string"),
        unit: z.literal("atomic"),
      })
      .strict(),
    outputAsset: z
      .object({
        coinGeckoId: nonEmptyTrimmed,
      })
      .strict(),
  })
  .strict();

const ruleResultSchema = z.object({
  ruleId: z.string(),
  status: z.enum(["pass", "fail", "unknown"]),
  severity: z.literal("hard").optional(),
  missingEvidence: z.string().optional(),
  explanation: z.string(),
  observations: z.array(z.record(z.string(), z.unknown())),
});

export const evaluateOutputSchema = z.object({
  decisionRef: z.string(),
  mode: z.literal("offline-synthetic"),
  policyRevision: z.string(),
  candidateRef: z.string(),
  evaluatedAt: z.string(),
  verdict: z.enum(["allow", "block", "escalate"]),
  ruleResults: z.array(ruleResultSchema),
});

export type FirewallMcpError = Readonly<{
  error: Readonly<{
    code: "FIXTURE_NOT_FOUND" | "VALIDATION_ERROR";
    message: string;
  }>;
}>;

function errorResult(code: FirewallMcpError["error"]["code"], message: string) {
  const payload: FirewallMcpError = { error: { code, message } };
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

export function createFirewallMcpServer(bundle: LoadedReplayBundle): McpServer {
  const server = new McpServer({
    name: "agent-trade-firewall",
    version: "0.0.0",
  });

  server.registerTool(
    "evaluate",
    {
      title: "Evaluate Solana Swap Intent",
      description:
        "Evaluates a proposed Solana swap TradeIntent against the operator-approved policy using offline recorded fixtures. Returns a structured allow, block, or escalate decision. Offline replay only: no live API calls, no signing, and no transaction submission.",
      inputSchema: evaluateInputSchema,
      outputSchema: evaluateOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const intent: TradeIntent = args;
      const snapshot = bundle.resolveSnapshot(intent);
      if (!snapshot) {
        return errorResult(
          "FIXTURE_NOT_FOUND",
          `No recorded offline fixture found for CoinGecko asset "${intent.outputAsset.coinGeckoId}".`,
        );
      }
      try {
        const evaluate = createOfflineActiveEvaluator(snapshot, bundle.getActivePolicy);
        const decision: Decision = evaluate(intent);
        return {
          structuredContent: decision as unknown as Record<string, unknown>,
          content: [{ type: "text" as const, text: JSON.stringify(decision, null, 2) }],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return errorResult("VALIDATION_ERROR", message);
      }
    },
  );

  return server;
}
