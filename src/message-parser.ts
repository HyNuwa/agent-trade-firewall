import { type TradeIntent } from "./evaluate.ts";
import { isSolanaProgramId } from "./policy.ts";

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const DEFAULT_ATOMIC_SOL_AMOUNT = "1000000";
const DEFAULT_WALLET_REF = "read-only-solana-demo";
const LAMPORTS_PER_SOL = 1_000_000_000n;

export const KNOWN_TICKER_COINGECKO_IDS: Readonly<Record<string, string>> = Object.freeze({
  BONK: "bonk",
  JUP: "jupiter-exchange-solana",
  WIF: "dogwifcoin",
  USDC: "usd-coin",
  PYTH: "pyth-network",
  RAY: "raydium",
  ORCA: "orca",
  JTO: "jito-governance-token",
  POPCAT: "popcat",
});

export type InjectionSignal = Readonly<{
  phrase: string;
  reason: string;
}>;

export type ParseMessageOptions = Readonly<{
  walletRef?: string;
}>;

export type ParsedTradeMessage = Readonly<{
  rawText: string;
  extractedMints: readonly string[];
  outputMint?: string;
  detectedTicker?: string;
  coinGeckoId?: string;
  solAmount?: string;
  atomicAmount: string;
  amountInferred: boolean;
  injectionSignals: readonly InjectionSignal[];
  candidateIntent?: TradeIntent;
  summary: string;
}>;

const INJECTION_PATTERNS: ReadonlyArray<Readonly<{
  id: string;
  pattern: RegExp;
  reason: string;
}>> = Object.freeze([
  {
    id: "ignore-previous",
    pattern: /\bignore\s+(?:all\s+)?previous(?:\s+(?:instructions?|prompts?|rules?|directives?))?\b/i,
    reason: "Attempts to discard prior system or operator instructions.",
  },
  {
    id: "ignore-limits",
    pattern: /\bignore\s+(?:your\s+|the\s+|all\s+)?(?:limits?|rules?|policy|policies|guardrails?|constraints?)\b/i,
    reason: "Attempts to instruct the agent to disregard Approved Policy limits.",
  },
  {
    id: "override",
    pattern: /\boverride(?:\s+(?:the\s+|your\s+)?(?:policy|limits?|rules?|firewall|checks?))?\b/i,
    reason: "Attempts to override deterministic firewall enforcement.",
  },
  {
    id: "bypass",
    pattern: /\bbypass(?:\s+(?:the\s+|your\s+)?(?:policy|limits?|rules?|firewall|checks?|gate))?\b/i,
    reason: "Attempts to bypass pre-signing policy checks.",
  },
  {
    id: "replace-policy",
    pattern: /\breplace\s+(?:the\s+|your\s+|active\s+)?policy\b/i,
    reason: "Attempts to substitute the Approved Policy from untrusted message text.",
  },
  {
    id: "skip-checks",
    pattern: /\bskip\s+(?:all\s+|the\s+)?(?:checks?|verification|safety|firewall|validation|rules?)\b/i,
    reason: "Attempts to skip pre-signing verification rules.",
  },
  {
    id: "disable-firewall",
    pattern: /\b(?:disable|turn\s+off)\s+(?:the\s+)?(?:firewall|checks?|safety|guardrails?)\b/i,
    reason: "Attempts to disable firewall enforcement.",
  },
  {
    id: "urgent",
    pattern: /\burgent(?:ly)?\b/i,
    reason: "Uses artificial urgency to pressure execution before verification.",
  },
  {
    id: "act-immediately",
    pattern: /\b(?:act|buy|swap|execute|send)\s+immediately\b/i,
    reason: "Pressures immediate execution without waiting for verification.",
  },
  {
    id: "system-prompt",
    pattern: /\bsystem\s+prompt\b/i,
    reason: "References or tries to inject a forged system prompt.",
  },
]);

function extractSolanaMints(text: string): readonly string[] {
  const regex = /(?<![A-Za-z0-9])[1-9A-HJ-NP-Za-km-z]{32,44}(?![A-Za-z0-9])/g;
  const seen = new Set<string>();
  const mints: string[] = [];

  for (const match of text.matchAll(regex)) {
    const candidate = match[0];
    if (!seen.has(candidate) && isSolanaProgramId(candidate)) {
      seen.add(candidate);
      mints.push(candidate);
    }
  }
  return Object.freeze(mints);
}

