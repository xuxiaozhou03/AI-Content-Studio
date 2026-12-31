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
pub struct MediaAssetSummary {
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
pub struct MediaImportResult {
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
    let output = Command::new("/usr/bin/osascript")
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
