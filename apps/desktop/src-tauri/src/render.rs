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
    output_file_name: String,
    render_plan: serde_json::Value,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedRenderInput {
    media_id: String,
    name: String,
    duration_ms: Option<u64>,
    kind: String,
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
    duration_ms: u64,
    output_width: u32,
    output_height: u32,
    output_frame_rate: f64,
    inputs: Vec<PreparedRenderInput>,
    limitations: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct RenderFileSnapshot {
    path: PathBuf,
    size_bytes: u64,
    modified_at_ms: u64,
}

fn snapshot_render_file(path: &PathBuf) -> Result<RenderFileSnapshot, String> {
    let metadata = fs::metadata(path).map_err(|error| format!("无法读取素材文件状态：{error}"))?;
    if !metadata.is_file() {
        return Err("渲染输入不是普通文件。".into());
    }
    let modified_at_ms = metadata.modified()
        .map_err(|error| format!("无法读取素材修改时间：{error}"))?
        .duration_since(UNIX_EPOCH)
        .map_err(|error| format!("素材修改时间无效：{error}"))?
        .as_millis()
        .min(u64::MAX as u128) as u64;
    Ok(RenderFileSnapshot {
        path: path.clone(),
        size_bytes: metadata.len(),
        modified_at_ms,
    })
}

#[derive(Serialize, Deserialize)]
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
    media_ids: Vec<String>,
    video_input_paths: Vec<PathBuf>,
    audio_input_paths: Vec<PathBuf>,
    video_input_snapshots: Vec<RenderFileSnapshot>,
    audio_input_snapshots: Vec<RenderFileSnapshot>,
    subtitle_input_path: Option<PathBuf>,
    subtitle_input_snapshot: Option<RenderFileSnapshot>,
    render_plan: serde_json::Value,
    filter_graph: String,
    output_width: u32,
    output_height: u32,
    output_frame_rate: f64,
    completed_at_ms: Option<u64>,
    output_size_bytes: Option<u64>,
    error_message: Option<String>,
}


fn json_number(value: &serde_json::Value, key: &str) -> Result<f64, String> {
    let number = value.get(key).and_then(serde_json::Value::as_f64)
        .ok_or_else(|| format!("Render Plan 缺少有效数值字段 {key}。"))?;
    if !number.is_finite() {
        return Err(format!("Render Plan 字段 {key} 不是有限数值。"));
    }
    Ok(number)
}

fn json_string<'a>(value: &'a serde_json::Value, key: &str) -> Result<&'a str, String> {
    value.get(key).and_then(serde_json::Value::as_str)
        .filter(|text| !text.trim().is_empty())
        .ok_or_else(|| format!("Render Plan 缺少有效字符串字段 {key}。"))
}

fn json_array<'a>(value: &'a serde_json::Value, key: &str) -> Result<&'a Vec<serde_json::Value>, String> {
    value.get(key).and_then(serde_json::Value::as_array)
        .ok_or_else(|| format!("Render Plan 缺少数组字段 {key}。"))
}

struct ValidatedRenderPlan {
    duration_ms: u64,
    media_ids: Vec<String>,
    video_media_ids: Vec<String>,
    audio_media_ids: Vec<String>,
}

fn validate_render_plan(plan: &serde_json::Value) -> Result<ValidatedRenderPlan, String> {
    if plan.get("schemaVersion").and_then(serde_json::Value::as_u64) != Some(1)
        || plan.get("compositionSchemaVersion").and_then(serde_json::Value::as_u64) != Some(2)
    {
        return Err("不支持的 Render Plan 或 Shot Composition 版本。".into());
    }
    let duration = json_number(plan, "durationMs")?;
    if duration <= 0.0 || duration > u64::MAX as f64 {
        return Err("Render Plan 总时长无效。".into());
    }
    let duration_ms = duration.round() as u64;
    let shots = json_array(plan, "shots")?;
    if shots.is_empty() {
        return Err("Render Plan 没有镜头。".into());
    }
    let mut shot_ids = Vec::new();
    let mut unique_shot_ids = std::collections::HashSet::new();
    let mut previous_end = 0.0;
    for shot in shots {
        let id = json_string(shot, "shotId")?.to_string();
        if !unique_shot_ids.insert(id.clone()) {
            return Err(format!("Render Plan 存在重复镜头标识 {id}。"));
        }
        let start = json_number(shot, "timelineStartMs")?;
        let length = json_number(shot, "durationMs")?;
        if start < 0.0 || length <= 0.0 || (start - previous_end).abs() > 2.0 {
            return Err(format!("镜头 {id} 的全局时间线不连续或无效。"));
        }
        previous_end = start + length;
        shot_ids.push(id);
    }
    if (previous_end - duration).abs() > 2.0 {
        return Err("Render Plan 总时长与镜头时间线不一致。".into());
    }

    let mut video_ids = Vec::new();
    let mut audio_ids = Vec::new();
    let mut all_ids = std::collections::BTreeSet::new();
    let video = json_array(plan, "video")?;
    if video.is_empty() {
        return Err("Render Plan 至少需要一个视频片段。".into());
    }
    for clip in video {
        let id = json_string(clip, "id")?;
        let shot_id = json_string(clip, "shotId")?;
        if !unique_shot_ids.contains(shot_id) {
            return Err(format!("视频片段 {id} 引用了不存在的镜头。"));
        }
        let kind = json_string(clip, "kind")?;
        if !matches!(kind, "voiceover" | "dialogue" | "music" | "ambience" | "sound-effect") {
            return Err(format!("音频片段 {id} 的轨道类型无效。"));
        }
        let media_id = json_string(clip, "mediaId")?.to_string();
        let start = json_number(clip, "sourceStartMs")?;
        let end = json_number(clip, "sourceEndMs")?;
        let timeline = json_number(clip, "timelineStartMs")?;
        let length = json_number(clip, "durationMs")?;
        let rate = json_number(clip, "playbackRate")?;
        if start < 0.0 || end <= start || timeline < 0.0 || length <= 0.0 || rate <= 0.0
            || timeline + length > duration + 2.0
            || ((end - start) - length * rate).abs() > 2.0
        {
            return Err(format!("视频片段 {id} 的源时间、时间线或变速参数无效。"));
        }
        let crop = clip.get("crop").ok_or_else(|| format!("视频片段 {id} 缺少裁切参数。"))?;
        let x = json_number(crop, "x")?;
        let y = json_number(crop, "y")?;
        let width = json_number(crop, "width")?;
        let height = json_number(crop, "height")?;
        if x < 0.0 || y < 0.0 || width <= 0.0 || height <= 0.0
            || x + width > 1.0 || y + height > 1.0
        {
            return Err(format!("视频片段 {id} 的裁切范围超出归一化画布。"));
        }
        video_ids.push(media_id.clone());
        all_ids.insert(media_id);
    }

    for clip in json_array(plan, "audio")? {
        let id = json_string(clip, "id")?;
        let shot_id = json_string(clip, "shotId")?;
        if !unique_shot_ids.contains(shot_id) {
            return Err(format!("音频片段 {id} 引用了不存在的镜头。"));
        }
        let media_id = json_string(clip, "mediaId")?.to_string();
        let start = json_number(clip, "sourceStartMs")?;
        let end = json_number(clip, "sourceEndMs")?;
        let timeline = json_number(clip, "timelineStartMs")?;
        let length = json_number(clip, "durationMs")?;
        let gain = json_number(clip, "gainDb")?;
        let fade_in = json_number(clip, "fadeInMs")?;
        let fade_out = json_number(clip, "fadeOutMs")?;
        if start < 0.0 || end <= start || timeline < 0.0 || length <= 0.0
            || timeline + length > duration + 2.0
            || ((end - start) - length).abs() > 2.0
            || fade_in < 0.0 || fade_out < 0.0 || fade_in + fade_out > length
            || !gain.is_finite() || !(-60.0..=12.0).contains(&gain)
        {
            return Err(format!("音频片段 {id} 的源时间、时间线或混音参数无效。"));
        }
        audio_ids.push(media_id.clone());
        all_ids.insert(media_id);
    }

    for cue in json_array(plan, "subtitles")? {
        let id = json_string(cue, "id")?;
        let shot_id = json_string(cue, "shotId")?;
        if !unique_shot_ids.contains(shot_id) {
            return Err(format!("字幕 {id} 引用了不存在的镜头。"));
        }
        let text = json_string(cue, "text")?;
        if text.chars().count() > 1000 {
            return Err(format!("字幕 {id} 文本超过 1000 个字符。"));
        }
        let start = json_number(cue, "startMs")?;
        let end = json_number(cue, "endMs")?;
        if start < 0.0 || end <= start || end > duration + 2.0 {
            return Err(format!("字幕 {id} 的时间范围无效。"));
        }
    }

    for transition in json_array(plan, "transitions")? {
        let id = json_string(transition, "id")?;
        let from = json_string(transition, "fromShotId")?;
        let to = json_string(transition, "toShotId")?;
        let from_index = shot_ids.iter().position(|shot| shot == from);
        let to_index = shot_ids.iter().position(|shot| shot == to);
        if !matches!((from_index, to_index), (Some(a), Some(b)) if b == a + 1) {
            return Err(format!("转场 {id} 必须引用时间线上相邻的镜头。"));
        }
        let visual_type = json_string(transition, "visualType")?;
        if !matches!(visual_type, "cut" | "dissolve" | "fade" | "match-cut") {
            return Err(format!("转场 {id} 的视觉类型无效。"));
        }
        let audio_type = json_string(transition, "audioType")?;
        if !matches!(audio_type, "continuous" | "crossfade" | "hard-cut" | "silence") {
            return Err(format!("转场 {id} 的音频类型无效。"));
        }
        let transition_ms = json_number(transition, "durationMs")?;
        if transition_ms < 0.0 {
            return Err(format!("转场 {id} 的时长无效。"));
        }
    }

    let declared = json_array(plan, "mediaIds")?;
    let mut declared_ids = std::collections::BTreeSet::new();
    for item in declared {
        let id = item.as_str().filter(|text| !text.trim().is_empty())
            .ok_or_else(|| "Render Plan mediaIds 包含无效素材标识。".to_string())?;
        if !declared_ids.insert(id.to_string()) {
            return Err(format!("Render Plan 包含重复素材标识 {id}。"));
        }
    }
    if declared_ids.len() > MAX_RENDER_INPUTS {
        return Err(format!("渲染输入数量不能超过 {MAX_RENDER_INPUTS} 项。"));
    }
    if declared_ids != all_ids {
        return Err("Render Plan mediaIds 与视频/音频轨道引用不一致。".into());
    }

    Ok(ValidatedRenderPlan {
        media_ids: declared_ids.into_iter().collect(),
        video_media_ids: video_ids,
        audio_media_ids: audio_ids,
        duration_ms,
    })
}


