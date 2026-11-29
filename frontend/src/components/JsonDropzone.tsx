"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { MAX_JSON_BYTES } from "@/lib/youtube";

interface JsonDropzoneProps {
  onFileLoaded: (fileName: string, content: string) => void;
  onError: (message: string) => void;
}

const EXAMPLE_JSON = `[
  "https://youtu.be/dQw4w9WgXcQ",
  "https://www.youtube.com/watch?v=abc123DEF45"
]`;

export default function JsonDropzone({ onFileLoaded, onError }: JsonDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [showExample, setShowExample] = useState(false);

  const handleFile = (file: File | undefined) => {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".json")) {
      onError("Please drop a .json file.");
      return;
    }

    if (file.size > MAX_JSON_BYTES) {
      onError("File is too large. Maximum size is 1 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onFileLoaded(file.name, reader.result);
      } else {
        onError("Could not read file contents.");
      }
    };
    reader.onerror = () => {
      onError("Failed to read file.");
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`rounded-xl border-2 border-dashed px-5 py-10 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] ${
          dragging
            ? "border-[#F97316] bg-[#FFF7ED]"
            : "border-[#E7E2DA] bg-[#FAF8F5] hover:border-[#A8A29E]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Upload
          className="w-5 h-5 mx-auto mb-2.5 text-[#57534E]"
          aria-hidden="true"
        />
        <p className="text-sm font-semibold text-[#18181B]">
          Drop a .json file here, or click to browse
        </p>
        <p className="text-xs text-[#57534E] mt-1">
          Max 50 unique YouTube links &middot; Up to 1 MB
        </p>
      </div>

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => setShowExample((v) => !v)}
          className="text-[#57534E] hover:text-[#18181B] underline underline-offset-2 cursor-pointer"
        >
          {showExample ? "Hide example format" : "See example format"}
        </button>
        <span className="text-[#A8A29E]">Duplicates removed automatically</span>
      </div>

      {showExample && (
        <pre className="rounded-xl bg-[#FAF8F5] border border-[#E7E2DA] p-3 text-xs text-[#18181B] overflow-x-auto leading-relaxed">
          {EXAMPLE_JSON}
        </pre>
      )}
    </div>
  );
}
