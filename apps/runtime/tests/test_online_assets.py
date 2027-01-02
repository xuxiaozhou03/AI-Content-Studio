from __future__ import annotations

import json
import os
import tempfile
import unittest
from unittest.mock import patch

from runtime.agent import AgentError
from runtime.online_assets import download_online_video_asset, search_online_video_assets


class FakeResponse:
    def __init__(self, payload: dict[str, object]) -> None:
        self.payload = payload

    def __enter__(self) -> FakeResponse:
        return self

    def __exit__(self, *_args: object) -> None:
        return None

    def read(self) -> bytes:
        return json.dumps(self.payload).encode("utf-8")


def video(video_id: int) -> dict[str, object]:
    return {
        "id": video_id,
        "url": f"https://www.pexels.com/video/{video_id}/",
        "image": "https://images.pexels.com/videos/preview.jpeg",
        "duration": 12,
        "width": 1920,
        "height": 1080,
        "user": {"name": "Creator", "url": "https://www.pexels.com/@creator"},
        "video_files": [{
            "link": f"https://videos.pexels.com/video-files/{video_id}/{video_id}.mp4",
            "file_type": "video/mp4",
            "width": 1920,
            "height": 1080,
            "quality": "hd",
        }],
    }


class OnlineAssetSearchTests(unittest.TestCase):
    def test_searches_each_guided_query_and_deduplicates_results(self) -> None:
        responses = [
            FakeResponse({"videos": [video(1), video(2)]}),
            FakeResponse({"videos": [video(2), video(3)]}),
        ]
        with patch.dict(os.environ, {"PEXELS_API_KEY": "test-key"}, clear=True):
            with patch("runtime.online_assets.urllib.request.urlopen", side_effect=responses) as open_url:
                result = search_online_video_assets({
                    "query": "person running in city",
                    "searchTerms": ["urban running tracking shot"],
                    "orientation": "landscape",
                    "perPage": 8,
                })

        self.assertEqual(open_url.call_count, 2)
        first_request = open_url.call_args_list[0].args[0]
        self.assertEqual(first_request.headers["Authorization"], "test-key")
        self.assertIn("orientation=landscape", first_request.full_url)
        self.assertEqual(result["totalResults"], 3)
        self.assertEqual([item["id"] for item in result["results"]], ["1", "2", "3"])
        self.assertEqual(result["results"][0]["downloadUrl"], "https://videos.pexels.com/video-files/1/1.mp4")
        self.assertEqual(result["results"][0]["creatorName"], "Creator")
        self.assertFalse(result["downloaded"])
        self.assertEqual(result["results"][0]["licenseUrl"], "https://www.pexels.com/license/")




    def test_aggregates_both_providers_without_cross_provider_id_collisions(self) -> None:
        pixabay_payload = {
            "hits": [{
                "id": 1,
                "pageURL": "https://pixabay.com/videos/city-1/",
                "duration": 5,
                "user": "Pixabay Creator",
                "user_id": 5,
                "videos": {
                    "large": {
                        "url": "https://cdn.pixabay.com/video/2024/01/01/1_large.mp4",
                        "width": 1280,
                        "height": 720,
                    }
                },
            }]
        }
        with patch.dict(os.environ, {"PEXELS_API_KEY": "pexels-key", "PIXABAY_API_KEY": "pixabay-key"}, clear=True):
            with patch("runtime.online_assets.urllib.request.urlopen", side_effect=[
                FakeResponse({"videos": [video(1)]}),
                FakeResponse(pixabay_payload),
            ]):
                result = search_online_video_assets({"query": "city"})
        self.assertEqual(result["providers"], ["pexels", "pixabay"])
        self.assertEqual(result["totalResults"], 2)
        self.assertEqual({item["provider"] for item in result["results"]}, {"pexels", "pixabay"})

    def test_pixabay_search_returns_provider_and_license_provenance(self) -> None:
        payload = {
            "hits": [{
                "id": 77,
                "pageURL": "https://pixabay.com/videos/city-77/",
                "duration": 9,
                "user": "Creator",
                "user_id": 123,
                "videos": {
                    "large": {
                        "url": "https://cdn.pixabay.com/video/2024/01/01/77_large.mp4",
                        "width": 1920,
                        "height": 1080,
                        "thumbnail": "https://cdn.pixabay.com/video/77.jpg",
                    }
                },
            }]
        }
        with patch.dict(os.environ, {"PIXABAY_API_KEY": "pixabay-key"}, clear=True):
            with patch("runtime.online_assets.urllib.request.urlopen", return_value=FakeResponse(payload)):
                result = search_online_video_assets({"query": "city at night"})
        self.assertEqual(result["providers"], ["pixabay"])
        self.assertEqual(result["results"][0]["provider"], "pixabay")
        self.assertEqual(result["results"][0]["licenseName"], "Pixabay Content License")
        self.assertEqual(result["results"][0]["downloadUrl"], "https://cdn.pixabay.com/video/2024/01/01/77_large.mp4")

    def test_download_rejects_untrusted_hosts_before_network_access(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            destination = os.path.join(directory, "stock.mp4")
            with self.assertRaises(AgentError) as raised:
                download_online_video_asset({
                    "provider": "pexels",
                    "downloadUrl": "https://example.com/video-files/123.mp4",
                    "destinationPath": destination,
                })
            self.assertEqual(raised.exception.code, "unsafe_download_url")
            self.assertFalse(os.path.exists(destination))

    def test_downloads_mp4_from_approved_pexels_cdn(self) -> None:
        class Response:
            headers = {"Content-Type": "video/mp4", "Content-Length": "12"}
            def __init__(self):
                self.payload = bytes.fromhex("000000186674797069736f6d")
            def __enter__(self): return self
            def __exit__(self, *_args): return None
            def read(self, _size=-1):
                data, self.payload = self.payload, b""
                return data
        class Opener:
            def open(self, _request, timeout):
                self.timeout = timeout
                return Response()
        with tempfile.TemporaryDirectory() as directory:
            destination = os.path.join(directory, "stock.mp4")
            with patch("runtime.online_assets.urllib.request.build_opener", return_value=Opener()):
                result = download_online_video_asset({
                    "provider": "pexels",
                    "downloadUrl": "https://videos.pexels.com/video-files/123/123.mp4",
                    "destinationPath": destination,
                })
            self.assertTrue(result["downloaded"])
            self.assertEqual(result["sizeBytes"], 12)
            with open(destination, "rb") as downloaded:
                self.assertIn(b"ftyp", downloaded.read(64))

    def test_requires_pexels_credentials_before_network_access(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            with patch("runtime.online_assets.urllib.request.urlopen") as open_url:
                with self.assertRaises(AgentError) as raised:
                    search_online_video_assets({"query": "rainy city"})
        self.assertEqual(raised.exception.code, "provider_not_configured")
        open_url.assert_not_called()

    def test_rejects_non_string_orientation_without_runtime_type_error(self) -> None:
        for orientation in ([], {}, 1):
            with self.subTest(orientation=orientation):
                with self.assertRaises(AgentError) as raised:
                    search_online_video_assets({"query": "rainy city", "orientation": orientation})
                self.assertEqual(raised.exception.code, "invalid_orientation")

    def test_rejects_non_string_download_provider_without_runtime_type_error(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            for provider in ([], {}, 1):
                with self.subTest(provider=provider):
                    with self.assertRaises(AgentError) as raised:
                        download_online_video_asset({
                            "provider": provider,
                            "downloadUrl": "https://videos.pexels.com/video-files/123/123.mp4",
                            "destinationPath": os.path.join(directory, "stock.mp4"),
                        })
                    self.assertEqual(raised.exception.code, "unsupported_provider")

    def test_rejects_invalid_orientation_and_excessive_search_terms(self) -> None:
        with self.assertRaises(AgentError):
            search_online_video_assets({"query": "rainy city", "orientation": "vertical"})
        with self.assertRaises(AgentError):
            search_online_video_assets({
                "query": "rainy city",
                "searchTerms": ["a", "b", "c", "d", "e", "f"],
            })


if __name__ == "__main__":
    unittest.main()
