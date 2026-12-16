import { createHash } from "node:crypto";
import { transferPreflight, transferSchema, walletHealth, walletSchema } from "./account-checks.ts";
import { transactionPreflight, transactionSchema } from "./transaction-preflight.ts";
import { getProviderJson, object } from "./provider-json.ts";
import { canonicalizeJson, type AttestationSigner } from "./receipt.ts";
import { parseTradeIntent } from "./replay-evaluate.ts";
import { isSolanaProgramId } from "./policy.ts";
import type { Decision, TradeIntent } from "./evaluate.ts";

type Options = {
  endpoint: string;
  fetch: typeof globalThis.fetch;
  clock: () => Date;
  signer: AttestationSigner;
  swapSchema: object;
  evaluate?: (intent: TradeIntent) => Promise<Decision>;
};

function digest(value: unknown) {
  return createHash("sha256").update(canonicalizeJson(value)).digest("hex");
}

export function createGuard(options: Options) {
  const { signer, clock, endpoint, evaluate } = options;
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new Error("Guard requires an operator-configured HTTPS RPC endpoint.");
  }
  const rpc = async (method: string, params: unknown[]) => {
    const response = await getProviderJson(options.fetch, clock, "Solana RPC", url.href,
      { "content-type": "application/json" }, {
        method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
    const body = response.status === "observed" ? object(response.value) : undefined;
    if (!body || body.jsonrpc !== "2.0" || body.id !== 1 || "error" in body || !("result" in body)) {
      throw new Error("RPC evidence unavailable.");
    }
    return body.result;
  };

  const actions = [
    ["transfer", transferSchema], ["transaction", transactionSchema],
    ...(evaluate ? [["swap", options.swapSchema] as const] : []),
  ] as const;
  const guardSchema = {
    required: ["action", "input"], additionalProperties: false,
    properties: { action: { type: "string", enum: actions.map(([name]) => name) }, input: { type: "object" } },
    oneOf: actions.map(([action, input]) => ({ properties: { action: { const: action }, input } })),
  };
  function tool(name: string, description: string, schema: object) {
    return {
      name, description,
      inputSchema: { ...schema, type: "object" as const },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true, idempotentHint: false },
    };
  }
  const tools = [
    tool("wallet_health", "Inspect wallet permissions and frozen accounts. Not signing permission.", walletSchema),
    tool("transfer_preflight", "Check SOL or SPL transfers between wallets without sending.", transferSchema),
    tool("transaction_preflight", "Simulate an unsigned base64 transaction on the configured RPC. Never send secrets.", transactionSchema),
    tool("agent_guard", "Check an action before signing. Returns evidence and a signed report. Never signs transactions.", guardSchema),
  ];

  async function inspect(action: string, input: Record<string, unknown>) {
    if (action === "wallet") return walletHealth(input, rpc);
    if (action === "transfer") return transferPreflight(input, rpc);
    if (action === "transaction") return transactionPreflight(input, rpc);
    if (action !== "swap" || !evaluate) throw new Error("Unsupported action.");
    const intent = parseTradeIntent(input);
    if ("error" in intent || !isSolanaProgramId(intent.inputMint) || !isSolanaProgramId(intent.outputMint)) {
      throw new Error("Invalid trade intent.");
    }
    const decision = await evaluate(intent);
    if (decision.mode !== "live") throw new Error("Live evidence required.");
    const verdict = { allow: "allow", block: "deny", escalate: "review" }[decision.verdict];
    if (!verdict) throw new Error("Invalid decision.");
    return { verdict, reasons: decision.ruleResults.filter(r => r.status !== "pass").map(r => r.explanation),
      evidence: { decision } };
  }

  async function call(name: string, args: unknown) {
    try {
      const fields = object(args);
      if (!fields || !tools.some(tool => tool.name === name)) throw new Error("Invalid tool input.");
      const wrapped = name === "agent_guard";
      const action = wrapped ? fields.action : name === "wallet_health" ? "wallet" :
        name === "transfer_preflight" ? "transfer" : "transaction";
      const input = wrapped ? object(fields.input) : fields;
      if (!input || typeof action !== "string" || (wrapped &&
          (Object.keys(fields).length !== 2 || !actions.some(([key]) => key === action)))) {
        throw new Error("Invalid action.");
      }
      const report = await inspect(action, input);
      const payload = {
        domain: "mako.guard.v1", issuedAt: clock().toISOString(), action, inputHash: digest(input), ...report,
      };
      const receiptHash = digest(payload);
      const receipt = { receiptHash, algorithm: signer.algorithm, keyId: signer.keyId,
        publicKeyPem: signer.publicKeyPem, signatureBase64: signer.sign(receiptHash) };
      const output = { ...payload, receipt };
      return { structuredContent: output, content: [{ type: "text" as const, text: JSON.stringify(output) }] };
    } catch {
      return { isError: true as const, content: [{ type: "text" as const,
        text: "Guard check unavailable or input invalid. Do not sign. Check the tool schema and provider configuration." }] };
    }
  }
  return { tools, call };
}