struct CompiledFilterGraph {
    graph: String,
    width: u32,
    height: u32,
    frame_rate: f64,
}

fn build_ffmpeg_filter_graph(
    plan: &serde_json::Value,
    video_inputs: &[media::RenderInputAsset],
    audio_inputs: &[media::RenderInputAsset],
) -> Result<CompiledFilterGraph, String> {
    let video = json_array(plan, "video")?;
    let audio = json_array(plan, "audio")?;
    if video.is_empty() || video.len() != video_inputs.len() || audio.len() != audio_inputs.len() {
        return Err("Render Plan 与已解析的媒体输入数量不一致。".into());
    }
    for transition in json_array(plan, "transitions")? {
        let visual_type = json_string(transition, "visualType")?;
        let transition_duration = json_number(transition, "durationMs")?;
        let audio_type = json_string(transition, "audioType")?;
        if !matches!(visual_type, "cut" | "match-cut") || (transition_duration > 0.0 && audio_type != "crossfade") {
            return Err("当前 FFmpeg 合成切片仅支持硬切/Match Cut；Dissolve 和 Fade 暂不执行。".into());
        }
        if audio_type == "crossfade" && transition_duration <= 0.0 {
            return Err("音频 Crossfade 必须设置正数时长。".into());
        }
    }

    let first = video_inputs.first().ok_or_else(|| "缺少视频输入。".to_string())?;
    let width = first.width.ok_or_else(|| format!("素材「{}」缺少视频宽度探测结果。", first.name))? & !1;
    let height = first.height.ok_or_else(|| format!("素材「{}」缺少视频高度探测结果。", first.name))? & !1;
    if width < 2 || height < 2 {
        return Err("视频输出尺寸无效。".into());
    }
    let frame_rate = first.frame_rate
        .filter(|rate| rate.is_finite() && *rate >= 1.0 && *rate <= 120.0)
        .unwrap_or(30.0);

    let total_duration_ms = json_number(plan, "durationMs")?;
    let mut graph_parts = Vec::new();
    let mut video_labels = Vec::new();
    let mut expected_timeline_ms = 0.0;

    for (index, (clip, input)) in video.iter().zip(video_inputs.iter()).enumerate() {
        let id = json_string(clip, "id")?;
        let source_start = json_number(clip, "sourceStartMs")?;
        let source_end = json_number(clip, "sourceEndMs")?;
        let timeline_start = json_number(clip, "timelineStartMs")?;
        let clip_duration = json_number(clip, "durationMs")?;
        let rate = json_number(clip, "playbackRate")?;
        if (timeline_start - expected_timeline_ms).abs() > 2.0 {
            return Err(format!("视频片段 {id} 与前一片段存在时间线空隙或重叠；当前首版只支持连续硬切。"));
        }
        expected_timeline_ms = timeline_start + clip_duration;

        let source_width = input.width.ok_or_else(|| format!("素材「{}」缺少宽度探测结果。", input.name))?;
        let source_height = input.height.ok_or_else(|| format!("素材「{}」缺少高度探测结果。", input.name))?;
        let crop = clip.get("crop").ok_or_else(|| format!("视频片段 {id} 缺少裁切参数。"))?;
        let nx = json_number(crop, "x")?;
        let ny = json_number(crop, "y")?;
        let nw = json_number(crop, "width")?;
        let nh = json_number(crop, "height")?;
        let crop_width = ((source_width as f64 * nw).round() as u32).min(source_width) & !1;
        let crop_height = ((source_height as f64 * nh).round() as u32).min(source_height) & !1;
        let crop_x = ((source_width as f64 * nx).round() as u32).min(source_width.saturating_sub(crop_width)) & !1;
        let crop_y = ((source_height as f64 * ny).round() as u32).min(source_height.saturating_sub(crop_height)) & !1;
        if crop_width < 2 || crop_height < 2 {
            return Err(format!("视频片段 {id} 的裁切区域过小，无法编码。"));
        }
        let label = format!("v{index}");
        graph_parts.push(format!(
            "[{index}:v:0]trim=start={:.3}:end={:.3},setpts=(PTS-STARTPTS)/{:.6},crop={crop_width}:{crop_height}:{crop_x}:{crop_y},scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={frame_rate:.3}[{label}]",
            source_start / 1000.0, source_end / 1000.0, rate
        ));
        video_labels.push(format!("[{label}]"));
    }
    if (expected_timeline_ms - total_duration_ms).abs() > 2.0 {
        return Err("视频轨道覆盖时长与 Render Plan 总时长不一致。".into());
    }
    if video_labels.len() == 1 {
        graph_parts.push(format!("{}null[vout]", video_labels[0]));
    } else {
        graph_parts.push(format!("{}concat=n={}:v=1:a=0[vout]", video_labels.join(""), video_labels.len()));
    }

    let mut spoken_labels = Vec::new();
    let mut bed_labels = Vec::new();
    let mut effect_labels = Vec::new();
    for (index, (clip, _input)) in audio.iter().zip(audio_inputs.iter()).enumerate() {
        let input_index = video.len() + index;
        let source_start = json_number(clip, "sourceStartMs")?;
        let source_end = json_number(clip, "sourceEndMs")?;
        let timeline_start = json_number(clip, "timelineStartMs")?;
        let clip_duration = json_number(clip, "durationMs")?;
        let gain = json_number(clip, "gainDb")?;
        let fade_in = json_number(clip, "fadeInMs")?;
        let fade_out = json_number(clip, "fadeOutMs")?;
        let kind = json_string(clip, "kind")?;
        let mut filters = vec![format!(
            "[{input_index}:a:0]atrim=start={:.3}:end={:.3},asetpts=PTS-STARTPTS,volume={gain:.3}dB",
            source_start / 1000.0, source_end / 1000.0
        )];
        if fade_in > 0.0 {
            filters.push(format!("afade=t=in:st=0:d={:.3}", fade_in / 1000.0));
        }
        if fade_out > 0.0 {
            filters.push(format!("afade=t=out:st={:.3}:d={:.3}", (clip_duration - fade_out) / 1000.0, fade_out / 1000.0));
        }
        filters.push(format!("adelay={}:all=1[a{index}]", timeline_start.round() as u64));
        graph_parts.push(filters.join(","));
        match kind {
            "voiceover" | "dialogue" => spoken_labels.push(format!("[a{index}]")),
            "music" | "ambience" => bed_labels.push(format!("[a{index}]")),
            "sound-effect" => effect_labels.push(format!("[a{index}]")),
            _ => return Err(format!("音频片段类型 {kind} 不受支持。")),
        }
    }

    // Mix spoken tracks separately so they can act as the sidechain key.
    // Music and ambience are automatically ducked while speech is present;
    // sound effects retain their authored level and are mixed independently.
    let mut final_audio_labels = Vec::new();
    let mix_group = |labels: &[String], output: &str, parts: &mut Vec<String>| {
        if labels.is_empty() {
            return;
        }
        if labels.len() == 1 {
            parts.push(format!("{}anull[{output}]", labels[0]));
        } else {
            parts.push(format!(
                "{}amix=inputs={}:duration=longest:normalize=0[{output}]",
                labels.join(""), labels.len()
            ));
        }
    };
    if !spoken_labels.is_empty() {
        mix_group(&spoken_labels, "speechbus", &mut graph_parts);
        final_audio_labels.push("[speechbus]".to_string());
    }
    if !bed_labels.is_empty() {
        mix_group(&bed_labels, "bedbus", &mut graph_parts);
        if !spoken_labels.is_empty() {
            graph_parts.push(
                "[bedbus][speechbus]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350:makeup=1[duckedbed]".into()
            );
            final_audio_labels.push("[duckedbed]".to_string());
        } else {
            final_audio_labels.push("[bedbus]".to_string());
        }
    }
    for (index, label) in effect_labels.iter().enumerate() {
        let output = format!("effect{index}");
        graph_parts.push(format!("{label}anull[{output}]"));
        final_audio_labels.push(format!("[{output}]"));
    }
    if !final_audio_labels.is_empty() {
        graph_parts.push(format!(
            "{}amix=inputs={}:duration=longest:normalize=0,apad=whole_dur={:.3},atrim=duration={:.3},asetpts=PTS-STARTPTS[aout]",
            final_audio_labels.join(""), final_audio_labels.len(), total_duration_ms / 1000.0, total_duration_ms / 1000.0
        ));
    }

    Ok(CompiledFilterGraph {
        graph: graph_parts.join(";"),
        width,
        height,
        frame_rate,
    })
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
    validate_output_file_name(&request.output_file_name)?;
    validate_render_plan(&request.render_plan).map(|_| ())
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

fn srt_timestamp(milliseconds: u64) -> String {
    let hours = milliseconds / 3_600_000;
    let minutes = (milliseconds % 3_600_000) / 60_000;
    let seconds = (milliseconds % 60_000) / 1_000;
    let millis = milliseconds % 1_000;
    format!("{hours:02}:{minutes:02}:{seconds:02},{millis:03}")
}

fn compile_srt(plan: &serde_json::Value) -> Result<Option<String>, String> {
    let mut cues: Vec<&serde_json::Value> = json_array(plan, "subtitles")?.iter().collect();
    if cues.is_empty() {
        return Ok(None);
    }
    if cues.len() > 1000 {
        return Err("单条成片字幕数量不能超过 1000 条。".into());
    }
    cues.sort_by(|left, right| {
        json_number(left, "startMs").unwrap_or(0.0)
            .total_cmp(&json_number(right, "startMs").unwrap_or(0.0))
    });
    let mut output = String::new();
    for (index, cue) in cues.iter().enumerate() {
        let text = json_string(cue, "text")?;
        let start = json_number(cue, "startMs")?.round().max(0.0) as u64;
        let end = json_number(cue, "endMs")?.round().max(0.0) as u64;
        if end <= start {
            return Err("字幕时间范围无效，无法生成 SRT。".into());
        }
        let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
        let safe_text: String = normalized.chars()
            .filter(|character| !character.is_control() || *character == '\n' || *character == '\t')
            .collect();
        if safe_text.trim().is_empty() {
            return Err("字幕文本清理后为空，无法生成 SRT。".into());
        }
        output.push_str(&format!(
            "{}\n{} --> {}\n{}\n\n",
            index + 1,
            srt_timestamp(start),
            srt_timestamp(end),
            safe_text.trim(),
        ));
    }
    Ok(Some(output))
}

fn write_srt_file(path: &PathBuf, content: &str) -> Result<(), String> {
    let mut file = File::create(path).map_err(|error| format!("无法创建 SRT 字幕文件：{error}"))?;
    file.write_all(content.as_bytes()).map_err(|error| format!("写入 SRT 字幕文件失败：{error}"))?;
    file.sync_all().map_err(|error| format!("同步 SRT 字幕文件失败：{error}"))?;
    Ok(())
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
    let validated_plan = validate_render_plan(&request.render_plan)?;
    let video_inputs = media::resolve_render_inputs(&app, &project_id, &validated_plan.video_media_ids, "video")?;
    let audio_inputs = media::resolve_render_inputs(&app, &project_id, &validated_plan.audio_media_ids, "audio")?;
    for (clip, input) in request.render_plan["video"].as_array().unwrap().iter().zip(video_inputs.iter()) {
        let source_end = clip.get("sourceEndMs").and_then(serde_json::Value::as_f64).unwrap_or(f64::INFINITY);
        let duration = input.duration_ms.ok_or_else(|| format!("素材「{}」尚未完成媒体探测。", input.name))?;
        if source_end > duration as f64 + 2.0 {
            return Err(format!("视频片段引用超出素材「{}」的实际时长。", input.name));
        }
    }
    for (clip, input) in request.render_plan["audio"].as_array().unwrap().iter().zip(audio_inputs.iter()) {
        let source_end = clip.get("sourceEndMs").and_then(serde_json::Value::as_f64).unwrap_or(f64::INFINITY);
        let duration = input.duration_ms.ok_or_else(|| format!("素材「{}」尚未完成媒体探测。", input.name))?;
        if source_end > duration as f64 + 2.0 {
            return Err(format!("音频片段引用超出素材「{}」的实际时长。", input.name));
        }
    }
    let compiled_graph = build_ffmpeg_filter_graph(&request.render_plan, &video_inputs, &audio_inputs)?;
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
    let subtitle_input_path = if let Some(srt) = compile_srt(&request.render_plan)? {
        let path = jobs_dir.join(format!("{job_id}.srt"));
        if let Err(error) = write_srt_file(&path, &srt) {
            let _ = fs::remove_file(&path);
            return Err(error);
        }
        Some(path.canonicalize().map_err(|error| format!("无法确认 SRT 字幕文件：{error}"))?)
    } else {
        None
    };
    let subtitle_input_snapshot = subtitle_input_path.as_ref()
        .map(snapshot_render_file)
        .transpose()?;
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
        media_ids: validated_plan.media_ids.clone(),
        video_input_paths: video_inputs.iter().map(|input| input.path.clone()).collect(),
        audio_input_paths: audio_inputs.iter().map(|input| input.path.clone()).collect(),
        video_input_snapshots: video_inputs.iter().map(|input| snapshot_render_file(&input.path)).collect::<Result<Vec<_>, _>>()?,
        audio_input_snapshots: audio_inputs.iter().map(|input| snapshot_render_file(&input.path)).collect::<Result<Vec<_>, _>>()?,
        subtitle_input_path: subtitle_input_path.clone(),
        subtitle_input_snapshot,
        render_plan: request.render_plan.clone(),
        filter_graph: compiled_graph.graph.clone(),
        output_width: compiled_graph.width,
        output_height: compiled_graph.height,
        output_frame_rate: compiled_graph.frame_rate,
        completed_at_ms: None,
        output_size_bytes: None,
        error_message: None,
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
        duration_ms: validated_plan.duration_ms,
        output_width: compiled_graph.width,
        output_height: compiled_graph.height,
        output_frame_rate: compiled_graph.frame_rate,
        inputs: video_inputs.into_iter().chain(audio_inputs).map(|input| PreparedRenderInput {
            media_id: input.id,
            name: input.name,
            duration_ms: input.duration_ms,
            kind: input.kind,
        }).collect(),
        limitations: vec![
            "当前仅完成任务准备和输入快照，不会启动 FFmpeg 或生成视频。".into(),
            "FFmpeg 滤镜图已编译并保存，但尚未启动 FFmpeg 执行。".into(),
            "执行前仍需重新验证源文件内容指纹、流信息及输出配置。".into(),
            "字幕以 MP4 内嵌可开关的 mov_text 纯文本软字幕轨道输出；不烧录进画面，也不保留 emphasis 样式。".into(),
        ],
    })
}


