use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    io::Write,
    net::{SocketAddr, TcpListener, TcpStream},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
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

    let request_head = format!(concat!(
        "{method} {path} HTTP/1.0\r\n",
        "Host: 127.0.0.1\r\n",
        "Authorization: Bearer {token}\r\n",
        "Connection: close\r\n"
    ));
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

const WORKSPACE_FILE: &str = "workspace.json";
const MAX_WORKSPACE_BYTES: u64 = 25 * 1024 * 1024;

fn workspace_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位本地项目数据目录：{error}"))?;
    fs::create_dir_all(&directory).map_err(|error| format!("无法创建本地项目数据目录：{error}"))?;
    Ok(directory.join(WORKSPACE_FILE))
}

#[tauri::command]
fn workspace_load(app: tauri::AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = workspace_file_path(&app)?;
    if !path.exists() {
        return Ok(None);
    }

    let metadata =
        fs::metadata(&path).map_err(|error| format!("无法读取本地项目数据文件信息：{error}"))?;
    if metadata.len() > MAX_WORKSPACE_BYTES {
        return Err("本地项目数据超过 25 MB 安全限制，原始文件未被修改。".into());
    }

    let content = fs::read(&path).map_err(|error| format!("读取本地项目数据失败：{error}"))?;
    let value: serde_json::Value = serde_json::from_slice(&content)
        .map_err(|error| format!("本地项目数据损坏或格式无效：{error}"))?;
    validate_workspace(&value)?;
    Ok(Some(value))
}

fn validate_workspace(value: &serde_json::Value) -> Result<(), String> {
    let valid = value.is_object()
        && value
            .get("schemaVersion")
            .and_then(serde_json::Value::as_u64)
            == Some(1)
        && value
            .get("projects")
            .is_some_and(serde_json::Value::is_array)
        && value
            .get("scriptDocuments")
            .is_some_and(serde_json::Value::is_object)
        && value
            .get("versionHistory")
            .is_some_and(serde_json::Value::is_object);
    if valid {
        Ok(())
    } else {
        Err("本地项目数据版本不兼容或结构无效，原始文件未被修改。".into())
    }
}

