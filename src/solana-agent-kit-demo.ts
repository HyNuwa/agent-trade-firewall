import { executeAction, SolanaAgentKit, type BaseWallet } from "solana-agent-kit";
import { loadReplayBundle, type LoadedReplayBundle } from "./replay.ts";
import { createFirewallPlugin } from "./solana-agent-kit.ts";

export function createReplayAgent(bundle: LoadedReplayBundle): SolanaAgentKit {
  function unavailable(): never {
    throw new Error("Replay cannot access an RPC connection or signer.");
  }

  const wallet: BaseWallet = {
    get publicKey() { return unavailable(); },
    signTransaction: unavailable,
    signAllTransactions: unavailable,
    signAndSendTransaction: unavailable,
    signMessage: unavailable,
  };
  const agent = new SolanaAgentKit(wallet, "http://127.0.0.1:1", {});
  Object.defineProperty(agent, "connection", { get: unavailable });
  return agent.use(createFirewallPlugin(bundle));
}

async function main(): Promise<void> {
  const bundle = loadReplayBundle();
  const agent = createReplayAgent(bundle);
  const trade = agent.actions.find((action) => action.name === "firewall_trade");
  if (!trade) throw new Error("The firewall trade action is not registered.");

  console.log(`${trade.name} (offline-replay)`);
  for (const scenario of bundle.scenarios) {
    const result = await executeAction(trade, agent, scenario.intent);
    if (result.status === "error") {
      throw new Error(`Scenario "${scenario.id}" failed: ${JSON.stringify(result)}`);
    }
    console.log(`${scenario.id}: ${result.verdict} (${result.status})`);
  }
}

if (import.meta.main) {
  main().catch((error) => {
    console.error("Agent Kit replay demo failed:", error);
    process.exitCode = 1;
  });
}
