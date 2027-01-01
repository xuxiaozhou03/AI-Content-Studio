from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from .agent import AgentError

PEXELS_SEARCH_URL = "https://api.pexels.com/v1/videos/search"
MAX_QUERY_LENGTH = 180
MAX_SEARCH_TERMS = 5
MAX_RESULTS = 20


def _validate(payload: Any) -> tuple[list[str], str, int]:
    if not isinstance(payload, dict):
        raise AgentError("invalid_request", "在线素材搜索请求必须是 JSON 对象。")
    query = payload.get("query")
    terms = payload.get("searchTerms", [])
    if not isinstance(query, str) or not query.strip() or len(query.strip()) > MAX_QUERY_LENGTH:
        raise AgentError("invalid_query", "请提供 1–180 个字符的镜头素材搜索意图。")
    if not isinstance(terms, list) or len(terms) > MAX_SEARCH_TERMS:
        raise AgentError("invalid_search_terms", "搜索词最多提供 5 组。")
    normalized = [query.strip()]
    for term in terms:
        if not isinstance(term, str) or not term.strip() or len(term.strip()) > MAX_QUERY_LENGTH:
            raise AgentError("invalid_search_terms", "每组搜索词必须是 1–180 个字符的文本。")
        if term.strip().casefold() not in {item.casefold() for item in normalized}:
            normalized.append(term.strip())
    orientation = payload.get("orientation", "landscape")
    if orientation not in {"landscape", "portrait", "square"}:
        raise AgentError("invalid_orientation", "画面方向仅支持横屏、竖屏或方形。")
    per_page = payload.get("perPage", 8)
    if not isinstance(per_page, int) or isinstance(per_page, bool) or not 1 <= per_page <= MAX_RESULTS:
        raise AgentError("invalid_page_size", "每组搜索结果数量必须在 1–20 之间。")
    return normalized, orientation, per_page


def _search_pexels(query: str, orientation: str, per_page: int) -> list[dict[str, Any]]:
    api_key = os.environ.get("PEXELS_API_KEY")
    if not api_key:
        raise AgentError(
            "provider_not_configured",
            "尚未配置 Pexels API Key。设置 PEXELS_API_KEY 后重启桌面应用即可搜索在线视频素材。",
            409,
        )
    params = urllib.parse.urlencode({
        "query": query,
        "orientation": orientation,
        "locale": "zh-CN",
        "per_page": per_page,
        "page": 1,
    })
    request = urllib.request.Request(
        f"{PEXELS_SEARCH_URL}?{params}",
        headers={"Authorization": api_key, "User-Agent": "AI-Content-Studio/0.1"},
    )
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        if error.code in {401, 403}:
            raise AgentError("provider_auth_failed", "Pexels API Key 无效或没有访问权限。", 401) from error
        if error.code == 429:
            raise AgentError("provider_rate_limited", "Pexels API 请求额度已用完，请稍后重试。", 429) from error
        raise AgentError("provider_request_failed", "Pexels 暂时无法完成视频搜索。", 502) from error
    except (urllib.error.URLError, TimeoutError):
        raise AgentError("provider_unreachable", "无法连接 Pexels，请检查网络后重试。", 502) from None
    except (ValueError, UnicodeDecodeError):
        raise AgentError("invalid_provider_response", "Pexels 返回了无法解析的数据。", 502) from None

    if not isinstance(payload, dict) or not isinstance(payload.get("videos", []), list):
        raise AgentError("invalid_provider_response", "Pexels 返回了无法识别的视频列表。", 502)

    results = []
    for video in payload.get("videos", []):
        if not isinstance(video, dict):
            continue
        video_id = video.get("id")
        if not isinstance(video_id, (int, str)) or not str(video_id):
            continue
        files = video.get("video_files", [])
        if not isinstance(files, list):
            files = []
        usable_files = [
            item for item in files
            if isinstance(item, dict)
            and isinstance(item.get("link"), str)
            and _is_supported_video_url(item["link"])
            and item.get("file_type") == "video/mp4"
        ]
        usable_files.sort(
            key=lambda item: (
                item.get("width", 0) * item.get("height", 0),
                item.get("quality") == "hd",
            ),
            reverse=True,
        )
        creator = video.get("user") if isinstance(video.get("user"), dict) else {}
        results.append({
            "id": str(video_id),
            "provider": "pexels",
            "title": f"Pexels video {video_id}",
            "pageUrl": video.get("url") or f"https://www.pexels.com/video/{video_id}/",
            "previewImageUrl": video.get("image") if isinstance(video.get("image"), str) else None,
            "durationSeconds": video.get("duration"),
            "width": video.get("width"),
            "height": video.get("height"),
            "creatorName": creator.get("name"),
            "creatorUrl": creator.get("url"),
            "downloadUrl": usable_files[0]["link"] if usable_files else None,
            "downloadWidth": usable_files[0].get("width") if usable_files else None,
            "downloadHeight": usable_files[0].get("height") if usable_files else None,
            "licenseName": "Pexels License",
            "licenseUrl": "https://www.pexels.com/license/",
            "attributionRequiredByStudio": True,
            "searchQuery": query,
        })
    return results


