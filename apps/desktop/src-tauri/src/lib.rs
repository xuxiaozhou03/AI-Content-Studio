use serde::{Deserialize, Serialize};
use std::{
    net::{SocketAddr, TcpListener, TcpStream},
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tauri::{Manager, State};
use uuid::Uuid;
const CONTRACT: &str = "1.0.0";
#[derive(Default)]
struct RuntimeProcess(Mutex<RuntimeProcessState>);
#[derive(Default)]
struct RuntimeProcessState {
    child: Option<Child>,
    token: Option<String>,
    port: Option<u16>,
}
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct RuntimeHealth {
    status: String,
    service: String,
    version: String,
    contract_version: String,
    platform: String,
    architecture: String,
    process_id: u32,
}
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct RuntimeStatus {
    state: String,
    message: String,
    health: Option<RuntimeHealth>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RuntimeCommandResult {
    success: bool,
    status: RuntimeStatus,
}
fn stopped(message: &str) -> RuntimeStatus {
    RuntimeStatus {
        state: "stopped".into(),
        message: message.into(),
        health: None,
    }
}
fn reserve_port() -> std::io::Result<u16> {
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    Ok(listener.local_addr()?.port())
}

fn health(port: u16, token: &str) -> Option<RuntimeHealth> {
    use std::io::{Read, Write};
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut s = TcpStream::connect_timeout(&addr, Duration::from_millis(350)).ok()?;
    s.set_read_timeout(Some(Duration::from_millis(500))).ok()?;
    write!(
        s,
        "GET /health HTTP/1.0\r\nHost: 127.0.0.1\r\nAuthorization: Bearer {}\r\n\r\n",
        token
    )
    .ok()?;
    let mut response = String::new();
    s.read_to_string(&mut response).ok()?;
    let body = response.split("\r\n\r\n").nth(1)?;
    let v: serde_json::Value = serde_json::from_str(body).ok()?;
    if v.get("contractVersion")?.as_str()? != CONTRACT {
        return None;
    }
    Some(RuntimeHealth {
        status: v.get("status")?.as_str()?.into(),
        service: v.get("service")?.as_str()?.into(),
        version: v.get("version")?.as_str()?.into(),
        contract_version: CONTRACT.into(),
        platform: v.get("platform")?.as_str()?.into(),
        architecture: v.get("architecture")?.as_str()?.into(),
        process_id: v.get("processId")?.as_u64()? as u32,
    })
}
#[tauri::command]
fn runtime_status(process: State<'_, RuntimeProcess>) -> RuntimeStatus {
    let mut guard = process.0.lock().expect("runtime mutex poisoned");
    if let (Some(token), Some(port)) = (guard.token.as_deref(), guard.port) {
        if let Some(h) = health(port, token) {
            return RuntimeStatus {
                state: "running".into(),
                message: "本地运行时已连接。".into(),
                health: Some(h),
            };
        }
    }
    if let Some(child) = guard.child.as_mut() {
        if child.try_wait().ok().flatten().is_some() {
            guard.child = None;
            guard.token = None;
            guard.port = None;
        } else {
            return RuntimeStatus {
                state: "starting".into(),
                message: "本地运行时进程正在启动。".into(),
                health: None,
            };
        }
    }
    stopped("本地运行时尚未启动。")
}
#[tauri::command]
fn runtime_start(
    app: tauri::AppHandle,
    process: State<'_, RuntimeProcess>,
    contract_version: String,
) -> RuntimeCommandResult {
    if contract_version != CONTRACT {
        return RuntimeCommandResult {
            success: false,
            status: RuntimeStatus {
                state: "error".into(),
                message: "前后端契约版本不匹配。".into(),
                health: None,
            },
        };
    }
    let mut guard = process.0.lock().expect("runtime mutex poisoned");
    if let (Some(token), Some(port)) = (guard.token.as_deref(), guard.port) {
        if let Some(h) = health(port, token) {
            return RuntimeCommandResult {
                success: true,
                status: RuntimeStatus {
                    state: "running".into(),
                    message: "本地运行时已连接。".into(),
                    health: Some(h),
                },
            };
        }
    }
    if let Some(child) = guard.child.as_mut() {
        if child.try_wait().ok().flatten().is_none() {
            return RuntimeCommandResult {
                success: true,
                status: RuntimeStatus {
                    state: "starting".into(),
                    message: "本地运行时正在启动。".into(),
                    health: None,
                },
            };
        }
        guard.child = None;
        guard.token = None;
        guard.port = None;
    }
    let dir = if cfg!(debug_assertions) {
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../runtime")
    } else {
        match app.path().resource_dir() {
            Ok(p) => p.join("runtime"),
            Err(e) => {
                return RuntimeCommandResult {
                    success: false,
                    status: RuntimeStatus {
                        state: "error".into(),
                        message: format!("无法定位运行时资源：{e}"),
                        health: None,
                    },
                }
            }
        }
    };
    let port = match reserve_port() {
        Ok(port) => port,
        Err(error) => {
            return RuntimeCommandResult {
                success: false,
                status: RuntimeStatus {
                    state: "error".into(),
                    message: format!("无法分配本地 Runtime 端口：{error}"),
                    health: None,
                },
            };
        }
    };
    let token = Uuid::new_v4().to_string();
    let python = std::env::var("AI_CONTENT_STUDIO_PYTHON").unwrap_or_else(|_| "python3".into());
    match Command::new(python)
        .args(["-m", "runtime"])
        .current_dir(&dir)
        .env("PYTHONPATH", &dir)
        .env("AI_CONTENT_STUDIO_PORT", port.to_string())
        .env("AI_CONTENT_STUDIO_TOKEN", &token)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
    {
        Ok(child) => {
            guard.child = Some(child);
            guard.token = Some(token.clone());
            guard.port = Some(port);
            drop(guard);
            let deadline = Instant::now() + Duration::from_secs(8);
            while Instant::now() < deadline {
                if let Some(h) = health(port, &token) {
                    return RuntimeCommandResult {
                        success: true,
                        status: RuntimeStatus {
                            state: "running".into(),
                            message: "本地运行时启动成功。".into(),
                            health: Some(h),
                        },
                    };
                }
                let mut guard = process.0.lock().expect("runtime mutex poisoned");
                let child_status = guard.child.as_mut().map(|child| child.try_wait());
                match child_status {
                    Some(Ok(Some(status))) => {
                        guard.child = None;
                        guard.token = None;
                        guard.port = None;
                        return RuntimeCommandResult {
                            success: false,
                            status: RuntimeStatus {
                                state: "error".into(),
                                message: format!("本地 Runtime 进程提前退出：{status}"),
                                health: None,
                            },
                        };
                    }
                    Some(Err(error)) => {
                        return RuntimeCommandResult {
                            success: false,
                            status: RuntimeStatus {
                                state: "error".into(),
                                message: format!("无法检查本地 Runtime 进程状态：{error}"),
                                health: None,
                            },
                        };
                    }
                    Some(Ok(None)) | None => {}
                }
                drop(guard);
                thread::sleep(Duration::from_millis(150));
            }
            let mut guard = process.0.lock().expect("runtime mutex poisoned");
            if let Some(mut child) = guard.child.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
            guard.token = None;
            guard.port = None;
            RuntimeCommandResult {
                success: false,
                status: RuntimeStatus {
                    state: "error".into(),
                    message: "运行时启动超时，已清理子进程。请检查 Python 3 环境及本机回环网络。"
                        .into(),
                    health: None,
                },
            }
        }
        Err(e) => RuntimeCommandResult {
            success: false,
            status: RuntimeStatus {
                state: "error".into(),
                message: format!("启动 Python Runtime 失败：{e}"),
                health: None,
            },
        },
    }
}
#[tauri::command]
fn runtime_stop(process: State<'_, RuntimeProcess>) -> RuntimeCommandResult {
    let mut guard = process.0.lock().expect("runtime mutex poisoned");
    if let Some(mut child) = guard.child.take() {
        let _ = child.kill();
        let _ = child.wait();
    }
    let token = guard.token.take();
    let port = guard.port.take();
    drop(guard);
    let h = token
        .as_deref()
        .zip(port)
        .and_then(|(token, port)| health(port, token));
    let status = if h.is_none() {
        stopped("本地运行时已停止。")
    } else {
        RuntimeStatus {
            state: "error".into(),
            message: "本地运行时停止后仍可响应健康检查。".into(),
            health: h,
        }
    };
    RuntimeCommandResult {
        success: status.state == "stopped",
        status,
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AgentRunRequest {
    provider: Option<String>,
    prompt: String,
    context: Option<String>,
}

fn runtime_request(
    port: u16,
    token: &str,
    method: &str,
    path: &str,
    payload: Option<serde_json::Value>,
) -> Result<serde_json::Value, String> {
    use std::io::{Read, Write};

    let has_payload = payload.is_some();
    let body = payload
        .map(|value| serde_json::to_vec(&value))
        .transpose()
        .map_err(|error| format!("无法编码 Agent 请求：{error}"))?
        .unwrap_or_default();
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = TcpStream::connect_timeout(&addr, Duration::from_secs(2))
        .map_err(|error| format!("无法连接本地 Runtime：{error}"))?;
    stream
        .set_read_timeout(Some(Duration::from_secs(100)))
        .map_err(|error| format!("无法设置 Runtime 读取超时：{error}"))?;
    stream
        .set_write_timeout(Some(Duration::from_secs(5)))
        .map_err(|error| format!("无法设置 Runtime 写入超时：{error}"))?;

    let request_head = format!(
        concat!(
            "{method} {path} HTTP/1.0\r\n",
            "Host: 127.0.0.1\r\n",
            "Authorization: Bearer {token}\r\n",
            "Connection: close\r\n"
        )
    );
    stream
        .write_all(request_head.as_bytes())
        .map_err(|error| format!("无法写入 Runtime 请求：{error}"))?;
    if has_payload {
        write!(
            stream,
            "Content-Type: application/json\r\nContent-Length: {}\r\n",
            body.len()
        )
        .map_err(|error| format!("无法写入 Runtime 请求头：{error}"))?;
    }
    stream
        .write_all(b"\r\n")
        .and_then(|_| stream.write_all(&body))
        .map_err(|error| format!("无法发送 Runtime 请求：{error}"))?;

    let mut response = Vec::new();
    stream
        .read_to_end(&mut response)
        .map_err(|error| format!("读取 Runtime 响应失败：{error}"))?;
    let response = String::from_utf8(response)
        .map_err(|error| format!("Runtime 响应不是有效 UTF-8：{error}"))?;
    let response_body = response
        .split_once("\r\n\r\n")
        .map(|(_, body)| body)
        .ok_or_else(|| "Runtime 响应缺少 HTTP 正文。".to_string())?;
    serde_json::from_str(response_body)
        .map_err(|error| format!("Runtime 响应不是有效 JSON：{error}"))
}

fn runtime_connection(process: &RuntimeProcess) -> Result<(u16, String), String> {
    let guard = process
        .0
        .lock()
        .map_err(|_| "Runtime 状态锁不可用。".to_string())?;
    let (port, token) = guard
        .port
        .zip(guard.token.clone())
        .ok_or_else(|| "本地 Runtime 尚未启动，请先启动 Runtime。".to_string())?;
    if health(port, &token).is_none() {
        return Err("本地 Runtime 当前不可用，请重启 Runtime 后重试。".into());
    }
    Ok((port, token))
}

#[tauri::command]
fn runtime_agent_providers(
    process: State<'_, RuntimeProcess>,
) -> Result<serde_json::Value, String> {
    let (port, token) = runtime_connection(&process)?;
    runtime_request(port, &token, "GET", "/v1/agent/providers", None)
}

#[tauri::command]
fn runtime_agent_run(
    process: State<'_, RuntimeProcess>,
    request: AgentRunRequest,
) -> Result<serde_json::Value, String> {
    let (port, token) = runtime_connection(&process)?;
    let payload = serde_json::json!({
        "provider": request.provider,
        "prompt": request.prompt,
        "context": request.context.unwrap_or_default(),
    });
    runtime_request(port, &token, "POST", "/v1/agent/run", Some(payload))
}

pub fn run() {
    tauri::Builder::default()
        .manage(RuntimeProcess::default())
        .invoke_handler(tauri::generate_handler![
            runtime_status,
            runtime_start,
            runtime_stop,
            runtime_agent_providers,
            runtime_agent_run
        ])
        .build(tauri::generate_context!())
        .expect("error while building AI Content Studio")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                let state = app.state::<RuntimeProcess>();
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut child) = guard.child.take() {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                    guard.token = None;
                    guard.port = None;
                };
            }
        });
}
