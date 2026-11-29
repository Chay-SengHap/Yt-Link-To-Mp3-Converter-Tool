"use client";

import { useEffect, useState } from "react";
import { BACKEND_URL } from "@/lib/api";
import SingleConvert from "@/components/SingleConvert";
import BatchConvert from "@/components/BatchConvert";

export default function Home() {
  const [mode, setMode] = useState<"single" | "batch">("single");
  const [ffmpegStatus, setFfmpegStatus] = useState<{
    available: boolean;
    checked: boolean;
  }>({
    available: true,
    checked: false,
  });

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
  }, []);

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl space-y-6">
        {/* Header */}
        <header className="space-y-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18181B]">
              YT<span className="text-[#F97316]">2</span>MP3
            </h1>
            <p className="text-sm text-[#57534E]">
              {mode === "single"
                ? "Paste a YouTube link to extract an MP3 file."
                : "Drop a JSON file of YouTube links to download a ZIP of MP3s."}
            </p>
          </div>

          <nav
            role="tablist"
            aria-label="Conversion mode"
            className="flex items-center gap-6 border-b border-[#E7E2DA]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "single"}
              onClick={() => setMode("single")}
              className={`relative pb-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                mode === "single"
                  ? "text-[#18181B]"
                  : "text-[#57534E] hover:text-[#18181B]"
              }`}
            >
              Single link
              {mode === "single" && (
                <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#F97316]" />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === "batch"}
              onClick={() => setMode("batch")}
              className={`relative pb-2.5 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                mode === "batch"
                  ? "text-[#18181B]"
                  : "text-[#57534E] hover:text-[#18181B]"
              }`}
            >
              Batch JSON
              {mode === "batch" && (
                <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[#F97316]" />
              )}
            </button>
          </nav>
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

        {mode === "single" ? <SingleConvert /> : <BatchConvert />}
      </div>
    </main>
  );
}
