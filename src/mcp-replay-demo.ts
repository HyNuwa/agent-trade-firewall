import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { type Decision } from "./evaluate.ts";
import { defaultReplayFixturePath, loadReplayBundle } from "./replay.ts";

const serverEntryPath = fileURLToPath(new URL("./mcp-server.ts", import.meta.url));

function parseFixturePath(argv: readonly string[]): string {
  if (argv.length === 0) return defaultReplayFixturePath;
  if (argv.length === 2 && argv[0] === "--fixtures" && argv[1]) {
    return argv[1];
  }
  throw new Error("Usage: node src/mcp-replay-demo.ts [--fixtures <path>]");
}

async function main(): Promise<void> {
  const fixturePath = parseFixturePath(process.argv.slice(2));
  const bundle = loadReplayBundle(fixturePath);

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverEntryPath, "--fixtures", fixturePath],
    stderr: "pipe",
  });
  const client = new Client({ name: "agent-trade-firewall-replay-demo", version: "0.0.0" });

  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    const evaluateTool = tools.find((tool) => tool.name === "evaluate");
    if (!evaluateTool) {
      throw new Error('MCP server did not expose the "evaluate" tool.');
    }

    const results = [];
    for (const scenario of bundle.scenarios) {
      const response = await client.callTool({
        name: "evaluate",
        arguments: scenario.intent,
      });
      if (response.isError) {
        throw new Error(`Scenario "${scenario.id}" returned an MCP tool error: ${JSON.stringify(response.content)}`);
      }
      const decision = response.structuredContent as Decision | undefined;
      if (!decision) {
        throw new Error(`Scenario "${scenario.id}" did not return structuredContent.`);
      }
      results.push({
        scenario: scenario.id,
        verdict: decision.verdict,
        policyRevision: decision.policyRevision,
        candidateRef: decision.candidateRef,
        decisionRef: decision.decisionRef,
        ruleOutcomes: decision.ruleResults.map((rule) => ({
          ruleId: rule.ruleId,
          status: rule.status,
          ...("severity" in rule ? { severity: rule.severity } : {}),
          ...("missingEvidence" in rule ? { missingEvidence: rule.missingEvidence } : {}),
          explanation: rule.explanation,
        })),
      });
    }

    process.stdout.write(`${JSON.stringify({ tool: evaluateTool.name, mode: "offline-replay", results }, null, 2)}\n`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`MCP replay demo failed: ${message}\n`);
  process.exitCode = 1;
});
