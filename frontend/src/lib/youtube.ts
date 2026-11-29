const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);
const SHORT_HOSTS = new Set(["youtu.be", "www.youtu.be"]);
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PATH_PREFIXES = new Set(["shorts", "embed", "live"]);

export const MAX_BATCH_SIZE = 50;
export const MAX_JSON_BYTES = 1024 * 1024; // 1 MB

export function extractVideoId(rawUrl: string): string | null {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split("/").filter(Boolean);

  if (SHORT_HOSTS.has(host)) {
    return segments[0] && VIDEO_ID_RE.test(segments[0]) ? segments[0] : null;
  }

  if (YOUTUBE_HOSTS.has(host)) {
    if (parsed.pathname === "/watch") {
      const vid = parsed.searchParams.get("v");
      return vid && VIDEO_ID_RE.test(vid) ? vid : null;
    }
    if (segments.length >= 2 && PATH_PREFIXES.has(segments[0]) && VIDEO_ID_RE.test(segments[1])) {
      return segments[1];
    }
    return null;
  }

  return null;
}

export interface ParsedBatchEntry {
  index: number;
  raw: string;
  videoId: string | null;
  canonicalUrl: string | null;
  kind: "valid" | "duplicate" | "invalid";
  reason?: string;
}

export interface ParsedBatchResult {
  entries: ParsedBatchEntry[];
  validUrls: string[];
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
  error?: string;
}

export function parseBatchJson(text: string): ParsedBatchResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      entries: [],
      validUrls: [],
      validCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      error: "Invalid JSON file. Check syntax and try again.",
    };
  }

  let rawList: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === "object" && Array.isArray((parsed as { links?: unknown }).links)) {
    rawList = (parsed as { links: unknown[] }).links;
  }

  if (!rawList) {
    return {
      entries: [],
      validUrls: [],
      validCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      error: 'Expected a JSON array of URLs or { "links": [...] }.',
    };
  }

  if (rawList.length === 0) {
    return {
      entries: [],
      validUrls: [],
      validCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      error: "No links found in this JSON file.",
    };
  }

  const seenIds = new Set<string>();
  const entries: ParsedBatchEntry[] = [];
  const validUrls: string[] = [];
  let validCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  rawList.forEach((item, index) => {
    let rawValue: unknown = item;
    if (item && typeof item === "object" && !Array.isArray(item)) {
      rawValue = (item as { url?: unknown }).url;
    }

    if (typeof rawValue !== "string" || !rawValue.trim()) {
      invalidCount += 1;
      entries.push({
        index,
        raw: typeof item === "string" ? item : JSON.stringify(item ?? ""),
        videoId: null,
        canonicalUrl: null,
        kind: "invalid",
        reason: "Empty or missing URL",
      });
      return;
    }

    const cleaned = rawValue.trim();
    const videoId = extractVideoId(cleaned);
    if (!videoId) {
      invalidCount += 1;
      entries.push({
        index,
        raw: cleaned,
        videoId: null,
        canonicalUrl: null,
        kind: "invalid",
        reason: "Not a valid YouTube video URL",
      });
      return;
    }

    if (seenIds.has(videoId)) {
      duplicateCount += 1;
      entries.push({
        index,
        raw: cleaned,
        videoId,
        canonicalUrl: null,
        kind: "duplicate",
        reason: "Duplicate video",
      });
      return;
    }

    if (validCount >= MAX_BATCH_SIZE) {
      invalidCount += 1;
      entries.push({
        index,
        raw: cleaned,
        videoId: null,
        canonicalUrl: null,
        kind: "invalid",
        reason: `Exceeds max ${MAX_BATCH_SIZE} unique videos`,
      });
      return;
    }

    seenIds.add(videoId);
    const canonical = `https://www.youtube.com/watch?v=${videoId}`;
    validCount += 1;
    validUrls.push(canonical);
    entries.push({
      index,
      raw: cleaned,
      videoId,
      canonicalUrl: canonical,
      kind: "valid",
    });
  });

  return {
    entries,
    validUrls,
    validCount,
    duplicateCount,
    invalidCount,
  };
}
