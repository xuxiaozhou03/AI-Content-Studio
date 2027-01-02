import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  CONTRACT_VERSION,
  type AgentProvidersResponse,
  type AgentRunRequest,
  type AgentRunResponse,
  type AgentRuntimeError,
  type MediaUnderstandingRequest,
  type MediaUnderstandingResponse,
  type OnlineVideoAssetSearchRequest,
  type OnlineVideoAssetSearchResponse,
  type RuntimeCommandResult,
  type RuntimeStatus,
} from "@studio/contracts";

const unavailable: RuntimeStatus = {
  state: "unavailable",
  message: "浏览器预览模式不启动本地运行时，请使用 macOS 桌面应用。",
};

export async function getRuntimeStatus(): Promise<RuntimeStatus> {
  if (!isTauri()) return unavailable;
  try {
    return await invoke<RuntimeStatus>("runtime_status");
  } catch {
    return { state: "error", message: "无法读取桌面运行时状态。" };
  }
}

export async function startRuntime(): Promise<RuntimeCommandResult> {
  if (!isTauri()) return { success: false, status: unavailable };
  return invoke<RuntimeCommandResult>("runtime_start", { contractVersion: CONTRACT_VERSION });
}

export async function stopRuntime(): Promise<RuntimeCommandResult> {
  if (!isTauri()) return { success: false, status: unavailable };
  return invoke<RuntimeCommandResult>("runtime_stop");
}

export async function getAgentProviders(): Promise<AgentProvidersResponse> {
  if (!isTauri()) return { providers: [] };
  return invoke<AgentProvidersResponse>("runtime_agent_providers");
}

export async function runAgent(
  request: AgentRunRequest,
): Promise<AgentRunResponse | AgentRuntimeError> {
  if (!isTauri()) {
    throw new Error("Agent Runtime 仅在桌面应用中可用。");
  }
  return invoke<AgentRunResponse | AgentRuntimeError>("runtime_agent_run", { request });
}

export async function understandMediaFrames(
  request: MediaUnderstandingRequest,
): Promise<MediaUnderstandingResponse | AgentRuntimeError> {
  if (!isTauri()) {
    throw new Error("镜头语义理解仅在桌面应用中可用。");
  }
  return invoke<MediaUnderstandingResponse | AgentRuntimeError>("runtime_media_understand", {
    request,
  });
}

export async function searchOnlineVideoAssets(
  request: OnlineVideoAssetSearchRequest,
): Promise<OnlineVideoAssetSearchResponse> {
  if (!isTauri()) {
    throw new Error("在线素材搜索仅在桌面应用中可用。");
  }
  return invoke<OnlineVideoAssetSearchResponse>("runtime_search_online_video_assets", {
    request,
  });
}