#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderExecutionResult {
    job_id: String,
    status: String,
    output_path: String,
    output_size_bytes: Option<u64>,
    error_message: Option<String>,
}

fn current_time_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(u64::MAX as u128) as u64
}

fn validate_subtitle_stream(expected: bool, actual: bool) -> Result<(), String> {
    match (expected, actual) {
        (true, false) => Err("Composition 包含字幕，但成片缺少字幕流。".into()),
        (false, true) => Err("Composition 未包含字幕，但成片出现非预期字幕流。".into()),
        _ => Ok(()),
    }
}

fn validate_render_output(
    probe: &media::MediaProbeSummary,
    plan: &serde_json::Value,
    expected_width: u32,
    expected_height: u32,
    expected_frame_rate: f64,
    expected_duration_ms: u64,
) -> Result<(), String> {
    if !probe.has_video {
        return Err("FFmpeg 输出文件缺少视频流。".into());
    }
    if probe.width != Some(expected_width) || probe.height != Some(expected_height) {
        return Err(format!(
            "成片分辨率不符合预期：期望 {}×{}，实际 {:?}×{:?}。",
            expected_width, expected_height, probe.width, probe.height
        ));
    }
    let actual_duration = probe.duration_ms.ok_or_else(|| "ffprobe 未能读取成片时长。".to_string())?;
    if !expected_frame_rate.is_finite() || expected_frame_rate < 1.0 || expected_frame_rate > 120.0 {
        return Err("渲染任务的目标帧率无效。".into());
    }
    let actual_frame_rate = probe.frame_rate.ok_or_else(|| "ffprobe 未能读取成片帧率。".to_string())?;
    let frame_rate_tolerance = (expected_frame_rate * 0.005).max(0.1);
    if (actual_frame_rate - expected_frame_rate).abs() > frame_rate_tolerance {
        return Err(format!(
            "成片帧率不符合预期：期望 {:.3} fps，实际 {:.3} fps。",
            expected_frame_rate, actual_frame_rate
        ));
    }
    let tolerance_ms = (1000.0 / expected_frame_rate).ceil().max(100.0) as u64;
    if actual_duration.abs_diff(expected_duration_ms) > tolerance_ms {
        return Err(format!(
            "成片时长不符合预期：期望 {} ms，实际 {} ms（容差 {} ms）。",
            expected_duration_ms, actual_duration, tolerance_ms
        ));
    }
    let expects_audio = plan.get("audio").and_then(serde_json::Value::as_array)
        .is_some_and(|clips| !clips.is_empty());
    if expects_audio && !probe.has_audio {
        return Err("Composition 包含音频轨道，但成片缺少音频流。".into());
    }
    if !expects_audio && probe.has_audio {
        return Err("Composition 未包含音频轨道，但成片出现了非预期音频流。".into());
    }
    let format = probe.format_name.as_deref().unwrap_or_default();
    if !format.split(',').any(|name| name == "mp4" || name == "mov") {
        return Err(format!("成片容器不是受支持的 MP4 容器：{format}。"));
    }
    Ok(())
}

