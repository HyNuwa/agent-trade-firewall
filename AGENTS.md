# AGENTS.md

Shared instructions for every coding agent working in this repo (Codex, Cursor, Claude Code and others).

## Project entry points

- **Onboarding and current status:** start with [README.md](README.md). Treat planned capabilities as unimplemented unless the checkout proves otherwise.
- **Behavior changes:** read the [product spec](.scratch/agent-trade-firewall/spec.md) and its open decisions; cite the affected rule or requirement IDs in tests and implementation tickets.
- **Integration or signing-boundary work:** read the [architecture](docs/architecture.md) and [provider evidence mapping](docs/integrations.md) before designing an adapter. Use the [verification guide](docs/verification.md) to choose the test seam.

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: use the terms in [CONTEXT.md](CONTEXT.md). Record significant settled decisions in `docs/adr/` when needed. See [domain docs](docs/agents/domain.md).
