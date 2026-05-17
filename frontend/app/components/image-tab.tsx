"use client";

import dynamic from "next/dynamic";
import { DragEvent, useEffect, useState } from "react";
import { searchByImage, type ImageHit, type ImageSearchResult } from "@/lib/api";
import { MagicCard } from "./ui/magic-card";

const ReactPlayer = dynamic(() => import("react-player"), { ssr: false });

function fmtTime(sec: number | null): string {
  if (sec === null || sec === undefined) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ImageTab() {
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImageSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  async function handleFile(file: File) {
    setLoading(true);
    setError(null);
    setResult(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    try {
      const r = await searchByImage(file);
      setResult(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "image search failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) handleFile(file);
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight mb-1">Find by image</h2>
        <p className="text-sm text-[var(--muted)]">
          Drop an image &mdash; CLIP compares its <span className="font-medium text-[var(--fg-soft)]">visual fingerprint</span> against every indexed frame and returns the closest matches by cosine similarity.
        </p>
        <details className="mt-2 group">
          <summary className="text-xs text-[var(--muted-soft)] cursor-pointer hover:text-[var(--muted)] select-none">
            <span className="group-open:hidden">▸ How to read the results</span>
            <span className="hidden group-open:inline">▾ How to read the results</span>
          </summary>
          <ul className="mt-2 ml-4 space-y-1 text-xs text-[var(--muted)] list-disc">
            <li><span className="text-[var(--success)] font-medium">Strong (≥0.75)</span> — basically the same scene or object</li>
            <li><span className="text-[var(--accent)] font-medium">Loose (0.50–0.75)</span> — shared composition, color, or visual theme</li>
            <li><span className="text-[var(--muted-soft)] font-medium">Weak (&lt;0.50)</span> — CLIP&rsquo;s reaching. Probably not a real match.</li>
            <li>This is <em>visual</em> matching, not concept matching &mdash; a dark screenshot will match dark frames regardless of subject. For concept search, use the <b>Ask</b> tab instead.</li>
          </ul>
        </details>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={`rounded-2xl border-2 border-dashed p-8 mb-6 text-center transition ${
          dragOver
            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
            : "border-[var(--border-strong)] bg-white hover:bg-[var(--surface)]"
        }`}
      >
        <p className="text-sm text-[var(--muted)] mb-4">Drag a query image here</p>
        <label className="inline-block rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] px-6 py-2 text-sm font-medium text-white cursor-pointer transition">
          Choose image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </label>
      </div>

      {preview && (
        <div className="mb-6 flex items-center gap-4">
          <img
            src={preview}
            alt="query"
            className="h-20 w-20 object-cover rounded-lg border border-[var(--border)]"
          />
          <span className="text-xs uppercase tracking-widest text-[var(--muted)]">your query image</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading && <div className="text-[var(--muted)] animate-pulse">Searching frames…</div>}

      {result && result.results.length === 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[var(--muted)] text-sm">
          No matching frames in the archive.
        </div>
      )}

      {result && result.results.length > 0 && (
        <>
          {result.results[0].score < 0.5 && (
            <div className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs text-[var(--muted)]">
              No strong visual matches in the archive. CLIP&rsquo;s top hit is only{" "}
              <span className="tabular-nums font-medium">{result.results[0].score.toFixed(3)}</span>
              {" "}&mdash; below the &ldquo;loose match&rdquo; line. Treat these as loosely visually similar at best.
            </div>
          )}
          <div className="grid gap-3 card-in">
            {result.results.map((hit, i) => (
              <ImageResultCard hit={hit} rank={i + 1} key={`${hit.file_id}-${hit.frame_id}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function scoreStrength(score: number): { label: string; className: string } {
  if (score >= 0.75) return { label: "Strong", className: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  if (score >= 0.5) return { label: "Loose", className: "bg-[var(--accent-soft)] text-[var(--accent)] border-red-200" };
  return { label: "Weak", className: "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]" };
}

function ImageResultCard({ hit, rank }: { hit: ImageHit; rank: number }) {
  const [open, setOpen] = useState(false);
  const startSec = hit.start ?? 0;
  const strength = scoreStrength(hit.score);
  const isVideoFrame = hit.type === "video" && hit.start !== null;

  return (
    <MagicCard
      className={`rounded-xl border bg-white p-4 shadow-sm transition-shadow hover:shadow-md ${
        rank === 1 && hit.score >= 0.5 ? "border-[var(--accent)]" : "border-[var(--border)]"
      }`}
    >
      <div className="flex gap-4">
        <img
          src={hit.frame_url}
          alt={`frame ${hit.frame_id}`}
          className="h-28 w-44 object-cover rounded-lg bg-[var(--surface)] flex-shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <div className="min-w-0">
              <span className="font-medium text-[var(--fg-soft)] text-sm truncate block">
                {hit.file_name}
              </span>
              <span className="text-xs text-[var(--muted)] capitalize">
                {hit.type}
                {isVideoFrame && (
                  <>
                    <span className="mx-1.5 text-[var(--muted-soft)]">·</span>
                    frame at <span className="tabular-nums">{fmtTime(hit.start)}</span>
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded border font-medium uppercase tracking-wider ${strength.className}`}
              >
                {strength.label}
              </span>
              <span className="text-[var(--muted-soft)] tabular-nums text-xs">
                {hit.score.toFixed(3)}
              </span>
            </div>
          </div>
          {isVideoFrame && (
            <button
              onClick={() => setOpen((v) => !v)}
              className="mt-3 rounded-md bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] px-3 py-1.5 text-xs font-medium transition"
            >
              {open ? "Hide player" : `Play from ${fmtTime(hit.start)}`}
            </button>
          )}
        </div>
      </div>

      {open && isVideoFrame && (
        <div className="rounded-lg overflow-hidden bg-black mt-4">
          <ReactPlayer
            url={hit.file_url}
            controls
            width="100%"
            height="auto"
            config={{ file: { forceVideo: true } }}
            onReady={(p) => p.seekTo(startSec, "seconds")}
          />
        </div>
      )}
    </MagicCard>
  );
}
