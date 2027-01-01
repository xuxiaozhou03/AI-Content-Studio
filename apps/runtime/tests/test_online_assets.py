from __future__ import annotations

import json
import os
import unittest
from unittest.mock import patch

from runtime.agent import AgentError
from runtime.online_assets import search_online_video_assets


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
            "link": f"https://videos.pexels.com/{video_id}.mp4",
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
        self.assertEqual(result["results"][0]["downloadUrl"], "https://videos.pexels.com/1.mp4")
        self.assertEqual(result["results"][0]["creatorName"], "Creator")
        self.assertFalse(result["downloaded"])
        self.assertEqual(result["results"][0]["licenseUrl"], "https://www.pexels.com/license/")

    def test_requires_pexels_credentials_before_network_access(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            with patch("runtime.online_assets.urllib.request.urlopen") as open_url:
                with self.assertRaises(AgentError) as raised:
                    search_online_video_assets({"query": "rainy city"})
        self.assertEqual(raised.exception.code, "provider_not_configured")
        open_url.assert_not_called()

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
