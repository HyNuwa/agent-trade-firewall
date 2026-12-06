import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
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

const evaluateInputJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["network", "walletRef", "inputMint", "amount", "outputAsset"],
  properties: {
    network: { type: "string", const: "solana" },
    walletRef: { type: "string", minLength: 1 },
    inputMint: { type: "string", minLength: 1 },
    amount: {
      type: "object",
      additionalProperties: false,
      required: ["value", "unit"],
      properties: {
        value: { type: "string", pattern: "^[1-9]\\d*$" },
        unit: { type: "string", const: "atomic" },
      },
    },
    outputAsset: {
      type: "object",
      additionalProperties: false,
      required: ["coinGeckoId"],
      properties: {
        coinGeckoId: { type: "string", minLength: 1 },
      },
    },
  },
} as const;

const evaluateOutputJsonSchema = {
  type: "object",
  required: ["decisionRef", "mode", "policyRevision", "candidateRef", "evaluatedAt", "verdict", "ruleResults"],
  properties: {
    decisionRef: { type: "string" },
    mode: { type: "string", const: "offline-synthetic" },
    policyRevision: { type: "string" },
    candidateRef: { type: "string" },
    evaluatedAt: { type: "string" },
    verdict: { type: "string", enum: ["allow", "block", "escalate"] },
    ruleResults: {
      type: "array",
      items: {
        type: "object",
        required: ["ruleId", "status", "explanation", "observations"],
        properties: {
          ruleId: { type: "string" },
          status: { type: "string", enum: ["pass", "fail", "unknown"] },
          severity: { type: "string", const: "hard" },
          missingEvidence: { type: "string" },
          explanation: { type: "string" },
          observations: { type: "array", items: { type: "object" } },
        },
      },
    },
  },
} as const;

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

function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "$"}: ${issue.message}`)
    .join("; ");
}

export function createFirewallMcpServer(bundle: LoadedReplayBundle): Server {
  const server = new Server(
    { name: "agent-trade-firewall", version: "0.0.0" },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "evaluate",
        title: "Evaluate Solana Swap Intent",
        description:
          "Evaluates a proposed Solana swap TradeIntent against the operator-approved policy using offline recorded fixtures. Returns a structured allow, block, or escalate decision. Offline replay only: no live API calls, no signing, and no transaction submission.",
        inputSchema: evaluateInputJsonSchema,
        outputSchema: evaluateOutputJsonSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== "evaluate") {
      throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${request.params.name}`);
    }

    const rawArgs = request.params.arguments;
    const parsed = evaluateInputSchema.safeParse(rawArgs);
    if (!parsed.success) {
      return errorResult("VALIDATION_ERROR", `Invalid TradeIntent arguments: ${formatZodError(parsed.error)}`);
    }

    // Preserve the caller's validated key order so decisionRef matches direct evaluate() calls.
    const intent = rawArgs as TradeIntent;
    const snapshot = bundle.resolveSnapshot(intent);
    if (!snapshot) {
      return errorResult(
        "FIXTURE_NOT_FOUND",
        `No recorded offline fixture found for trade ${intent.inputMint} -> ${intent.outputAsset.coinGeckoId} (${intent.amount.value}).`,
      );
    }

    try {
      const evaluate = createOfflineActiveEvaluator(snapshot, bundle.getActivePolicy);
      const decision: Decision = evaluate(intent);
      evaluateOutputSchema.parse(decision);
      return {
        structuredContent: decision as unknown as Record<string, unknown>,
        content: [{ type: "text" as const, text: JSON.stringify(decision, null, 2) }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return errorResult("VALIDATION_ERROR", message);
    }
  });

  return server;
}
