import { priceField, pricingLocator, type CoinGeckoPricingClient } from "./coingecko-pricing.ts";
import { type CoinGeckoClient } from "./coingecko.ts";
import { type EvidenceSnapshot, type SimulationResult, type TradeIntent } from "./evaluate.ts";
import { buildPath, routeField, type JupiterClient } from "./jupiter.ts";
import { unavailable, type Retrieved } from "./provider-json.ts";
import { simulationOperation, type SolanaRpcClient } from "./solana-rpc.ts";

export type MarketClients = { jupiter: JupiterClient; pricing: CoinGeckoPricingClient };

type Fraction = { numerator: bigint; denominator: bigint };
const microUsd = 1_000_000n;

function microUsdPerToken(price: string): Fraction | undefined {
  const match = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(price);
  if (!match || price.length > 128) return;
  const [, whole, fraction = "", exponent = "0"] = match;
  const scale = Number(exponent) - fraction.length;
  const numerator = BigInt(whole + fraction) * microUsd;
  if (numerator === 0n || Math.abs(scale) > 128) return;
  return scale >= 0 ? { numerator: numerator * 10n ** BigInt(scale), denominator: 1n }
    : { numerator, denominator: 10n ** BigInt(-scale) };
}

function positiveValue(value: bigint, reason: string) {
  return value > 0n ? { status: "observed" as const, value: value.toString() } : unavailable(reason);
}

function inUnit<Unit extends string>(value: ReturnType<typeof positiveValue>, unit: Unit) {
  return value.status === "observed" ? { ...value, unit } : value;
}

function exactPrice({ numerator, denominator }: Fraction) {
  const rounded = (numerator + denominator / 2n) / denominator;
  let divisor = numerator;
  let remainder = denominator;
  while (remainder !== 0n) [divisor, remainder] = [remainder, divisor % remainder];
  const exactValue = { numerator: (numerator / divisor).toString(), denominator: (denominator / divisor).toString() };
  return { status: "observed" as const,
    value: rounded > 0n ? rounded.toString() : `${exactValue.numerator}/${exactValue.denominator}`, exactValue };
}

function unavailableReason(result: Retrieved<unknown> | undefined, missing: string) {
  return result?.status === "unavailable" ? result.reason : missing;
}

export function simulationEvidence(
  intent: TradeIntent, candidate: EvidenceSnapshot["candidate"], observation: Retrieved<SimulationResult>,
): NonNullable<EvidenceSnapshot["simulation"]> {
  const { retrievedAt, ...result } = observation;
  return {
    subject: {
      ...candidate.subject, inputMint: intent.inputMint, outputMint: intent.outputMint, inputAmountAtomic: intent.amount.value,
    },
    source: { provider: "Solana RPC", locator: simulationOperation, field: "result.context.slot, result.value" },
    provenance: candidate.provenance, timestamp: { meaning: "retrieved-at", value: retrievedAt },
    ...result,
  };
}

