import unittest
from app.youtube_utils import extract_video_id, parse_batch, sanitize_filename


class TestYouTubeUtils(unittest.TestCase):
    def test_valid_urls(self):
        self.assertEqual(extract_video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ")
        self.assertEqual(extract_video_id("https://youtu.be/dQw4w9WgXcQ?t=30"), "dQw4w9WgXcQ")
        self.assertEqual(extract_video_id("https://music.youtube.com/watch?v=abc123DEF45&list=PL1"), "abc123DEF45")
        self.assertEqual(extract_video_id("https://m.youtube.com/watch?v=abc123DEF45"), "abc123DEF45")
        self.assertEqual(extract_video_id("https://www.youtube.com/shorts/abc123DEF45"), "abc123DEF45")
        self.assertEqual(extract_video_id("https://www.youtube.com/live/abc123DEF45"), "abc123DEF45")
        self.assertEqual(extract_video_id("https://www.youtube.com/embed/abc123DEF45"), "abc123DEF45")

    def test_invalid_urls(self):
        self.assertIsNone(extract_video_id("https://evil.com/?youtube.com"))
        self.assertIsNone(extract_video_id("https://open.spotify.com/track/123"))
        self.assertIsNone(extract_video_id("https://www.youtube.com/playlist?list=PL123"))
        self.assertIsNone(extract_video_id("https://www.youtube.com/@channel"))
        self.assertIsNone(extract_video_id("javascript:alert(1)"))
        self.assertIsNone(extract_video_id("not a url"))
        self.assertIsNone(extract_video_id(""))

    def test_parse_batch_dedupes_by_video_id(self):
        raw = [
            "https://youtu.be/dQw4w9WgXcQ",
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42",
            {"url": "https://music.youtube.com/watch?v=dQw4w9WgXcQ"},
            "https://open.spotify.com/track/123",
            "https://youtu.be/abc123DEF45",
        ]
        res = parse_batch(raw)
        self.assertEqual(len(res["valid"]), 2)
        self.assertEqual(len(res["duplicates"]), 2)
        self.assertEqual(len(res["invalid"]), 1)
        self.assertEqual(res["valid"][0]["video_id"], "dQw4w9WgXcQ")
        self.assertEqual(res["valid"][1]["video_id"], "abc123DEF45")

    def test_sanitize_filename(self):
        self.assertEqual(sanitize_filename('Song: "Test" / Mix?'), "Song Test Mix")
        self.assertEqual(sanitize_filename("///"), "audio")


if __name__ == "__main__":
    unittest.main()
