export const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL?.replace(/\/+$/, "") ||
  "http://127.0.0.1:8000";

export const QUALITIES = [
  { value: "128", label: "128k" },
  { value: "192", label: "192k" },
  { value: "256", label: "256k" },
  { value: "320", label: "320k" },
];

export interface VideoInfo {
  id: string;
  title: string;
  channel: string;
  duration: number;
  thumbnail: string;
}

export interface ConversionResult {
  file_id: string;
  title: string;
  display_name: string;
  download_url: string;
  stream_url: string;
}

export interface HistoryItem {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  quality: string;
  date: string;
}

export interface BatchJobItem {
  video_id: string;
  url: string;
  status: "pending" | "downloading" | "done" | "error";
  title: string | null;
  artist: string | null;
  duration: number | null;
  display_name: string | null;
  archive_name: string | null;
  error: string | null;
}

export interface BatchJobResponse {
  job_id: string;
  status: "queued" | "running" | "zipping" | "done" | "failed" | "cancelled";
  quality: string;
  total: number;
  done: number;
  failed: number;
  zip_ready: boolean;
  manifest_ready: boolean;
  error: string | null;
  items: BatchJobItem[];
}
