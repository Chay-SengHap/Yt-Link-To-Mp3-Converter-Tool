"use client";

import { Loader2 } from "lucide-react";

interface BatchItemRowProps {
  title: string;
  subtitle?: string | null;
  status: "valid" | "duplicate" | "invalid" | "pending" | "downloading" | "done" | "error";
}

const BADGE_STYLES: Record<BatchItemRowProps["status"], { label: string; className: string }> = {
  valid: {
    label: "Valid",
    className: "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]",
  },
  duplicate: {
    label: "Duplicate",
    className: "bg-[#F3EFE9] text-[#57534E] border-[#E7E2DA]",
  },
  invalid: {
    label: "Invalid",
    className: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
  },
  pending: {
    label: "Queued",
    className: "bg-[#FAF8F5] text-[#57534E] border-[#E7E2DA]",
  },
  downloading: {
    label: "Converting",
    className: "bg-[#FFF7ED] text-[#EA580C] border-[#FED7AA]",
  },
  done: {
    label: "Done",
    className: "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]",
  },
  error: {
    label: "Failed",
    className: "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]",
  },
};

export default function BatchItemRow({ title, subtitle, status }: BatchItemRowProps) {
  const badge = BADGE_STYLES[status];
  const dimmed = status === "duplicate" || status === "invalid";

  return (
    <div
      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
        dimmed ? "opacity-60" : ""
      }`}
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium text-[#18181B] truncate">{title}</p>
        {subtitle && <p className="text-[#57534E] truncate mt-0.5">{subtitle}</p>}
      </div>

      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold shrink-0 ${badge.className}`}
      >
        {status === "downloading" && (
          <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
        )}
        <span>{badge.label}</span>
      </span>
    </div>
  );
}