fn validate_source_bounds(
    plan: &serde_json::Value,
    video_inputs: &[media::RenderInputAsset],
    audio_inputs: &[media::RenderInputAsset],
) -> Result<(), String> {
    for (clip, input) in json_array(plan, "video")?.iter().zip(video_inputs.iter()) {
        let source_end = json_number(clip, "sourceEndMs")?;
        let duration = input.duration_ms.ok_or_else(|| format!("素材「{}」尚未完成媒体探测。", input.name))?;
        if source_end > duration as f64 + 2.0 {
            return Err(format!("视频片段引用超出素材「{}」的实际时长。", input.name));
        }
    }
    for (clip, input) in json_array(plan, "audio")?.iter().zip(audio_inputs.iter()) {
        let source_end = json_number(clip, "sourceEndMs")?;
        let duration = input.duration_ms.ok_or_else(|| format!("素材「{}」尚未完成媒体探测。", input.name))?;
        if source_end > duration as f64 + 2.0 {
            return Err(format!("音频片段引用超出素材「{}」的实际时长。", input.name));
        }
    }
    Ok(())
}


fn fail_render_job(
    manifest_path: &PathBuf,
    manifest: &mut RenderJobManifest,
    message: String,
) -> Result<RenderExecutionResult, String> {
    let _ = fs::remove_file(&manifest.output_path);
    manifest.status = "failed".into();
    manifest.completed_at_ms = Some(current_time_ms());
    manifest.output_size_bytes = None;
    manifest.error_message = Some(message.clone());
    write_manifest(manifest_path, manifest)?;
    Ok(RenderExecutionResult {
        job_id: manifest.job_id.clone(),
        status: "failed".into(),
        output_path: manifest.output_path.to_string_lossy().into_owned(),
        output_size_bytes: None,
        error_message: Some(message),
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderReviewFrame {
    timestamp_ms: u64,
    data_url: String,
}

fn encode_review_frame(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut output = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let first = chunk[0] as usize;
        let second = chunk.get(1).copied().unwrap_or(0) as usize;
        let third = chunk.get(2).copied().unwrap_or(0) as usize;
        output.push(TABLE[first >> 2] as char);
        output.push(TABLE[((first & 3) << 4) | (second >> 4)] as char);
        output.push(if chunk.len() > 1 { TABLE[((second & 15) << 2) | (third >> 6)] as char } else { '=' });
        output.push(if chunk.len() > 2 { TABLE[third & 63] as char } else { '=' });
    }
    output
}

#[tauri::command]
pub async fn render_sample_output_frames(
    app: tauri::AppHandle,
    job_id: String,
    frame_count: usize,
) -> Result<Vec<RenderReviewFrame>, String> {
    if !(2..=12).contains(&frame_count) {
        return Err("成片审片采样需为 2–12 帧。".into());
    }
    let parsed_id = Uuid::parse_str(&job_id).map_err(|_| "渲染任务标识无效。".to_string())?;
    let job_id = parsed_id.to_string();
    let app_data = app.path().app_data_dir().map_err(|error| format!("无法定位渲染工作目录：{error}"))?;
    let jobs_dir = app_data.join("render-jobs");
    let manifest_path = jobs_dir.join(format!("{job_id}.json"));
    let bytes = fs::read(&manifest_path).map_err(|error| format!("无法读取渲染任务：{error}"))?;
    let manifest: RenderJobManifest = serde_json::from_slice(&bytes)
        .map_err(|error| format!("渲染任务文件损坏：{error}"))?;
    if manifest.job_id != job_id || manifest.status != "completed" || manifest.completed_at_ms.is_none() {
        return Err("只有已完成的渲染任务才能进行成片审片。".into());
    }
    let output_dir = app_data.join("render-outputs").canonicalize()
        .map_err(|error| format!("无法确认成片目录：{error}"))?;
    let output_path = manifest.output_path.canonicalize()
        .map_err(|error| format!("成片文件不存在或无法读取：{error}"))?;
    if output_path.parent() != Some(output_dir.as_path()) || !output_path.is_file() {
        return Err("成片路径不在允许的渲染输出目录中。".into());
    }
    let output_size = fs::metadata(&output_path)
        .map_err(|error| format!("无法读取成片文件状态：{error}"))?.len();
    if output_size == 0 || manifest.output_size_bytes != Some(output_size) {
        return Err("成片文件大小与已验收的渲染任务记录不一致。".into());
    }
    let duration_ms = validate_render_plan(&manifest.render_plan)?.duration_ms;
    let ffmpeg = manifest.ffmpeg_path.canonicalize()
        .map_err(|error| format!("原 FFmpeg 可执行文件已不可用：{error}"))?;
    if !ffmpeg.is_file() || ffmpeg_version(&ffmpeg)? != manifest.ffmpeg_version {
        return Err("FFmpeg 可执行文件或版本与成片渲染任务不一致。".into());
    }
    let timestamps: Vec<u64> = (0..frame_count)
        .map(|index| duration_ms.saturating_mul(index as u64 + 1) / (frame_count as u64 + 1))
        .collect();
    tauri::async_runtime::spawn_blocking(move || {
        let mut frames = Vec::with_capacity(frame_count);
        for timestamp_ms in timestamps {
            let seek_seconds = format!("{:.3}", timestamp_ms as f64 / 1000.0);
            let output = Command::new(&ffmpeg)
                .args([
                    "-hide_banner", "-loglevel", "error", "-nostdin", "-ss",
                    seek_seconds.as_str(),
                    "-i", output_path.to_string_lossy().as_ref(),
                    "-frames:v", "1", "-vf", "scale=960:-2",
                    "-q:v", "6", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1",
                ])
                .output()
                .map_err(|error| format!("无法启动 FFmpeg 成片抽帧：{error}"))?;
            if !output.status.success() || output.stdout.is_empty() || output.stdout.len() > 500_000 {
                return Err(format!("成片在 {} ms 处抽帧失败或图像超出限制。", timestamp_ms));
            }
            frames.push(RenderReviewFrame {
                timestamp_ms,
                data_url: format!("data:image/jpeg;base64,{}", encode_review_frame(&output.stdout)),
            });
        }
        Ok(frames)
    }).await.map_err(|error| format!("成片抽帧任务异常：{error}"))?
}


#[tauri::command]
pub async fn render_analyze_output_audio(
    app: tauri::AppHandle,
    job_id: String,
) -> Result<serde_json::Value, String> {
    let parsed_id = Uuid::parse_str(&job_id).map_err(|_| "渲染任务标识无效。".to_string())?;
    let job_id = parsed_id.to_string();
    let app_data = app.path().app_data_dir().map_err(|error| format!("无法定位渲染工作目录：{error}"))?;
    let manifest_path = app_data.join("render-jobs").join(format!("{job_id}.json"));
    let bytes = fs::read(&manifest_path).map_err(|error| format!("无法读取渲染任务：{error}"))?;
    let manifest: RenderJobManifest = serde_json::from_slice(&bytes)
        .map_err(|error| format!("渲染任务文件损坏：{error}"))?;
    if manifest.job_id != job_id || manifest.status != "completed" || manifest.completed_at_ms.is_none() {
        return Err("只有已完成的渲染任务才能进行音频审查。".into());
    }
    let plan = validate_render_plan(&manifest.render_plan)?;
    if plan.audio_media_ids.is_empty() {
        return Ok(serde_json::json!({
            "hasAudio": false,
            "message": "本次 Composition 没有配置音轨。"
        }));
    }
    let output_dir = app_data.join("render-outputs").canonicalize()
        .map_err(|error| format!("无法确认成片目录：{error}"))?;
    let output_path = manifest.output_path.canonicalize()
        .map_err(|error| format!("成片文件不存在或无法读取：{error}"))?;
    if output_path.parent() != Some(output_dir.as_path()) || !output_path.is_file() {
        return Err("成片路径不在允许的渲染输出目录中。".into());
    }
    let output_size = fs::metadata(&output_path)
        .map_err(|error| format!("无法读取成片文件状态：{error}"))?.len();
    if output_size == 0 || manifest.output_size_bytes != Some(output_size) {
        return Err("成片文件大小与已验收的渲染任务记录不一致。".into());
    }
    let ffmpeg = manifest.ffmpeg_path.canonicalize()
        .map_err(|error| format!("原 FFmpeg 可执行文件已不可用：{error}"))?;
    if !ffmpeg.is_file() || ffmpeg_version(&ffmpeg)? != manifest.ffmpeg_version {
        return Err("FFmpeg 可执行文件或版本与成片渲染任务不一致。".into());
    }
    let app_for_task = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let duration_ms = plan.duration_ms;
        let analysis = media::analyze_audio_file(&ffmpeg, &output_path, Some(duration_ms))?;
        let audio_analysis = serde_json::to_value(analysis)
            .map_err(|error| format!("无法序列化成片音频分析：{error}"))?;
        let mut result = serde_json::json!({
            "hasAudio": true,
            "audioAnalysis": audio_analysis
        });
        if duration_ms <= 2 * 60 * 60 * 1000 {
            let language = std::env::var("AI_CONTENT_STUDIO_WHISPER_LANGUAGE")
                .unwrap_or_else(|_| "auto".into())
                .trim()
                .to_ascii_lowercase();
            let valid_language = !language.is_empty()
                && language.len() <= 8
                && language.chars().all(|character| character.is_ascii_alphabetic());
            let transcription = (|| -> Result<serde_json::Value, String> {
                if !valid_language {
                    return Err("AI_CONTENT_STUDIO_WHISPER_LANGUAGE 必须是 auto 或语言代码。".into());
                }
                let whisper_cli = media::find_whisper_cli()?;
                let model = media::find_whisper_model()?;
                let transcript = media::transcribe_audio_file(
                    &app_for_task,
                    &ffmpeg,
                    &whisper_cli,
                    &model,
                    &output_path,
                    &language,
                )?;
                serde_json::to_value(transcript)
                    .map_err(|error| format!("无法序列化成片转写结果：{error}"))
            })();
            match transcription {
                Ok(transcript) => result["transcription"] = transcript,
                Err(error) => result["transcriptionUnavailable"] = serde_json::Value::String(error),
            }
        } else {
            result["transcriptionUnavailable"] = serde_json::Value::String(
                "本地语音转写最多支持 2 小时成片。".into()
            );
        }
        Ok(result)
    }).await.map_err(|error| format!("成片音频分析任务异常：{error}"))?
}

