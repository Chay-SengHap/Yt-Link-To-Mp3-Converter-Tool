"use client";

import { useState, useEffect } from "react";
import { Download, Loader2, X } from "lucide-react";

interface VideoInfo {
  id: string;
  title: string;
  channel: string;
  duration: number;
  thumbnail: string;
}

interface ConversionResult {
  file_id: string;
  title: string;
  display_name: string;
  download_url: string;
  stream_url: string;
}

interface HistoryItem {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  quality: string;
  date: string;
}

const BACKEND_URL = "http://127.0.0.1:8000";

const QUALITIES = [
  { value: "128", label: "128k" },
  { value: "192", label: "192k" },
  { value: "256", label: "256k" },
  { value: "320", label: "320k" },
];

const CONVERSION_STEPS = [
  "Fetching audio stream...",
  "Extracting audio track...",
  "Encoding MP3 file...",
];

export default function Home() {
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("192");
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [converting, setConverting] = useState(false);
  const [convertStep, setConvertStep] = useState(0);
  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ffmpegStatus, setFfmpegStatus] = useState<{
    available: boolean;
    checked: boolean;
  }>({
    available: true,
    checked: false,
  });
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    fetch(`${BACKEND_URL}/api/health`)
      .then((res) => res.json())
      .then((data) => {
        setFfmpegStatus({
          available: Boolean(data.ffmpeg_available),
          checked: true,
        });
      })
      .catch(() => {
        setFfmpegStatus({ available: false, checked: true });
      });

    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem("yt_mp3_history");
        if (saved) {
          setHistory(JSON.parse(saved));
        }
      } catch {
        // ignore invalid localStorage
      }
    });
  }, []);

  useEffect(() => {
    if (!converting) return;
    const t1 = setTimeout(() => setConvertStep(1), 1500);
    const t2 = setTimeout(() => setConvertStep(2), 3600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [converting]);

  const formatDuration = (seconds?: number) => {
    if (!seconds) return "0:00";
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${hrs}:${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
    }
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text);
        setVideoInfo(null);
        setResult(null);
        setError(null);
      }
    } catch {
      setError("Clipboard access denied. Paste manually with Ctrl+V.");
    }
  };

  const handleFetchInfo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!url.trim()) return;

    setError(null);
    setResult(null);
    setVideoInfo(null);
    setLoadingInfo(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/info`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to fetch video info");
      }

      setVideoInfo(data);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Could not reach backend on port 8000.");
      }
    } finally {
      setLoadingInfo(false);
    }
  };

  const handleConvert = async () => {
    if (!url.trim()) return;

    setError(null);
    setConvertStep(0);
    setConverting(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), quality }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Conversion failed");
      }

      setResult(data);

      if (videoInfo) {
        const newItem: HistoryItem = {
          id: data.file_id,
          title: data.title,
          channel: videoInfo.channel,
          thumbnail: videoInfo.thumbnail,
          quality,
          date: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        };
        const updated = [
          newItem,
          ...history.filter((h) => h.title !== data.title),
        ].slice(0, 5);
        setHistory(updated);
        localStorage.setItem("yt_mp3_history", JSON.stringify(updated));
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Conversion failed. Please try again.");
      }
    } finally {
      setConverting(false);
    }
  };

  const handleReset = () => {
    setUrl("");
    setVideoInfo(null);
    setResult(null);
    setError(null);
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl space-y-6">
        {/* Minimal Header */}
        <header className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18181B]">
            YT<span className="text-[#F97316]">2</span>MP3
          </h1>
          <p className="text-sm text-[#57534E]">
            Paste a YouTube link to extract an MP3 file.
          </p>
        </header>

        {/* Backend / FFmpeg Notice */}
        {ffmpegStatus.checked && !ffmpegStatus.available && (
          <div
            role="alert"
            className="rounded-xl bg-[#FFF7ED] border border-[#FED7AA] px-4 py-3 text-xs text-[#9A3412]"
          >
            <span className="font-semibold">Backend or FFmpeg unavailable.</span>{" "}
            Make sure FastAPI is running on port 8000 and{" "}
            <code className="px-1 py-0.5 rounded bg-white border border-[#FED7AA]">
              backend/bin/ffmpeg.exe
            </code>{" "}
            exists.
          </div>
        )}

        {/* Main Tool Surface */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          {/* Link Input */}
          <form onSubmit={handleFetchInfo} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 flex items-center">
              <label htmlFor="yt-url-input" className="sr-only">
                YouTube URL
              </label>
              <input
                id="yt-url-input"
                type="url"
                placeholder="https://youtube.com/watch?v=..."
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (videoInfo) setVideoInfo(null);
                  if (result) setResult(null);
                  if (error) setError(null);
                }}
                className="w-full bg-[#FAF8F5] border border-[#E7E2DA] focus:border-[#F97316] focus:bg-white focus:outline-none rounded-xl pl-3.5 pr-16 py-2.5 text-sm text-[#18181B] placeholder:text-[#A8A29E] transition-colors"
              />

              <div className="absolute right-2">
                {url ? (
                  <button
                    type="button"
                    onClick={handleReset}
                    aria-label="Clear link"
                    className="p-1.5 rounded-lg text-[#57534E] hover:text-[#18181B] hover:bg-[#F3efe9] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handlePaste}
                    className="px-2.5 py-1 rounded-lg bg-white border border-[#E7E2DA] hover:border-[#A8A29E] text-xs font-medium text-[#57534E] hover:text-[#18181B] transition-colors cursor-pointer"
                  >
                    Paste
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={loadingInfo || converting || !url.trim()}
              className="btn-primary disabled:bg-[#E7E2DA] disabled:text-[#A8A29E] disabled:shadow-none rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              {loadingInfo ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Loading</span>
                </>
              ) : (
                "Fetch"
              )}
            </button>
          </form>

          {/* Error */}
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs sm:text-sm text-[#DC2626]"
            >
              {error}
            </div>
          )}

          {/* Skeleton Loading State */}
          {loadingInfo && (
            <div
              aria-busy="true"
              aria-label="Loading track details"
              className="pt-4 border-t border-[#E7E2DA] space-y-4 animate-pulse"
            >
              <div className="flex gap-4">
                <div className="w-36 aspect-video rounded-xl bg-[#F3EFE9] shrink-0" />
                <div className="flex-1 space-y-2.5 py-1">
                  <div className="h-4 bg-[#F3EFE9] rounded-md w-5/6" />
                  <div className="h-4 bg-[#F3EFE9] rounded-md w-2/3" />
                  <div className="h-3 bg-[#F3EFE9] rounded-md w-1/3 mt-1" />
                </div>
              </div>
              <div className="flex justify-between items-center">
                <div className="h-9 w-48 bg-[#F3EFE9] rounded-xl" />
                <div className="h-10 w-36 bg-[#F3EFE9] rounded-xl" />
              </div>
            </div>
          )}

          {/* Video Preview & Bitrate Segmented Control */}
          {videoInfo && !loadingInfo && !converting && !result && (
            <div className="pt-4 border-t border-[#E7E2DA] space-y-5">
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="relative w-full sm:w-40 aspect-video rounded-xl overflow-hidden bg-[#F3EFE9] border border-[#E7E2DA] shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={videoInfo.thumbnail}
                    alt={videoInfo.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1.5 right-1.5 bg-[#18181B]/80 text-white text-[11px] font-medium px-1.5 py-0.5 rounded-md tabular-nums">
                    {formatDuration(videoInfo.duration)}
                  </span>
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <h2 className="font-semibold text-sm sm:text-base text-[#18181B] line-clamp-2 leading-snug">
                    {videoInfo.title}
                  </h2>
                  <p className="text-xs text-[#57534E] truncate">{videoInfo.channel}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Segmented Bitrate Control */}
                <div
                  role="group"
                  aria-label="Audio bitrate"
                  className="inline-flex p-1 rounded-xl bg-[#FAF8F5] border border-[#E7E2DA] self-start"
                >
                  {QUALITIES.map((q) => {
                    const active = quality === q.value;
                    return (
                      <button
                        key={q.value}
                        type="button"
                        onClick={() => setQuality(q.value)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                          active
                            ? "bg-white text-[#18181B] shadow-sm border border-[#E7E2DA]"
                            : "text-[#57534E] hover:text-[#18181B]"
                        }`}
                      >
                        {q.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleConvert}
                  className="btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  Convert to MP3
                </button>
              </div>
            </div>
          )}

          {/* Processing Animation */}
          {converting && (
            <div
              aria-live="polite"
              aria-busy="true"
              className="pt-5 border-t border-[#E7E2DA] py-4 flex flex-col items-center text-center space-y-4"
            >
              <div className="flex items-end justify-center gap-1.5 h-8">
                <span className="w-1.5 h-5 rounded-full bg-[#F97316] origin-bottom animate-eq-1" />
                <span className="w-1.5 h-7 rounded-full bg-[#FB923C] origin-bottom animate-eq-2" />
                <span className="w-1.5 h-8 rounded-full bg-[#F97316] origin-bottom animate-eq-3" />
                <span className="w-1.5 h-6 rounded-full bg-[#FB923C] origin-bottom animate-eq-4" />
                <span className="w-1.5 h-4 rounded-full bg-[#F97316] origin-bottom animate-eq-5" />
              </div>

              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#18181B]">
                  {CONVERSION_STEPS[convertStep]}
                </p>
                <p className="text-xs text-[#57534E]">
                  {quality} kbps MP3
                </p>
              </div>

              <div className="w-full max-w-xs h-1.5 rounded-full bg-[#F3EFE9] overflow-hidden relative">
                <div className="absolute inset-y-0 w-2/5 rounded-full bg-[#F97316] animate-sweep" />
              </div>
            </div>
          )}

          {/* Ready & Download */}
          {result && !converting && (
            <div className="pt-4 border-t border-[#E7E2DA] space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#059669]">Ready to download</span>
                <span className="text-[#57534E] font-medium">{quality} kbps MP3</span>
              </div>

              <div className="rounded-xl bg-[#FAF8F5] border border-[#E7E2DA] p-3.5 space-y-3">
                <p className="text-sm font-medium text-[#18181B] truncate">
                  {result.display_name}
                </p>
                <audio
                  controls
                  className="w-full h-9"
                  src={`${BACKEND_URL}${result.stream_url}`}
                >
                  Your browser does not support audio playback.
                </audio>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <a
                  href={`${BACKEND_URL}${result.download_url}`}
                  download={result.display_name}
                  className="btn-primary flex-1 rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download MP3</span>
                </a>

                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2.5 rounded-xl bg-white border border-[#E7E2DA] hover:bg-[#FAF8F5] text-sm font-medium text-[#18181B] transition-colors cursor-pointer"
                >
                  New link
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Subtle Recent History */}
        {history.length > 0 && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#57534E] px-1">Recent</h3>
            <div className="surface-card divide-y divide-[#E7E2DA] overflow-hidden">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 px-4 py-2.5 text-xs"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    className="w-11 h-7 rounded-md object-cover shrink-0 bg-[#F3EFE9]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-[#18181B] truncate">{item.title}</p>
                    <p className="text-[#57534E] truncate">{item.channel}</p>
                  </div>
                  <span className="text-[#A8A29E] font-medium shrink-0 tabular-nums">
                    {item.quality}k
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
