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
  const snapshotsByCoinGeckoId = new Map<string, FixtureSnapshot>();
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
    if (!isPlainObject(raw.intent) || !isPlainObject(raw.intent.outputAsset)) {
      throw new TypeError(`Replay bundle ${path}.intent: expected a Trade Intent object.`);
    }
    const coinGeckoId = requireNonEmptyText(
      raw.intent.outputAsset.coinGeckoId,
      `${path}.intent.outputAsset.coinGeckoId`,
    );
    if (snapshotsByCoinGeckoId.has(coinGeckoId)) {
      throw new TypeError(
        `Replay bundle ${path}.intent.outputAsset.coinGeckoId: duplicate fixture for "${coinGeckoId}".`,
      );
    }
    if (!isPlainObject(raw.snapshot)) {
      throw new TypeError(`Replay bundle ${path}.snapshot: expected a FixtureSnapshot object.`);
    }
    const scenario = Object.freeze({
      id,
      description,
      intent: raw.intent as TradeIntent,
      snapshot: raw.snapshot as FixtureSnapshot,
    });
    snapshotsByCoinGeckoId.set(coinGeckoId, scenario.snapshot);
    return scenario;
  });

  return Object.freeze({
    getActivePolicy: lifecycle.getActivePolicy,
    policy,
    scenarios: Object.freeze(scenarios),
    resolveSnapshot(intent: TradeIntent): FixtureSnapshot | undefined {
      return snapshotsByCoinGeckoId.get(intent.outputAsset.coinGeckoId);
    },
  });
}

export function loadReplayBundle(filePath: string = defaultReplayFixturePath): LoadedReplayBundle {
  const raw = readFileSync(filePath, "utf8");
  return loadReplayBundleFromObject(JSON.parse(raw));
}