#[tauri::command]
pub async fn render_execute_job(
    app: tauri::AppHandle,
    job_id: String,
) -> Result<RenderExecutionResult, String> {
    let parsed_id = Uuid::parse_str(&job_id).map_err(|_| "渲染任务标识无效。".to_string())?;
    let job_id = parsed_id.to_string();
    let app_data = app.path().app_data_dir().map_err(|error| format!("无法定位渲染工作目录：{error}"))?;
    let jobs_dir = app_data.join("render-jobs");
    let manifest_path = jobs_dir.join(format!("{job_id}.json"));
    let bytes = fs::read(&manifest_path).map_err(|error| format!("无法读取渲染任务：{error}"))?;
    let mut manifest: RenderJobManifest = serde_json::from_slice(&bytes)
        .map_err(|error| format!("渲染任务文件损坏：{error}"))?;
    if manifest.job_id != job_id || manifest.status != "prepared" {
        return Err("渲染任务不存在、已执行或当前状态不允许执行。".into());
    }

    let output_dir = app_data.join("render-outputs").canonicalize()
        .map_err(|error| format!("无法确认成片目录：{error}"))?;
    if manifest.output_path.parent() != Some(output_dir.as_path()) || manifest.output_path.exists() {
        return Err("渲染输出路径不安全或目标文件已存在。".into());
    }
    let ffmpeg_path = manifest.ffmpeg_path.canonicalize()
        .map_err(|error| format!("原 FFmpeg 可执行文件已不可用：{error}"))?;
    if !ffmpeg_path.is_file() || ffmpeg_version(&ffmpeg_path)? != manifest.ffmpeg_version {
        return Err("FFmpeg 可执行文件或版本与任务准备时不一致，请重新准备任务。".into());
    }

    let validated_plan = validate_render_plan(&manifest.render_plan)?;
    let video_inputs = media::resolve_render_inputs(
        &app, &manifest.project_id, &validated_plan.video_media_ids, "video",
    )?;
    let audio_inputs = media::resolve_render_inputs(
        &app, &manifest.project_id, &validated_plan.audio_media_ids, "audio",
    )?;
    let current_video_paths: Vec<PathBuf> = video_inputs.iter().map(|input| input.path.clone()).collect();
    let current_audio_paths: Vec<PathBuf> = audio_inputs.iter().map(|input| input.path.clone()).collect();
    if current_video_paths != manifest.video_input_paths || current_audio_paths != manifest.audio_input_paths {
        return Err("素材文件路径已变化，请重新准备渲染任务。".into());
    }
    let current_video_snapshots = video_inputs.iter().map(|input| snapshot_render_file(&input.path)).collect::<Result<Vec<_>, _>>()?;
    let current_audio_snapshots = audio_inputs.iter().map(|input| snapshot_render_file(&input.path)).collect::<Result<Vec<_>, _>>()?;
    if current_video_snapshots != manifest.video_input_snapshots || current_audio_snapshots != manifest.audio_input_snapshots {
        return Err("素材文件大小或修改时间已变化，请重新准备渲染任务。".into());
    }
    validate_source_bounds(&manifest.render_plan, &video_inputs, &audio_inputs)?;
    let expected_subtitles = !json_array(&manifest.render_plan, "subtitles")?.is_empty();
    let subtitle_input_path = match (&manifest.subtitle_input_path, &manifest.subtitle_input_snapshot) {
        (Some(path), Some(expected_snapshot)) => {
            let jobs_dir = jobs_dir.canonicalize()
                .map_err(|error| format!("无法确认渲染任务目录：{error}"))?;
            let canonical_path = path.canonicalize()
                .map_err(|error| format!("SRT 字幕文件不存在：{error}"))?;
            if canonical_path.parent() != Some(jobs_dir.as_path()) {
                return Err("SRT 字幕文件不在允许的渲染任务目录中。".into());
            }
            let current_snapshot = snapshot_render_file(&canonical_path)?;
            if &current_snapshot != expected_snapshot {
                return Err("SRT 字幕文件已变化，请重新准备渲染任务。".into());
            }
            Some(canonical_path)
        }
        (None, None) => None,
        _ => return Err("渲染任务字幕文件快照不完整。".into()),
    };
    if expected_subtitles != subtitle_input_path.is_some() {
        return Err("Render Plan 字幕与渲染任务 SRT 文件不一致。".into());
    }
    let compiled_graph = build_ffmpeg_filter_graph(&manifest.render_plan, &video_inputs, &audio_inputs)?;
    if compiled_graph.graph != manifest.filter_graph
        || compiled_graph.width != manifest.output_width
        || compiled_graph.height != manifest.output_height
        || (compiled_graph.frame_rate - manifest.output_frame_rate).abs() > 0.001
    {
        return Err("媒体信息或滤镜图与任务准备快照不一致，请重新准备任务。".into());
    }

    manifest.status = "running".into();
    manifest.error_message = None;
    write_manifest(&manifest_path, &manifest)?;

    let mut input_paths = manifest.video_input_paths.clone();
    input_paths.extend(manifest.audio_input_paths.clone());
    if let Some(path) = subtitle_input_path.clone() {
        input_paths.push(path);
    }
    let filter_graph = manifest.filter_graph.clone();
    let output_path = manifest.output_path.clone();
    let video_input_count = manifest.video_input_paths.len();
    let audio_input_count = manifest.audio_input_paths.len();
    let include_audio = !validated_plan.audio_media_ids.is_empty();
    let include_subtitles = subtitle_input_path.is_some();
    let ffmpeg_command_path = ffmpeg_path.clone();
    let output_result = tauri::async_runtime::spawn_blocking(move || {
        let mut command = Command::new(ffmpeg_command_path);
        command.arg("-hide_banner").arg("-loglevel").arg("error").arg("-nostdin").arg("-n");
        for path in input_paths { command.arg("-i").arg(path); }
        command.arg("-filter_complex").arg(filter_graph).arg("-map").arg("[vout]");
        if include_audio { command.arg("-map").arg("[aout]").arg("-c:a").arg("aac").arg("-b:a").arg("192k"); }
        if include_subtitles {
            let subtitle_input_index = video_input_count + audio_input_count;
            command.arg("-map").arg(format!("{subtitle_input_index}:s:0"))
                .arg("-c:s").arg("mov_text")
                .arg("-metadata:s:s:0").arg("language=zho")
                .arg("-disposition:s:0").arg("default");
        }
        command.arg("-c:v").arg("libx264").arg("-preset").arg("medium")
            .arg("-crf").arg("20").arg("-pix_fmt").arg("yuv420p")
            .arg("-movflags").arg("+faststart").arg(output_path);
        command.output().map_err(|error| error.to_string())
    }).await;
    let output = match output_result {
        Ok(Ok(output)) => output,
        Ok(Err(error)) => return fail_render_job(&manifest_path, &mut manifest, format!("无法启动 FFmpeg：{error}")),
        Err(error) => return fail_render_job(&manifest_path, &mut manifest, format!("渲染工作线程异常：{error}")),
    };

    let output_size_bytes = if output.status.success() {
        fs::metadata(&manifest.output_path).ok().map(|metadata| metadata.len()).filter(|size| *size > 0)
    } else {
        None
    };
    let error_message = if output.status.success() && output_size_bytes.is_some() {
        match media::probe_render_output(&manifest.output_path).and_then(|probe| {
            validate_render_output(
                &probe,
                &manifest.render_plan,
                manifest.output_width,
                manifest.output_height,
                manifest.output_frame_rate,
                validated_plan.duration_ms,
            )
        }).and_then(|()| {
            let actual_subtitles = media::render_output_has_subtitle(&manifest.output_path)?;
            validate_subtitle_stream(expected_subtitles, actual_subtitles)
        }).and_then(|()| media::verify_render_output_decodable(&manifest.output_path)) {
            Ok(()) => None,
            Err(error) => {
                let _ = fs::remove_file(&manifest.output_path);
                Some(format!("成片验收失败：{error}"))
            }
        }
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let tail = stderr.lines().rev().take(20).collect::<Vec<_>>();
        let details = tail.into_iter().rev().collect::<Vec<_>>().join("\n");
        let message = if details.is_empty() {
            format!("FFmpeg 执行失败，退出码：{:?}", output.status.code())
        } else {
            details.chars().rev().take(4000).collect::<String>().chars().rev().collect()
        };
        let _ = fs::remove_file(&manifest.output_path);
        Some(message)
    };

    let output_size_bytes = if error_message.is_none() { output_size_bytes } else { None };
    manifest.completed_at_ms = Some(current_time_ms());
    manifest.output_size_bytes = output_size_bytes;
    manifest.error_message = error_message.clone();
    manifest.status = if error_message.is_none() { "completed" } else { "failed" }.into();
    write_manifest(&manifest_path, &manifest)?;

    Ok(RenderExecutionResult {
        job_id,
        status: manifest.status,
        output_path: manifest.output_path.to_string_lossy().into_owned(),
        output_size_bytes,
        error_message,
    })
}

