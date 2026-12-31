import {invoke,isTauri} from "@tauri-apps/api/core";
import {CONTRACT_VERSION,isRuntimeHealth,type RuntimeCommandResult,type RuntimeStatus} from "@studio/contracts";
const unavailable:RuntimeStatus={state:"unavailable",message:"请在桌面应用中启动本地运行时。"};
export async function getRuntimeStatus():Promise<RuntimeStatus>{
 if(isTauri()){try{return await invoke<RuntimeStatus>("runtime_status");}catch{return {state:"error",message:"无法读取桌面运行时状态。"};}}
 try{const response=await fetch("http://127.0.0.1:8765/health",{signal:AbortSignal.timeout(1500)});const data:unknown=await response.json();if(!response.ok||!isRuntimeHealth(data))return {state:"error",message:"运行时健康检查或契约版本校验失败。"};return {state:"running",message:"本地运行时已连接（浏览器开发模式）。",health:data};}catch{return unavailable;}
}
export async function startRuntime():Promise<RuntimeCommandResult>{if(!isTauri())return {success:false,status:unavailable};return invoke<RuntimeCommandResult>("runtime_start",{contractVersion:CONTRACT_VERSION});}
export async function stopRuntime():Promise<RuntimeCommandResult>{if(!isTauri())return {success:false,status:unavailable};return invoke<RuntimeCommandResult>("runtime_stop");}