export async function gatherMarket(
  intent: TradeIntent, { jupiter, pricing }: MarketClients, allowedVenues?: readonly string[],
  poolClient?: Pick<CoinGeckoClient, "getRoutePools">,
  simulation?: { rpc?: SolanaRpcClient; mode: "live" | "recorded" },
) {
  const { network, inputMint, outputMint, amount: { value: inputAmountAtomic } } = intent;
  const mints = [...new Set([inputMint, outputMint])];
  const [build, prices, decimals] = await Promise.all([
    jupiter.build(intent, allowedVenues).then(async (result) => {
      const { instructions, route } = result;
      const [pools, simulated] = await Promise.all([
        poolClient && route.status === "observed" ? poolClient.getRoutePools(outputMint, route.value) : undefined,
        simulation && (simulation.mode === "recorded"
          ? { ...unavailable("Solana RPC simulation is not available in recorded mode."), retrievedAt: instructions.retrievedAt }
          : !simulation.rpc
            ? { ...unavailable("Solana RPC simulation is not configured."), retrievedAt: instructions.retrievedAt }
            : instructions.status === "unavailable" ? instructions
              : !instructions.value.transaction
                ? { ...unavailable("Unsigned Jupiter transaction material is missing."), retrievedAt: instructions.retrievedAt }
                : simulation.rpc.simulate(instructions.value.transaction)),
      ]);
      return { ...result, pools, simulated };
    }),
    pricing.getPrices(mints), pricing.getDecimals(mints),
  ]);
  const { quote: builtQuote, instructions, route, pools, simulated, requestedVenues } = build;
  const input = prices.get(inputMint);
  const output = prices.get(outputMint);
  const inputDecimals = decimals.get(inputMint);
  const outputDecimals = decimals.get(outputMint);
  const locator = pricingLocator(mints);
  const fromPrice = (mint: string) => ({ provider: "CoinGecko", locator, field: priceField(mint) }) as const;
  const pair = { network, inputMint, outputMint, inputAmountAtomic };
  const fromBuild = { provider: "Jupiter", locator: buildPath } as const;

  function price(result: Retrieved<string> | undefined): Fraction | { reason: string } {
    return result?.status === "observed"
      ? microUsdPerToken(result.value) ?? { reason: "CoinGecko token price is not a positive USD decimal." }
      : { reason: unavailableReason(result, "CoinGecko token price is missing for the Mint.") };
  }

  const outputPrice = price(output);
  const reference = "reason" in outputPrice ? unavailable(outputPrice.reason)
    : exactPrice(outputPrice);
  const inputPrice = price(input);
  const order = "reason" in inputPrice ? inputPrice : inputDecimals?.status !== "observed"
    ? { reason: unavailableReason(inputDecimals, "CoinGecko input Mint decimals are missing.") }
    : {
      numerator: BigInt(inputAmountAtomic) * inputPrice.numerator,
      denominator: 10n ** BigInt(inputDecimals.value) * inputPrice.denominator,
    };
  const valuation = "reason" in order ? unavailable(order.reason)
    : positiveValue((order.numerator + order.denominator - 1n) / order.denominator, "The order value is not positive.");
  const quote = builtQuote.status === "unavailable" ? unavailable(builtQuote.reason)
    : instructions.status === "unavailable" ? unavailable(instructions.reason)
    : "reason" in order ? unavailable(order.reason)
    : outputDecimals?.status !== "observed"
      ? unavailable(unavailableReason(outputDecimals, "CoinGecko output Mint decimals are missing."))
      : exactPrice({
        numerator: order.numerator * 10n ** BigInt(outputDecimals.value),
        denominator: order.denominator * BigInt(builtQuote.value),
      });

  return (fallbackCandidate: EvidenceSnapshot["candidate"]) => {
    const { provenance } = fallbackCandidate;
    const timestamp = (value: string) => ({ meaning: "retrieved-at", value }) as const;
    const candidate = instructions.status === "observed" ? {
      ...fallbackCandidate,
      source: fromBuild,
      subject: { network, candidateRef: instructions.value.candidateRef },
      timestamp: timestamp(instructions.retrievedAt),
    } : fallbackCandidate;
    const quoteAt = quote.status === "observed" && input && input.retrievedAt < builtQuote.retrievedAt
      ? input.retrievedAt : builtQuote.retrievedAt;
    const referenceAt = output?.retrievedAt ?? fallbackCandidate.timestamp.value;
    return {
      candidate,
      ...(simulated ? { simulation: simulationEvidence(intent, candidate, simulated) } : {}),
      ...(poolClient ? {
        route: {
          subject: { ...pair, candidateRef: candidate.subject.candidateRef },
          source: { ...fromBuild, field: routeField },
          provenance, timestamp: timestamp(route.retrievedAt),
          ...(route.status === "observed"
            ? { status: "observed", value: route.value.map(({ poolAddress }) => poolAddress), unit: "solana-pool-addresses" }
            : unavailable(route.reason)),
        },
        ...pools,
      } : {}),
      programs: {
        subject: candidate.subject, source: fromBuild, provenance, timestamp: timestamp(instructions.retrievedAt),
        ...(requestedVenues ? { requestedVenues } : {}),
        ...(requestedVenues && route.status === "observed"
          ? { routedVenues: route.value.map(({ label }) => label ?? null) } : {}),
        ...(instructions.status === "observed"
          ? { status: "observed", value: instructions.value.programIds, unit: "solana-program-ids", coverage: "complete" }
          : unavailable(instructions.reason)),
      },
      orderValue: {
        subject: { ...candidate.subject, inputMint, inputAmountAtomic }, source: fromPrice(inputMint),
        provenance, timestamp: timestamp(input?.retrievedAt ?? fallbackCandidate.timestamp.value),
        ...inUnit(valuation, "micro-usd"),
      },
      quote: {
        subject: { ...pair, candidateRef: candidate.subject.candidateRef }, source: { ...fromBuild, field: "outAmount" },
        provenance, timestamp: timestamp(quoteAt),
        ...(quote.status === "observed" ? { ...quote, unit: "micro-usd-per-output-token" } : quote),
      },
      referencePrice: {
        subject: pair, source: fromPrice(outputMint), provenance,
        timestamp: timestamp(referenceAt), retrievedAt: referenceAt,
        ...(reference.status === "observed" ? { ...reference, unit: "micro-usd-per-output-token" } : reference),
      },
    } as const satisfies Omit<EvidenceSnapshot, "evaluatedAt">;
  };
}
