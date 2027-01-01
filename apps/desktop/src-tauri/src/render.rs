use serde::{Deserialize, Serialize};
use std::{
    fs::{self, File},
    io::Write,
    path::PathBuf,
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
use uuid::Uuid;

use crate::media;

const MAX_RENDER_INPUTS: usize = 100;
const MAX_FFMPEG_VERSION_BYTES: usize = 16 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrepareRenderJobRequest {
    project_id: String,
    media_ids: Vec<String>,
    output_file_name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedRenderInput {
    media_id: String,
    name: String,
    duration_ms: Option<u64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedRenderJob {
    schema_version: u32,
    job_id: String,
    project_id: String,
    status: String,
    created_at_ms: u64,
    ffmpeg_version: String,
    output_path: String,
    inputs: Vec<PreparedRenderInput>,
    limitations: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RenderJobManifest {
    schema_version: u32,
    job_id: String,
    project_id: String,
    status: String,
    created_at_ms: u64,
    ffmpeg_path: PathBuf,
    ffmpeg_version: String,
    output_path: PathBuf,
    input_paths: Vec<PathBuf>,
    media_ids: Vec<String>,
}

fn validate_output_file_name(value: &str) -> Result<(), String> {
    if value.is_empty()
        || value.len() > 128
        || value.starts_with('.')
        || value.contains("..")
        || !value.ends_with(".mp4")
        || !value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.'))
    {
        return Err("输出文件名无效：仅允许字母、数字、短横线和下划线，且必须以 .mp4 结尾。".into());
    }
    Ok(())
}

fn validate_request(request: &PrepareRenderJobRequest) -> Result<(), String> {
    if request.project_id.trim().is_empty() || request.project_id.len() > 256 {
        return Err("项目标识无效。".into());
    }
    if request.media_ids.is_empty() || request.media_ids.len() > MAX_RENDER_INPUTS {
        return Err(format!("渲染输入数量必须在 1 到 {MAX_RENDER_INPUTS} 项之间。"));
    }
    let mut unique_ids = std::collections::HashSet::new();
    for media_id in &request.media_ids {
        if media_id.trim().is_empty()
            || media_id.len() > 256
            || !unique_ids.insert(media_id)
        {
            return Err("渲染输入包含空素材标识、过长标识或重复素材。".into());
        }
    }
    validate_output_file_name(&request.output_file_name)
}

fn ffmpeg_version(ffmpeg_path: &PathBuf) -> Result<String, String> {
    let output = Command::new(ffmpeg_path)
        .arg("-version")
        .output()
        .map_err(|error| format!("无法启动 FFmpeg：{error}"))?;
    if !output.status.success() {
        return Err("FFmpeg 版本检查失败，请检查本机安装。".into());
    }
    if output.stdout.len() > MAX_FFMPEG_VERSION_BYTES {
        return Err("FFmpeg 版本信息超过安全限制。".into());
    }
    let first_line = String::from_utf8_lossy(&output.stdout)
        .lines()
        .next()
        .unwrap_or_default()
        .trim()
        .to_string();
    if first_line.is_empty() {
        return Err("FFmpeg 未返回有效版本信息。".into());
    }
    Ok(first_line)
}

fn write_manifest(path: &PathBuf, manifest: &RenderJobManifest) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(manifest)
        .map_err(|error| format!("无法序列化渲染任务：{error}"))?;
    let temporary = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let result = (|| -> Result<(), String> {
        let mut file = File::create(&temporary)
            .map_err(|error| format!("无法创建渲染任务临时文件：{error}"))?;
        file.write_all(&bytes)
            .map_err(|error| format!("写入渲染任务失败：{error}"))?;
        file.sync_all()
            .map_err(|error| format!("同步渲染任务失败：{error}"))?;
        fs::rename(&temporary, path)
            .map_err(|error| format!("保存渲染任务失败：{error}"))?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

#[tauri::command]
pub fn render_prepare_job(
    app: tauri::AppHandle,
    request: PrepareRenderJobRequest,
) -> Result<PreparedRenderJob, String> {
    validate_request(&request)?;
    let project_id = request.project_id.trim().to_string();
    let inputs = media::resolve_render_inputs(&app, &project_id, &request.media_ids)?;
    let ffmpeg_path = media::find_ffmpeg()?;
    let version = ffmpeg_version(&ffmpeg_path)?;

    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位渲染工作目录：{error}"))?;
    let output_dir = app_data.join("render-outputs");
    let jobs_dir = app_data.join("render-jobs");
    fs::create_dir_all(&output_dir).map_err(|error| format!("无法创建成片目录：{error}"))?;
    fs::create_dir_all(&jobs_dir).map_err(|error| format!("无法创建渲染任务目录：{error}"))?;
    let output_dir = output_dir
        .canonicalize()
        .map_err(|error| format!("无法确认成片目录：{error}"))?;
    let output_path = output_dir.join(&request.output_file_name);
    if output_path.exists() {
        return Err("目标成片文件已存在；当前版本不会覆盖已有文件。".into());
    }

    let job_id = Uuid::new_v4().to_string();
    let created_at_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(u64::MAX as u128) as u64;
    let manifest = RenderJobManifest {
        schema_version: 1,
        job_id: job_id.clone(),
        project_id: project_id.clone(),
        status: "prepared".into(),
        created_at_ms,
        ffmpeg_path,
        ffmpeg_version: version.clone(),
        output_path: output_path.clone(),
        input_paths: inputs.iter().map(|input| input.path.clone()).collect(),
        media_ids: inputs.iter().map(|input| input.id.clone()).collect(),
    };
    write_manifest(&jobs_dir.join(format!("{job_id}.json")), &manifest)?;

    Ok(PreparedRenderJob {
        schema_version: 1,
        job_id,
        project_id,
        status: "prepared".into(),
        created_at_ms,
        ffmpeg_version: version,
        output_path: output_path.to_string_lossy().into_owned(),
        inputs: inputs
            .into_iter()
            .map(|input| PreparedRenderInput {
                media_id: input.id,
                name: input.name,
                duration_ms: input.duration_ms,
            })
            .collect(),
        limitations: vec![
            "当前仅完成任务准备和输入快照，不会启动 FFmpeg 或生成视频。".into(),
            "尚未将版本化 Shot Composition 编译为裁切、变速、转场、混音和字幕滤镜图。".into(),
            "执行前仍需重新验证源文件存在性及其内容未发生变化。".into(),
        ],
    })
}

#[cfg(test)]
mod tests {
    use super::{validate_output_file_name, validate_request, PrepareRenderJobRequest};

    #[test]
    fn accepts_a_safe_mp4_file_name() {
        assert!(validate_output_file_name("episode-01_final.mp4").is_ok());
    }

    #[test]
    fn rejects_path_traversal_and_non_mp4_names() {
        for name in [
            "../episode.mp4",
            ".hidden.mp4",
            "folder/episode.mp4",
            "episode.mov",
            "a..b.mp4",
        ] {
            assert!(validate_output_file_name(name).is_err(), "accepted {name}");
        }
    }

    #[test]
    fn rejects_duplicate_media_ids() {
        let request = PrepareRenderJobRequest {
            project_id: "project-1".into(),
            media_ids: vec!["media-1".into(), "media-1".into()],
            output_file_name: "episode.mp4".into(),
        };
        assert!(validate_request(&request).is_err());
    }

    #[test]
    fn rejects_empty_or_oversized_input_lists() {
        let empty = PrepareRenderJobRequest {
            project_id: "project-1".into(),
            media_ids: vec![],
            output_file_name: "episode.mp4".into(),
        };
        assert!(validate_request(&empty).is_err());
        let too_many = PrepareRenderJobRequest {
            project_id: "project-1".into(),
            media_ids: (0..=100).map(|index| format!("media-{index}")).collect(),
            output_file_name: "episode.mp4".into(),
        };
        assert!(validate_request(&too_many).is_err());
    }
}
