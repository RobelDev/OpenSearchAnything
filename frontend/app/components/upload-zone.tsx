"use client";

import { DragEvent, useCallback, useEffect, useRef, useState } from "react";
import { getStatus, uploadFile, wipeArchive, type StatusResponse } from "@/lib/api";

type Job = {
  file_id: string;
  file_name: string;
  status: "queued" | "processing" | "indexed" | "failed";
  result: Record<string, unknown> | null;
  error: string | null;
};

const ACCEPTED = ".mp4,.mov,.webm,.mp3,.wav,.jpg,.jpeg,.png";

export function UploadZone({ onIndexed }: { onIndexed?: () => void }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleStatusResponse = useCallback(
    (s: StatusResponse) => {
      setJobs((prev) =>
        prev.map((j) =>
          j.file_id === s.file_id ? { ...j, status: s.status, result: s.result, error: s.error } : j
        )
      );
      if (s.status === "indexed" && onIndexed) onIndexed();
    },
    [onIndexed]
  );

  useEffect(() => {
    const pending = jobs.filter((j) => j.status === "queued" || j.status === "processing");
    if (pending.length === 0) return;
    const timer = setInterval(async () => {
      for (const job of pending) {
        try {
          const s = await getStatus(job.file_id);
          handleStatusResponse(s);
        } catch {
          // ignore transient errors
        }
      }
    }, 1500);
    return () => clearInterval(timer);
  }, [jobs, handleStatusResponse]);

  async function handleFiles(files: FileList | File[]) {
    setError(null);
    const arr = Array.from(files);
    for (const file of arr) {
      try {
        const r = await uploadFile(file);
        setJobs((prev) => [
          ...prev,
          { file_id: r.file_id, file_name: r.file_name, status: r.status, result: null, error: null },
        ]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "upload failed");
      }
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  }

  async function handleWipe() {
    if (!confirm("Wipe the entire archive? This deletes all indexed files and cannot be undone.")) return;
    try {
      await wipeArchive();
      setJobs([]);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "wipe failed");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`rounded-xl border-2 border-dashed p-5 text-center transition ${
          dragOver
            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
            : "border-[var(--border-strong)] bg-white"
        }`}
      >
        <p className="text-sm text-[var(--muted)] mb-3">
          Drop video, audio, or image files to add them to your archive
        </p>
        <div className="flex items-center justify-center gap-2">
          <label className="inline-block rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-4 py-1.5 text-xs font-medium text-white cursor-pointer transition">
            Choose files
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED}
              multiple
              className="hidden"
              onChange={(e) => e.target.files && handleFiles(e.target.files)}
            />
          </label>
          <button
            onClick={handleWipe}
            className="rounded-md border border-[var(--border-strong)] text-[var(--muted)] hover:text-[var(--danger)] hover:border-[var(--danger)] px-4 py-1.5 text-xs font-medium transition"
          >
            Wipe archive
          </button>
          <span className="text-[10px] text-[var(--muted-soft)] ml-1">
            mp4 · mov · mp3 · wav · jpg · png · ≤10min
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {jobs.length > 0 && (
        <ul className="space-y-1.5">
          {jobs.map((j) => (
            <li
              key={j.file_id}
              className="flex items-center gap-3 rounded-md border border-[var(--border)] bg-white px-3 py-2 text-xs"
            >
              <StatusDot status={j.status} />
              <span className="flex-1 truncate text-[var(--fg-soft)]">{j.file_name}</span>
              <span className="text-[var(--muted)]">
                {j.status === "indexed" && j.result
                  ? renderResult(j.result)
                  : j.status === "failed"
                  ? j.error ?? "failed"
                  : j.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatusDot({ status }: { status: Job["status"] }) {
  const color =
    status === "indexed"
      ? "bg-[var(--success)]"
      : status === "failed"
      ? "bg-[var(--danger)]"
      : "bg-[var(--accent)] animate-pulse";
  return <span className={`h-1.5 w-1.5 rounded-full ${color} flex-shrink-0`} />;
}

function renderResult(result: Record<string, unknown>): string {
  const segments = result.segments;
  const frames = result.frames;
  const parts: string[] = [];
  if (typeof segments === "number" && segments > 0) parts.push(`${segments} segments`);
  if (typeof frames === "number" && frames > 0) parts.push(`${frames} frames`);
  return parts.length ? `indexed · ${parts.join(", ")}` : "indexed";
}