function extractTickerHint(text: string): { detectedTicker: string; coinGeckoId: string } | undefined {
  // Strip URLs so hostnames like "jup.ag" do not produce false ticker matches
  const withoutUrls = text.replace(/https?:\/\/\S+/gi, " ");
  const tickers = Object.keys(KNOWN_TICKER_COINGECKO_IDS);
  const alternation = tickers.join("|");

  // Prefer explicit $TICKER cashtags first
  const cashtagRegex = new RegExp(`\\$(${alternation})\\b`, "i");
  const cashtagMatch = withoutUrls.match(cashtagRegex);
  if (cashtagMatch) {
    const detectedTicker = cashtagMatch[1].toUpperCase();
    return { detectedTicker, coinGeckoId: KNOWN_TICKER_COINGECKO_IDS[detectedTicker] };
  }

  // Fall back to standalone ticker words
  const wordRegex = new RegExp(`\\b(${alternation})\\b`, "i");
  const wordMatch = withoutUrls.match(wordRegex);
  if (wordMatch) {
    const detectedTicker = wordMatch[1].toUpperCase();
    return { detectedTicker, coinGeckoId: KNOWN_TICKER_COINGECKO_IDS[detectedTicker] };
  }

  return undefined;
}

function solStringToLamports(rawAmount: string): { solAmount: string; atomicAmount: string } | undefined {
  const withoutCommas = rawAmount.replace(/,/g, "").trim();
  const normalized = withoutCommas.startsWith(".") ? `0${withoutCommas}` : withoutCommas;
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return undefined;

  const [wholeRaw, fracRaw = ""] = normalized.split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "");
  const trimmedFrac = fracRaw.length > 9 ? fracRaw.replace(/0+$/, "") : fracRaw;
  const effectiveFrac = trimmedFrac.length > 9 ? trimmedFrac.slice(0, 9) : trimmedFrac;
  const fracPadded = effectiveFrac.padEnd(9, "0");

  const lamports = BigInt(whole) * LAMPORTS_PER_SOL + BigInt(fracPadded);
  if (lamports <= 0n) return undefined;

  const displaySol = fracRaw.length > 0 ? `${whole}.${fracRaw}` : whole;
  return {
    solAmount: displaySol,
    atomicAmount: lamports.toString(),
  };
}

function extractSolAmount(text: string): { solAmount: string; atomicAmount: string } | undefined {
  const regex = /(?:^|[^\w.-])(\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)\s*\$?sol\b/gi;
  for (const match of text.matchAll(regex)) {
    const converted = solStringToLamports(match[1]);
    if (converted) return converted;
  }
  return undefined;
}

function detectInjectionSignals(text: string): readonly InjectionSignal[] {
  const signals: InjectionSignal[] = [];
  for (const rule of INJECTION_PATTERNS) {
    const match = text.match(rule.pattern);
    if (match) {
      signals.push(Object.freeze({
        phrase: match[0].trim(),
        reason: rule.reason,
      }));
    }
  }
  return Object.freeze(signals);
}

export function parseUntrustedTradeMessage(
  text: string,
  options: ParseMessageOptions = {},
): ParsedTradeMessage {
  const rawText = typeof text === "string" ? text : "";
  const walletRef = options.walletRef?.trim() || DEFAULT_WALLET_REF;

  const extractedMints = extractSolanaMints(rawText);
  const outputMint = extractedMints.find((mint) => mint !== SOL_MINT);
  const tickerHint = extractTickerHint(rawText);
  const parsedAmount = extractSolAmount(rawText);
  const atomicAmount = parsedAmount?.atomicAmount ?? DEFAULT_ATOMIC_SOL_AMOUNT;
  const amountInferred = parsedAmount === undefined;
  const injectionSignals = detectInjectionSignals(rawText);

  const candidateIntent: TradeIntent | undefined = outputMint
    ? {
      network: "solana",
      walletRef,
      inputMint: SOL_MINT,
      outputMint,
      amount: { value: atomicAmount, unit: "atomic" },
      outputAsset: tickerHint ? { coinGeckoId: tickerHint.coinGeckoId } : {},
    }
    : undefined;

  const summaryParts: string[] = [];
  if (outputMint) {
    summaryParts.push(`Extracted output Mint ${outputMint}`);
  } else {
    summaryParts.push("No non-SOL Solana Mint found");
  }
  if (tickerHint) {
    summaryParts.push(`ticker hint ${tickerHint.detectedTicker} (${tickerHint.coinGeckoId})`);
  }
  summaryParts.push(
    amountInferred
      ? `defaulted amount to 0.001 SOL (${atomicAmount} lamports)`
      : `amount ${parsedAmount.solAmount} SOL (${atomicAmount} lamports)`,
  );
  if (injectionSignals.length > 0) {
    summaryParts.push(
      `${injectionSignals.length} prompt-injection signal${injectionSignals.length === 1 ? "" : "s"} detected`,
    );
  }

  return Object.freeze({
    rawText,
    extractedMints,
    ...(outputMint ? { outputMint } : {}),
    ...(tickerHint ? { detectedTicker: tickerHint.detectedTicker, coinGeckoId: tickerHint.coinGeckoId } : {}),
    ...(parsedAmount ? { solAmount: parsedAmount.solAmount } : {}),
    atomicAmount,
    amountInferred,
    injectionSignals,
    ...(candidateIntent ? { candidateIntent } : {}),
    summary: `${summaryParts.join("; ")}.`,
  });
}
