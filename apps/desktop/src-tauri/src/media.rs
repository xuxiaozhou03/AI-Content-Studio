use serde::{Deserialize, Serialize};
use std::{
    env,
    io::Read,
    fs::{self, File},
    io::Write,
    path::PathBuf,
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
use uuid::Uuid;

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
    #[serde(default)]
    probe: Option<MediaProbeSummary>,
    #[serde(default)]
    scene_analysis: Option<MediaSceneAnalysisSummary>,
    #[serde(default)]
    audio_analysis: Option<MediaAudioAnalysisSummary>,
    #[serde(default)]
    transcription: Option<MediaTranscriptionSummary>,
    #[serde(default)]
    quality_analysis: Option<MediaQualityAnalysisSummary>,
    #[serde(default)]
    shot_understanding: Option<MediaShotUnderstandingSummary>,
    #[serde(default)]
    shots: Vec<MediaShotRecord>,
    #[serde(default)]
    source: Option<MediaAssetSource>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaProbeSummary {
    pub(crate) duration_ms: Option<u64>,
    pub(crate) width: Option<u32>,
    pub(crate) height: Option<u32>,
    pub(crate) frame_rate: Option<f64>,
    pub(crate) video_codec: Option<String>,
    pub(crate) audio_codec: Option<String>,
    pub(crate) sample_rate: Option<u32>,
    pub(crate) channels: Option<u32>,
    pub(crate) has_video: bool,
    pub(crate) has_audio: bool,
    pub(crate) format_name: Option<String>,
    pub(crate) probed_at_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaSilenceSegment {
    start_ms: u64,
    end_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaAudioAnalysisSummary {
    silence_threshold_db: f64,
    minimum_silence_ms: u64,
    silence_segments: Vec<MediaSilenceSegment>,
    mean_volume_db: Option<f64>,
    max_volume_db: Option<f64>,
    analyzed_at_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaTranscriptionSegment {
    start_ms: u64,
    end_ms: u64,
    text: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaTranscriptionSummary {
    provider: String,
    model: String,
    language: Option<String>,
    segments: Vec<MediaTranscriptionSegment>,
    transcribed_at_ms: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaTranscriptionStatus {
    available: bool,
    message: String,
    model: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaSceneChange {
    timestamp_ms: u64,
    #[serde(default)]
    thumbnail_file: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaSceneAnalysisSummary {
    threshold: f64,
    scene_changes: Vec<MediaSceneChange>,
    analyzed_at_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaQualityInterval {
    start_ms: u64,
    end_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaExposureWarning {
    timestamp_ms: u64,
    luma_average: f64,
    issue: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaQualityAnalysisSummary {
    analyzer: String,
    analyzer_version: String,
    black_threshold: f64,
    black_minimum_ms: u64,
    freeze_noise_db: f64,
    freeze_minimum_ms: u64,
    black_segments: Vec<MediaQualityInterval>,
    freeze_segments: Vec<MediaQualityInterval>,
    #[serde(default)]
    underexposed_luma_threshold: f64,
    #[serde(default)]
    overexposed_luma_threshold: f64,
    #[serde(default)]
    exposure_warnings: Vec<MediaExposureWarning>,
    analyzed_at_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaShotLanguage {
    shot_scale: String,
    camera_movement: String,
    action_phase: String,
    motion_direction: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaTemporalSegment {
    start_ms: u64,
    end_ms: u64,
    action: String,
    action_phase: String,
    confidence: f64,
    evidence_timestamps_ms: Vec<u64>,
    why_useful: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaShotUnderstandingAnalysis {
    shot_summary: String,
    subjects: Vec<String>,
    actions: Vec<String>,
    visual_details: Vec<String>,
    narrative_roles: Vec<String>,
    confidence: f64,
    evidence: Vec<String>,
    #[serde(default)]
    shot_language: Option<MediaShotLanguage>,
    #[serde(default)]
    temporal_segments: Option<Vec<MediaTemporalSegment>>,
}

fn valid_frame_timestamps(frame_timestamps_ms: &[u64], duration_ms: u64) -> bool {
    !frame_timestamps_ms.is_empty()
        && frame_timestamps_ms.len() <= 12
        && frame_timestamps_ms.windows(2).all(|pair| pair[0] < pair[1])
        && frame_timestamps_ms.iter().all(|timestamp| *timestamp < duration_ms)
}

fn valid_temporal_segments(
    segments: Option<&[MediaTemporalSegment]>,
    frame_timestamps_ms: &[u64],
) -> bool {
    let Some(segments) = segments else {
        return true;
    };
    if segments.len() > 8 {
        return false;
    }
    if segments.is_empty() {
        return true;
    }
    if frame_timestamps_ms.len() < 2 {
        return false;
    }
    segments.iter().all(|segment| {
        segment.start_ms < segment.end_ms
            && segment.start_ms >= frame_timestamps_ms[0]
            && segment.end_ms <= *frame_timestamps_ms.last().unwrap_or(&0)
            && !segment.action.trim().is_empty()
            && segment.action.len() <= 200
            && matches!(
                segment.action_phase.as_str(),
                "start" | "developing" | "peak" | "complete" | "static" | "unknown"
            )
            && segment.confidence.is_finite()
            && (0.0..=1.0).contains(&segment.confidence)
            && !segment.evidence_timestamps_ms.is_empty()
            && segment.evidence_timestamps_ms.len() <= 12
            && segment.evidence_timestamps_ms.iter().all(|timestamp| {
                *timestamp >= segment.start_ms
                    && *timestamp <= segment.end_ms
                    && frame_timestamps_ms.contains(timestamp)
            })
            && segment.evidence_timestamps_ms.iter().enumerate().all(|(index, timestamp)| {
                !segment.evidence_timestamps_ms[..index].contains(timestamp)
            })
            && segment.why_useful.len() <= 240
            && !segment.why_useful.trim().is_empty()
    })
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaShotUnderstandingReview {
    reviewed_analysis: MediaShotUnderstandingAnalysis,
    reviewed_at_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaShotUnderstandingSummary {
    provider: String,
    model: String,
    prompt_version: String,
    frame_timestamps_ms: Vec<u64>,
    analysis: MediaShotUnderstandingAnalysis,
    analyzed_at_ms: u64,
    #[serde(default)]
    human_review: Option<MediaShotUnderstandingReview>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaConfirmedActionSegment {
    segment_id: String,
    source_review_id: String,
    segment_index: usize,
    start_ms: u64,
    end_ms: u64,
    action: String,
    action_phase: String,
    confidence: f64,
    evidence_timestamps_ms: Vec<u64>,
    confirmed_at_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaTemporalReview {
    review_id: String,
    segment_index: usize,
    candidate_start_ms: u64,
    candidate_end_ms: u64,
    provider: String,
    model: String,
    prompt_version: String,
    frame_timestamps_ms: Vec<u64>,
    analysis: MediaShotUnderstandingAnalysis,
    #[serde(default)]
    analyzed_at_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaShotRecord {
    shot_id: String,
    start_ms: u64,
    end_ms: u64,
    boundary_source: String,
    provider: String,
    model: String,
    prompt_version: String,
    frame_timestamps_ms: Vec<u64>,
    analysis: MediaShotUnderstandingAnalysis,
    analyzed_at_ms: u64,
    #[serde(default)]
    human_review: Option<MediaShotUnderstandingReview>,
    #[serde(default)]
    temporal_reviews: Vec<MediaTemporalReview>,
    #[serde(default)]
    confirmed_action_segments: Vec<MediaConfirmedActionSegment>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaAssetSource {
    pub(crate) provider: String,
    pub(crate) provider_asset_id: String,
    pub(crate) source_page_url: String,
    pub(crate) creator_name: Option<String>,
    pub(crate) creator_url: Option<String>,
    pub(crate) license_name: String,
    pub(crate) license_url: String,
    pub(crate) search_query: String,
    pub(crate) downloaded_at_ms: u64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MediaAssetSummary {
    id: String,
    project_id: String,
    name: String,
    kind: String,
    extension: String,
    size_bytes: u64,
    imported_at_ms: u64,
    availability: String,
    probe: Option<MediaProbeSummary>,
    scene_analysis: Option<MediaSceneAnalysisSummary>,
    audio_analysis: Option<MediaAudioAnalysisSummary>,
    transcription: Option<MediaTranscriptionSummary>,
    quality_analysis: Option<MediaQualityAnalysisSummary>,
    shot_understanding: Option<MediaShotUnderstandingSummary>,
    shots: Vec<MediaShotRecord>,
    source: Option<MediaAssetSource>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaSceneThumbnailSummary {
    timestamp_ms: u64,
    data_url: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaImportResult {
    assets: Vec<MediaAssetSummary>,
    imported_count: usize,
    skipped_count: usize,
    cancelled: bool,
}

#[derive(Serialize, Deserialize, Clone)]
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
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位本地素材目录：{error}"))?;
    fs::create_dir_all(&directory).map_err(|error| format!("无法创建本地素材目录：{error}"))?;
    Ok(directory.join(MEDIA_LIBRARY_FILE))
}

fn load_media_library(app: &tauri::AppHandle) -> Result<MediaLibrarySnapshot, String> {
    let path = media_library_file_path(app)?;
    if !path.exists() {
        return Ok(MediaLibrarySnapshot::default());
    }

    let metadata =
        fs::metadata(&path).map_err(|error| format!("无法读取素材目录文件信息：{error}"))?;
    if metadata.len() > MAX_MEDIA_LIBRARY_BYTES {
        return Err("本地素材目录索引超过 10 MB 安全限制，原始数据未被修改。".into());
    }

    let content = fs::read(&path).map_err(|error| format!("读取本地素材目录失败：{error}"))?;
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
    let content =
        serde_json::to_vec(snapshot).map_err(|error| format!("无法序列化本地素材目录：{error}"))?;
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
        fs::rename(&temporary, &path).map_err(|error| format!("替换本地素材目录失败：{error}"))?;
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
        probe: record.probe.clone(),
        scene_analysis: record.scene_analysis.clone(),
        audio_analysis: record.audio_analysis.clone(),
        transcription: record.transcription.clone(),
        quality_analysis: record.quality_analysis.clone(),
        shot_understanding: record.shot_understanding.clone(),
        shots: record.shots.clone(),
        source: record.source.clone(),
    }
}

const MAX_FFPROBE_OUTPUT_BYTES: usize = 1024 * 1024;

fn find_ffprobe() -> Result<PathBuf, String> {
    if let Some(configured) = env::var_os("AI_CONTENT_STUDIO_FFPROBE") {
        let path = PathBuf::from(configured);
        if path.is_file() {
            return Ok(path);
        }
        return Err("AI_CONTENT_STUDIO_FFPROBE 指向的 ffprobe 文件不存在。".into());
    }

    if let Some(path) = env::var_os("PATH") {
        for directory in env::split_paths(&path) {
            let candidate = directory.join("ffprobe");
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }

    #[cfg(target_os = "macos")]
    for candidate in ["/opt/homebrew/bin/ffprobe", "/usr/local/bin/ffprobe"] {
        let path = PathBuf::from(candidate);
        if path.is_file() {
            return Ok(path);
        }
    }

    #[cfg(target_os = "linux")]
    {
        let path = PathBuf::from("/usr/bin/ffprobe");
        if path.is_file() {
            return Ok(path);
        }
    }

    Err(
        "未找到 ffprobe。请安装 FFmpeg 并将 ffprobe 加入 PATH，或设置 AI_CONTENT_STUDIO_FFPROBE。"
            .into(),
    )
}

fn value_as_text(value: Option<&serde_json::Value>) -> Option<&str> {
    value.and_then(serde_json::Value::as_str)
}

fn parse_seconds_ms(value: Option<&serde_json::Value>) -> Option<u64> {
    let seconds = value_as_text(value)
        .and_then(|value| value.parse::<f64>().ok())
        .or_else(|| value.and_then(serde_json::Value::as_f64))?;
    if !seconds.is_finite() || seconds < 0.0 {
        return None;
    }
    Some((seconds * 1000.0).round().min(u64::MAX as f64) as u64)
}

fn parse_rational(value: Option<&serde_json::Value>) -> Option<f64> {
    let value = value_as_text(value)?;
    let (numerator, denominator) = value.split_once('/')?;
    let numerator = numerator.parse::<f64>().ok()?;
    let denominator = denominator.parse::<f64>().ok()?;
    if !numerator.is_finite() || !denominator.is_finite() || denominator <= 0.0 {
        return None;
    }
    Some(numerator / denominator)
}

fn parse_u32(value: Option<&serde_json::Value>) -> Option<u32> {
    value
        .and_then(serde_json::Value::as_u64)
        .and_then(|value| u32::try_from(value).ok())
        .or_else(|| value_as_text(value).and_then(|value| value.parse::<u32>().ok()))
}

pub(crate) fn probe_render_output(path: &PathBuf) -> Result<MediaProbeSummary, String> {
    let ffprobe = find_ffprobe()?;
    probe_media_file(&ffprobe, path)
}

pub(crate) fn render_output_has_subtitle(path: &PathBuf) -> Result<bool, String> {
    let ffprobe = find_ffprobe()?;
    let output = Command::new(ffprobe)
        .args(["-v", "error", "-show_entries", "stream=codec_type", "-of", "json"])
        .arg(path)
        .output()
        .map_err(|error| format!("无法启动 ffprobe 字幕流检查：{error}"))?;
    if !output.status.success() {
        return Err("ffprobe 无法检查成片字幕流。".into());
    }
    if output.stdout.len() > MAX_FFPROBE_OUTPUT_BYTES {
        return Err("成片流信息超过 1 MB 安全限制。".into());
    }
    let result: serde_json::Value = serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("ffprobe 字幕流信息不是有效 JSON：{error}"))?;
    let streams = result.get("streams").and_then(serde_json::Value::as_array)
        .ok_or_else(|| "ffprobe 未返回成片流信息。".to_string())?;
    Ok(streams.iter().any(|stream| {
        value_as_text(stream.get("codec_type")) == Some("subtitle")
    }))
}

pub(crate) fn verify_render_output_decodable(path: &PathBuf) -> Result<(), String> {
    let ffmpeg = find_ffmpeg()?;
    let output = Command::new(ffmpeg)
        .args(["-hide_banner", "-v", "error", "-xerror", "-nostdin", "-i"])
        .arg(path)
        .args(["-map", "0:v?", "-map", "0:a?", "-f", "null", "-"])
        .output()
        .map_err(|error| format!("无法启动 FFmpeg 完整解码验收：{error}"))?;
    if output.status.success() {
        return Ok(());
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    let details = stderr.lines().rev().take(12).collect::<Vec<_>>();
    let details = details.into_iter().rev().collect::<Vec<_>>().join("\n");
    if details.is_empty() {
        Err(format!("FFmpeg 完整解码验收失败，退出码：{:?}", output.status.code()))
    } else {
        Err(format!("FFmpeg 无法完整解码成片：{details}"))
    }
}

fn has_quarter_turn_rotation(stream: &serde_json::Value) -> Result<bool, String> {
    let side_data_rotation = stream
        .get("side_data_list")
        .and_then(serde_json::Value::as_array)
        .and_then(|items| items.iter().find_map(|item| item.get("rotation").and_then(serde_json::Value::as_f64)));
    let legacy_rotation = stream
        .get("tags")
        .and_then(|tags| tags.get("rotate"))
        .and_then(|value| value.as_str().and_then(|text| text.parse::<f64>().ok()).or_else(|| value.as_f64()));
    let Some(rotation) = side_data_rotation.or(legacy_rotation) else {
        return Ok(false);
    };
    if !rotation.is_finite() {
        return Err("视频旋转元数据无效，无法安全计算画面裁切尺寸。".into());
    }
    let normalized = rotation.rem_euclid(360.0);
    let quarter_turns = (normalized / 90.0).round();
    let nearest_right_angle = quarter_turns * 90.0;
    let angular_error = (normalized - nearest_right_angle).abs().min((normalized - nearest_right_angle + 360.0).abs());
    if angular_error > 1.0 {
        return Err(format!("暂不支持非 90 度倍数的视频旋转元数据（{rotation:.2}°）；请先在外部将素材方向归一化。"));
    }
    Ok((quarter_turns as i32).rem_euclid(2) == 1)
}

fn probe_media_file(ffprobe: &PathBuf, path: &PathBuf) -> Result<MediaProbeSummary, String> {
    let output = Command::new(ffprobe)
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=duration,format_name:stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,sample_rate,channels,duration:stream_tags=rotate:stream_side_data=rotation",
            "-of",
            "json",
        ])
        .arg(path)
        .output()
        .map_err(|error| format!("无法启动 ffprobe：{error}"))?;

    if !output.status.success() {
        return Err("ffprobe 无法解析该文件，请确认文件未损坏且格式受支持。".into());
    }
    if output.stdout.len() > MAX_FFPROBE_OUTPUT_BYTES {
        return Err("ffprobe 返回的媒体信息超过 1 MB 安全限制。".into());
    }

    let result: serde_json::Value = serde_json::from_slice(&output.stdout)
        .map_err(|error| format!("ffprobe 返回了无效 JSON：{error}"))?;
    let streams = result
        .get("streams")
        .and_then(serde_json::Value::as_array)
        .ok_or_else(|| "ffprobe 没有返回媒体流信息。".to_string())?;
    let video = streams
        .iter()
        .find(|stream| value_as_text(stream.get("codec_type")) == Some("video"));
    let audio = streams
        .iter()
        .find(|stream| value_as_text(stream.get("codec_type")) == Some("audio"));
    if video.is_none() && audio.is_none() {
        return Err("文件中没有可识别的视频或音频流。".into());
    }
    let stream_duration = streams
        .iter()
        .filter_map(|stream| parse_seconds_ms(stream.get("duration")))
        .max();
    let format = result.get("format");
    let (width, height) = if let Some(video_stream) = video {
        let width = parse_u32(video_stream.get("width"));
        let height = parse_u32(video_stream.get("height"));
        if has_quarter_turn_rotation(video_stream)? {
            (height, width)
        } else {
            (width, height)
        }
    } else {
        (None, None)
    };

    Ok(MediaProbeSummary {
        duration_ms: parse_seconds_ms(format.and_then(|value| value.get("duration")))
            .or(stream_duration),
        width,
        height,
        frame_rate: video
            .and_then(|stream| parse_rational(stream.get("avg_frame_rate")))
            .or_else(|| video.and_then(|stream| parse_rational(stream.get("r_frame_rate")))),
        video_codec: video
            .and_then(|stream| value_as_text(stream.get("codec_name")))
            .map(str::to_string),
        audio_codec: audio
            .and_then(|stream| value_as_text(stream.get("codec_name")))
            .map(str::to_string),
        sample_rate: audio.and_then(|stream| parse_u32(stream.get("sample_rate"))),
        channels: audio.and_then(|stream| parse_u32(stream.get("channels"))),
        has_video: video.is_some(),
        has_audio: audio.is_some(),
        format_name: format
            .and_then(|value| value_as_text(value.get("format_name")))
            .map(str::to_string),
        probed_at_ms: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(u64::MAX as u128) as u64,
    })
}

#[tauri::command]
pub fn media_probe(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty()
        || project_id.len() > 256
        || media_id.is_empty()
        || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot
        .assets
        .iter()
        .position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let path = snapshot.assets[index].path.clone();
    if !path.is_file() {
        return Err("源文件已不存在，请重新连接原始素材文件。".into());
    }

    let metadata = fs::metadata(&path).map_err(|error| format!("无法读取源文件信息：{error}"))?;
    let ffprobe = find_ffprobe()?;
    let probe = probe_media_file(&ffprobe, &path)?;

    snapshot.assets[index].size_bytes = metadata.len();
    snapshot.assets[index].probe = Some(probe);
    snapshot.assets[index].scene_analysis = None;
    snapshot.assets[index].audio_analysis = None;
    snapshot.assets[index].transcription = None;
    snapshot.assets[index].quality_analysis = None;
    snapshot.assets[index].shot_understanding = None;
    save_media_library(&app, &snapshot)?;
    let _ = remove_media_thumbnails(&app, &media_id);
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

const MAX_FFMPEG_LOG_BYTES: usize = 4 * 1024 * 1024;
const MAX_SCENE_CHANGES: usize = 200;
const SCENE_DETECTION_THRESHOLD: f64 = 0.35;

pub(crate) fn find_ffmpeg() -> Result<PathBuf, String> {
    if let Some(configured) = env::var_os("AI_CONTENT_STUDIO_FFMPEG") {
        let path = PathBuf::from(configured);
        if path.is_file() {
            return Ok(path);
        }
        return Err("AI_CONTENT_STUDIO_FFMPEG 指向的 ffmpeg 文件不存在。".into());
    }

    if let Some(path) = env::var_os("PATH") {
        for directory in env::split_paths(&path) {
            let candidate = directory.join("ffmpeg");
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }

    #[cfg(target_os = "macos")]
    for candidate in ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"] {
        let path = PathBuf::from(candidate);
        if path.is_file() {
            return Ok(path);
        }
    }

    Err(
        "未找到 ffmpeg。请安装 FFmpeg 并将 ffmpeg 加入 PATH，或设置 AI_CONTENT_STUDIO_FFMPEG。"
            .into(),
    )
}

fn parse_scene_changes(log: &str) -> Vec<MediaSceneChange> {
    let mut timestamps = Vec::new();
    for line in log.lines() {
        let Some((_, value)) = line.split_once("pts_time:") else {
            continue;
        };
        let Some(seconds) = value
            .split_whitespace()
            .next()
            .and_then(|value| value.parse::<f64>().ok())
        else {
            continue;
        };
        if !seconds.is_finite() || seconds < 0.0 {
            continue;
        }
        let timestamp_ms = (seconds * 1000.0).round().min(u64::MAX as f64) as u64;
        timestamps.push(timestamp_ms);
        if timestamps.len() >= MAX_SCENE_CHANGES {
            break;
        }
    }

    timestamps.sort_unstable();
    timestamps.dedup();
    timestamps
        .into_iter()
        .map(|timestamp_ms| MediaSceneChange {
            timestamp_ms,
            thumbnail_file: None,
        })
        .collect()
}

fn detect_scene_changes(ffmpeg: &PathBuf, path: &PathBuf) -> Result<Vec<MediaSceneChange>, String> {
    let output = Command::new(ffmpeg)
        .args(["-hide_banner", "-nostdin", "-loglevel", "info", "-i"])
        .arg(path)
        .args([
            "-map",
            "0:v:0",
            "-vf",
            "select='gt(scene,0.35)',showinfo",
            "-an",
            "-sn",
            "-dn",
            "-frames:v",
            "200",
            "-f",
            "null",
            "-",
        ])
        .output()
        .map_err(|error| format!("无法启动 ffmpeg：{error}"))?;

    if !output.status.success() {
        return Err("ffmpeg 无法分析该视频，请确认文件未损坏且格式受支持。".into());
    }
    if output.stderr.len() > MAX_FFMPEG_LOG_BYTES {
        return Err("镜头变化分析日志超过 4 MB 安全限制。".into());
    }

    let log = String::from_utf8_lossy(&output.stderr);
    Ok(parse_scene_changes(&log))
}

#[tauri::command]
pub fn media_detect_scenes(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty()
        || project_id.len() > 256
        || media_id.is_empty()
        || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot
        .assets
        .iter()
        .position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let path = snapshot.assets[index].path.clone();
    if !path.is_file() {
        return Err("源文件已不存在，请重新连接原始素材文件。".into());
    }
    if !snapshot.assets[index]
        .probe
        .as_ref()
        .is_some_and(|probe| probe.has_video)
    {
        return Err("请先解析媒体信息，并确认该素材包含视频流。".into());
    }

    let ffmpeg = find_ffmpeg()?;
    let scene_changes = detect_scene_changes(&ffmpeg, &path)?;
    snapshot.assets[index].shot_understanding = None;
    snapshot.assets[index].scene_analysis = Some(MediaSceneAnalysisSummary {
        threshold: SCENE_DETECTION_THRESHOLD,
        scene_changes,
        analyzed_at_ms: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(u64::MAX as u128) as u64,
        human_review: None,
    });
    save_media_library(&app, &snapshot)?;
    let _ = remove_media_thumbnails(&app, &media_id);
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

const AUDIO_SILENCE_THRESHOLD_DB: f64 = -45.0;
const AUDIO_MINIMUM_SILENCE_MS: u64 = 500;
const MAX_AUDIO_SILENCE_SEGMENTS: usize = 500;

fn parse_log_seconds(line: &str, marker: &str) -> Option<f64> {
    line.split_once(marker)?
        .1
        .split_whitespace()
        .next()?
        .parse::<f64>()
        .ok()
        .filter(|value| value.is_finite() && *value >= 0.0)
}

fn parse_audio_volume(log: &str, marker: &str) -> Option<f64> {
    log.lines().find_map(|line| {
        line.split_once(marker)?
            .1
            .split_whitespace()
            .next()?
            .parse::<f64>()
            .ok()
            .filter(|value| value.is_finite())
    })
}

fn parse_audio_silence_segments(log: &str, duration_ms: Option<u64>) -> Vec<MediaSilenceSegment> {
    let mut segments = Vec::new();
    let mut silence_start = None;

    for line in log.lines() {
        if let Some(start) = parse_log_seconds(line, "silence_start:") {
            silence_start = Some(start);
        }

        if let Some(end) = parse_log_seconds(line, "silence_end:") {
            if let Some(start) = silence_start.take() {
                if end > start {
                    segments.push(MediaSilenceSegment {
                        start_ms: (start * 1000.0).round().min(u64::MAX as f64) as u64,
                        end_ms: (end * 1000.0).round().min(u64::MAX as f64) as u64,
                    });
                    if segments.len() >= MAX_AUDIO_SILENCE_SEGMENTS {
                        return segments;
                    }
                }
            }
        }
    }

    if let (Some(start), Some(duration_ms)) = (silence_start, duration_ms) {
        let end = duration_ms as f64 / 1000.0;
        if end > start {
            segments.push(MediaSilenceSegment {
                start_ms: (start * 1000.0).round().min(u64::MAX as f64) as u64,
                end_ms: duration_ms,
            });
        }
    }

    segments
}

pub(crate) fn analyze_audio_file(
    ffmpeg: &PathBuf,
    path: &PathBuf,
    duration_ms: Option<u64>,
) -> Result<MediaAudioAnalysisSummary, String> {
    let silence_filter = format!(
        "silencedetect=noise={:.0}dB:d={:.3},volumedetect",
        AUDIO_SILENCE_THRESHOLD_DB,
        AUDIO_MINIMUM_SILENCE_MS as f64 / 1000.0
    );
    let output = Command::new(ffmpeg)
        .args(["-hide_banner", "-nostdin", "-loglevel", "info", "-i"])
        .arg(path)
        .args(["-map", "0:a:0", "-vn", "-sn", "-dn", "-af"])
        .arg(silence_filter)
        .args(["-f", "null", "-"])
        .output()
        .map_err(|error| format!("无法启动音频分析：{error}"))?;

    if !output.status.success() {
        return Err("ffmpeg 无法分析该音频，请确认文件未损坏且包含可读取的音轨。".into());
    }
    if output.stderr.len() > MAX_FFMPEG_LOG_BYTES {
        return Err("音频分析日志超过 4 MB 安全限制。".into());
    }

    let log = String::from_utf8_lossy(&output.stderr);
    Ok(MediaAudioAnalysisSummary {
        silence_threshold_db: AUDIO_SILENCE_THRESHOLD_DB,
        minimum_silence_ms: AUDIO_MINIMUM_SILENCE_MS,
        silence_segments: parse_audio_silence_segments(&log, duration_ms),
        mean_volume_db: parse_audio_volume(&log, "mean_volume:"),
        max_volume_db: parse_audio_volume(&log, "max_volume:"),
        analyzed_at_ms: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(u64::MAX as u128) as u64,
    })
}

#[tauri::command]
pub fn media_analyze_audio(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty()
        || project_id.len() > 256
        || media_id.is_empty()
        || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot
        .assets
        .iter()
        .position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let source = snapshot.assets[index].path.clone();
    if !source.is_file() {
        return Err("源文件已不存在，请重新连接原始素材文件。".into());
    }

    let probe = snapshot.assets[index]
        .probe
        .as_ref()
        .ok_or_else(|| "请先解析媒体信息，再分析音频。".to_string())?;
    if !probe.has_audio {
        return Err("该素材不包含可分析的音轨。".into());
    }

    let ffmpeg = find_ffmpeg()?;
    let audio_duration_ms = if snapshot.assets[index].kind == "audio" {
        probe.duration_ms
    } else {
        None
    };
    let analysis = analyze_audio_file(&ffmpeg, &source, audio_duration_ms)?;
    snapshot.assets[index].audio_analysis = Some(analysis);
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

const MAX_TRANSCRIPTION_DURATION_MS: u64 = 2 * 60 * 60 * 1000;
const MAX_TRANSCRIPTION_WAV_BYTES: u64 = 512 * 1024 * 1024;
const MAX_TRANSCRIPTION_JSON_BYTES: u64 = 20 * 1024 * 1024;
const MAX_TRANSCRIPTION_SEGMENTS: usize = 20_000;

pub(crate) fn find_whisper_cli() -> Result<PathBuf, String> {
    if let Some(configured) = env::var_os("AI_CONTENT_STUDIO_WHISPER_CLI") {
        let path = PathBuf::from(configured);
        if path.is_file() {
            return path
                .canonicalize()
                .map_err(|error| format!("无法解析 whisper-cli 路径：{error}"));
        }
        return Err("AI_CONTENT_STUDIO_WHISPER_CLI 指向的 whisper-cli 文件不存在。".into());
    }

    if let Some(path) = env::var_os("PATH") {
        for directory in env::split_paths(&path) {
            let candidate = directory.join("whisper-cli");
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }

    #[cfg(target_os = "macos")]
    for candidate in [
        "/opt/homebrew/bin/whisper-cli",
        "/usr/local/bin/whisper-cli",
    ] {
        let path = PathBuf::from(candidate);
        if path.is_file() {
            return path
                .canonicalize()
                .map_err(|error| format!("无法解析 whisper-cli 路径：{error}"));
        }
    }

    Err(
        "未找到 whisper-cli。可通过 Homebrew 安装 whisper.cpp，或设置 AI_CONTENT_STUDIO_WHISPER_CLI。"
            .into(),
    )
}

pub(crate) fn find_whisper_model() -> Result<PathBuf, String> {
    let configured = env::var_os("AI_CONTENT_STUDIO_WHISPER_MODEL").ok_or_else(|| {
        "未配置 Whisper 模型。请设置 AI_CONTENT_STUDIO_WHISPER_MODEL 指向本地 GGML 模型文件。"
            .to_string()
    })?;
    let path = PathBuf::from(configured);
    if !path.is_file() {
        return Err("AI_CONTENT_STUDIO_WHISPER_MODEL 指向的模型文件不存在。".into());
    }
    if fs::metadata(&path)
        .map_err(|error| format!("无法读取 Whisper 模型文件：{error}"))?
        .len()
        == 0
    {
        return Err("AI_CONTENT_STUDIO_WHISPER_MODEL 指向的模型文件为空。".into());
    }
    path.canonicalize()
        .map_err(|error| format!("无法解析 Whisper 模型路径：{error}"))
}

fn whisper_model_name(path: &PathBuf) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "unknown-model".into())
}

#[tauri::command]
pub fn media_transcription_status() -> MediaTranscriptionStatus {
    let ffmpeg = find_ffmpeg();
    let whisper = find_whisper_cli();
    let model = find_whisper_model();

    match (ffmpeg, whisper, model) {
        (Ok(_), Ok(_), Ok(model_path)) => MediaTranscriptionStatus {
            available: true,
            message: "本地语音转写已就绪。".into(),
            model: Some(whisper_model_name(&model_path)),
        },
        (Err(error), _, _) | (_, Err(error), _) | (_, _, Err(error)) => MediaTranscriptionStatus {
            available: false,
            message: error,
            model: None,
        },
    }
}

fn parse_whisper_transcription(
    content: &str,
    model_name: &str,
) -> Result<MediaTranscriptionSummary, String> {
    let document: serde_json::Value = serde_json::from_str(content)
        .map_err(|error| format!("Whisper 返回的 JSON 无法解析：{error}"))?;
    let language = document
        .pointer("/result/language")
        .and_then(serde_json::Value::as_str)
        .map(str::to_string);
    let transcription = document
        .get("transcription")
        .and_then(serde_json::Value::as_array)
        .ok_or_else(|| "Whisper JSON 缺少 transcription 数组。".to_string())?;
    let mut segments = Vec::new();

    for item in transcription.iter().take(MAX_TRANSCRIPTION_SEGMENTS) {
        let start_ms = item
            .pointer("/timestamps/offsets/from")
            .and_then(serde_json::Value::as_u64);
        let end_ms = item
            .pointer("/timestamps/offsets/to")
            .and_then(serde_json::Value::as_u64);
        let text = item
            .get("text")
            .and_then(serde_json::Value::as_str)
            .map(str::trim)
            .filter(|text| !text.is_empty());

        let (Some(start_ms), Some(end_ms), Some(text)) = (start_ms, end_ms, text) else {
            continue;
        };
        if end_ms <= start_ms || text.len() > 8_192 {
            continue;
        }

        segments.push(MediaTranscriptionSegment {
            start_ms,
            end_ms,
            text: text.to_string(),
        });
    }

    Ok(MediaTranscriptionSummary {
        provider: "whisper.cpp".into(),
        model: model_name.into(),
        language,
        segments,
        transcribed_at_ms: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(u64::MAX as u128) as u64,
    })
}

pub(crate) fn transcribe_audio_file(
    app: &tauri::AppHandle,
    ffmpeg: &PathBuf,
    whisper_cli: &PathBuf,
    model: &PathBuf,
    source: &PathBuf,
    language: &str,
) -> Result<MediaTranscriptionSummary, String> {
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位语音转写临时目录：{error}"))?
        .join("media-transcriptions");
    fs::create_dir_all(&directory).map_err(|error| format!("无法创建语音转写临时目录：{error}"))?;
    let temporary = directory.join(format!(".tmp-{}", Uuid::new_v4()));
    fs::create_dir_all(&temporary).map_err(|error| format!("无法创建语音转写工作目录：{error}"))?;

    let result = (|| -> Result<MediaTranscriptionSummary, String> {
        let wav_path = temporary.join("audio.wav");
        let extraction = Command::new(ffmpeg)
            .args(["-hide_banner", "-nostdin", "-loglevel", "error", "-y", "-i"])
            .arg(source)
            .args([
                "-map",
                "0:a:0",
                "-vn",
                "-sn",
                "-dn",
                "-ar",
                "16000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                "-f",
                "wav",
                "-fs",
                "536870913",
            ])
            .arg(&wav_path)
            .output()
            .map_err(|error| format!("无法启动音频预处理：{error}"))?;

        if !extraction.status.success() {
            return Err("FFmpeg 无法提取语音音轨，请确认素材包含可读取的音频。".into());
        }

        let wav_size = fs::metadata(&wav_path)
            .map_err(|error| format!("无法读取预处理音频：{error}"))?
            .len();
        if wav_size == 0 || wav_size > MAX_TRANSCRIPTION_WAV_BYTES {
            return Err("预处理音频为空或超过 512 MB 安全限制。".into());
        }

        let output_base = temporary.join("transcript");
        let output = Command::new(whisper_cli)
            .args(["-m"])
            .arg(model)
            .args(["-f"])
            .arg(&wav_path)
            .args(["-oj", "-np", "-sns", "-nf", "-l"])
            .arg(language)
            .args(["-of"])
            .arg(&output_base)
            .output()
            .map_err(|error| format!("无法启动 whisper-cli：{error}"))?;

        if !output.status.success() {
            return Err("whisper.cpp 转写失败，请检查模型文件、音频格式和本机资源。".into());
        }
        if output.stderr.len() > MAX_FFMPEG_LOG_BYTES {
            return Err("Whisper 转写日志超过 4 MB 安全限制。".into());
        }

        let json_path = output_base.with_extension("json");
        let json_size = fs::metadata(&json_path)
            .map_err(|error| format!("Whisper 未生成转写 JSON：{error}"))?
            .len();
        if json_size == 0 || json_size > MAX_TRANSCRIPTION_JSON_BYTES {
            return Err("Whisper 转写结果为空或超过 20 MB 安全限制。".into());
        }
        let content = fs::read_to_string(&json_path)
            .map_err(|error| format!("无法读取 Whisper 转写结果：{error}"))?;
        parse_whisper_transcription(&content, &whisper_model_name(model))
    })();

    let _ = fs::remove_dir_all(&temporary);
    result
}

#[tauri::command]
pub fn media_transcribe_audio(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty()
        || project_id.len() > 256
        || media_id.is_empty()
        || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot
        .assets
        .iter()
        .position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let source = snapshot.assets[index].path.clone();
    if !source.is_file() {
        return Err("源文件已不存在，请重新连接原始素材文件。".into());
    }

    let probe = snapshot.assets[index]
        .probe
        .as_ref()
        .ok_or_else(|| "请先解析媒体信息，再进行语音转写。".to_string())?;
    if !probe.has_audio {
        return Err("该素材不包含可转写的音轨。".into());
    }
    if probe
        .duration_ms
        .is_some_and(|duration| duration > MAX_TRANSCRIPTION_DURATION_MS)
    {
        return Err("当前本地转写最多支持 2 小时素材，请先拆分音频。".into());
    }

    let language = env::var("AI_CONTENT_STUDIO_WHISPER_LANGUAGE")
        .unwrap_or_else(|_| "auto".into())
        .trim()
        .to_ascii_lowercase();
    if language.is_empty()
        || language.len() > 8
        || !language
            .chars()
            .all(|character| character.is_ascii_alphabetic())
    {
        return Err("AI_CONTENT_STUDIO_WHISPER_LANGUAGE 必须是 auto 或语言代码。".into());
    }

    let ffmpeg = find_ffmpeg()?;
    let whisper_cli = find_whisper_cli()?;
    let model = find_whisper_model()?;
    let transcription =
        transcribe_audio_file(&app, &ffmpeg, &whisper_cli, &model, &source, &language)?;
    snapshot.assets[index].transcription = Some(transcription);
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

const MAX_SCENE_THUMBNAILS: usize = 16;
const MAX_THUMBNAIL_BYTES: usize = 128 * 1024;

fn media_thumbnail_directory(app: &tauri::AppHandle, media_id: &str) -> Result<PathBuf, String> {
    if media_id.is_empty()
        || !media_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || character == '-')
    {
        return Err("素材标识无效，无法定位关键帧目录。".into());
    }
    let directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("无法定位关键帧目录：{error}"))?
        .join("media-thumbnails")
        .join(media_id);
    Ok(directory)
}

fn remove_media_thumbnails(app: &tauri::AppHandle, media_id: &str) -> Result<(), String> {
    let directory = media_thumbnail_directory(app, media_id)?;
    if directory.exists() {
        fs::remove_dir_all(directory).map_err(|error| format!("无法清理旧关键帧：{error}"))?;
    }
    Ok(())
}

fn sample_scene_indices(total: usize) -> Vec<usize> {
    if total <= MAX_SCENE_THUMBNAILS {
        return (0..total).collect();
    }
    (0..MAX_SCENE_THUMBNAILS)
        .map(|index| index * (total - 1) / (MAX_SCENE_THUMBNAILS - 1))
        .collect()
}

fn extract_scene_thumbnail(
    ffmpeg: &PathBuf,
    source: &PathBuf,
    timestamp_ms: u64,
) -> Result<Vec<u8>, String> {
    let seek_seconds = format!("{:.3}", timestamp_ms as f64 / 1000.0);
    let output = Command::new(ffmpeg)
        .args(["-hide_banner", "-nostdin", "-loglevel", "error", "-ss"])
        .arg(seek_seconds)
        .arg("-i")
        .arg(source)
        .args([
            "-map",
            "0:v:0",
            "-frames:v",
            "1",
            "-vf",
            "scale=320:-2",
            "-q:v",
            "8",
            "-an",
            "-sn",
            "-dn",
            "-f",
            "image2pipe",
            "-vcodec",
            "mjpeg",
            "-fs",
            "131073",
            "pipe:1",
        ])
        .output()
        .map_err(|error| format!("无法启动关键帧提取：{error}"))?;

    if !output.status.success() {
        return Err("无法从该时间点提取画面，请确认视频仍可读取。".into());
    }
    if output.stdout.len() < 4 || output.stdout.len() > MAX_THUMBNAIL_BYTES {
        return Err("关键帧图片为空或超过 128 KB 安全限制。".into());
    }
    if !output.stdout.starts_with(&[0xff, 0xd8]) || !output.stdout.ends_with(&[0xff, 0xd9]) {
        return Err("FFmpeg 返回的关键帧不是有效 JPEG 图片。".into());
    }
    Ok(output.stdout)
}

fn is_safe_thumbnail_file_name(file_name: &str) -> bool {
    file_name
        .strip_prefix("frame-")
        .and_then(|value| value.strip_suffix(".jpg"))
        .is_some_and(|digits| {
            digits.len() == 2 && digits.chars().all(|value| value.is_ascii_digit())
        })
}

fn encode_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut encoded = String::with_capacity(bytes.len().div_ceil(3) * 4);

    for chunk in bytes.chunks(3) {
        let first = chunk[0] as u32;
        let second = chunk.get(1).copied().unwrap_or(0) as u32;
        let third = chunk.get(2).copied().unwrap_or(0) as u32;
        let value = (first << 16) | (second << 8) | third;

        encoded.push(TABLE[((value >> 18) & 0x3f) as usize] as char);
        encoded.push(TABLE[((value >> 12) & 0x3f) as usize] as char);
        encoded.push(if chunk.len() > 1 {
            TABLE[((value >> 6) & 0x3f) as usize] as char
        } else {
            '='
        });
        encoded.push(if chunk.len() > 2 {
            TABLE[(value & 0x3f) as usize] as char
        } else {
            '='
        });
    }

    encoded
}

#[tauri::command]
pub fn media_extract_scene_thumbnails(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty()
        || project_id.len() > 256
        || media_id.is_empty()
        || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot
        .assets
        .iter()
        .position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let source = snapshot.assets[index].path.clone();
    if !source.is_file() {
        return Err("源文件已不存在，请重新连接原始素材文件。".into());
    }

    let analysis = snapshot.assets[index]
        .scene_analysis
        .clone()
        .ok_or_else(|| "请先完成视频镜头变化检测。".to_string())?;
    if analysis.scene_changes.is_empty() {
        return Err("没有可生成关键帧缩略图的镜头变化。".into());
    }

    let ffmpeg = find_ffmpeg()?;
    let directory = media_thumbnail_directory(&app, &media_id)?;
    let parent = directory
        .parent()
        .ok_or_else(|| "关键帧目录位置无效。".to_string())?;
    fs::create_dir_all(parent).map_err(|error| format!("无法创建关键帧目录：{error}"))?;
    let temporary = parent.join(format!(".tmp-{}-{}", media_id, Uuid::new_v4()));
    fs::create_dir_all(&temporary).map_err(|error| format!("无法创建关键帧临时目录：{error}"))?;

    let mut updated_analysis = analysis;
    for scene in &mut updated_analysis.scene_changes {
        scene.thumbnail_file = None;
    }

    let extraction = (|| -> Result<(), String> {
        for (thumbnail_index, scene_index) in
            sample_scene_indices(updated_analysis.scene_changes.len())
                .into_iter()
                .enumerate()
        {
            let timestamp_ms = updated_analysis.scene_changes[scene_index].timestamp_ms;
            let bytes = extract_scene_thumbnail(&ffmpeg, &source, timestamp_ms)?;
            let file_name = format!("frame-{:02}.jpg", thumbnail_index + 1);
            let file_path = temporary.join(&file_name);
            let mut file =
                File::create(&file_path).map_err(|error| format!("无法创建关键帧图片：{error}"))?;
            file.write_all(&bytes)
                .map_err(|error| format!("写入关键帧图片失败：{error}"))?;
            file.sync_all()
                .map_err(|error| format!("同步关键帧图片失败：{error}"))?;
            updated_analysis.scene_changes[scene_index].thumbnail_file = Some(file_name);
        }
        Ok(())
    })();

    if let Err(error) = extraction {
        let _ = fs::remove_dir_all(&temporary);
        return Err(error);
    }

    let backup = parent.join(format!(".backup-{}-{}", media_id, Uuid::new_v4()));
    let had_previous = directory.exists();
    if had_previous {
        fs::rename(&directory, &backup)
            .map_err(|error| format!("无法替换旧关键帧目录：{error}"))?;
    }
    if let Err(error) = fs::rename(&temporary, &directory) {
        if had_previous {
            let _ = fs::rename(&backup, &directory);
        }
        let _ = fs::remove_dir_all(&temporary);
        return Err(format!("无法保存关键帧图片：{error}"));
    }

    snapshot.assets[index].scene_analysis = Some(updated_analysis);
    if let Err(error) = save_media_library(&app, &snapshot) {
        let _ = fs::remove_dir_all(&directory);
        if had_previous {
            let _ = fs::rename(&backup, &directory);
        }
        return Err(error);
    }
    if had_previous {
        let _ = fs::remove_dir_all(&backup);
    }

    Ok(summarize_media_asset(&snapshot.assets[index]))
}

fn sample_temporal_timestamps(start_ms: u64, end_ms: u64, count: usize) -> Vec<u64> {
    if count < 2 || end_ms <= start_ms {
        return Vec::new();
    }
    let span = end_ms - start_ms;
    if span <= count as u64 {
        return Vec::new();
    }
    (0..count)
        .map(|index| start_ms + span * (index as u64 + 1) / (count as u64 + 1))
        .collect()
}

#[tauri::command]
pub fn media_sample_temporal_frames(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
    start_ms: u64,
    end_ms: u64,
    frame_count: usize,
) -> Result<Vec<MediaSceneThumbnailSummary>, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty() || project_id.len() > 256
        || media_id.is_empty() || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }
    if !(2..=12).contains(&frame_count) || end_ms <= start_ms {
        return Err("时间采样范围或帧数无效（每次需采样 2–12 帧）。".into());
    }

    let snapshot = load_media_library(&app)?;
    let asset = snapshot.assets.iter()
        .find(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    if asset.kind != "video" || asset.availability != "available" {
        return Err("只能对可用的视频素材进行时间采样。".into());
    }
    let duration_ms = asset.probe.as_ref().and_then(|probe| probe.duration_ms)
        .ok_or_else(|| "请先完成视频探测，确认素材时长。".to_string())?;
    if end_ms > duration_ms {
        return Err("采样结束时间超出视频时长。".into());
    }
    let source = asset.path.clone();
    if !source.is_file() {
        return Err("源文件已不存在，请重新连接原始素材文件。".into());
    }

    let timestamps = sample_temporal_timestamps(start_ms, end_ms, frame_count);
    if timestamps.len() != frame_count {
        return Err("采样区间过短，无法生成足够的不同时间点。".into());
    }
    let ffmpeg = find_ffmpeg()?;
    let mut frames = Vec::with_capacity(frame_count);
    for timestamp_ms in timestamps {
        let bytes = extract_scene_thumbnail(&ffmpeg, &source, timestamp_ms)?;
        frames.push(MediaSceneThumbnailSummary {
            timestamp_ms,
            data_url: format!("data:image/jpeg;base64,{}", encode_base64(&bytes)),
        });
    }
    Ok(frames)
}

#[tauri::command]
pub fn media_scene_thumbnails(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
) -> Result<Vec<MediaSceneThumbnailSummary>, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty()
        || project_id.len() > 256
        || media_id.is_empty()
        || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }

    let snapshot = load_media_library(&app)?;
    let asset = snapshot
        .assets
        .iter()
        .find(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let analysis = asset
        .scene_analysis
        .as_ref()
        .ok_or_else(|| "请先完成视频镜头变化检测。".to_string())?;
    let directory = media_thumbnail_directory(&app, &asset.id)?;
    let mut thumbnails = Vec::new();

    for scene in &analysis.scene_changes {
        let Some(file_name) = scene.thumbnail_file.as_deref() else {
            continue;
        };
        if !is_safe_thumbnail_file_name(file_name) {
            return Err("关键帧文件引用无效。".into());
        }
        let path = directory.join(file_name);
        let bytes = match fs::read(path) {
            Ok(bytes)
                if bytes.len() <= MAX_THUMBNAIL_BYTES
                    && bytes.starts_with(&[0xff, 0xd8])
                    && bytes.ends_with(&[0xff, 0xd9]) =>
            {
                bytes
            }
            _ => continue,
        };
        thumbnails.push(MediaSceneThumbnailSummary {
            timestamp_ms: scene.timestamp_ms,
            data_url: format!("data:image/jpeg;base64,{}", encode_base64(&bytes)),
        });
    }

    Ok(thumbnails)
}

#[tauri::command]
pub fn media_save_shot_understanding(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
    provider: String,
    model: String,
    frame_timestamps_ms: Vec<u64>,
    analysis: MediaShotUnderstandingAnalysis,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    let provider = provider.trim().to_string();
    let model = model.trim().to_string();
    if project_id.is_empty()
        || project_id.len() > 256
        || media_id.is_empty()
        || media_id.len() > 256
    {
        return Err("项目或素材标识无效。".into());
    }
    if !matches!(provider.as_str(), "openai" | "anthropic")
        || model.is_empty()
        || model.len() > 128
    {
        return Err("镜头理解 Provider 或模型标识无效。".into());
    }
    if frame_timestamps_ms.is_empty() || frame_timestamps_ms.len() > 12
        || !frame_timestamps_ms.windows(2).all(|pair| pair[0] < pair[1])
    {
        return Err("镜头理解关键帧时间码无效。".into());
    }
    let valid_list = |items: &[String]| {
        items.len() <= 12 && items.iter().all(|item| !item.trim().is_empty() && item.len() <= 300)
    };
    let valid_roles = ["opening", "evidence", "emotion", "transition", "ending", "atmosphere", "unknown"];
    let valid_shot_language = |language: &MediaShotLanguage| {
        ["extreme-wide", "wide", "medium", "close-up", "extreme-close-up", "unknown"].contains(&language.shot_scale.as_str())
            && ["static", "push-in", "pull-out", "pan", "tilt", "tracking", "handheld", "zoom", "unknown"].contains(&language.camera_movement.as_str())
            && ["start", "developing", "peak", "complete", "static", "unknown"].contains(&language.action_phase.as_str())
            && ["left-to-right", "right-to-left", "toward-camera", "away-camera", "vertical", "circular", "mixed", "unknown"].contains(&language.motion_direction.as_str())
    };

    if !valid_temporal_segments(analysis.temporal_segments.as_deref(), &frame_timestamps_ms) {
        return Err("动作片段时间范围或证据帧无效。".into());
    }
    if analysis.shot_summary.trim().is_empty()
        || analysis.shot_summary.len() > 1_200
        || !valid_list(&analysis.subjects)
        || !valid_list(&analysis.actions)
        || !valid_list(&analysis.visual_details)
        || !valid_list(&analysis.evidence)
        || analysis.narrative_roles.len() > 7
        || !analysis.narrative_roles.iter().all(|role| valid_roles.contains(&role.as_str()))
        || analysis.shot_language.as_ref().map_or(false, |language| !valid_shot_language(language))
        || !analysis.confidence.is_finite()
        || !(0.0..=1.0).contains(&analysis.confidence)
    {
        return Err("镜头理解结果字段无效或超出安全限制。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot
        .assets
        .iter()
        .position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    if snapshot.assets[index].kind != "video" || !snapshot.assets[index].path.is_file() {
        return Err("镜头理解结果只能保存到可用的视频素材。".into());
    }
    let duration_ms = snapshot.assets[index]
        .probe
        .as_ref()
        .and_then(|probe| probe.duration_ms)
        .ok_or_else(|| "素材尚未完成时长探测，无法校验镜头理解时间码。".to_string())?;
    if !valid_frame_timestamps(&frame_timestamps_ms, duration_ms) {
        return Err("镜头理解时间码必须严格递增且位于素材时长范围内。".into());
    }
    snapshot.assets[index].shot_understanding = Some(MediaShotUnderstandingSummary {
        provider,
        model,
        prompt_version: "shot-understanding-v4".into(),
        frame_timestamps_ms,
        analysis,
        analyzed_at_ms: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(u64::MAX as u128) as u64,
        human_review: None,
    });
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[index]))
}


#[tauri::command]
pub fn media_save_shot_record(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
    shot_id: String,
    start_ms: u64,
    end_ms: u64,
    boundary_source: String,
    provider: String,
    model: String,
    frame_timestamps_ms: Vec<u64>,
    analysis: MediaShotUnderstandingAnalysis,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    let shot_id = shot_id.trim().to_string();
    let boundary_source = boundary_source.trim().to_string();
    let provider = provider.trim().to_string();
    let model = model.trim().to_string();
    if project_id.is_empty() || project_id.len() > 256 || media_id.is_empty() || media_id.len() > 256
        || shot_id.is_empty() || shot_id.len() > 128
    {
        return Err("项目、素材或 Shot 标识无效。".into());
    }
    if start_ms >= end_ms || !matches!(boundary_source.as_str(), "scene-detection" | "manual")
        || !matches!(provider.as_str(), "openai" | "anthropic") || model.is_empty() || model.len() > 128
        || frame_timestamps_ms.len() < 2 || frame_timestamps_ms.len() > 12
        || !frame_timestamps_ms.windows(2).all(|pair| pair[0] < pair[1])
        || frame_timestamps_ms.iter().any(|timestamp| *timestamp < start_ms || *timestamp >= end_ms)
    {
        return Err("Shot 时间范围、来源或采样帧无效。".into());
    }
    let valid_list = |items: &[String]| {
        items.len() <= 12 && items.iter().all(|item| !item.trim().is_empty() && item.len() <= 300)
    };
    let valid_roles = ["opening", "evidence", "emotion", "transition", "ending", "atmosphere", "unknown"];
    let valid_shot_language = |language: &MediaShotLanguage| {
        ["extreme-wide", "wide", "medium", "close-up", "extreme-close-up", "unknown"].contains(&language.shot_scale.as_str())
            && ["static", "push-in", "pull-out", "pan", "tilt", "tracking", "handheld", "zoom", "unknown"].contains(&language.camera_movement.as_str())
            && ["start", "developing", "peak", "complete", "static", "unknown"].contains(&language.action_phase.as_str())
            && ["left-to-right", "right-to-left", "toward-camera", "away-camera", "vertical", "circular", "mixed", "unknown"].contains(&language.motion_direction.as_str())
    };
    if !valid_temporal_segments(analysis.temporal_segments.as_deref(), &frame_timestamps_ms)
        || analysis.shot_summary.trim().is_empty() || analysis.shot_summary.len() > 1_200
        || !valid_list(&analysis.subjects) || !valid_list(&analysis.actions)
        || !valid_list(&analysis.visual_details) || !valid_list(&analysis.evidence)
        || analysis.narrative_roles.len() > 7
        || !analysis.narrative_roles.iter().all(|role| valid_roles.contains(&role.as_str()))
        || analysis.shot_language.as_ref().map_or(false, |language| !valid_shot_language(language))
        || !analysis.confidence.is_finite() || !(0.0..=1.0).contains(&analysis.confidence)
    {
        return Err("Shot 理解结果字段无效或超出安全限制。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot.assets.iter().position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let duration_ms = snapshot.assets[index].probe.as_ref().and_then(|probe| probe.duration_ms)
        .ok_or_else(|| "素材尚未完成时长探测。".to_string())?;
    if end_ms > duration_ms || !snapshot.assets[index].path.is_file() || snapshot.assets[index].kind != "video" {
        return Err("Shot 范围超出可用视频素材。".into());
    }
    let analyzed_at_ms = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
        .as_millis().min(u64::MAX as u128) as u64;
    let mut record = MediaShotRecord {
        shot_id: shot_id.clone(), start_ms, end_ms, boundary_source, provider, model,
        prompt_version: "shot-understanding-v4".into(), frame_timestamps_ms, analysis,
        analyzed_at_ms, human_review: None, temporal_reviews: Vec::new(), confirmed_action_segments: Vec::new(),
    };
    let shots = &mut snapshot.assets[index].shots;
    if let Some(existing) = shots.iter_mut().find(|shot| shot.shot_id == shot_id) {
        // Keep second-pass evidence only when the refreshed first-pass candidate
        // still has the exact same index and source range.
        record.temporal_reviews = existing.temporal_reviews.iter().filter(|review| {
            record.analysis.temporal_segments.as_ref()
                .and_then(|segments| segments.get(review.segment_index))
                .map_or(false, |segment| {
                    segment.start_ms == review.candidate_start_ms
                        && segment.end_ms == review.candidate_end_ms
                })
        }).cloned().collect();
        record.confirmed_action_segments = existing.confirmed_action_segments.iter().filter(|confirmed| {
            record.temporal_reviews.iter().any(|review| review.review_id == confirmed.source_review_id)
        }).cloned().collect();
        *existing = record;
    } else {
        if shots.len() >= 2_000 {
            return Err("单个素材的 Shot 数量超过安全限制。".into());
        }
        shots.push(record);
        shots.sort_by_key(|shot| (shot.start_ms, shot.end_ms));
    }
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

#[tauri::command]
pub fn media_save_temporal_review(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
    shot_id: String,
    review: MediaTemporalReview,
) -> Result<MediaAssetSummary, String> {
    if project_id.trim().is_empty() || project_id.len() > 256
        || media_id.trim().is_empty() || media_id.len() > 256
        || shot_id.trim().is_empty() || shot_id.len() > 128
        || review.review_id.trim().is_empty() || review.review_id.len() > 128
        || (review.provider != "openai" && review.provider != "anthropic")
        || review.model.trim().is_empty() || review.model.len() > 128
        || review.prompt_version != "temporal-review-v1"
        || review.candidate_start_ms >= review.candidate_end_ms
        || review.frame_timestamps_ms.len() < 2 || review.frame_timestamps_ms.len() > 12
        || !review.frame_timestamps_ms.windows(2).all(|pair| pair[0] < pair[1])
        || review.frame_timestamps_ms.iter().any(|t| *t < review.candidate_start_ms || *t >= review.candidate_end_ms)
    {
        return Err("动作片段复核记录的标识、范围或采样帧无效。".into());
    }
    let valid_list = |items: &[String]| {
        items.len() <= 12 && items.iter().all(|item| !item.trim().is_empty() && item.len() <= 300)
    };
    let valid_roles = ["opening", "evidence", "emotion", "transition", "ending", "atmosphere", "unknown"];
    let valid_language = |language: &MediaShotLanguage| {
        ["extreme-wide", "wide", "medium", "close-up", "extreme-close-up", "unknown"].contains(&language.shot_scale.as_str())
            && ["static", "push-in", "pull-out", "pan", "tilt", "tracking", "handheld", "zoom", "unknown"].contains(&language.camera_movement.as_str())
            && ["start", "developing", "peak", "complete", "static", "unknown"].contains(&language.action_phase.as_str())
            && ["left-to-right", "right-to-left", "toward-camera", "away-camera", "vertical", "circular", "mixed", "unknown"].contains(&language.motion_direction.as_str())
    };
    if review.analysis.shot_summary.trim().is_empty() || review.analysis.shot_summary.len() > 1200
        || !valid_list(&review.analysis.subjects) || !valid_list(&review.analysis.actions)
        || !valid_list(&review.analysis.visual_details) || !valid_list(&review.analysis.evidence)
        || review.analysis.narrative_roles.len() > 7
        || !review.analysis.narrative_roles.iter().all(|role| valid_roles.contains(&role.as_str()))
        || review.analysis.shot_language.as_ref().map_or(false, |language| !valid_language(language))
        || !valid_temporal_segments(review.analysis.temporal_segments.as_deref(), &review.frame_timestamps_ms)
        || !review.analysis.confidence.is_finite() || !(0.0..=1.0).contains(&review.analysis.confidence)
    {
        return Err("动作片段复核结果无效，或证据帧未引用本次输入。".into());
    }
    let mut snapshot = load_media_library(&app)?;
    let index = snapshot.assets.iter().position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let shot = snapshot.assets[index].shots.iter_mut().find(|shot| shot.shot_id == shot_id)
        .ok_or_else(|| "指定 Shot 尚无模型理解结果。".to_string())?;
    if review.candidate_start_ms < shot.start_ms || review.candidate_end_ms > shot.end_ms
        || review.candidate_end_ms <= review.candidate_start_ms
        || review.frame_timestamps_ms.iter().any(|t| *t < shot.start_ms || *t >= shot.end_ms)
    {
        return Err("动作复核范围必须完全位于所属 Shot 内。".into());
    }
    let original = shot.analysis.temporal_segments.as_ref().and_then(|items| items.get(review.segment_index))
        .ok_or_else(|| "原始 Shot 中不存在对应的动作候选。".to_string())?;
    if original.start_ms != review.candidate_start_ms || original.end_ms != review.candidate_end_ms {
        return Err("动作候选索引与原始模型时间范围不匹配。".into());
    }
    if shot.temporal_reviews.len() >= 100 {
        return Err("单个 Shot 的动作复核记录超过安全限制。".into());
    }
    let mut saved = review;
    saved.analyzed_at_ms = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
        .as_millis().min(u64::MAX as u128) as u64;
    shot.temporal_reviews.retain(|item| item.segment_index != saved.segment_index);
    shot.temporal_reviews.push(saved);
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

#[tauri::command]
pub fn media_confirm_temporal_review(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
    shot_id: String,
    review_id: String,
    verified_segment_index: usize,
) -> Result<MediaAssetSummary, String> {
    if project_id.trim().is_empty() || project_id.len() > 256
        || media_id.trim().is_empty() || media_id.len() > 256
        || shot_id.trim().is_empty() || shot_id.len() > 128
        || review_id.trim().is_empty() || review_id.len() > 128
    {
        return Err("动作片段确认标识无效。".into());
    }
    let mut snapshot = load_media_library(&app)?;
    let asset_index = snapshot.assets.iter().position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let shot = snapshot.assets[asset_index].shots.iter_mut().find(|shot| shot.shot_id == shot_id)
        .ok_or_else(|| "指定 Shot 不存在。".to_string())?;
    let review = shot.temporal_reviews.iter().find(|review| review.review_id == review_id)
        .ok_or_else(|| "指定动作复核记录不存在。".to_string())?;
    let verified = review.analysis.temporal_segments.as_ref()
        .and_then(|segments| segments.get(verified_segment_index))
        .ok_or_else(|| "复核结果没有可确认的动作片段。".to_string())?;
    if verified.start_ms < review.candidate_start_ms || verified.end_ms > review.candidate_end_ms
        || verified.start_ms < shot.start_ms || verified.end_ms > shot.end_ms
        || verified.end_ms <= verified.start_ms
        || verified.evidence_timestamps_ms.len() < 2
        || verified.evidence_timestamps_ms.iter().any(|timestamp| {
            !review.frame_timestamps_ms.contains(timestamp)
                || *timestamp < verified.start_ms || *timestamp > verified.end_ms
        })
        || verified.action.trim().is_empty() || verified.action.len() > 200
        || !["start", "developing", "peak", "complete", "static", "unknown"].contains(&verified.action_phase.as_str())
        || !verified.confidence.is_finite() || !(0.0..=1.0).contains(&verified.confidence)
    {
        return Err("复核动作片段的范围或证据不足，不能人工确认。".into());
    }
    let confirmed_at_ms = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
        .as_millis().min(u64::MAX as u128) as u64;
    let record = MediaConfirmedActionSegment {
        segment_id: format!("{}-{}", review_id, verified_segment_index),
        source_review_id: review_id.to_string(),
        segment_index: verified_segment_index,
        start_ms: verified.start_ms,
        end_ms: verified.end_ms,
        action: verified.action.clone(),
        action_phase: verified.action_phase.clone(),
        confidence: verified.confidence,
        evidence_timestamps_ms: verified.evidence_timestamps_ms.clone(),
        confirmed_at_ms,
    };
    if let Some(existing) = shot.confirmed_action_segments.iter_mut().find(|item| item.segment_id == record.segment_id) {
        *existing = record;
    } else {
        if shot.confirmed_action_segments.len() >= 500 {
            return Err("单个 Shot 的已确认动作片段超过安全限制。".into());
        }
        shot.confirmed_action_segments.push(record);
        shot.confirmed_action_segments.sort_by_key(|item| (item.start_ms, item.end_ms));
    }
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[asset_index]))
}

#[tauri::command]
pub fn media_confirm_shot_record(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
    shot_id: String,
    reviewed_analysis: MediaShotUnderstandingAnalysis,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    let shot_id = shot_id.trim().to_string();
    if project_id.is_empty() || project_id.len() > 256
        || media_id.is_empty() || media_id.len() > 256
        || shot_id.is_empty() || shot_id.len() > 128
    {
        return Err("项目、素材或 Shot 标识无效。".into());
    }
    let valid_list = |items: &[String]| {
        items.len() <= 12 && items.iter().all(|item| !item.trim().is_empty() && item.len() <= 300)
    };
    let valid_roles = ["opening", "evidence", "emotion", "transition", "ending", "atmosphere", "unknown"];
    let valid_shot_language = |language: &MediaShotLanguage| {
        ["extreme-wide", "wide", "medium", "close-up", "extreme-close-up", "unknown"].contains(&language.shot_scale.as_str())
            && ["static", "push-in", "pull-out", "pan", "tilt", "tracking", "handheld", "zoom", "unknown"].contains(&language.camera_movement.as_str())
            && ["start", "developing", "peak", "complete", "static", "unknown"].contains(&language.action_phase.as_str())
            && ["left-to-right", "right-to-left", "toward-camera", "away-camera", "vertical", "circular", "mixed", "unknown"].contains(&language.motion_direction.as_str())
    };
    if reviewed_analysis.shot_summary.trim().is_empty() || reviewed_analysis.shot_summary.len() > 1_200
        || !valid_list(&reviewed_analysis.subjects) || !valid_list(&reviewed_analysis.actions)
        || !valid_list(&reviewed_analysis.visual_details) || !valid_list(&reviewed_analysis.evidence)
        || reviewed_analysis.narrative_roles.len() > 7
        || !reviewed_analysis.narrative_roles.iter().all(|role| valid_roles.contains(&role.as_str()))
        || reviewed_analysis.shot_language.as_ref().map_or(false, |language| !valid_shot_language(language))
        || !reviewed_analysis.confidence.is_finite() || !(0.0..=1.0).contains(&reviewed_analysis.confidence)
    {
        return Err("人工确认的 Shot 理解结果无效。".into());
    }
    let mut snapshot = load_media_library(&app)?;
    let index = snapshot.assets.iter().position(|asset| asset.project_id == project_id && asset.id == media_id)
        .ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let shot = snapshot.assets[index].shots.iter_mut().find(|shot| shot.shot_id == shot_id)
        .ok_or_else(|| "指定 Shot 尚无模型理解结果。".to_string())?;
    if !valid_temporal_segments( reviewed_analysis.temporal_segments.as_deref(), &shot.frame_timestamps_ms) {
        return Err("人工确认的动作片段范围或证据帧无效。".into());
    }
    let reviewed_at_ms = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
        .as_millis().min(u64::MAX as u128) as u64;
    shot.human_review = Some(MediaShotUnderstandingReview { reviewed_analysis, reviewed_at_ms });
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

#[tauri::command]
pub fn media_confirm_shot_understanding(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
    reviewed_analysis: MediaShotUnderstandingAnalysis,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim().to_string();
    let media_id = media_id.trim().to_string();
    if project_id.is_empty() || project_id.len() > 256 || media_id.is_empty() || media_id.len() > 256 {
        return Err("项目或素材标识无效。".into());
    }
    let valid_list = |items: &[String]| {
        items.len() <= 12 && items.iter().all(|item| !item.trim().is_empty() && item.len() <= 300)
    };
    let valid_roles = ["opening", "evidence", "emotion", "transition", "ending", "atmosphere", "unknown"];
    let valid_shot_language = |language: &MediaShotLanguage| {
        ["extreme-wide", "wide", "medium", "close-up", "extreme-close-up", "unknown"].contains(&language.shot_scale.as_str())
            && ["static", "push-in", "pull-out", "pan", "tilt", "tracking", "handheld", "zoom", "unknown"].contains(&language.camera_movement.as_str())
            && ["start", "developing", "peak", "complete", "static", "unknown"].contains(&language.action_phase.as_str())
            && ["left-to-right", "right-to-left", "toward-camera", "away-camera", "vertical", "circular", "mixed", "unknown"].contains(&language.motion_direction.as_str())
    };
    if reviewed_analysis.shot_summary.trim().is_empty()
        || reviewed_analysis.shot_summary.len() > 1_200
        || !valid_list(&reviewed_analysis.subjects)
        || !valid_list(&reviewed_analysis.actions)
        || !valid_list(&reviewed_analysis.visual_details)
        || !valid_list(&reviewed_analysis.evidence)
        || reviewed_analysis.narrative_roles.len() > 7
        || !reviewed_analysis.narrative_roles.iter().all(|role| valid_roles.contains(&role.as_str()))
        || reviewed_analysis.shot_language.as_ref().map_or(false, |language| !valid_shot_language(language))
        || !reviewed_analysis.confidence.is_finite()
        || !(0.0..=1.0).contains(&reviewed_analysis.confidence)
    {
        return Err("人工确认的镜头理解字段无效或超出安全限制。".into());
    }

    let mut snapshot = load_media_library(&app)?;
    let index = snapshot.assets.iter().position(|asset| {
        asset.project_id == project_id && asset.id == media_id
    }).ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    let frame_timestamps_ms = snapshot.assets[index]
        .shot_understanding
        .as_ref()
        .ok_or_else(|| "素材尚无模型镜头理解结果，无法确认。".to_string())?
        .frame_timestamps_ms
        .clone();
    if !valid_temporal_segments(reviewed_analysis.temporal_segments.as_deref(), &frame_timestamps_ms) {
        return Err("人工确认的动作片段时间范围或证据帧无效。".into());
    }
    let current = snapshot.assets[index].shot_understanding.as_mut()
        .ok_or_else(|| "素材尚无模型镜头理解结果，无法确认。".to_string())?;
    current.human_review = Some(MediaShotUnderstandingReview {
        reviewed_analysis,
        reviewed_at_ms: SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default()
            .as_millis().min(u64::MAX as u128) as u64,
    });
    save_media_library(&app, &snapshot)?;
    Ok(summarize_media_asset(&snapshot.assets[index]))
}

#[cfg(target_os = "macos")]
fn pick_media_files() -> Result<Vec<PathBuf>, String> {
    const SCRIPT: &str = concat!(
        "set selectedFiles to choose file with multiple selections allowed ",
        "of type {\"public.movie\", \"public.audio\", \"public.image\"}\n",
        "set outputText to \"\"\n",
        "repeat with selectedFile in selectedFiles\n",
        "set outputText to outputText & POSIX path of selectedFile & linefeed\n",
        "end repeat\n",
        "return outputText"
    );
    let output = Command::new("/usr/bin/osascript")
        .args(["-e", SCRIPT])
        .output()
        .map_err(|error| format!("无法打开 macOS 素材选择窗口：{error}"))?;
    if !output.status.success() {
        let error = String::from_utf8_lossy(&output.stderr);
        if error.contains("User canceled") || error.contains("-128") {
            return Ok(Vec::new());
        }
        return Err("素材选择窗口执行失败，请重试。".into());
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
pub fn media_list(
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
pub fn media_import_files(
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
        if snapshot
            .assets
            .iter()
            .any(|asset| asset.project_id == project_id && asset.path == canonical_path)
        {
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
            probe: None,
            scene_analysis: None,
            audio_analysis: None,
            transcription: None,
            quality_analysis: None,
            shot_understanding: None,
            shots: Vec::new(),
            source: None,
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


pub(crate) fn import_downloaded_online_asset(
    app: &tauri::AppHandle,
    project_id: &str,
    downloaded_path: &PathBuf,
    source: MediaAssetSource,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim();
    if project_id.is_empty() || project_id.len() > 256 {
        return Err("项目标识无效。".into());
    }
    let valid_provider_metadata = match source.provider.as_str() {
        "pexels" => {
            source.source_page_url.starts_with("https://www.pexels.com/video/")
                && source.license_name == "Pexels License"
                && source.license_url == "https://www.pexels.com/license/"
                && source.creator_url.as_ref().is_none_or(|value| value.starts_with("https://www.pexels.com/"))
        }
        "pixabay" => {
            source.source_page_url.starts_with("https://pixabay.com/videos/")
                && source.license_name == "Pixabay Content License"
                && source.license_url == "https://pixabay.com/service/license-summary/"
                && source.creator_url.as_ref().is_none_or(|value| value.starts_with("https://pixabay.com/users/"))
        }
        _ => false,
    };
    if !valid_provider_metadata
        || source.provider_asset_id.trim().is_empty()
        || source.provider_asset_id.len() > 64
        || source.search_query.trim().is_empty()
        || source.search_query.chars().count() > 180
        || source.creator_name.as_ref().is_some_and(|value| value.len() > 256)
        || source.creator_url.as_ref().is_some_and(|value| value.len() > 2048)
    {
        return Err("在线素材来源或许可信息无效，未加入素材库。".into());
    }

    let app_data = app.path().app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?;
    let online_assets_dir = app_data.join("online-assets");
    let canonical_directory = online_assets_dir.canonicalize()
        .map_err(|error| format!("在线素材下载目录不存在：{error}"))?;
    let canonical_file = downloaded_path.canonicalize()
        .map_err(|error| format!("无法定位已下载的视频文件：{error}"))?;
    if !canonical_file.starts_with(&canonical_directory)
        || !canonical_file.is_file()
        || canonical_file.extension().and_then(|value| value.to_str()) != Some("mp4")
    {
        return Err("下载文件不在应用的在线素材目录中，或不是 MP4 文件。".into());
    }
    let metadata = fs::metadata(&canonical_file)
        .map_err(|error| format!("无法读取下载文件信息：{error}"))?;
    if metadata.len() < 12 || metadata.len() > 350 * 1024 * 1024 {
        return Err("下载文件大小不符合在线素材安全限制。".into());
    }
    let mut header = [0_u8; 64];
    let mut file = File::open(&canonical_file)
        .map_err(|error| format!("无法验证下载文件：{error}"))?;
    let header_len = file.read(&mut header)
        .map_err(|error| format!("无法验证下载文件：{error}"))?;
    if header_len < 12 || !header[..header_len].windows(4).any(|part| part == b"ftyp") {
        return Err("下载文件不是有效的 MP4 视频。".into());
    }

    let mut snapshot = load_media_library(app)?;
    if let Some(existing) = snapshot.assets.iter().find(|asset| {
        asset.project_id == project_id
            && asset.source.as_ref().is_some_and(|item| {
                item.provider == source.provider
                    && item.provider_asset_id == source.provider_asset_id
            })
    }) {
        let summary = summarize_media_asset(existing);
        let _ = fs::remove_file(&canonical_file);
        return Ok(summary);
    }

    let imported_at_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(u64::MAX as u128) as u64;
    let provider_label = if source.provider == "pixabay" { "Pixabay" } else { "Pexels" };
    let name = format!("{provider_label}-{}.mp4", source.provider_asset_id);
    let record = MediaAssetRecord {
        id: Uuid::new_v4().to_string(),
        project_id: project_id.to_string(),
        name,
        path: canonical_file,
        kind: "video".into(),
        extension: "mp4".into(),
        size_bytes: metadata.len(),
        imported_at_ms,
        probe: None,
        scene_analysis: None,
        audio_analysis: None,
        transcription: None,
        quality_analysis: None,
        shot_understanding: None,
        shots: Vec::new(),
        source: Some(source),
    };
    let summary = summarize_media_asset(&record);
    snapshot.assets.push(record);
    save_media_library(app, &snapshot)?;
    Ok(summary)
}


pub(crate) fn import_generated_audio_asset(
    app: &tauri::AppHandle,
    project_id: &str,
    generated_path: &PathBuf,
) -> Result<MediaAssetSummary, String> {
    let project_id = project_id.trim();
    if project_id.is_empty() || project_id.len() > 256 {
        return Err("项目标识无效。".into());
    }
    let app_data = app.path().app_data_dir()
        .map_err(|error| format!("无法定位应用数据目录：{error}"))?;
    let generated_dir = app_data.join("generated-audio");
    let canonical_dir = generated_dir.canonicalize()
        .map_err(|error| format!("配音输出目录不存在：{error}"))?;
    let canonical_file = generated_path.canonicalize()
        .map_err(|error| format!("无法定位生成的配音文件：{error}"))?;
    if !canonical_file.starts_with(&canonical_dir)
        || !canonical_file.is_file()
        || canonical_file.extension().and_then(|value| value.to_str()) != Some("wav")
    {
        return Err("生成的配音文件不在允许的音频目录中。".into());
    }
    let metadata = fs::metadata(&canonical_file)
        .map_err(|error| format!("无法读取生成音频文件状态：{error}"))?;
    if metadata.len() < 44 || metadata.len() > 15 * 1024 * 1024 {
        return Err("生成的配音文件大小无效或超过 15 MB。".into());
    }
    let mut header = [0_u8; 12];
    let mut file = File::open(&canonical_file)
        .map_err(|error| format!("无法验证生成音频文件：{error}"))?;
    file.read_exact(&mut header)
        .map_err(|error| format!("生成音频文件头不完整：{error}"))?;
    if &header[..4] != b"RIFF" || &header[8..12] != b"WAVE" {
        return Err("语音服务返回内容不是有效 WAV 音频。".into());
    }
    let ffprobe = find_ffprobe()?;
    let probe = probe_media_file(&ffprobe, &canonical_file)?;
    if !probe.has_audio || probe.has_video || probe.duration_ms.unwrap_or(0) == 0 {
        return Err("生成的配音未通过音频流探测。".into());
    }
    let imported_at_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(u64::MAX as u128) as u64;
    let id = Uuid::new_v4().to_string();
    let record = MediaAssetRecord {
        id: id.clone(),
        project_id: project_id.to_string(),
        name: format!("AI 配音-{}.wav", &id[..8]),
        path: canonical_file,
        kind: "audio".into(),
        extension: "wav".into(),
        size_bytes: metadata.len(),
        imported_at_ms,
        probe: Some(probe),
        scene_analysis: None,
        audio_analysis: None,
        transcription: None,
        quality_analysis: None,
        shot_understanding: None,
        shots: Vec::new(),
        source: None,
    };
    let summary = summarize_media_asset(&record);
    let mut snapshot = load_media_library(app)?;
    snapshot.assets.push(record);
    save_media_library(app, &snapshot)?;
    Ok(summary)
}


#[derive(Clone)]
pub(crate) struct RenderInputAsset {
    pub(crate) id: String,
    pub(crate) name: String,
    pub(crate) path: PathBuf,
    pub(crate) kind: String,
    pub(crate) duration_ms: Option<u64>,
    pub(crate) width: Option<u32>,
    pub(crate) height: Option<u32>,
    pub(crate) frame_rate: Option<f64>,
}

pub(crate) fn resolve_render_inputs(
    app: &tauri::AppHandle,
    project_id: &str,
    media_ids: &[String],
    expected_kind: &str,
) -> Result<Vec<RenderInputAsset>, String> {
    let snapshot = load_media_library(app)?;
    let mut inputs = Vec::with_capacity(media_ids.len());
    for media_id in media_ids {
        let record = snapshot
            .assets
            .iter()
            .find(|asset| asset.project_id.as_str() == project_id && asset.id.as_str() == media_id.as_str())
            .ok_or_else(|| format!("素材 {media_id} 不属于当前项目或已被移除。"))?;
        let kind_matches = match expected_kind {
            "video" => record.kind == "video",
            "audio" => record.kind == "audio"
                || (record.kind == "video"
                    && record.probe.as_ref().map(|probe| probe.has_audio).unwrap_or(false)),
            _ => false,
        };
        if !kind_matches {
            return Err(format!("素材「{}」不包含所需的 {expected_kind} 流。", record.name));
        }
        let canonical_path = record
            .path
            .canonicalize()
            .map_err(|error| format!("无法定位素材「{}」：{error}", record.name))?;
        if !canonical_path.is_file() {
            return Err(format!("素材「{}」不是可读取的文件。", record.name));
        }
        inputs.push(RenderInputAsset {
            id: record.id.clone(),
            name: record.name.clone(),
            path: canonical_path,
            kind: expected_kind.to_string(),
            duration_ms: record.probe.as_ref().and_then(|probe| probe.duration_ms),
            width: record.probe.as_ref().and_then(|probe| probe.width),
            height: record.probe.as_ref().and_then(|probe| probe.height),
            frame_rate: record.probe.as_ref().and_then(|probe| probe.frame_rate),
        });
    }
    Ok(inputs)
}

#[cfg(test)]
mod media_analysis_tests {
    use super::{
        encode_base64, has_quarter_turn_rotation, is_safe_thumbnail_file_name, parse_audio_silence_segments,
        parse_audio_volume, parse_whisper_transcription, sample_scene_indices,
    };

    #[test]
    fn detects_display_matrix_quarter_turn_rotation() {
        let clockwise = serde_json::json!({
            "side_data_list": [{"side_data_type":"Display Matrix","rotation":-90.0}]
        });
        assert_eq!(has_quarter_turn_rotation(&clockwise), Ok(true));

        let half_turn = serde_json::json!({
            "side_data_list": [{"side_data_type":"Display Matrix","rotation":180.0}]
        });
        assert_eq!(has_quarter_turn_rotation(&half_turn), Ok(false));

        let no_rotation = serde_json::json!({"width":1920,"height":1080});
        assert_eq!(has_quarter_turn_rotation(&no_rotation), Ok(false));
    }

    #[test]
    fn rejects_non_quarter_turn_display_rotation() {
        let rotated = serde_json::json!({
            "side_data_list": [{"side_data_type":"Display Matrix","rotation":12.5}]
        });
        assert!(has_quarter_turn_rotation(&rotated).is_err());
    }

    #[test]
    fn samples_all_scene_indices_when_under_limit() {
        assert_eq!(sample_scene_indices(3), vec![0, 1, 2]);
    }

    #[test]
    fn samples_evenly_across_long_scene_lists() {
        let indices = sample_scene_indices(200);
        assert_eq!(indices.len(), 16);
        assert_eq!(indices.first(), Some(&0));
        assert_eq!(indices.last(), Some(&199));
        assert!(indices.windows(2).all(|pair| pair[0] < pair[1]));
    }

    #[test]
    fn accepts_only_generated_thumbnail_file_names() {
        assert!(is_safe_thumbnail_file_name("frame-01.jpg"));
        assert!(is_safe_thumbnail_file_name("frame-16.jpg"));
        assert!(!is_safe_thumbnail_file_name("../frame-01.jpg"));
        assert!(!is_safe_thumbnail_file_name("frame-1.jpg"));
        assert!(!is_safe_thumbnail_file_name("frame-aa.jpg"));
        assert!(!is_safe_thumbnail_file_name("frame-01.png"));
    }

    #[test]
    fn parses_completed_silence_intervals_and_trailing_silence() {
        let log = [
            "[silencedetect] silence_start: 0.000",
            "[silencedetect] silence_end: 1.250 | silence_duration: 1.250",
            "[silencedetect] silence_start: 8.500",
        ]
        .join("\n");
        let segments = parse_audio_silence_segments(&log, Some(10_000));

        assert_eq!(segments.len(), 2);
        assert_eq!(segments[0].start_ms, 0);
        assert_eq!(segments[0].end_ms, 1_250);
        assert_eq!(segments[1].start_ms, 8_500);
        assert_eq!(segments[1].end_ms, 10_000);
    }

    #[test]
    fn ignores_invalid_or_unmatched_silence_timestamps() {
        let log = [
            "[silencedetect] silence_start: -1.000",
            "[silencedetect] silence_end: 2.000 | silence_duration: 2.000",
            "[silencedetect] silence_start: nan",
        ]
        .join("\n");

        assert!(parse_audio_silence_segments(&log, None).is_empty());
    }

    #[test]
    fn parses_finite_volume_measurements_only() {
        let log = [
            "[Parsed_volumedetect_0] mean_volume: -22.4 dB",
            "[Parsed_volumedetect_0] max_volume: -1.8 dB",
        ]
        .join("\n");

        assert_eq!(parse_audio_volume(&log, "mean_volume:"), Some(-22.4));
        assert_eq!(parse_audio_volume(&log, "max_volume:"), Some(-1.8));
        assert_eq!(
            parse_audio_volume("mean_volume: -inf dB", "mean_volume:"),
            None
        );
    }

    #[test]
    fn parses_whisper_json_into_timed_transcript_segments() {
        let content = r#"{
            "result": { "language": "zh" },
            "transcription": [
                {
                    "timestamps": { "offsets": { "from": 1200, "to": 2800 } },
                    "text": " 你好，世界。 "
                },
                {
                    "timestamps": { "offsets": { "from": 3000, "to": 4200 } },
                    "text": "这是第二段。"
                },
                {
                    "timestamps": { "offsets": { "from": 5000, "to": 5000 } },
                    "text": "无效的零长度片段"
                }
            ]
        }"#;
        let summary = parse_whisper_transcription(content, "ggml-small.bin").unwrap();

        assert_eq!(summary.provider, "whisper.cpp");
        assert_eq!(summary.model, "ggml-small.bin");
        assert_eq!(summary.language.as_deref(), Some("zh"));
        assert_eq!(summary.segments.len(), 2);
        assert_eq!(summary.segments[0].start_ms, 1_200);
        assert_eq!(summary.segments[0].end_ms, 2_800);
        assert_eq!(summary.segments[0].text, "你好，世界。");
    }

    #[test]
    fn rejects_whisper_json_without_transcription_array() {
        assert!(
            parse_whisper_transcription(r#"{"result":{"language":"en"}}"#, "ggml-base.bin")
                .is_err()
        );
    }

    #[test]
    fn accepts_empty_whisper_transcription_without_fabricating_segments() {
        let summary = parse_whisper_transcription(
            r#"{"result":{"language":"en"},"transcription":[]}"#,
            "ggml-base.bin",
        )
        .unwrap();

        assert_eq!(summary.language.as_deref(), Some("en"));
        assert!(summary.segments.is_empty());
    }

    #[test]
    fn validates_temporal_frame_timestamps_against_media_duration() {
        assert!(valid_frame_timestamps(&[1_000, 2_000, 3_000], 4_000));
        assert!(!valid_frame_timestamps(&[], 4_000));
        assert!(!valid_frame_timestamps(&[2_000, 1_000], 4_000));
        assert!(!valid_frame_timestamps(&[1_000, 4_000], 4_000));
        assert!(valid_frame_timestamps(&(1..=12).map(|value| value * 500).collect::<Vec<_>>(), 7_000));\n        assert!(!valid_frame_timestamps(&(1..=13).map(|value| value * 500).collect::<Vec<_>>(), 8_000));
    }

    #[test]
    fn samples_unique_evenly_spaced_timestamps_inside_half_open_range() {
        assert_eq!(
            sample_temporal_timestamps(1_000, 6_000, 6),
            vec![1_714, 2_428, 3_142, 3_857, 4_571, 5_285]
        );
        assert_eq!(sample_temporal_timestamps(0, 6, 6), Vec::<u64>::new());
        assert_eq!(sample_temporal_timestamps(500, 500, 3), Vec::<u64>::new());
        assert_eq!(sample_temporal_timestamps(0, 1_000, 1), Vec::<u64>::new());\n        assert_eq!(sample_temporal_timestamps(0, 13_000, 12).len(), 12);
    }

    #[test]
    fn legacy_shot_record_loads_without_temporal_reviews() {
        let legacy = serde_json::json!({
            "shotId": "shot-100-5000",
            "startMs": 100,
            "endMs": 5000,
            "boundarySource": "scene-detection",
            "provider": "openai",
            "model": "test-model",
            "promptVersion": "shot-understanding-v4",
            "frameTimestampsMs": [500, 1500],
            "analysis": {
                "shotSummary": "人物走动",
                "subjects": ["人物"],
                "actions": ["走动"],
                "visualDetails": [],
                "narrativeRoles": ["unknown"],
                "confidence": 0.7,
                "evidence": []
            },
            "analyzedAtMs": 6000,
            "humanReview": null
        });
        let parsed: super::MediaShotRecord =
            serde_json::from_value(legacy).expect("legacy Shot remains readable");
        assert!(parsed.temporal_reviews.is_empty());
        assert!(parsed.confirmed_action_segments.is_empty());
    }

    #[test]
    fn encodes_binary_data_as_base64() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
    }

    #[test]
    fn legacy_shot_understanding_loads_without_human_review() {
        let legacy = serde_json::json!({
            "provider": "openai",
            "model": "test-model",
            "promptVersion": "shot-understanding-v1",
            "frameTimestampsMs": [1000],
            "analysis": {
                "shotSummary": "人物走进房间",
                "subjects": ["人物"],
                "actions": ["走进"],
                "visualDetails": ["室内"],
                "narrativeRoles": ["opening"],
                "confidence": 0.8,
                "evidence": ["关键帧 1000ms"]
            },
            "analyzedAtMs": 2000
        });
        let parsed: super::MediaShotUnderstandingSummary =
            serde_json::from_value(legacy).expect("legacy summary remains readable");
        assert!(parsed.human_review.is_none());
    }
}
