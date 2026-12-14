export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const CANONICAL_BONK_MINT = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
export const LOOKALIKE_BONK_MINT = "CK6JS9WUaqo1UTotacuuXB4y3X4QGoHUWktMkgVGY3C6";

export function truncateAddress(value: string, head = 6, tail = 5): string {
  if (!value) return "";
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function formatUsd(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unavailable";
  if (compact) {
    if (Math.abs(value) >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
    if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
    if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Math.abs(value) < 1 ? 4 : 2,
  }).format(value);
}

export function formatSignedUsdString(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  const sign = num > 0 ? "+" : "";
  return `${sign}${formatUsd(num)}`;
}

export function formatSmallPriceUsd(raw: string): string {
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  if (num === 0) return "$0.00";
  if (Math.abs(num) >= 0.01) return formatUsd(num);
  return `$${num.toExponential(3)}`;
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unavailable";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatDurationCompact(ageMs: number | null | undefined): string {
  if (ageMs === null || ageMs === undefined || !Number.isFinite(ageMs) || ageMs < 0) return "Unknown";
  const seconds = Math.floor(ageMs / 1_000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 365) return `${days}d ago`;
  const years = (days / 365).toFixed(1);
  return `${years}y ago`;
}

export function formatDurationThreshold(ms: number): string {
  if (ms < 3_600_000) {
    const mins = Math.round(ms / 60_000);
    return `${mins}m`;
  }
  if (ms < 86_400_000) {
    const hours = Number((ms / 3_600_000).toFixed(1));
    return `${hours}h`;
  }
  const days = Number((ms / 86_400_000).toFixed(1));
  return `${days}d`;
}

export function formatTimestamp(iso: string | undefined): string {
  if (!iso) return "Unavailable";
  const millis = Date.parse(iso);
  if (!Number.isFinite(millis)) return iso;
  return new Date(millis).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

export function solToLamports(solInput: string): string | null {
  const cleaned = solInput.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const normalized = cleaned.startsWith(".") ? `0${cleaned}` : cleaned;
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const [wholeRaw, fracRaw = ""] = normalized.split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "");
  const trimmedFrac = fracRaw.length > 9 ? fracRaw.slice(0, 9) : fracRaw;
  const paddedFrac = trimmedFrac.padEnd(9, "0");
  const lamports = BigInt(whole) * 1_000_000_000n + BigInt(paddedFrac);
  if (lamports <= 0n) return null;
  return lamports.toString();
}

export function lamportsToSol(atomic: string): string {
  if (!/^\d+$/.test(atomic)) return atomic;
  const val = BigInt(atomic);
  const whole = val / 1_000_000_000n;
  const rem = (val % 1_000_000_000n).toString().padStart(9, "0").replace(/0+$/, "");
  return rem ? `${whole}.${rem}` : whole.toString();
}

export function formatObservationValue(value: unknown, unit?: string): string {
  if (value === null || value === undefined) return "Unavailable";
  if (typeof value === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    return value.map((item) => String(item)).join(", ");
  }
  if (typeof value === "object") {
    return JSON.stringify(value);
  }
  const str = String(value);
  if (unit === "micro-usd" && /^\d+$/.test(str)) {
    return formatUsd(Number(str) / 1_000_000);
  }
  if (unit === "percent") {
    return `${str}%`;
  }
  if (unit === "gt-score-points") {
    return `${str} / 100`;
  }
  return unit ? `${str} (${unit})` : str;
}
