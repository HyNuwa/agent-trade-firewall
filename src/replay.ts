import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type FixtureSnapshot, type TradeIntent } from "./evaluate.ts";
import { createOfflinePolicyLifecycle, type ApprovedPolicy, type DraftPolicy } from "./policy.ts";

export type ReplayScenario = Readonly<{
  id: string;
  description: string;
  intent: TradeIntent;
  snapshot: FixtureSnapshot;
}>;

export type ReplayBundleInput = Readonly<{
  schemaVersion: 1;
  mode: "offline-replay";
  policy: DraftPolicy;
  scenarios: readonly ReplayScenario[];
}>;

export type LoadedReplayBundle = Readonly<{
  getActivePolicy: () => ApprovedPolicy | undefined;
  policy: ApprovedPolicy;
  scenarios: readonly ReplayScenario[];
  resolveSnapshot: (intent: TradeIntent) => FixtureSnapshot | undefined;
}>;

export const defaultReplayFixturePath = fileURLToPath(new URL("../fixtures/replay.json", import.meta.url));

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function requireNonEmptyText(value: unknown, path: string): string {
  if (typeof value !== "string" || !value || value !== value.trim()) {
    throw new TypeError(`Replay bundle ${path}: expected a non-empty string without surrounding whitespace.`);
  }
  return value;
}

function tradeKey(intent: TradeIntent): string {
  return JSON.stringify([
    intent.network,
    intent.inputMint,
    intent.amount.unit,
    intent.amount.value,
    intent.outputAsset.coinGeckoId,
  ]);
}

function validateScenarioIntent(raw: unknown, path: string): TradeIntent {
  if (!isPlainObject(raw)) {
    throw new TypeError(`Replay bundle ${path}: expected a Trade Intent object.`);
  }
  if (raw.network !== "solana") {
    throw new TypeError(`Replay bundle ${path}.network: expected "solana".`);
  }
  requireNonEmptyText(raw.walletRef, `${path}.walletRef`);
  requireNonEmptyText(raw.inputMint, `${path}.inputMint`);
  if (!isPlainObject(raw.amount)) {
    throw new TypeError(`Replay bundle ${path}.amount: expected an amount object.`);
  }
  const amountValue = requireNonEmptyText(raw.amount.value, `${path}.amount.value`);
  if (!/^[1-9]\d*$/.test(amountValue) || raw.amount.unit !== "atomic") {
    throw new TypeError(`Replay bundle ${path}.amount: expected a positive integer atomic amount.`);
  }
  if (!isPlainObject(raw.outputAsset)) {
    throw new TypeError(`Replay bundle ${path}.outputAsset: expected an outputAsset object.`);
  }
  requireNonEmptyText(raw.outputAsset.coinGeckoId, `${path}.outputAsset.coinGeckoId`);
  return raw as TradeIntent;
}

export function loadReplayBundleFromObject(input: unknown): LoadedReplayBundle {
  if (!isPlainObject(input)) {
    throw new TypeError("Replay bundle $: expected a plain object.");
  }
  if (input.schemaVersion !== 1) {
    throw new TypeError("Replay bundle $.schemaVersion: expected version 1.");
  }
  if (input.mode !== "offline-replay") {
    throw new TypeError('Replay bundle $.mode: expected "offline-replay".');
  }
  if (!Array.isArray(input.scenarios) || input.scenarios.length === 0) {
    throw new TypeError("Replay bundle $.scenarios: expected a non-empty array of scenarios.");
  }

  const lifecycle = createOfflinePolicyLifecycle();
  const policy = lifecycle.approve(lifecycle.review(input.policy));

  const seenIds = new Set<string>();
  const snapshotsByTradeKey = new Map<string, FixtureSnapshot>();
  const scenarios: ReplayScenario[] = input.scenarios.map((raw, index) => {
    const path = `$.scenarios[${index}]`;
    if (!isPlainObject(raw)) {
      throw new TypeError(`Replay bundle ${path}: expected a plain object.`);
    }
    const id = requireNonEmptyText(raw.id, `${path}.id`);
    if (seenIds.has(id)) {
      throw new TypeError(`Replay bundle ${path}.id: duplicate scenario id "${id}".`);
    }
    seenIds.add(id);
    const description = requireNonEmptyText(raw.description, `${path}.description`);
    const intent = validateScenarioIntent(raw.intent, `${path}.intent`);
    const key = tradeKey(intent);
    if (snapshotsByTradeKey.has(key)) {
      throw new TypeError(
        `Replay bundle ${path}.intent: duplicate fixture for trade ${intent.inputMint} -> ${intent.outputAsset.coinGeckoId} (${intent.amount.value}).`,
      );
    }
    if (!isPlainObject(raw.snapshot)) {
      throw new TypeError(`Replay bundle ${path}.snapshot: expected a FixtureSnapshot object.`);
    }
    const scenario = Object.freeze({
      id,
      description,
      intent,
      snapshot: raw.snapshot as FixtureSnapshot,
    });
    snapshotsByTradeKey.set(key, scenario.snapshot);
    return scenario;
  });

  return Object.freeze({
    getActivePolicy: lifecycle.getActivePolicy,
    policy,
    scenarios: Object.freeze(scenarios),
    resolveSnapshot(intent: TradeIntent): FixtureSnapshot | undefined {
      return snapshotsByTradeKey.get(tradeKey(intent));
    },
  });
}

export function loadReplayBundle(filePath: string = defaultReplayFixturePath): LoadedReplayBundle {
  const raw = readFileSync(filePath, "utf8");
  return loadReplayBundleFromObject(JSON.parse(raw));
}
