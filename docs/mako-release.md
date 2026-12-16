# Mako beta release checks

Use the beta worktree rather than the landing branch. Run npm test, npm run typecheck,
npm run web:build and npm run mcp:demo. The focused command
`node --test test/mako-readiness.test.ts` exercises discovery, MCP initialization,
tool listing, a deliberately invalid transaction and key continuity across two
server instances on localhost. It does not verify external provider availability.

Before enabling a public preview:

1. Configure the [guard](agent-guard.md), server-side API_COINGECKO and Jupiter settings.
   Pin a stable Ed25519 attestation key separate from any wallet. Never expose provider
   secrets via frontend variables. Check the Solana RPC cluster and quota independently.
2. Configure deployment-level access controls and usage limits before sharing.
   The application limiter is instance-local. Review the demo swap policy before use.
   Reconcile the landing branch and confirm that all referenced assets are tracked.
3. On an authorized preview, check the homepage, /api/health, /SKILL.md, /llms.txt,
   /.well-known/firewall-attestation.json and /mcp. Verify discovery URLs use the
   public HTTPS origin. Compare the public key with the independently pinned key.
4. Connect a fresh MCP client. Test a known public wallet and an agreed small swap
   inquiry. Check timestamps, actual provider evidence, and live provenance.
   A configured key, a recorded replay or a tool listing is not a live check.
   Verify a prior report after a redeployment. Do not sign or submit transactions.
5. If the checks fail, keep the preview private. Disable MAKO_GUARD to withdraw the
   optional endpoints; verify tools/list again before restoring access.
