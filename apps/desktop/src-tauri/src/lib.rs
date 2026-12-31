use serde::Serialize;
use std::{net::{SocketAddr,TcpStream},process::{Child,Command,Stdio},sync::Mutex,thread,time::{Duration,Instant}};
use tauri::{Manager,State};
const PORT:u16=8765;const CONTRACT:&str="1.0.0";
#[derive(Default)]struct RuntimeProcess(Mutex<Option<Child>>);
#[derive(Serialize,Clone)]#[serde(rename_all="camelCase")]struct RuntimeHealth{status:String,service:String,version:String,contract_version:String,platform:String,architecture:String,process_id:u32}
#[derive(Serialize,Clone)]#[serde(rename_all="camelCase")]struct RuntimeStatus{state:String,message:String,health:Option<RuntimeHealth>}
#[derive(Serialize)]#[serde(rename_all="camelCase")]struct RuntimeCommandResult{success:bool,status:RuntimeStatus}
fn stopped(message:&str)->RuntimeStatus{RuntimeStatus{state:"stopped".into(),message:message.into(),health:None}}
fn health()->Option<RuntimeHealth>{
 use std::io::{Read,Write};let addr=SocketAddr::from(([127,0,0,1],PORT));let mut s=TcpStream::connect_timeout(&addr,Duration::from_millis(350)).ok()?;s.set_read_timeout(Some(Duration::from_millis(500))).ok()?;s.write_all(b"GET /health HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n").ok()?;let mut response=String::new();s.read_to_string(&mut response).ok()?;let body=response.split("\r\n\r\n").nth(1)?;let v:serde_json::Value=serde_json::from_str(body).ok()?;if v.get("contractVersion")?.as_str()?!=CONTRACT{return None;}
 Some(RuntimeHealth{status:v.get("status")?.as_str()?.into(),service:v.get("service")?.as_str()?.into(),version:v.get("version")?.as_str()?.into(),contract_version:CONTRACT.into(),platform:v.get("platform")?.as_str()?.into(),architecture:v.get("architecture")?.as_str()?.into(),process_id:v.get("processId")?.as_u64()? as u32})
}
#[tauri::command]fn runtime_status(process:State<'_,RuntimeProcess>)->RuntimeStatus{
 if let Some(h)=health(){return RuntimeStatus{state:"running".into(),message:"本地运行时已连接。".into(),health:Some(h)};}
 let mut guard=process.0.lock().expect("runtime mutex poisoned");if let Some(child)=guard.as_mut(){if child.try_wait().ok().flatten().is_some(){*guard=None;}else{return RuntimeStatus{state:"starting".into(),message:"本地运行时进程正在启动。".into(),health:None};}}
 stopped("本地运行时尚未启动。")
}
#[tauri::command]fn runtime_start(app:tauri::AppHandle,process:State<'_,RuntimeProcess>,contract_version:String)->RuntimeCommandResult{
 if contract_version!=CONTRACT{return RuntimeCommandResult{success:false,status:RuntimeStatus{state:"error".into(),message:"前后端契约版本不匹配。".into(),health:None}};}
 if let Some(h)=health(){return RuntimeCommandResult{success:true,status:RuntimeStatus{state:"running".into(),message:"本地运行时已连接。".into(),health:Some(h)}};}
 let mut guard=process.0.lock().expect("runtime mutex poisoned");if let Some(child)=guard.as_mut(){if child.try_wait().ok().flatten().is_none(){return RuntimeCommandResult{success:true,status:RuntimeStatus{state:"starting".into(),message:"本地运行时正在启动。".into(),health:None}};}*guard=None;}
 let dir=if cfg!(debug_assertions){std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../runtime")}else{match app.path().resource_dir(){Ok(p)=>p.join("runtime"),Err(e)=>return RuntimeCommandResult{success:false,status:RuntimeStatus{state:"error".into(),message:format!("无法定位运行时资源：{e}"),health:None}}}};
 let python=std::env::var("AI_CONTENT_STUDIO_PYTHON").unwrap_or_else(|_|"python3".into());
 match Command::new(python).args(["-m","runtime"]).current_dir(&dir).env("PYTHONPATH",&dir).env("AI_CONTENT_STUDIO_PORT",PORT.to_string()).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn(){
 Ok(child)=>{*guard=Some(child);drop(guard);let deadline=Instant::now()+Duration::from_secs(8);while Instant::now()<deadline{if let Some(h)=health(){return RuntimeCommandResult{success:true,status:RuntimeStatus{state:"running".into(),message:"本地运行时启动成功。".into(),health:Some(h)}};}thread::sleep(Duration::from_millis(150));}RuntimeCommandResult{success:false,status:RuntimeStatus{state:"error".into(),message:"运行时启动超时。请检查 Python 3 环境及端口 8765。".into(),health:None}}},
 Err(e)=>RuntimeCommandResult{success:false,status:RuntimeStatus{state:"error".into(),message:format!("启动 Python Runtime 失败：{e}"),health:None}}
 }
}
#[tauri::command]fn runtime_stop(process:State<'_,RuntimeProcess>)->RuntimeCommandResult{
 let mut guard=process.0.lock().expect("runtime mutex poisoned");if let Some(mut child)=guard.take(){let _=child.kill();let _=child.wait();}let h=health();let status=if h.is_none(){stopped("本地运行时已停止。")}else{RuntimeStatus{state:"error".into(),message:"端口 8765 仍有运行时响应；该进程并非由当前桌面会话启动。".into(),health:h}};RuntimeCommandResult{success:status.state=="stopped",status}
}
pub fn run(){tauri::Builder::default().manage(RuntimeProcess::default()).invoke_handler(tauri::generate_handler![runtime_status,runtime_start,runtime_stop]).build(tauri::generate_context!()).expect("error while building AI Content Studio").run(|app,event|{if let tauri::RunEvent::Exit=event{let state=app.state::<RuntimeProcess>();if let Ok(mut guard)=state.0.lock(){if let Some(mut child)=guard.take(){let _=child.kill();let _=child.wait();}}}});}