#[tauri::command]
fn workspace_save(app: tauri::AppHandle, data: serde_json::Value) -> Result<(), String> {
    validate_workspace(&data)?;
    let content =
        serde_json::to_vec(&data).map_err(|error| format!("无法序列化本地项目数据：{error}"))?;
    if content.len() as u64 > MAX_WORKSPACE_BYTES {
        return Err("本地项目数据超过 25 MB 安全限制，未写入文件。".into());
    }

    let path = workspace_file_path(&app)?;
    let temporary = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let write_result = (|| -> Result<(), String> {
        let mut file = File::create(&temporary)
            .map_err(|error| format!("无法创建本地项目临时文件：{error}"))?;
        file.write_all(&content)
            .map_err(|error| format!("写入本地项目临时文件失败：{error}"))?;
        file.sync_all()
            .map_err(|error| format!("同步本地项目临时文件失败：{error}"))?;
        fs::rename(&temporary, &path)
            .map_err(|error| format!("替换本地项目数据文件失败：{error}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    write_result
}


const MEDIA_LIBRARY_FILE: &str = "media-library.json";
const MAX_MEDIA_LIBRARY_BYTES: u64 = 10 * 1024 * 1024;
const MAX_MEDIA_RECORDS: usize = 10_000;

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct MediaAssetRecord {
    id: String,
    project_id: String,
    name: String,
    path: PathBuf,
    kind: String,
    extension: String,
    size_bytes: u64,
    imported_at_ms: u64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct MediaAssetSummary {
    id: String,
    project_id: String,
    name: String,
    kind: String,
    extension: String,
    size_bytes: u64,
    imported_at_ms: u64,
    availability: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MediaImportResult {
    assets: Vec<MediaAssetSummary>,
    imported_count: usize,
    skipped_count: usize,
    cancelled: bool,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MediaLibrarySnapshot {
    schema_version: u64,
    assets: Vec<MediaAssetRecord>,
}

impl Default for MediaLibrarySnapshot {
    fn default() -> Self {
        Self {
            schema_version: 1,
            assets: Vec::new(),
        }
    }
}

fn media_library_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let workspace_path = workspace_file_path(app)?;
    Ok(workspace_path.with_file_name(MEDIA_LIBRARY_FILE))
}

fn load_media_library(app: &tauri::AppHandle) -> Result<MediaLibrarySnapshot, String> {
    let path = media_library_file_path(app)?;
    if !path.exists() {
        return Ok(MediaLibrarySnapshot::default());
    }

    let metadata = fs::metadata(&path)
        .map_err(|error| format!("无法读取素材目录文件信息：{error}"))?;
    if metadata.len() > MAX_MEDIA_LIBRARY_BYTES {
        return Err("本地素材目录索引超过 10 MB 安全限制，原始数据未被修改。".into());
    }

    let content =
        fs::read(&path).map_err(|error| format!("读取本地素材目录失败：{error}"))?;
    let snapshot: MediaLibrarySnapshot = serde_json::from_slice(&content)
        .map_err(|error| format!("本地素材目录损坏或格式无效：{error}"))?;
    if snapshot.schema_version != 1 || snapshot.assets.len() > MAX_MEDIA_RECORDS {
        return Err("本地素材目录版本不兼容或记录数量超出限制，原始数据未被修改。".into());
    }
    Ok(snapshot)
}

fn save_media_library(
    app: &tauri::AppHandle,
    snapshot: &MediaLibrarySnapshot,
) -> Result<(), String> {
    if snapshot.assets.len() > MAX_MEDIA_RECORDS {
        return Err("项目素材数量超过 10000 项安全限制，未写入目录。".into());
    }
    let content = serde_json::to_vec(snapshot)
        .map_err(|error| format!("无法序列化本地素材目录：{error}"))?;
    if content.len() as u64 > MAX_MEDIA_LIBRARY_BYTES {
        return Err("本地素材目录索引超过 10 MB 安全限制，未写入文件。".into());
    }

    let path = media_library_file_path(app)?;
    let temporary = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let write_result = (|| -> Result<(), String> {
        let mut file = File::create(&temporary)
            .map_err(|error| format!("无法创建素材目录临时文件：{error}"))?;
        file.write_all(&content)
            .map_err(|error| format!("写入素材目录临时文件失败：{error}"))?;
        file.sync_all()
            .map_err(|error| format!("同步素材目录临时文件失败：{error}"))?;
        fs::rename(&temporary, &path)
            .map_err(|error| format!("替换本地素材目录失败：{error}"))?;
        Ok(())
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    write_result
}

fn classify_media_extension(extension: &str) -> Option<&'static str> {
    match extension.to_ascii_lowercase().as_str() {
        "mp4" | "mov" | "m4v" | "mkv" | "webm" | "avi" => Some("video"),
        "mp3" | "wav" | "m4a" | "aac" | "flac" | "ogg" | "aiff" => Some("audio"),
        "jpg" | "jpeg" | "png" | "webp" | "heic" | "tif" | "tiff" => Some("image"),
        _ => None,
    }
}

fn summarize_media_asset(record: &MediaAssetRecord) -> MediaAssetSummary {
    MediaAssetSummary {
        id: record.id.clone(),
        project_id: record.project_id.clone(),
        name: record.name.clone(),
        kind: record.kind.clone(),
        extension: record.extension.clone(),
        size_bytes: record.size_bytes,
        imported_at_ms: record.imported_at_ms,
        availability: if record.path.is_file() {
            "available".into()
        } else {
            "missing".into()
        },
    }
}

#[cfg(target_os = "macos")]
fn pick_media_files() -> Result<Vec<PathBuf>, String> {
    const SCRIPT: &str = concat!(
        "set selectedFiles to choose file with multiple selections allowed ",
        "of type {\\"public.movie\\", \\"public.audio\\", \\"public.image\\"}\n",
        "set outputText to \\"\\"\n",
        "repeat with selectedFile in selectedFiles\n",
        "set outputText to outputText & POSIX path of selectedFile & linefeed\n",
        "end repeat\n",
        "return outputText"
    );
    let output = Command::new("osascript")
        .args(["-e", SCRIPT])
        .output()
        .map_err(|error| format!("无法打开 macOS 素材选择窗口：{error}"))?;
    if !output.status.success() {
        let error = String::from_utf8_lossy(&output.stderr);
        if error.contains("User canceled") || error.contains("-128") {
            return Ok(Vec::new());
        }
        return Err(format!("素材选择窗口执行失败：{}", error.trim()));
    }

    let selected = String::from_utf8(output.stdout)
        .map_err(|error| format!("素材选择结果不是有效文本：{error}"))?;
    Ok(selected
        .lines()
        .filter(|line| !line.trim().is_empty())
        .map(PathBuf::from)
        .collect())
}

#[cfg(not(target_os = "macos"))]
fn pick_media_files() -> Result<Vec<PathBuf>, String> {
    Err("当前版本的本地素材选择器仅支持 macOS。".into())
}

#[tauri::command]
fn media_list(
    app: tauri::AppHandle,
    project_id: String,
) -> Result<Vec<MediaAssetSummary>, String> {
    let project_id = project_id.trim().to_string();
    if project_id.is_empty() || project_id.len() > 256 {
        return Err("项目标识无效。".into());
    }
    let snapshot = load_media_library(&app)?;
    Ok(snapshot
        .assets
        .iter()
        .filter(|asset| asset.project_id == project_id)
        .map(summarize_media_asset)
        .collect())
}

#[tauri::command]
fn media_import_files(
    app: tauri::AppHandle,
    project_id: String,
) -> Result<MediaImportResult, String> {
    let project_id = project_id.trim().to_string();
    if project_id.is_empty() || project_id.len() > 256 {
        return Err("项目标识无效。".into());
    }

    let selected_files = pick_media_files()?;
    let cancelled = selected_files.is_empty();
    let mut snapshot = load_media_library(&app)?;
    let mut imported_count = 0;
    let mut skipped_count = 0;

    for selected_path in selected_files {
        let canonical_path = match selected_path.canonicalize() {
            Ok(path) => path,
            Err(_) => {
                skipped_count += 1;
                continue;
            }
        };
        let metadata = match fs::metadata(&canonical_path) {
            Ok(metadata) if metadata.is_file() => metadata,
            _ => {
                skipped_count += 1;
                continue;
            }
        };
        let extension = match canonical_path
            .extension()
            .and_then(|value| value.to_str())
            .map(str::to_ascii_lowercase)
        {
            Some(extension) if classify_media_extension(&extension).is_some() => extension,
            _ => {
                skipped_count += 1;
                continue;
            }
        };
        if snapshot.assets.iter().any(|asset| {
            asset.project_id == project_id && asset.path == canonical_path
        }) {
            skipped_count += 1;
            continue;
        }

        let name = canonical_path
            .file_name()
            .map(|value| value.to_string_lossy().into_owned())
            .unwrap_or_else(|| "未命名素材".into());
        let imported_at_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(u64::MAX as u128) as u64;
        let kind = match classify_media_extension(&extension) {
            Some(kind) => kind.to_string(),
            None => {
                skipped_count += 1;
                continue;
            }
        };

        snapshot.assets.push(MediaAssetRecord {
            id: Uuid::new_v4().to_string(),
            project_id: project_id.clone(),
            name,
            path: canonical_path,
            kind,
            extension,
            size_bytes: metadata.len(),
            imported_at_ms,
        });
        imported_count += 1;
    }

    if imported_count > 0 {
        save_media_library(&app, &snapshot)?;
    }

    let assets = snapshot
        .assets
        .iter()
        .filter(|asset| asset.project_id == project_id)
        .map(summarize_media_asset)
        .collect();

    Ok(MediaImportResult {
        assets,
        imported_count,
        skipped_count,
        cancelled,
    })
}

pub fn run() {
    tauri::Builder::default()
        .manage(RuntimeProcess::default())
        .invoke_handler(tauri::generate_handler![
            runtime_status,
            runtime_start,
            runtime_stop,
            runtime_agent_providers,
            runtime_agent_run,
            workspace_load,
            workspace_save,
            media_list,
            media_import_files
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
