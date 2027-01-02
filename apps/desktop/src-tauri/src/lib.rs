use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    io::Write,
    net::{SocketAddr, TcpListener, TcpStream},
    path::PathBuf,
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tauri::{Manager, State};

mod media;
mod media_quality;
mod render;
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


#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpeechGenerationRequest {
    project_id: String,
    text: String,
    voice: String,
    instructions: Option<String>,
}

fn decode_base64_audio(value: &str) -> Result<Vec<u8>, String> {
    fn digit(byte: u8) -> Option<u8> {
        match byte {
            b'A'..=b'Z' => Some(byte - b'A'),
            b'a'..=b'z' => Some(byte - b'a' + 26),
            b'0'..=b'9' => Some(byte - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    if value.is_empty() || value.len() % 4 != 0 || value.len() > 24 * 1024 * 1024 {
        return Err("语音服务返回的 Base64 音频长度无效。".into());
    }
    let mut output = Vec::with_capacity(value.len() / 4 * 3);
    let chunks = value.as_bytes().chunks_exact(4);
    let chunk_count = value.len() / 4;
    for (index, chunk) in chunks.enumerate() {
        let last = index + 1 == chunk_count;
        let a = digit(chunk[0]).ok_or_else(|| "语音服务返回的音频编码无效。".to_string())?;
        let b = digit(chunk[1]).ok_or_else(|| "语音服务返回的音频编码无效。".to_string())?;
        let c = if chunk[2] == b'=' { 0 } else { digit(chunk[2]).ok_or_else(|| "语音服务返回的音频编码无效。".to_string())? };
        let d = if chunk[3] == b'=' { 0 } else { digit(chunk[3]).ok_or_else(|| "语音服务返回的音频编码无效。".to_string())? };
        if (!last && (chunk[2] == b'=' || chunk[3] == b'=')) ||
            (chunk[2] == b'=' && chunk[3] != b'=') ||
            (chunk[2] == b'=' && b & 0x0f != 0) ||
            (chunk[3] == b'=' && chunk[2] != b'=' && c & 0x03 != 0) {
            return Err("语音服务返回的音频编码填充无效。".into());
        }
        output.push((a << 2) | (b >> 4));
        if chunk[2] != b'=' { output.push((b << 4) | (c >> 2)); }
        if chunk[3] != b'=' { output.push((c << 6) | d); }
    }
    Ok(output)
}

#[tauri::command]
fn runtime_generate_speech(
    app: tauri::AppHandle,
    process: State<'_, RuntimeProcess>,
    request: SpeechGenerationRequest,
) -> Result<media::MediaAssetSummary, String> {
    if request.project_id.trim().is_empty() || request.project_id.len() > 256 {
        return Err("项目标识无效。".into());
    }
    if request.text.trim().is_empty() || request.text.chars().count() > 4096 {
        return Err("配音文本不能为空，且不能超过 4096 个字符。".into());
    }
    if !matches!(request.voice.as_str(), "alloy" | "ash" | "ballad" | "coral" | "echo" | "sage" | "shimmer" | "verse" | "marin" | "cedar") {
        return Err("所选语音不受支持。".into());
    }
    if request.instructions.as_ref().is_some_and(|value| value.len() > 1000) {
        return Err("语音风格说明不能超过 1000 个字符。".into());
    }
    let (port, token) = runtime_connection(&process)?;
    let payload = serde_json::json!({
        "text": request.text,
        "voice": request.voice,
        "instructions": request.instructions.unwrap_or_default(),
    });
    let response = runtime_request(port, &token, "POST", "/v1/speech/generate", Some(payload))?;
    if response.get("status").and_then(serde_json::Value::as_str) != Some("completed")
        || response.get("provider").and_then(serde_json::Value::as_str) != Some("openai")
        || response.get("format").and_then(serde_json::Value::as_str) != Some("wav") {
        return Err("语音 Runtime 返回了不完整的生成结果。".into());
    }
    let encoded = response.get("audioBase64").and_then(serde_json::Value::as_str)
        .ok_or_else(|| "语音 Runtime 未返回音频内容。".to_string())?;
    let audio = decode_base64_audio(encoded)?;
    if audio.len() < 44 || audio.len() > 15 * 1024 * 1024 {
        return Err("生成的配音文件大小无效或超过 15 MB。".into());
    }
    let app_data = app.path().app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?;
    let directory = app_data.join("generated-audio");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("无法创建配音素材目录：{error}"))?;
    let destination = directory.join(format!("{}.wav", Uuid::new_v4()));
    let write_result = (|| -> Result<(), String> {
        let mut file = File::create(&destination)
            .map_err(|error| format!("无法创建配音文件：{error}"))?;
        file.write_all(&audio)
            .map_err(|error| format!("写入配音文件失败：{error}"))?;
        file.sync_all()
            .map_err(|error| format!("同步配音文件失败：{error}"))?;
        Ok(())
    })();
    if let Err(error) = write_result {
        let _ = fs::remove_file(&destination);
        return Err(error);
    }
    match media::import_generated_audio_asset(&app, &request.project_id, &destination) {
        Ok(asset) => Ok(asset),
        Err(error) => {
            let _ = fs::remove_file(&destination);
            Err(error)
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MediaFrameInput {
    timestamp_ms: u64,
    data_url: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MediaUnderstandingRequest {
    provider: Option<String>,
    context: Option<String>,
    frames: Vec<MediaFrameInput>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OnlineAssetSearchRequest {
    query: String,
    search_terms: Vec<String>,
    orientation: String,
    per_page: u8,
}

#[tauri::command]
fn runtime_search_online_video_assets(
    process: State<'_, RuntimeProcess>,
    request: OnlineAssetSearchRequest,
) -> Result<serde_json::Value, String> {
    if request.query.trim().is_empty() || request.query.chars().count() > 180 {
        return Err("镜头素材搜索意图必须在 1–180 个字符之间。".into());
    }
    if request.search_terms.len() > 5
        || request
            .search_terms
            .iter()
            .any(|term| term.trim().is_empty() || term.chars().count() > 180)
    {
        return Err("搜索词最多 5 组，每组不能超过 180 个字符。".into());
    }
    if !matches!(request.orientation.as_str(), "landscape" | "portrait" | "square") {
        return Err("画面方向参数无效。".into());
    }
    if !(1..=20).contains(&request.per_page) {
        return Err("每组搜索结果数量必须在 1–20 之间。".into());
    }
    let (port, token) = runtime_connection(&process)?;
    let payload = serde_json::json!({
        "query": request.query,
        "searchTerms": request.search_terms,
        "orientation": request.orientation,
        "perPage": request.per_page,
    });
    runtime_request(port, &token, "POST", "/v1/assets/search", Some(payload))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OnlineAssetDownloadRequest {
    project_id: String,
    provider: String,
    provider_asset_id: String,
    download_url: String,
    source_page_url: String,
    creator_name: Option<String>,
    creator_url: Option<String>,
    license_name: String,
    license_url: String,
    search_query: String,
}


#[tauri::command]
fn runtime_download_and_import_online_video(
    app: tauri::AppHandle,
    process: State<'_, RuntimeProcess>,
    request: OnlineAssetDownloadRequest,
) -> Result<media::MediaAssetSummary, String> {
    if request.project_id.trim().is_empty() || request.project_id.len() > 256 {
        return Err("项目标识无效。".into());
    }
    let valid_provider_metadata = match request.provider.as_str() {
        "pexels" => {
            request.source_page_url.starts_with("https://www.pexels.com/video/")
                && request.license_name == "Pexels License"
                && request.license_url == "https://www.pexels.com/license/"
                && request.creator_url.as_ref().is_none_or(|value| value.starts_with("https://www.pexels.com/"))
        }
        "pixabay" => {
            request.source_page_url.starts_with("https://pixabay.com/videos/")
                && request.license_name == "Pixabay Content License"
                && request.license_url == "https://pixabay.com/service/license-summary/"
                && request.creator_url.as_ref().is_none_or(|value| value.starts_with("https://pixabay.com/users/"))
        }
        _ => false,
    };
    if !valid_provider_metadata
        || request.provider_asset_id.trim().is_empty()
        || request.provider_asset_id.len() > 64
        || request.search_query.trim().is_empty()
        || request.search_query.chars().count() > 180
        || request.source_page_url.len() > 2048
        || request.creator_name.as_ref().is_some_and(|value| value.len() > 256)
        || request.creator_url.as_ref().is_some_and(|value| value.len() > 2048)
    {
        return Err("在线素材来源或许可信息无效。".into());
    }

    let app_data = app.path().app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?;
    let directory = app_data.join("online-assets");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("无法创建在线素材目录：{error}"))?;
    let destination = directory.join(format!("{}.mp4", Uuid::new_v4()));
    let (port, token) = runtime_connection(&process)?;
    let payload = serde_json::json!({
        "provider": request.provider,
        "downloadUrl": request.download_url,
        "destinationPath": destination.to_string_lossy(),
    });
    let download_result = match runtime_request(
        port,
        &token,
        "POST",
        "/v1/assets/download",
        Some(payload),
    ) {
        Ok(result) => result,
        Err(error) => {
            let _ = fs::remove_file(&destination);
            return Err(error);
        }
    };
    if download_result.get("downloaded").and_then(serde_json::Value::as_bool) != Some(true)
        || download_result.get("destinationPath").and_then(serde_json::Value::as_str)
            != Some(destination.to_string_lossy().as_ref())
    {
        let _ = fs::remove_file(&destination);
        return Err("在线素材下载未能通过 Runtime 完成确认。".into());
    }

    let source = media::MediaAssetSource {
        provider: request.provider,
        provider_asset_id: request.provider_asset_id,
        source_page_url: request.source_page_url,
        creator_name: request.creator_name,
        creator_url: request.creator_url,
        license_name: request.license_name,
        license_url: request.license_url,
        search_query: request.search_query,
        downloaded_at_ms: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(u64::MAX as u128) as u64,
    };
    match media::import_downloaded_online_asset(
        &app,
        &request.project_id,
        &destination,
        source,
    ) {
        Ok(asset) => Ok(asset),
        Err(error) => {
            let _ = fs::remove_file(&destination);
            Err(error)
        }
    }
}

#[tauri::command]
fn runtime_media_understand(
    process: State<'_, RuntimeProcess>,
    request: MediaUnderstandingRequest,
) -> Result<serde_json::Value, String> {
    if request.frames.is_empty() || request.frames.len() > 6 {
        return Err("镜头理解需要提供 1 到 6 张关键帧。".into());
    }
    if request.context.as_ref().is_some_and(|value| value.len() > 5_000) {
        return Err("镜头理解上下文不能超过 5000 个字符。".into());
    }
    if request.frames.iter().any(|frame| {
        frame.data_url.len() > 700_000
            || !(frame.data_url.starts_with("data:image/jpeg;base64,")
                || frame.data_url.starts_with("data:image/png;base64,"))
    }) {
        return Err("关键帧必须是大小受限的 JPEG 或 PNG 图片。".into());
    }
    let (port, token) = runtime_connection(&process)?;
    let payload = serde_json::json!({
        "provider": request.provider,
        "context": request.context.unwrap_or_default(),
        "frames": request.frames.into_iter().map(|frame| serde_json::json!({
            "timestampMs": frame.timestamp_ms,
            "dataUrl": frame.data_url,
        })).collect::<Vec<_>>(),
    });
    runtime_request(port, &token, "POST", "/v1/media/understand", Some(payload))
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
        .set_read_timeout(Some(Duration::from_secs(180)))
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
        .take(24 * 1024 * 1024 + 1)
        .read_to_end(&mut response)
        .map_err(|error| format!("读取 Runtime 响应失败：{error}"))?;
    if response.len() > 24 * 1024 * 1024 {
        return Err("Runtime 响应超过 24 MB 安全限制。".into());
    }
    let response = String::from_utf8(response)
        .map_err(|error| format!("Runtime 响应不是有效 UTF-8：{error}"))?;
    let (response_head, response_body) = response
        .split_once("\r\n\r\n")
        .ok_or_else(|| "Runtime 响应缺少 HTTP 正文。".to_string())?;
    let status = response_head
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .and_then(|value| value.parse::<u16>().ok())
        .ok_or_else(|| "Runtime 响应状态无效。".to_string())?;
    let payload: serde_json::Value = serde_json::from_str(response_body)
        .map_err(|error| format!("Runtime 响应不是有效 JSON：{error}"))?;
    if !(200..300).contains(&status) {
        let message = payload
            .pointer("/error/message")
            .and_then(serde_json::Value::as_str)
            .unwrap_or("本地 Runtime 请求失败。");
        return Err(message.to_string());
    }
    Ok(payload)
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

pub fn run() {
    tauri::Builder::default()
        .manage(RuntimeProcess::default())
        .invoke_handler(tauri::generate_handler![
            runtime_status,
            runtime_start,
            runtime_stop,
            runtime_agent_providers,
            runtime_agent_run,
            runtime_generate_speech,
            runtime_media_understand,
            runtime_search_online_video_assets,
            runtime_download_and_import_online_video,
            workspace_load,
            workspace_save,
            media::media_list,
            media::media_import_files,
            media::media_probe,
            media::media_analyze_audio,
            media::media_transcription_status,
            media::media_transcribe_audio,
            media::media_detect_scenes,
            media::media_extract_scene_thumbnails,
            media::media_scene_thumbnails,
            media::media_sample_temporal_frames,
            media_quality::media_analyze_quality,
            media::media_save_shot_understanding,
            media::media_confirm_shot_understanding,
            media::media_save_shot_record,
            media::media_confirm_shot_record,
            media::media_save_temporal_review,
            media::media_confirm_temporal_review,
            render::render_prepare_job,
            render::render_execute_job,
            render::render_sample_output_frames,
            render::render_analyze_output_audio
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


#[cfg(test)]
mod speech_generation_tests {
    use super::decode_base64_audio;

    #[test]
    fn decodes_realtime_audio_payload() {
        assert_eq!(decode_base64_audio("UklGRg==").unwrap(), b"RIFF");
        assert_eq!(decode_base64_audio("V0FWRQ==").unwrap(), b"WAVE");
    }

    #[test]
    fn rejects_invalid_base64_padding_and_characters() {
        assert!(decode_base64_audio("UklG=R==").is_err());
        assert!(decode_base64_audio("UklG$g==").is_err());
        assert!(decode_base64_audio("abc").is_err());
    }
}
