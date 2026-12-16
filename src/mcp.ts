import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { createGuard } from "./agent-guard.ts";
import { createAttestationSigner, type AttestationSigner } from "./receipt.ts";
import { coinGeckoAttribution } from "./coingecko.ts";
import { createOfflineEvaluator, type Decision } from "./evaluate.ts";
import { gatherEvidence, type EvidenceClients } from "./gather-evidence.ts";
import { requireApprovedPolicy, type ApprovedPolicy } from "./policy.ts";
import {
  isPurePlaybook,
  PLAYBOOK_CATALOG,
  PlaybookError,
  runPlaybook,
  type PlaybookCatalogEntry,
  type PlaybookRuntime,
} from "./playbooks.ts";
import { evaluateReplayTrade, parseTradeIntent, type ReplayEvaluationError } from "./replay-evaluate.ts";
import { type LoadedReplayBundle } from "./replay.ts";
import { type ReviewProposal, type ReviewWriter } from "./squads-review.ts";

const decisionModes = ["live", "recorded", "offline-synthetic"] as const;

const ruleResultSchema = z.object({
  ruleId: z.string(),
  status: z.enum(["pass", "fail", "unknown"]),
  severity: z.literal("hard").optional(),
  missingEvidence: z.string().optional(),
  explanation: z.string(),
  observations: z.array(z.record(z.string(), z.unknown())),
});

const reviewProposalSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("created"), cluster: z.literal("devnet"), multisig: z.string(),
    transactionIndex: z.string(), proposal: z.string(), signature: z.string(), squadsUrl: z.string(), explorerUrl: z.string(),
  }),
  z.object({ status: z.literal("failed"), reason: z.string() }),
]);

export const evaluateOutputSchema = z.object({
  decisionRef: z.string(),
  mode: z.enum(decisionModes),
  policyRevision: z.string(),
  candidateRef: z.string(),
  evaluatedAt: z.string(),
  verdict: z.enum(["allow", "block", "escalate"]),
  ruleResults: z.array(ruleResultSchema),
  traderObservations: z.record(z.string(), z.unknown()).optional(),
  reviewProposal: reviewProposalSchema.optional(),
});

const evaluateInputJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["network", "walletRef", "inputMint", "outputMint", "amount", "outputAsset"],
  properties: {
    network: { type: "string", const: "solana" },
    walletRef: { type: "string", minLength: 1 },
    inputMint: { type: "string", minLength: 1 },
    outputMint: { type: "string", minLength: 1 },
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
    mode: { type: "string", enum: decisionModes },
    policyRevision: { type: "string" },
    candidateRef: { type: "string" },
    evaluatedAt: { type: "string" },
    verdict: { type: "string", enum: ["allow", "block", "escalate"] },
    traderObservations: {
      type: "object",
      description: "Informational CoinGecko top-trader Evidence. Not used to determine the verdict.",
    },
    attribution: {
      type: "string",
      description: "CoinGecko data attribution. Present for live and recorded Decisions; show it next to any CoinGecko data you display.",
    },
    reviewProposal: {
      description: "Outcome of the opt-in Squads devnet review handoff. Does not change the Decision.",
      oneOf: [
        {
          type: "object",
          required: ["status", "cluster", "multisig", "transactionIndex", "proposal", "signature", "squadsUrl", "explorerUrl"],
          properties: {
            status: { type: "string", const: "created" },
            cluster: { type: "string", const: "devnet" },
            multisig: { type: "string" },
            transactionIndex: { type: "string" },
            proposal: { type: "string" },
            signature: { type: "string" },
            squadsUrl: { type: "string" },
            explorerUrl: { type: "string" },
          },
        },
        {
          type: "object",
          required: ["status", "reason"],
          properties: { status: { type: "string", const: "failed" }, reason: { type: "string" } },
        },
      ],
    },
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

function errorResult(payload: { error: { code: string; message: string } }) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

const OFFLINE_SYNTHETIC_PLAYBOOK_TOOLS = new Set([
  "launch_triage",
  "compile_policy",
  "verify_receipt",
  "list_playbooks",
]);

function additionalPlaybooksForMode(mode: "live" | "recorded" | "offline-synthetic"): readonly PlaybookCatalogEntry[] {
  const extras = PLAYBOOK_CATALOG.filter((entry) => entry.toolName !== "evaluate");
  if (mode === "offline-synthetic") {
    return extras.filter((entry) => OFFLINE_SYNTHETIC_PLAYBOOK_TOOLS.has(entry.toolName));
  }
  return extras;
}

function buildPlaybookRuntime(options: LoadedReplayBundle | GatherOptions): PlaybookRuntime {
  if (!("mode" in options)) {
    return {
      mode: "recorded",
      policy: options.policy,
    };
  }
  if (options.mode === "recorded") {
    return {
      mode: "recorded",
      policy: options.policy,
      replayClients: options.replayClients,
    };
  }
  return {
    mode: "live",
    policy: options.policy,
    clients: options.clients,
    clock: options.clients.clock,
  };
}

type GatherOptions = { policy: ApprovedPolicy } & (
  | { mode: "live"; clients: EvidenceClients; review?: ReviewWriter;
      guard?: { endpoint: string; fetch?: typeof globalThis.fetch; signer?: AttestationSigner };
      startRecording?: () => { clients: EvidenceClients; save: (evaluatedAt: string) => void } }
  | { mode: "recorded"; replayClients: () => EvidenceClients }
);

async function evaluateTrade(options: LoadedReplayBundle | GatherOptions, input: unknown): Promise<Decision | ReplayEvaluationError> {
  if (!("mode" in options)) return evaluateReplayTrade(options, input);
  const intent = parseTradeIntent(input);
  if ("error" in intent) return intent;
  const { clients, save } = options.mode === "recorded" ? { clients: options.replayClients(), save: undefined }
    : options.startRecording?.() ?? { clients: options.clients, save: undefined };
  const snapshot = await gatherEvidence(intent, options.policy, clients);
  const decision = createOfflineEvaluator(snapshot)(intent, options.policy);
  save?.(snapshot.evaluatedAt);
  return decision;
}

async function handOffReview(review: ReviewWriter, decision: Decision): Promise<ReviewProposal | { status: "failed"; reason: string }> {
  try {
    return await review(decision);
  } catch {
    return { status: "failed", reason: "Squads devnet proposal creation failed." };
  }
}

export function createFirewallMcpServer(options: LoadedReplayBundle | GatherOptions): Server {
  const mode = "mode" in options ? options.mode : "offline-synthetic";
  const market = "mode" in options && options.mode === "live" && options.clients.market;
  const review = "mode" in options && options.mode === "live" ? options.review : undefined;
  if ("mode" in options) requireApprovedPolicy(options.policy);
  const server = new Server(
    { name: "agent-trade-firewall", version: "0.0.0" },
    { capabilities: { tools: {} } },
  );

  const guard = "mode" in options && options.mode === "live" && options.guard ? createGuard({
    endpoint: options.guard.endpoint, fetch: options.guard.fetch ?? globalThis.fetch,
    clock: options.clients.clock, signer: options.guard.signer ?? createAttestationSigner(),
    swapSchema: evaluateInputJsonSchema,
    evaluate: async intent => {
      // Guard checks must never invoke a recording writer or Squads handoff.
      const decision = await evaluateTrade({ mode: "live", clients: options.clients, policy: options.policy }, intent);
      if ("error" in decision) throw Error("Invalid swap.");
      evaluateOutputSchema.parse(decision);
      return decision;
    },
  }) : undefined;
  const extraPlaybooks = additionalPlaybooksForMode(mode);
  const extraPlaybooksByName = new Map(extraPlaybooks.map((entry) => [entry.toolName, entry]));

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "evaluate",
        title: "Evaluate Solana Swap Intent",
        description: review
          ? "Evaluates a proposed Solana swap Trade Intent using live Evidence. An Escalation writes a memo-only Squads review draft on Solana devnet; it never submits a swap."
          : mode === "live"
          ? market
            ? "Evaluates a proposed Solana swap Trade Intent using live CoinGecko and Jupiter Evidence. Includes informational top-trader Evidence. No signing or transaction submission."
            : "Evaluates a proposed Solana swap Trade Intent using live CoinGecko identity Evidence. Identity mismatches block; otherwise the identity-only check escalates. Includes informational top-trader Evidence. No signing or transaction submission."
          : mode === "recorded"
            ? "Evaluates a proposed Solana swap Trade Intent using recorded provider responses at their original evaluation time. Includes informational top-trader Evidence. No live API calls, signing, or transaction submission."
            : "Evaluates a proposed Solana swap TradeIntent against the operator-approved policy using offline recorded fixtures. Returns a structured allow, block, or escalate decision. Offline replay only: no live API calls, no signing, and no transaction submission.",
        inputSchema: evaluateInputJsonSchema,
        outputSchema: evaluateOutputJsonSchema,
        annotations: {
          readOnlyHint: !review,
          destructiveHint: false,
          idempotentHint: mode !== "live",
          openWorldHint: mode === "live",
        },
      },
      ...extraPlaybooks.map((entry) => {
        const pure = isPurePlaybook(entry.id);
        return {
          name: entry.toolName,
          title: entry.name,
          description: `[${entry.category}] ${entry.summary} Read-only: no signing or transaction submission.`,
          inputSchema: entry.inputSchema,
          annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: pure || mode !== "live",
            openWorldHint: !pure && mode === "live",
          },
        };
      }),
      ...(guard?.tools ?? []),
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name === "evaluate") {
      try {
        const decision = await evaluateTrade(options, request.params.arguments);
        if ("error" in decision) return errorResult(decision);
        evaluateOutputSchema.parse(decision);
        const reviewed = review && decision.mode === "live" && decision.verdict === "escalate"
          ? { ...decision, reviewProposal: await handOffReview(review, decision) }
          : decision;
        const output = mode === "offline-synthetic" ? reviewed : { ...reviewed, attribution: coinGeckoAttribution };
        return {
          structuredContent: output as unknown as Record<string, unknown>,
          content: [{ type: "text" as const, text: JSON.stringify(output, null, 2) }],
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return errorResult({ error: { code: "VALIDATION_ERROR", message } });
      }
    }

    if (guard?.tools.some(tool => tool.name === request.params.name)) {
      return guard.call(request.params.name, request.params.arguments);
    }
    const playbook = extraPlaybooksByName.get(request.params.name);
    if (!playbook) {
      throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${request.params.name}`);
    }

    try {
      const result = await runPlaybook(playbook.id, request.params.arguments, buildPlaybookRuntime(options));
      return {
        structuredContent: result as unknown as Record<string, unknown>,
        content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      if (error instanceof PlaybookError) {
        return errorResult({ error: { code: error.code, message: error.message } });
      }
      const message = error instanceof Error ? error.message : String(error);
      return errorResult({ error: { code: "EXECUTION_ERROR", message } });
    }
  });

  return server;
}
