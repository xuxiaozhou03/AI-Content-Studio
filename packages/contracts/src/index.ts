export const CONTRACT_VERSION = "1.0.0" as const;
export interface RuntimeHealth {
  status: "ok";
  service: "ai-content-studio-runtime";
  version: string;
  contractVersion: typeof CONTRACT_VERSION;
  platform: string;
  architecture: string;
  processId: number;
}
export interface RuntimeStatus {
  state: "stopped" | "starting" | "running" | "error" | "unavailable";
  message: string;
  health?: RuntimeHealth;
}
export interface RuntimeCommandResult {
  success: boolean;
  status: RuntimeStatus;
}
export function isRuntimeHealth(value: unknown): value is RuntimeHealth {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.status === "ok" &&
    v.service === "ai-content-studio-runtime" &&
    typeof v.version === "string" &&
    v.contractVersion === CONTRACT_VERSION &&
    typeof v.platform === "string" &&
    typeof v.architecture === "string" &&
    typeof v.processId === "number"
  );
}

export type AgentProviderId = "anthropic" | "openai";

export interface AgentProvider {
  id: AgentProviderId;
  name: string;
  installed: boolean;
  authenticated: boolean | null;
  credentialConfigured: boolean;
  capabilities: string[];
  executable: boolean;
  model: string;
}

export interface AgentProvidersResponse {
  providers: AgentProvider[];
}

export interface AgentRunRequest {
  provider: AgentProviderId;
  prompt: string;
  context: string;
}

export interface AgentRunResponse {
  requestId: string;
  status: "completed";
  provider: AgentProviderId;
  model: string;
  assistantMessage: string;
  applied: false;
}

export interface AgentRuntimeError {
  error: {
    code: string;
    message: string;
  };
}


export interface MediaFrameInput {
  timestampMs: number;
  dataUrl: string;
}

export interface MediaUnderstandingRequest {
  provider: AgentProviderId;
  context: string;
  frames: MediaFrameInput[];
}

export type MediaNarrativeRole =
  | "opening"
  | "evidence"
  | "emotion"
  | "transition"
  | "ending"
  | "atmosphere"
  | "unknown";

export interface MediaUnderstandingAnalysis {
  shotSummary: string;
  subjects: string[];
  actions: string[];
  visualDetails: string[];
  narrativeRoles: MediaNarrativeRole[];
  confidence: number;
  evidence: string[];
}

export interface MediaUnderstandingResponse {
  requestId: string;
  status: "completed";
  provider: AgentProviderId;
  model: string;
  frameTimestampsMs: number[];
  analysis: MediaUnderstandingAnalysis;
  applied: false;
}
