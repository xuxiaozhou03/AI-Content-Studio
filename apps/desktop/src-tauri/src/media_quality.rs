use serde::{Deserialize, Serialize};
use std::{
    env,
    fs::{self, File},
    io::Write,
    path::PathBuf,
    process::Command,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::Manager;
use uuid::Uuid;

const MAX_LIBRARY_BYTES: u64 = 10 * 1024 * 1024;
const MAX_LOG_BYTES: usize = 4 * 1024 * 1024;
const MAX_INTERVALS: usize = 500;
const UNDEREXPOSED_LUMA_THRESHOLD: f64 = 24.0;
const OVEREXPOSED_LUMA_THRESHOLD: f64 = 220.0;
const EXPOSURE_SAMPLE_INTERVAL: &str = "1/5";

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct QualityInterval {
    start_ms: u64,
    end_ms: u64,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ExposureWarning {
    timestamp_ms: u64,
    luma_average: f64,
    issue: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct MediaQualityAnalysis {
    analyzer: String,
    analyzer_version: String,
    black_threshold: f64,
    black_minimum_ms: u64,
    freeze_noise_db: f64,
    freeze_minimum_ms: u64,
    black_segments: Vec<QualityInterval>,
    freeze_segments: Vec<QualityInterval>,
    underexposed_luma_threshold: f64,
    overexposed_luma_threshold: f64,
    exposure_warnings: Vec<ExposureWarning>,
    analyzed_at_ms: u64,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .min(u64::MAX as u128) as u64
}

fn find_ffmpeg() -> Result<PathBuf, String> {
    if let Some(configured) = env::var_os("AI_CONTENT_STUDIO_FFMPEG") {
        let path = PathBuf::from(configured);
        return if path.is_file() {
            Ok(path)
        } else {
            Err("AI_CONTENT_STUDIO_FFMPEG 指向的 ffmpeg 文件不存在。".into())
        };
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
    Err("未找到 ffmpeg。请安装 FFmpeg 并将 ffmpeg 加入 PATH，或设置 AI_CONTENT_STUDIO_FFMPEG。".into())
}

fn timestamp_ms(line: &str, marker: &str) -> Option<u64> {
    let value = line.split_once(marker)?.1.trim().split_whitespace().next()?;
    let seconds = value.parse::<f64>().ok()?;
    if !seconds.is_finite() || seconds < 0.0 {
        return None;
    }
    Some((seconds * 1000.0).round().min(u64::MAX as f64) as u64)
}

fn parse_intervals(log: &str, start_marker: &str, end_marker: &str) -> Vec<QualityInterval> {
    let mut intervals = Vec::new();
    let mut start = None;
    for line in log.lines() {
        if let Some(value) = timestamp_ms(line, start_marker) {
            start = Some(value);
        }
        if let Some(end) = timestamp_ms(line, end_marker) {
            if let Some(begin) = start.take() {
                if end > begin {
                    intervals.push(QualityInterval { start_ms: begin, end_ms: end });
                    if intervals.len() >= MAX_INTERVALS {
                        break;
                    }
                }
            }
        }
    }
    intervals
}

fn push_exposure_sample(
    warnings: &mut Vec<ExposureWarning>,
    timestamp: Option<u64>,
    luma_average: Option<f64>,
) {
    let (Some(timestamp_ms), Some(luma)) = (timestamp, luma_average) else {
        return;
    };
    let issue = if luma < UNDEREXPOSED_LUMA_THRESHOLD {
        Some("underexposed")
    } else if luma > OVEREXPOSED_LUMA_THRESHOLD {
        Some("overexposed")
    } else {
        None
    };
    if let Some(issue) = issue {
        if warnings.len() < MAX_INTERVALS {
            warnings.push(ExposureWarning {
                timestamp_ms,
                luma_average: luma,
                issue: issue.into(),
            });
        }
    }
}

fn parse_exposure_samples(log: &str) -> Vec<ExposureWarning> {
    let mut warnings = Vec::new();
    let mut timestamp = None;
    let mut luma_average = None;

    for line in log.lines() {
        if line.contains("pts_time:") {
            push_exposure_sample(&mut warnings, timestamp.take(), luma_average.take());
            timestamp = timestamp_ms(line, "pts_time:");
        } else if let Some((_, value)) = line.split_once("lavfi.signalstats.YAVG=") {
            let parsed = value.trim().parse::<f64>().ok();
            luma_average = parsed.filter(|value| {
                value.is_finite() && (0.0..=255.0).contains(value)
            });
        }
    }
    push_exposure_sample(&mut warnings, timestamp, luma_average);
    warnings
}

fn analyze(path: &PathBuf) -> Result<MediaQualityAnalysis, String> {
    let ffmpeg = find_ffmpeg()?;
    let output = Command::new(ffmpeg)
        .args(["-hide_banner", "-nostdin", "-loglevel", "info", "-i"])
        .arg(path)
        .args(["-map", "0:v:0", "-vf"])
        .arg(format!(
            "blackdetect=d=0.1:pix_th=0.10,freezedetect=n=-50dB:d=2,fps={EXPOSURE_SAMPLE_INTERVAL},signalstats,metadata=mode=print"
        ))
        .args(["-an", "-sn", "-dn", "-f", "null", "-"])
        .output()
        .map_err(|error| format!("无法启动视频质量分析：{error}"))?;
    if !output.status.success() {
        return Err("ffmpeg 无法完成视频技术质量分析，请检查视频编码和文件完整性。".into());
    }
    if output.stderr.len() > MAX_LOG_BYTES {
        return Err("视频质量分析日志超过 4 MB 安全限制。".into());
    }
    let log = String::from_utf8_lossy(&output.stderr);
    Ok(MediaQualityAnalysis {
        analyzer: "ffmpeg".into(),
        analyzer_version: "blackdetect+freezedetect+signalstats-v1".into(),
        black_threshold: 0.10,
        black_minimum_ms: 100,
        freeze_noise_db: -50.0,
        freeze_minimum_ms: 2_000,
        black_segments: parse_intervals(&log, "black_start:", "black_end:"),
        freeze_segments: parse_intervals(&log, "freeze_start:", "freeze_end:"),
        underexposed_luma_threshold: UNDEREXPOSED_LUMA_THRESHOLD,
        overexposed_luma_threshold: OVEREXPOSED_LUMA_THRESHOLD,
        exposure_warnings: parse_exposure_samples(&log),
        analyzed_at_ms: now_ms(),
    })
}

#[tauri::command]
pub fn media_analyze_quality(
    app: tauri::AppHandle,
    project_id: String,
    media_id: String,
) -> Result<serde_json::Value, String> {
    let project_id = project_id.trim();
    let media_id = media_id.trim();
    if project_id.is_empty() || project_id.len() > 256 || media_id.is_empty() || media_id.len() > 256 {
        return Err("项目或素材标识无效。".into());
    }
    let directory = app.path().app_data_dir().map_err(|error| format!("无法定位素材目录：{error}"))?;
    let library_path = directory.join("media-library.json");
    let metadata = fs::metadata(&library_path).map_err(|error| format!("无法读取素材目录：{error}"))?;
    if metadata.len() > MAX_LIBRARY_BYTES {
        return Err("本地素材目录索引超过 10 MB 安全限制。".into());
    }
    let bytes = fs::read(&library_path).map_err(|error| format!("读取素材目录失败：{error}"))?;
    let mut library: serde_json::Value = serde_json::from_slice(&bytes)
        .map_err(|error| format!("本地素材目录格式无效：{error}"))?;
    let assets = library.get_mut("assets").and_then(serde_json::Value::as_array_mut)
        .ok_or_else(|| "本地素材目录缺少 assets 列表。".to_string())?;
    let asset = assets.iter_mut().find(|asset| {
        asset.get("projectId").and_then(serde_json::Value::as_str) == Some(project_id)
            && asset.get("id").and_then(serde_json::Value::as_str) == Some(media_id)
    }).ok_or_else(|| "项目素材不存在或已被移除。".to_string())?;
    if asset.get("kind").and_then(serde_json::Value::as_str) != Some("video") {
        return Err("视频技术质量分析仅支持视频素材。".into());
    }
    let raw_path = asset.get("path").and_then(serde_json::Value::as_str)
        .ok_or_else(|| "素材源文件路径缺失。".to_string())?;
    let source = PathBuf::from(raw_path).canonicalize()
        .map_err(|error| format!("无法定位原始素材：{error}"))?;
    if !source.is_file() {
        return Err("源文件已不存在，请重新连接原始素材文件。".into());
    }
    let report = analyze(&source)?;
    asset.as_object_mut().ok_or_else(|| "素材记录结构无效。".to_string())?
        .insert("qualityAnalysis".into(), serde_json::to_value(report)
            .map_err(|error| format!("无法序列化分析结果：{error}"))?);

    let mut response = asset.clone();
    if let Some(object) = response.as_object_mut() {
        object.remove("path");
        object.insert("availability".into(), serde_json::Value::String("available".into()));
    }

    // Finish using the mutable asset borrow before serializing the full library.
    let serialized = serde_json::to_vec(&library)
        .map_err(|error| format!("无法序列化素材目录：{error}"))?;
    if serialized.len() as u64 > MAX_LIBRARY_BYTES {
        return Err("本地素材目录索引超过 10 MB 安全限制，未写入文件。".into());
    }
    let temporary = library_path.with_extension(format!("{}.quality.tmp", Uuid::new_v4()));
    let write_result = (|| -> Result<(), String> {
        let mut file = File::create(&temporary)
            .map_err(|error| format!("创建分析结果临时文件失败：{error}"))?;
        file.write_all(&serialized)
            .map_err(|error| format!("写入分析结果失败：{error}"))?;
        file.sync_all()
            .map_err(|error| format!("同步分析结果失败：{error}"))?;
        fs::rename(&temporary, &library_path)
            .map_err(|error| format!("保存分析结果失败：{error}"))?;
        Ok(())
    })();
    if write_result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    write_result?;
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::{parse_exposure_samples, parse_intervals, timestamp_ms};

    #[test]
    fn records_only_under_and_overexposed_sampled_frames() {
        let log = [
            "[Parsed_metadata_3] frame:0 pts:0 pts_time:0",
            "[Parsed_metadata_3] lavfi.signalstats.YAVG=12.5",
            "[Parsed_metadata_3] frame:1 pts:5 pts_time:5",
            "[Parsed_metadata_3] lavfi.signalstats.YAVG=128.0",
            "[Parsed_metadata_3] frame:2 pts:10 pts_time:10",
            "[Parsed_metadata_3] lavfi.signalstats.YAVG=238.0",
        ].join("\\n");
        let warnings = parse_exposure_samples(&log);
        assert_eq!(warnings.len(), 2);
        assert_eq!(warnings[0].timestamp_ms, 0);
        assert_eq!(warnings[0].issue, "underexposed");
        assert_eq!(warnings[1].timestamp_ms, 10_000);
        assert_eq!(warnings[1].issue, "overexposed");
    }

    #[test]
    fn parses_finite_non_negative_timestamps() {
        assert_eq!(timestamp_ms("black_start: 1.250", "black_start:"), Some(1250));
        assert_eq!(timestamp_ms("black_start: nan", "black_start:"), None);
        assert_eq!(timestamp_ms("black_start: -1", "black_start:"), None);
    }

    #[test]
    fn pairs_black_and_freeze_interval_boundaries() {
        let log = [
            "[blackdetect] black_start:0.500 black_end:1.000 black_duration:0.500",
            "[freezedetect] freeze_start: 3.000",
            "[freezedetect] freeze_end: 5.500 | freeze_duration: 2.500",
        ].join("\n");
        assert_eq!(parse_intervals(&log, "black_start:", "black_end:").len(), 1);
        let freeze = parse_intervals(&log, "freeze_start:", "freeze_end:");
        assert_eq!(freeze.len(), 1);
        assert_eq!(freeze[0].start_ms, 3000);
        assert_eq!(freeze[0].end_ms, 5500);
    }

    #[test]
    fn ignores_unmatched_or_zero_length_intervals() {
        let log = "[freezedetect] freeze_start: 4.0\n[freezedetect] freeze_start: 5.0 freeze_end: 5.0";
        assert!(parse_intervals(log, "freeze_start:", "freeze_end:").is_empty());
    }
}
