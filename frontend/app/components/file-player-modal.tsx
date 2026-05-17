"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import type { CatalogFile } from "@/lib/api";

// react-player has SSR issues; load it client-side only.
const ReactPlayer = dynamic(() => import("react-player"), { ssr: false });

function fmtTime(sec: number | null): string {
  if (sec === null || sec === undefined) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function FilePlayerModal({
  file,
  onClose,
}: {
  file: CatalogFile | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [file, onClose]);

  if (!file) return null;

  const isImage = file.type === "image";
  const isVideo = file.type === "video";
  const isAudio = file.type === "audio";

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 card-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col"
      >
        <div className="flex items-start justify-between gap-3 p-5 border-b border-[var(--border)]">
          <div className="min-w-0">
            <h2 className="font-semibold text-[15px] text-[var(--fg)] truncate">{file.file_name}</h2>
            <p className="text-xs text-[var(--muted)] mt-0.5 capitalize">
              {file.type}
              {file.file_duration !== null && (
                <>
                  <span className="mx-1.5 text-[var(--muted-soft)]">·</span>
                  <span>{fmtTime(file.file_duration)}</span>
                </>
              )}
              <span className="mx-1.5 text-[var(--muted-soft)]">·</span>
              <code className="font-mono text-[11px] text-[var(--muted-soft)]">
                {file.file_id.slice(0, 8)}
              </code>
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)] transition"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M4 4l10 10M14 4 4 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {isImage && (
            <img
              src={file.file_url}
              alt={file.file_name}
              className="w-full rounded-lg bg-[var(--surface)] max-h-[60vh] object-contain mx-auto"
            />
          )}

          {isVideo && (
            <div className="rounded-lg overflow-hidden bg-black">
              <ReactPlayer
                url={file.file_url}
                controls
                playing
                width="100%"
                height="auto"
                style={{ maxHeight: "60vh" }}
                config={{
                  file: {
                    attributes: { poster: file.thumb_url ?? undefined },
                    forceVideo: true,
                  },
                }}
              />
            </div>
          )}

          {isAudio && (
            <div className="space-y-3">
              <div className="h-32 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] text-xs uppercase tracking-widest">
                audio — {fmtTime(file.file_duration)}
              </div>
              <ReactPlayer
                url={file.file_url}
                controls
                playing
                width="100%"
                height="50px"
                config={{ file: { forceAudio: true } }}
              />
            </div>
          )}

          {file.preview && (
            <div className="mt-5">
              <div className="text-[10px] uppercase tracking-widest text-[var(--muted-soft)] mb-2">
                {isVideo || isAudio ? "First transcript / caption" : "Indexed caption"}
              </div>
              <p className="text-sm text-[var(--fg-soft)] leading-relaxed whitespace-pre-wrap">
                {file.preview}
              </p>
            </div>
          )}

          <div className="mt-5 grid grid-cols-3 gap-3 text-center">
            <Stat label="Segments" value={file.segment_count} />
            <Stat label={isImage ? "Caption" : "Frames"} value={file.frame_count} />
            <Stat label="Duration" value={fmtTime(file.file_duration) || "—"} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
      <div className="text-base font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] uppercase tracking-widest text-[var(--muted-soft)] mt-0.5">
        {label}
      </div>
    </div>
  );
}
