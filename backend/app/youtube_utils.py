import re
from typing import Any
from urllib.parse import parse_qs, urlparse

YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
}
SHORT_HOSTS = {"youtu.be", "www.youtu.be"}
VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
PATH_PREFIXES = ("shorts", "embed", "live")


def extract_video_id(url: str) -> str | None:
    """Extract a valid 11-char YouTube video ID, or return None if not a valid YouTube video URL."""
    if not isinstance(url, str):
        return None
    trimmed = url.strip()
    if not trimmed:
        return None

    try:
        parsed = urlparse(trimmed)
    except ValueError:
        return None

    if parsed.scheme not in ("http", "https"):
        return None

    host = (parsed.hostname or "").lower()
    segments = [seg for seg in parsed.path.split("/") if seg]

    if host in SHORT_HOSTS:
        if segments and VIDEO_ID_RE.match(segments[0]):
            return segments[0]
        return None

    if host in YOUTUBE_HOSTS:
        if parsed.path == "/watch":
            vid = parse_qs(parsed.query).get("v", [None])[0]
            if vid and VIDEO_ID_RE.match(vid):
                return vid
            return None
        if len(segments) >= 2 and segments[0] in PATH_PREFIXES and VIDEO_ID_RE.match(segments[1]):
            return segments[1]
        return None

    return None


def canonical_url(video_id: str) -> str:
    """Return the canonical watch URL for a YouTube video ID."""
    return f"https://www.youtube.com/watch?v={video_id}"


def sanitize_filename(title: str, max_len: int = 100) -> str:
    """Sanitize a video title into a cross-platform safe filename stem."""
    cleaned = "".join(c for c in title if c.isalnum() or c in " ._-()[]").strip()
    cleaned = re.sub(r"\s+", " ", cleaned).strip(". ")
    if not cleaned:
        return "audio"
    return cleaned[:max_len].rstrip(". ") or "audio"


def parse_batch(raw_urls: list[Any], max_unique: int = 50) -> dict[str, list[dict[str, Any]]]:
    """Validate and deduplicate a list of raw URL entries by YouTube video ID."""
    valid: list[dict[str, Any]] = []
    duplicates: list[dict[str, Any]] = []
    invalid: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for idx, raw in enumerate(raw_urls):
        if isinstance(raw, dict):
            raw_str = raw.get("url")
        else:
            raw_str = raw

        if not isinstance(raw_str, str) or not raw_str.strip():
            invalid.append({
                "index": idx,
                "raw": str(raw) if raw is not None else "",
                "reason": "Empty or non-string entry",
            })
            continue

        cleaned = raw_str.strip()
        video_id = extract_video_id(cleaned)
        if not video_id:
            invalid.append({
                "index": idx,
                "raw": cleaned,
                "reason": "Not a valid YouTube video URL",
            })
            continue

        if video_id in seen_ids:
            duplicates.append({
                "index": idx,
                "raw": cleaned,
                "video_id": video_id,
                "reason": "Duplicate video",
            })
            continue

        if len(valid) >= max_unique:
            invalid.append({
                "index": idx,
                "raw": cleaned,
                "reason": f"Exceeds max {max_unique} unique videos per batch",
            })
            continue

        seen_ids.add(video_id)
        valid.append({
            "index": idx,
            "raw": cleaned,
            "video_id": video_id,
            "url": canonical_url(video_id),
        })

    return {
        "valid": valid,
        "duplicates": duplicates,
        "invalid": invalid,
    }
