import { type Action, type Plugin } from "solana-agent-kit";
import { evaluateInputSchema, evaluateReplayTrade } from "./replay-evaluate.ts";
import { type LoadedReplayBundle } from "./replay.ts";

export function createFirewallPlugin(bundle: LoadedReplayBundle): Plugin {
  const trade: Action = {
    name: "firewall_trade",
    similes: ["evaluate swap", "check trade policy"],
    description:
      "Evaluates a proposed Solana swap against the approved policy using offline replay fixtures. Refuses block and escalate decisions. An allow only returns the decision; this action never signs or submits a trade.",
    examples: [],
    schema: evaluateInputSchema,
    async handler(_agent, input) {
      const decision = evaluateReplayTrade(bundle, input);
      if ("error" in decision) return { status: "error", ...decision };
      if (decision.verdict !== "allow") return { status: "refused", ...decision };
      return decision;
    },
  };

  return {
    name: "agent-trade-firewall",
    methods: {},
    actions: [trade],
    initialize() {},
  };
}
