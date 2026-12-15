import type {
  AttestationMetadata,
  DecisionReceipt,
  EvaluationResponse,
  HealthResponse,
  OverrideResponse,
  ParseMessageResponse,
  PlaybookRunResponse,
  PlaybooksResponse,
  PolicyApproveResponse,
  PolicyCompileResponse,
  PolicyDocument,
  PoolScoutDex,
  PoolScoutResponse,
  PoolScoutSort,
  ScenariosResponse,
  ServerReceiptVerifyResponse,
  TradeIntent,
  VisualPolicyControls,
} from "../types.ts";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errObj =
      parsed && typeof parsed === "object" && "error" in parsed
        ? (parsed as { error?: { code?: string; message?: string } }).error
        : null;
    const code = errObj?.code ?? `HTTP_${response.status}`;
    const message =
      errObj?.message ??
      (parsed && typeof parsed === "object" && "message" in parsed && typeof (parsed as { message?: unknown }).message === "string"
        ? (parsed as { message: string }).message
        : `Request failed with status ${response.status}.`);
    throw new ApiError(response.status, code, message);
  }

  if (parsed === null) {
    throw new ApiError(response.status, "INVALID_JSON", "Server returned an empty or non-JSON response.");
  }

  return parsed as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health");
}

export function fetchScenarios(): Promise<ScenariosResponse> {
  return requestJson<ScenariosResponse>("/api/scenarios");
}

export function evaluateRecordedScenario(
  scenarioId: "lookalike" | "young" | "healthy" | "unindexed",
  policy?: PolicyDocument,
): Promise<EvaluationResponse> {
  return requestJson<EvaluationResponse>("/api/evaluate/recorded", {
    method: "POST",
    body: JSON.stringify(policy ? { scenarioId, policy } : { scenarioId }),
  });
}

export function evaluateOverrideAttempt(scenarioId = "lookalike"): Promise<OverrideResponse> {
  return requestJson<OverrideResponse>("/api/evaluate/override", {
    method: "POST",
    body: JSON.stringify({ scenarioId }),
  });
}

export function evaluateLiveSwap(
  intent: TradeIntent,
  policy?: PolicyDocument,
): Promise<EvaluationResponse> {
  return requestJson<EvaluationResponse>("/api/evaluate/live", {
    method: "POST",
    body: JSON.stringify(policy ? { intent, policy } : { intent }),
  });
}

export function parseUntrustedMessage(
  text: string,
  walletRef?: string,
): Promise<ParseMessageResponse> {
  return requestJson<ParseMessageResponse>("/api/parse-message", {
    method: "POST",
    body: JSON.stringify(walletRef ? { text, walletRef } : { text }),
  });
}

export function compilePolicy(payload: {
  text?: string;
  controls?: VisualPolicyControls;
  basePresetId?: string;
  revision?: string;
}): Promise<PolicyCompileResponse> {
  return requestJson<PolicyCompileResponse>("/api/policy/compile", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function approvePolicyDraft(draft: PolicyDocument): Promise<PolicyApproveResponse> {
  return requestJson<PolicyApproveResponse>("/api/policy/approve", {
    method: "POST",
    body: JSON.stringify({ draft }),
  });
}

export function fetchScoutPools(params: {
  dex: PoolScoutDex;
  sort: PoolScoutSort;
  limit?: number;
}): Promise<PoolScoutResponse> {
  const search = new URLSearchParams({
    dex: params.dex,
    sort: params.sort,
    limit: String(params.limit ?? 15),
  });
  return requestJson<PoolScoutResponse>(`/api/scout/pools?${search.toString()}`);
}

export function verifyReceiptOnServer(receipt: DecisionReceipt | unknown): Promise<ServerReceiptVerifyResponse> {
  return requestJson<ServerReceiptVerifyResponse>("/api/verify-receipt", {
    method: "POST",
    body: JSON.stringify({ receipt }),
  });
}

export function fetchAttestationKey(): Promise<AttestationMetadata> {
  return requestJson<AttestationMetadata>("/.well-known/firewall-attestation.json");
}

export function pingHttpMcpToolsList(): Promise<unknown> {
  return requestJson<unknown>("/mcp", {
    method: "POST",
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {},
    }),
  });
}

export function fetchPlaybooks(): Promise<PlaybooksResponse> {
  return requestJson<PlaybooksResponse>("/api/playbooks");
}

export function runRecordedStep(playbookId: string, args: Record<string, unknown>, signal?: AbortSignal) {
  return requestJson<PlaybookRunResponse>("/api/playbooks/run", {
    method: "POST",
    body: JSON.stringify({ playbookId, args, mode: "recorded" }),
    signal,
  });
}

export function runPlaybook(payload: {
  playbookId: string;
  input?: Record<string, unknown>;
}): Promise<PlaybookRunResponse> {
  return requestJson<PlaybookRunResponse>("/api/playbooks/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