#[cfg(test)]
mod tests {
    use super::{
        build_ffmpeg_filter_graph, compile_srt, validate_output_file_name, validate_render_output,
        validate_render_plan, validate_request, validate_subtitle_stream, PrepareRenderJobRequest,
    };
    use serde_json::json;

    fn valid_plan() -> serde_json::Value {
        json!({
            "schemaVersion": 1,
            "compositionSchemaVersion": 2,
            "durationMs": 4000,
            "mediaIds": ["video-1", "audio-1"],
            "shots": [{"shotId": "shot-1", "timelineStartMs": 0, "durationMs": 4000}],
            "script": [],
            "video": [{
                "id": "visual-1", "shotId": "shot-1", "mediaId": "video-1",
                "sourceStartMs": 1000, "sourceEndMs": 5000,
                "timelineStartMs": 0, "durationMs": 4000, "playbackRate": 1,
                "crop": {"x": 0, "y": 0, "width": 1, "height": 1}
            }],
            "audio": [{
                "id": "voice-1", "shotId": "shot-1", "mediaId": "audio-1",
                "kind": "voiceover", "sourceStartMs": 0, "sourceEndMs": 4000,
                "timelineStartMs": 0, "durationMs": 4000,
                "gainDb": 0, "fadeInMs": 0, "fadeOutMs": 0, "scriptLineIds": []
            }],
            "subtitles": [],
            "transitions": []
        })
    }

