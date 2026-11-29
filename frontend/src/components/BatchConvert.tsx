"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { BACKEND_URL, BatchJobResponse, QUALITIES } from "@/lib/api";
import { ParsedBatchResult, parseBatchJson } from "@/lib/youtube";
import BatchItemRow from "@/components/BatchItemRow";
import JsonDropzone from "@/components/JsonDropzone";

const JOB_STORAGE_KEY = "yt_mp3_active_batch_id";

function formatDuration(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) {
    return `${hrs}:${mins < 10 ? "0" : ""}${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export default function BatchConvert() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedBatchResult | null>(null);
  const [quality, setQuality] = useState("192");
  const [job, setJob] = useState<BatchJobResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Resume active job after refresh
  useEffect(() => {
    const savedId = sessionStorage.getItem(JOB_STORAGE_KEY);
    if (!savedId) return;

    fetch(`${BACKEND_URL}/api/batch/${savedId}`)
      .then((res) => {
        if (!res.ok) throw new Error("not found");
        return res.json();
      })
      .then((data: BatchJobResponse) => {
        setJob(data);
      })
      .catch(() => {
        sessionStorage.removeItem(JOB_STORAGE_KEY);
      });
  }, []);

  // Poll job status while running
  useEffect(() => {
    if (!job) return;
    if (job.status === "done" || job.status === "failed" || job.status === "cancelled") {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/batch/${job.job_id}`);
        if (res.status === 404) {
          sessionStorage.removeItem(JOB_STORAGE_KEY);
          setJob(null);
          setError("Batch job expired or server restarted. Please retry.");
          return;
        }
        if (res.ok) {
          const data: BatchJobResponse = await res.json();
          setJob(data);
        }
      } catch {
        // Keep polling on transient network hiccup
      }
    }, 1500);

    return () => clearInterval(timer);
  }, [job]);

  const handleFileLoaded = (name: string, content: string) => {
    const res = parseBatchJson(content);
    if (res.error) {
      setError(res.error);
      setParsed(null);
      setFileName(null);
      return;
    }
    setError(null);
    setFileName(name);
    setParsed(res);
  };

  const handleStartBatch = async () => {
    if (!parsed || parsed.validCount === 0) return;

    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls: parsed.validUrls, quality }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Failed to start batch");
      }

      sessionStorage.setItem(JOB_STORAGE_KEY, data.job_id);
      setJob(data);
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Could not start batch conversion.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrReset = async () => {
    if (job && (job.status === "queued" || job.status === "running" || job.status === "zipping")) {
      try {
        await fetch(`${BACKEND_URL}/api/batch/${job.job_id}`, { method: "DELETE" });
      } catch {
        // ignore
      }
    }
    sessionStorage.removeItem(JOB_STORAGE_KEY);
    setJob(null);
    setParsed(null);
    setFileName(null);
    setError(null);
  };

  const progressPercent = job && job.total > 0
    ? Math.round(((job.done + job.failed) / job.total) * 100)
    : 0;

  return (
    <section className="surface-card p-5 sm:p-6 space-y-5">
      {/* Error */}
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs sm:text-sm text-[#DC2626]"
        >
          {error}
        </div>
      )}

      {/* State 1: Idle (Dropzone) */}
      {!parsed && !job && (
        <JsonDropzone
          onFileLoaded={handleFileLoaded}
          onError={(msg) => setError(msg)}
        />
      )}

      {/* State 2: Preview */}
      {parsed && !job && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#18181B]">{fileName}</p>
              <p className="text-xs text-[#57534E] mt-0.5">
                {parsed.validCount} valid &middot; {parsed.duplicateCount} duplicate &middot;{" "}
                {parsed.invalidCount} invalid
              </p>
            </div>
            <button
              type="button"
              onClick={handleCancelOrReset}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2DA] hover:bg-[#FAF8F5] text-xs font-medium text-[#57534E] cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] divide-y divide-[#E7E2DA] max-h-64 overflow-y-auto">
            {parsed.entries.map((entry) => (
              <BatchItemRow
                key={entry.index}
                title={entry.raw || "(empty)"}
                subtitle={entry.reason}
                status={entry.kind}
              />
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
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
              onClick={handleStartBatch}
              disabled={parsed.validCount === 0 || submitting}
              className="btn-primary disabled:bg-[#E7E2DA] disabled:text-[#A8A29E] disabled:shadow-none rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting
                ? "Starting..."
                : `Convert ${parsed.validCount} ${parsed.validCount === 1 ? "song" : "songs"}`}
            </button>
          </div>
        </div>
      )}

      {/* State 3 & 4: Processing / Ready */}
      {job && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[#18181B]">
                {job.status === "done"
                  ? "Batch ready"
                  : job.status === "failed"
                    ? "Batch failed"
                    : job.status === "zipping"
                      ? "Creating ZIP archive..."
                      : `Converting (${job.done + job.failed} / ${job.total})`}
              </p>
              <p className="text-xs text-[#57534E] mt-0.5">
                {job.done} succeeded &middot; {job.failed} failed &middot; {job.quality}k MP3
              </p>
            </div>

            {job.status !== "done" && job.status !== "failed" && (
              <button
                type="button"
                onClick={handleCancelOrReset}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E2DA] hover:bg-[#FAF8F5] text-xs font-medium text-[#57534E] cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2 rounded-full bg-[#F3EFE9] overflow-hidden">
            <div
              className="h-full bg-[#F97316] transition-all duration-300"
              style={{ width: `${job.status === "done" ? 100 : progressPercent}%` }}
            />
          </div>

          <div className="rounded-xl border border-[#E7E2DA] bg-[#FAF8F5] divide-y divide-[#E7E2DA] max-h-64 overflow-y-auto">
            {job.items.map((item) => {
              const dur = formatDuration(item.duration);
              const meta = [item.artist, dur].filter(Boolean).join(" · ");
              return (
                <BatchItemRow
                  key={item.video_id}
                  title={item.title || item.url}
                  subtitle={item.error || meta || (item.title ? item.url : null)}
                  status={item.status}
                />
              );
            })}
          </div>

          {(job.status === "done" || job.status === "failed") && (
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {job.zip_ready && (
                <a
                  href={`${BACKEND_URL}/api/batch/${job.job_id}/zip`}
                  download={`yt2mp3-batch-${job.job_id.slice(0, 8)}.zip`}
                  className="btn-primary flex-1 rounded-xl px-5 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download ZIP ({job.done} MP3s)</span>
                </a>
              )}

              {job.manifest_ready && (
                <a
                  href={`${BACKEND_URL}/api/batch/${job.job_id}/manifest`}
                  download={`yt2mp3-manifest-${job.job_id.slice(0, 8)}.json`}
                  className="px-4 py-2.5 rounded-xl bg-white border border-[#E7E2DA] hover:bg-[#FAF8F5] text-sm font-medium text-[#18181B] transition-colors flex items-center justify-center cursor-pointer"
                >
                  Download JSON
                </a>
              )}

              <button
                type="button"
                onClick={handleCancelOrReset}
                className="px-4 py-2.5 rounded-xl bg-white border border-[#E7E2DA] hover:bg-[#FAF8F5] text-sm font-medium text-[#57534E] transition-colors cursor-pointer"
              >
                New batch
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
