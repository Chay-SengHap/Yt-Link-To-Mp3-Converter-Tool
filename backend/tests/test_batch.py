import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from app.batch import BatchItem, BatchJob, build_zip, create_batch_job, delete_batch_job, get_batch_job


class TestBatch(unittest.TestCase):
    def test_create_and_delete_job(self):
        valid = [
            {"video_id": "dQw4w9WgXcQ", "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ"},
            {"video_id": "abc123DEF45", "url": "https://www.youtube.com/watch?v=abc123DEF45"},
        ]
        job = create_batch_job(valid, quality="192")
        self.assertEqual(job.status, "queued")
        self.assertEqual(len(job.items), 2)
        self.assertIsNotNone(get_batch_job(job.id))
        self.assertTrue(delete_batch_job(job.id))
        self.assertIsNone(get_batch_job(job.id))

    def test_build_zip_handles_duplicate_titles_manifest_and_partial_failures(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_dir = Path(tmp)
            mp3_1 = tmp_dir / "1.mp3"
            mp3_2 = tmp_dir / "2.mp3"
            mp3_1.write_bytes(b"FAKE_MP3_1")
            mp3_2.write_bytes(b"FAKE_MP3_2")

            job = BatchJob(
                id="12345678-test",
                quality="320",
                items=[
                    BatchItem(
                        video_id="aaaaaaaaaaa",
                        url="https://www.youtube.com/watch?v=aaaaaaaaaaa",
                        status="done",
                        title="Same Title",
                        artist="Artist One",
                        duration=213,
                        file_path=str(mp3_1),
                    ),
                    BatchItem(
                        video_id="bbbbbbbbbbb",
                        url="https://www.youtube.com/watch?v=bbbbbbbbbbb",
                        status="done",
                        title="Same Title",
                        artist="Artist Two",
                        duration=185,
                        file_path=str(mp3_2),
                    ),
                    BatchItem(
                        video_id="ccccccccccc",
                        url="https://www.youtube.com/watch?v=ccccccccccc",
                        status="error",
                        error="Private video",
                    ),
                ],
            )

            zip_path, manifest_path = build_zip(job, tmp_dir)
            self.assertTrue(zip_path.exists())
            self.assertTrue(manifest_path.exists())

            with zipfile.ZipFile(zip_path, "r") as zf:
                names = set(zf.namelist())
                self.assertIn("Same Title.mp3", names)
                self.assertIn("Same Title (2).mp3", names)
                self.assertIn("manifest.json", names)
                self.assertIn("_report.txt", names)

                manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
                self.assertEqual(manifest["quality_kbps"], "320")
                self.assertEqual(len(manifest["tracks"]), 2)
                self.assertEqual(manifest["tracks"][0]["title"], "Same Title")
                self.assertEqual(manifest["tracks"][0]["artist"], "Artist One")
                self.assertEqual(manifest["tracks"][0]["duration"], 213)
                self.assertEqual(manifest["tracks"][0]["duration_text"], "3:33")
                self.assertEqual(manifest["tracks"][0]["file_name"], "Same Title.mp3")
                self.assertEqual(manifest["tracks"][1]["file_name"], "Same Title (2).mp3")

                report = zf.read("_report.txt").decode("utf-8")
                self.assertIn("[OK]", report)
                self.assertIn("[FAIL]", report)
                self.assertIn("Private video", report)


if __name__ == "__main__":
    unittest.main()