    #[test]
    fn validates_rendered_mp4_streams_dimensions_and_duration() {
        let probe = crate::media::MediaProbeSummary {
            duration_ms: Some(4_000),
            width: Some(1920),
            height: Some(1080),
            frame_rate: Some(30.0),
            video_codec: Some("h264".into()),
            audio_codec: Some("aac".into()),
            sample_rate: Some(48_000),
            channels: Some(2),
            has_video: true,
            has_audio: true,
            format_name: Some("mov,mp4,m4a,3gp,3g2,mj2".into()),
            probed_at_ms: 1,
        };
        assert!(validate_render_output(&probe, &valid_plan(), 1920, 1080, 30.0, 4_000).is_ok());
    }

    #[test]
    fn rejects_rendered_mp4_with_missing_audio_stream() {
        let probe = crate::media::MediaProbeSummary {
            duration_ms: Some(4_000),
            width: Some(1920),
            height: Some(1080),
            frame_rate: Some(30.0),
            video_codec: Some("h264".into()),
            audio_codec: None,
            sample_rate: None,
            channels: None,
            has_video: true,
            has_audio: false,
            format_name: Some("mp4".into()),
            probed_at_ms: 1,
        };
        let error = validate_render_output(&probe, &valid_plan(), 1920, 1080, 30.0, 4_000).unwrap_err();
        assert!(error.contains("缺少音频流"));
    }

    #[test]
    fn rejects_rendered_mp4_with_incorrect_dimensions() {
        let probe = crate::media::MediaProbeSummary {
            duration_ms: Some(4_000),
            width: Some(1280),
            height: Some(720),
            frame_rate: Some(30.0),
            video_codec: Some("h264".into()),
            audio_codec: Some("aac".into()),
            sample_rate: Some(48_000),
            channels: Some(2),
            has_video: true,
            has_audio: true,
            format_name: Some("mp4".into()),
            probed_at_ms: 1,
        };
        assert!(validate_render_output(&probe, &valid_plan(), 1920, 1080, 30.0, 4_000).is_err());
    }

    #[test]
    fn rejects_rendered_file_without_video_stream() {
        let probe = crate::media::MediaProbeSummary {
            duration_ms: Some(4_000),
            width: None,
            height: None,
            frame_rate: None,
            video_codec: None,
            audio_codec: Some("aac".into()),
            sample_rate: Some(48_000),
            channels: Some(2),
            has_video: false,
            has_audio: true,
            format_name: Some("mp4".into()),
            probed_at_ms: 1,
        };
        assert!(validate_render_output(&probe, &valid_plan(), 1920, 1080, 30.0, 4_000).is_err());
    }

    #[test]
    fn rejects_rendered_mp4_with_incorrect_frame_rate() {
        let probe = crate::media::MediaProbeSummary {
            duration_ms: Some(4_000),
            width: Some(1920),
            height: Some(1080),
            frame_rate: Some(24.0),
            video_codec: Some("h264".into()),
            audio_codec: Some("aac".into()),
            sample_rate: Some(48_000),
            channels: Some(2),
            has_video: true,
            has_audio: true,
            format_name: Some("mp4".into()),
            probed_at_ms: 1,
        };
        assert!(validate_render_output(&probe, &valid_plan(), 1920, 1080, 30.0, 4_000).is_err());
    }

    #[test]
    fn rejects_rendered_mp4_with_incorrect_duration() {
        let probe = crate::media::MediaProbeSummary {
            duration_ms: Some(2_000),
            width: Some(1920),
            height: Some(1080),
            frame_rate: Some(30.0),
            video_codec: Some("h264".into()),
            audio_codec: Some("aac".into()),
            sample_rate: Some(48_000),
            channels: Some(2),
            has_video: true,
            has_audio: true,
            format_name: Some("mp4".into()),
            probed_at_ms: 1,
        };
        assert!(validate_render_output(&probe, &valid_plan(), 1920, 1080, 30.0, 4_000).is_err());
    }

    #[test]
    fn accepts_a_safe_mp4_file_name() {
        assert!(validate_output_file_name("episode-01_final.mp4").is_ok());
    }

    #[test]
    fn rejects_path_traversal_and_non_mp4_names() {
        for name in [
            "../episode.mp4", ".hidden.mp4", "folder/episode.mp4",
            "episode.mov", "a..b.mp4",
        ] {
            assert!(validate_output_file_name(name).is_err(), "accepted {name}");
        }
    }

    fn test_input(id: &str, kind: &str) -> crate::media::RenderInputAsset {
        crate::media::RenderInputAsset {
            id: id.into(), name: format!("{id}.media"),
            path: std::path::PathBuf::from(format!("/{id}.media")),
            kind: kind.into(), duration_ms: Some(10_000),
            width: Some(1920), height: Some(1080), frame_rate: Some(30.0),
        }
    }

    #[test]
    fn compiles_a_cut_video_and_mixed_audio_filter_graph() {
        let plan = valid_plan();
        let video = vec![test_input("video-1", "video")];
        let audio = vec![test_input("audio-1", "audio")];
        let compiled = build_ffmpeg_filter_graph(&plan, &video, &audio).expect("filter graph");
        assert_eq!(compiled.width, 1920);
        assert_eq!(compiled.height, 1080);
        assert!(compiled.graph.contains("trim=start=1.000:end=5.000"));
        assert!(compiled.graph.contains("setpts=(PTS-STARTPTS)/1.000000"));
        assert!(compiled.graph.contains("crop=1920:1080:0:0"));
        assert!(compiled.graph.contains("amix=inputs=1"));
        assert!(compiled.graph.contains("adelay=0:all=1"));
    }