def search_online_video_assets(payload: Any) -> dict[str, Any]:
    queries, orientation, per_page = _validate(payload)
    all_results: list[dict[str, Any]] = []
    seen: set[str] = set()
    for query in queries:
        for item in _search_pexels(query, orientation, per_page):
            key = item["id"]
            if key and key not in seen:
                seen.add(key)
                all_results.append(item)
    return {
        "provider": "pexels",
        "providerName": "Pexels",
        "providerUrl": "https://www.pexels.com/",
        "licenseUrl": "https://www.pexels.com/license/",
        "queries": queries,
        "results": all_results,
        "totalResults": len(all_results),
        "downloaded": False,
        "notice": "搜索结果仅代表候选素材；下载前仍需核对素材许可、使用场景与平台要求。素材尚未下载或加入项目素材库。",
    }


MAX_DOWNLOAD_BYTES = 350 * 1024 * 1024
DOWNLOAD_TIMEOUT_SECONDS = 90
ALLOWED_VIDEO_HOSTS = {"videos.pexels.com"}


class _PexelsRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        _validate_video_url(new_url)
        return super().redirect_request(request, response, code, message, headers, new_url)


def _validate_video_url(value: Any) -> str:
    if not isinstance(value, str) or len(value) > 4096:
        raise AgentError("invalid_download_url", "视频下载地址无效。")
    parsed = urllib.parse.urlsplit(value)
    try:
        port = parsed.port
    except ValueError:
        raise AgentError("unsafe_download_url", "视频下载地址端口无效。") from None
    if (
        parsed.scheme != "https"
        or parsed.hostname not in ALLOWED_VIDEO_HOSTS
        or parsed.username is not None
        or parsed.password is not None
        or port not in (None, 443)
        or not parsed.path.startswith("/video-files/")
    ):
        raise AgentError("unsafe_download_url", "只允许下载 Pexels 官方视频 CDN 提供的 HTTPS MP4 文件。")
    return value


def _is_supported_video_url(value: str) -> bool:
    try:
        _validate_video_url(value)
        return True
    except AgentError:
        return False


def download_online_video_asset(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise AgentError("invalid_request", "视频下载请求格式无效。")
    url = _validate_video_url(payload.get("downloadUrl"))
    destination = payload.get("destinationPath")
    if not isinstance(destination, str) or not destination or len(destination) > 4096:
        raise AgentError("invalid_destination", "视频保存位置无效。")
    import os.path
    import tempfile

    directory = os.path.dirname(destination)
    if not directory:
        raise AgentError("invalid_destination", "视频保存目录无效。")
    os.makedirs(directory, mode=0o700, exist_ok=True)
    if os.path.exists(destination):
        raise AgentError("destination_exists", "目标素材文件已存在，请重新尝试下载。")
    descriptor, temporary = tempfile.mkstemp(prefix=".pexels-", suffix=".part", dir=directory)
    total = 0
    try:
        opener = urllib.request.build_opener(_PexelsRedirectHandler())
        request = urllib.request.Request(
            url,
            headers={"User-Agent": "AI-Content-Studio/0.1", "Accept": "video/mp4"},
        )
        with os.fdopen(descriptor, "wb") as output:
            with opener.open(request, timeout=DOWNLOAD_TIMEOUT_SECONDS) as response:
                content_type = response.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
                if content_type not in {"video/mp4", "application/octet-stream", "binary/octet-stream"}:
                    raise AgentError("invalid_download_type", "Pexels 返回的文件不是 MP4 视频。", 415)
                declared_length = response.headers.get("Content-Length")
                if declared_length:
                    try:
                        if int(declared_length) > MAX_DOWNLOAD_BYTES:
                            raise AgentError("download_too_large", "视频文件超过 350 MB 下载限制。", 413)
                    except ValueError:
                        raise AgentError("invalid_download_response", "视频服务器返回了无效文件长度。", 502) from None
                prefix = b""
                while True:
                    chunk = response.read(1024 * 1024)
                    if not chunk:
                        break
                    total += len(chunk)
                    if total > MAX_DOWNLOAD_BYTES:
                        raise AgentError("download_too_large", "视频文件超过 350 MB 下载限制。", 413)
                    if len(prefix) < 64:
                        prefix += chunk[: 64 - len(prefix)]
                    output.write(chunk)
            output.flush()
            os.fsync(output.fileno())
        if total < 12 or b"ftyp" not in prefix:
            raise AgentError("invalid_mp4", "下载内容不符合 MP4 文件格式。", 415)
        if os.path.exists(destination):
            raise AgentError("destination_exists", "目标素材文件已存在，请重新尝试下载。")
        os.replace(temporary, destination)
        return {
            "downloaded": True,
            "sizeBytes": total,
            "destinationPath": destination,
            "provider": "pexels",
        }
    except urllib.error.HTTPError as error:
        raise AgentError("download_failed", f"Pexels 视频下载失败（HTTP {error.code}）。", 502) from error
    except (urllib.error.URLError, TimeoutError, OSError) as error:
        raise AgentError("download_failed", "视频下载失败，请检查网络和本地磁盘空间后重试。", 502) from error
    finally:
        try:
            os.unlink(temporary)
        except FileNotFoundError:
            pass
