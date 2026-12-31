import { invoke, isTauri } from "@tauri-apps/api/core";
import { CONTRACT_VERSION, type RuntimeCommandResult, type RuntimeStatus } from "@studio/contracts";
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