    #[test]
    fn automatically_ducks_music_under_voiceover_but_keeps_effects_separate() {
        let mut plan = valid_plan();
        plan["audio"] = json!([
            {
                "id":"voice-1", "shotId":"shot-1", "mediaId":"audio-1",
                "kind":"voiceover", "sourceStartMs":0, "sourceEndMs":4000,
                "timelineStartMs":0, "durationMs":4000,
                "gainDb":0, "fadeInMs":0, "fadeOutMs":0, "scriptLineIds":[]
            },
            {
                "id":"music-1", "shotId":"shot-1", "mediaId":"music-1",
                "kind":"music", "sourceStartMs":0, "sourceEndMs":4000,
                "timelineStartMs":0, "durationMs":4000,
                "gainDb":-20, "fadeInMs":0, "fadeOutMs":0, "scriptLineIds":[]
            },
            {
                "id":"sfx-1", "shotId":"shot-1", "mediaId":"sfx-1",
                "kind":"sound-effect", "sourceStartMs":0, "sourceEndMs":3000,
                "timelineStartMs":1000, "durationMs":3000,
                "gainDb":-8, "fadeInMs":0, "fadeOutMs":0, "scriptLineIds":[]
            }
        ]);
        plan["mediaIds"] = json!(["video-1", "audio-1", "music-1", "sfx-1"]);
        let video = vec![test_input("video-1", "video")];
        let audio = vec![
            test_input("audio-1", "audio"),
            test_input("music-1", "audio"),
            test_input("sfx-1", "audio"),
        ];

        let compiled = build_ffmpeg_filter_graph(&plan, &video, &audio).expect("ducked audio graph");

        assert!(compiled.graph.contains("sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350:makeup=1"));
        assert!(compiled.graph.contains("[bedbus][speechbus]sidechaincompress"));
        assert!(compiled.graph.contains("[effect0]"));
        assert!(compiled.graph.contains("volume=-20.000dB"));
        assert!(compiled.graph.contains("volume=-8.000dB"));
    }

    #[test]
    fn does_not_apply_ducking_when_there_is_no_spoken_track() {
        let mut plan = valid_plan();
        plan["audio"][0]["kind"] = json!("music");
        let video = vec![test_input("video-1", "video")];
        let audio = vec![test_input("audio-1", "audio")];

        let compiled = build_ffmpeg_filter_graph(&plan, &video, &audio).expect("music-only graph");

        assert!(!compiled.graph.contains("sidechaincompress"));
        assert!(compiled.graph.contains("[bedbus]"));
    }

    #[test]
    fn compiles_staggered_audio_clips_with_independent_fades_and_timeline_offsets() {
        let mut plan = valid_plan();
        plan["audio"] = json!([
            {
                "id":"voice-1", "shotId":"shot-1", "mediaId":"audio-1",
                "kind":"voiceover", "sourceStartMs":0, "sourceEndMs":4000,
                "timelineStartMs":0, "durationMs":4000,
                "gainDb":0, "fadeInMs":0, "fadeOutMs":0, "scriptLineIds":[]
            },
            {
                "id":"music-1", "shotId":"shot-1", "mediaId":"music-1",
                "kind":"music", "sourceStartMs":500, "sourceEndMs":3250,
                "timelineStartMs":1250, "durationMs":2750,
                "gainDb":-12, "fadeInMs":250, "fadeOutMs":500, "scriptLineIds":[]
            }
        ]);
        plan["mediaIds"] = json!(["video-1", "audio-1", "music-1"]);
        let video = vec![test_input("video-1", "video")];
        let audio = vec![
            test_input("audio-1", "audio"),
            test_input("music-1", "audio"),
        ];

        let compiled = build_ffmpeg_filter_graph(&plan, &video, &audio).expect("filter graph");

        assert!(compiled.graph.contains("amix=inputs=2"));
        assert!(compiled.graph.contains("adelay=0:all=1[a0]"));
        assert!(compiled.graph.contains("atrim=start=0.500:end=3.250"));
        assert!(compiled.graph.contains("volume=-12.000dB"));
        assert!(compiled.graph.contains("afade=t=in:st=0:d=0.250"));
        assert!(compiled.graph.contains("afade=t=out:st=2.250:d=0.500"));
        assert!(compiled.graph.contains("adelay=1250:all=1[a1]"));
        assert!(compiled.graph.contains("apad=whole_dur=4.000,atrim=duration=4.000"));
    }

    #[test]
    fn compiles_subtitle_cues_to_srt_and_requires_an_embedded_subtitle_stream() {
        let mut plan = valid_plan();
        plan["subtitles"] = json!([{
            "id":"subtitle-1", "shotId":"shot-1", "text":"你好\n欢迎观看",
            "kind":"dialogue", "startMs":0, "endMs":1000, "emphasis":false
        }]);
        let srt = compile_srt(&plan).expect("SRT compilation").expect("subtitle content");
        assert!(srt.contains("00:00:00,000 --> 00:00:01,000"));
        assert!(srt.contains("你好\n欢迎观看"));
        assert!(!srt.contains("\\n"), "SRT must contain actual line breaks, not literal backslash-n sequences");
        assert!(validate_subtitle_stream(true, true).is_ok());
        assert!(validate_subtitle_stream(true, false).is_err());
        assert!(validate_subtitle_stream(false, true).is_err());
    }

    #[test]
    fn rejects_gaps_in_the_video_timeline() {
        let mut plan = valid_plan();
        plan["video"][0]["timelineStartMs"] = json!(500);
        let video = vec![test_input("video-1", "video")];
        let audio = vec![test_input("audio-1", "audio")];
        assert!(build_ffmpeg_filter_graph(&plan, &video, &audio).is_err());
    }

    #[test]
    fn validates_a_complete_versioned_render_plan() {
        let plan = valid_plan();
        let validated = validate_render_plan(&plan).expect("valid plan");
        assert_eq!(validated.duration_ms, 4000);
        assert_eq!(validated.video_media_ids, vec!["video-1"]);
        assert_eq!(validated.audio_media_ids, vec!["audio-1"]);
    }

    #[test]
    fn identifies_when_render_plan_has_no_audio_track() {
        let mut plan = valid_plan();
        plan["audio"] = json!([]);
        plan["mediaIds"] = json!(["video-1"]);
        let validated = validate_render_plan(&plan).expect("valid silent plan");
        assert!(validated.audio_media_ids.is_empty());
        assert_eq!(validated.video_media_ids, vec!["video-1"]);
    }

    #[test]
    fn rejects_track_clips_that_reference_unknown_shots() {
        let mut plan = valid_plan();
        plan["video"][0]["shotId"] = json!("missing-shot");
        assert!(validate_render_plan(&plan).is_err());
    }

    #[test]
    fn rejects_audio_gain_outside_supported_mixing_range() {
        for gain in [-61.0, 13.0] {
            let mut plan = valid_plan();
            plan["audio"][0]["gainDb"] = json!(gain);
            assert!(validate_render_plan(&plan).is_err(), "accepted gain {gain}");
        }
    }

    #[test]
    fn rejects_source_ranges_that_disagree_with_playback_rate() {
        let mut plan = valid_plan();
        plan["video"][0]["sourceEndMs"] = json!(4500);
        assert!(validate_render_plan(&plan).is_err());
    }

    #[test]
    fn rejects_media_id_sets_that_do_not_match_the_tracks() {
        let mut plan = valid_plan();
        plan["mediaIds"] = json!(["video-1"]);
        assert!(validate_render_plan(&plan).is_err());
    }

    #[test]
    fn rejects_invalid_project_and_plan_requests() {
        let request = PrepareRenderJobRequest {
            project_id: "project-1".into(),
            output_file_name: "episode.mp4".into(),
            render_plan: valid_plan(),
        };
        assert!(validate_request(&request).is_ok());
        let invalid = PrepareRenderJobRequest {
            project_id: " ".into(),
            output_file_name: "episode.mp4".into(),
            render_plan: valid_plan(),
        };
        assert!(validate_request(&invalid).is_err());
    }
    #[test]
    fn encodes_review_frame_bytes_as_base64() {
        assert_eq!(encode_review_frame(b"f"), "Zg==");
        assert_eq!(encode_review_frame(b"fo"), "Zm8=");
        assert_eq!(encode_review_frame(b"foo"), "Zm9v");
    }

}
