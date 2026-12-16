import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createCoinGeckoPricingClient } from "./coingecko-pricing.ts";
import { createCoinGeckoClient } from "./coingecko.ts";
import { buildPath, createJupiterClient, jupiterBaseUrl } from "./jupiter.ts";
import { createFirewallMcpServer } from "./mcp.ts";
import { createAttestationSigner } from "./receipt.ts";
import { createOfflinePolicyLifecycle } from "./policy.ts";
import { createProviderRecorder, loadProviderRecording } from "./provider-recording.ts";
import { defaultReplayFixturePath, loadReplayBundle } from "./replay.ts";
import { createSolanaRpcClient } from "./solana-rpc.ts";
import { createDevnetReviewWriter } from "./squads-review.ts";

function sameFile(first: string, second: string): boolean {
  if (resolve(first) === resolve(second)) return true;
  const firstStat = statSync(first, { bigint: true, throwIfNoEntry: false });
  const secondStat = statSync(second, { bigint: true, throwIfNoEntry: false });
  return firstStat !== undefined && secondStat !== undefined &&
    firstStat.dev === secondStat.dev && firstStat.ino === secondStat.ino;
}

function createServer(argv: readonly string[]) {
  if (argv.length === 0) return createFirewallMcpServer(loadReplayBundle(defaultReplayFixturePath));
  if (argv.length === 2 && argv[0] === "--fixtures" && argv[1]) {
    return createFirewallMcpServer(loadReplayBundle(argv[1]));
  }
  const live = argv[0] === "--live" && argv[1] === "--policy" && argv[2] &&
    (argv.length === 3 || (argv.length === 5 && argv[3] === "--record" && argv[4]));
  const replay = argv.length === 4 && argv[0] === "--replay" && argv[1] && argv[2] === "--policy" && argv[3];
  if (live || replay) {
    const policyPath = live ? argv[2] : argv[3];
    const recordPath = live ? argv[4] : undefined;
    if (recordPath && sameFile(policyPath, recordPath)) {
      throw new TypeError("--record and --policy must refer to different files.");
    }
    const clock = () => new Date();
    const coinGecko = live ? createCoinGeckoClient({ clock }) : undefined;
    const lifecycle = createOfflinePolicyLifecycle();
    const rawPolicy = readFileSync(policyPath, "utf8");
    let policyDocument: unknown;
    try {
      policyDocument = JSON.parse(rawPolicy);
    } catch {
      throw new TypeError("Expected a JSON Draft Policy for --policy.");
    }
    const policy = lifecycle.approve(lifecycle.review(policyDocument));
    if (replay) {
      const recording = loadProviderRecording(argv[1]);
      const takerPublicKey = recording.requestUrls.map((url) => new URL(url)).find((url) =>
        url.origin === jupiterBaseUrl && url.pathname === buildPath
      )?.searchParams.get("taker");
      return createFirewallMcpServer({
        mode: "recorded", policy,
        replayClients: () => {
          const { createFetch, clock } = recording;
          const fetch = createFetch();
          return {
            coinGecko: createCoinGeckoClient({ mode: "recorded", fetch, clock }),
            clock,
            mode: "recorded",
            market: takerPublicKey ? {
              jupiter: createJupiterClient({ takerPublicKey, fetch, clock, env: {} }),
              pricing: createCoinGeckoPricingClient({ mode: "recorded", fetch, clock }),
            } : undefined,
          };
        },
      });
    }
    if (coinGecko) {
      const takerPublicKey = process.env.JUPITER_TAKER_PUBLIC_KEY;
      const rpc = process.env.SOLANA_RPC_SIMULATION === "1"
        ? createSolanaRpcClient({ clock, endpoint: process.env.SOLANA_RPC_URL || undefined }) : undefined;
      const marketClients = (fetch?: typeof globalThis.fetch) => takerPublicKey ? {
        jupiter: createJupiterClient({ takerPublicKey, clock, fetch }),
        pricing: createCoinGeckoPricingClient({ clock, fetch }),
      } : undefined;
      return createFirewallMcpServer({
        mode: "live", policy,
        guard: process.env.MAKO_GUARD === "1" && process.env.SOLANA_RPC_URL?.trim() ? {
          endpoint: process.env.SOLANA_RPC_URL.trim(),
          signer: createAttestationSigner({
            privateKeyPem: process.env.FIREWALL_ATTESTATION_PRIVATE_KEY_PEM?.trim() || undefined,
            keyId: process.env.FIREWALL_ATTESTATION_KEY_ID?.trim() || undefined,
          }),
        } : undefined,
        clients: { coinGecko, clock, market: marketClients(), rpc },
        review: createDevnetReviewWriter(),
        startRecording: recordPath ? () => {
          const recorder = createProviderRecorder({ clock });
          const fetch = recorder.fetch;
          return {
            clients: { coinGecko: createCoinGeckoClient({ fetch, clock }), clock, market: marketClients(fetch), rpc },
            save: (evaluatedAt) => recorder.save(recordPath, evaluatedAt),
          };
        } : undefined,
      });
    }
  }
  throw new Error("Usage: node src/mcp-server.ts [--fixtures <path> | --live --policy <path> [--record <path>] | --replay <path> --policy <path>]");
}

async function main(): Promise<void> {
  const server = createServer(process.argv.slice(2));
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`agent-trade-firewall MCP server error: ${message}\n`);
  process.exitCode = 1;
});
