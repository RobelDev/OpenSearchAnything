"use client";

import dynamic from "next/dynamic";
import { FormEvent, useState } from "react";
import { timeline, type TimelineFile, type TimelineHit, type TimelineResult } from "@/lib/api";
import { MagicCard } from "./ui/magic-card";
import { ShimmerButton } from "./ui/shimmer-button";

const ReactPlayer = dynamic(() => import("react-player"), { ssr: false });

function fmtTime(sec: number | null): string {
  if (sec === null || sec === undefined) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function TimelineTab() {
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TimelineResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) return;
    setLoading(true);
    setError(null);
    try {
      const r = await timeline(query);
      setResult(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "timeline failed");
    } finally {
      setLoading(false);
    }
  }

  const totalHits = result?.files.reduce((acc, f) => acc + f.hits.length, 0) ?? 0;

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold tracking-tight mb-1">Timeline</h2>
        <p className="text-sm text-[var(--muted)]">
          See every mention of a topic across your whole archive at a glance.
        </p>
      </div>

      <form onSubmit={onSubmit} className="mb-8">
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Every mention of pricing"
            autoFocus
            className="flex-1 rounded-full border border-[var(--border-strong)] bg-white px-5 py-3 text-base outline-none transition shadow-sm hover:shadow-md focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-soft)]"
          />
          <ShimmerButton type="submit" disabled={loading || !q.trim()}>
            {loading ? "…" : "Map it"}
          </ShimmerButton>
        </div>
      </form>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading && !result && (
        <div className="text-[var(--muted)] animate-pulse">Mapping the archive…</div>
      )}

      {result && result.files.length === 0 && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
          No matches in the archive for &ldquo;{result.query}&rdquo;.
        </div>
      )}

      {result && result.files.length > 0 && (
        <>
          <div className="text-[11px] uppercase tracking-widest text-[var(--muted)] mb-4">
            {totalHits} {totalHits === 1 ? "match" : "matches"} across {result.files.length}{" "}
            {result.files.length === 1 ? "file" : "files"}
          </div>
          <div className="space-y-3 card-in">
            {result.files.map((file) => (
              <FileRow key={file.file_id} file={file} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function FileRow({ file }: { file: TimelineFile }) {
  const [activeHit, setActiveHit] = useState<TimelineHit | null>(null);
  const isImage = file.type === "image";
  const startSec = activeHit?.start ?? 0;

  return (
    <MagicCard className="rounded-xl border border-[var(--border)] bg-white p-5 shadow-sm">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="font-medium text-[var(--fg-soft)] text-sm">{file.file_name}</h3>
        <span className="text-[11px] text-[var(--muted-soft)]">
          <span className="uppercase tracking-wider mr-2">{file.type}</span>
          {file.file_duration !== null && fmtTime(file.file_duration)}
        </span>
      </div>

      {isImage ? (
        file.hits[0] && (
          <div className="flex gap-4 items-start">
            {file.hits[0].thumb_url && (
              <img
                src={file.hits[0].thumb_url}
                alt={file.file_name}
                className="h-28 w-28 object-cover rounded-lg bg-[var(--surface)] flex-shrink-0"
              />
            )}
            <p className="text-sm text-[var(--muted)] leading-relaxed">{file.hits[0].text}</p>
          </div>
        )
      ) : (
        <TimelineBar file={file} activeHit={activeHit} onPickHit={setActiveHit} />
      )}

      {activeHit && !isImage && (
        <div className="mt-4 space-y-2">
          <p className="text-sm bg-[var(--surface)] rounded-lg p-3 border border-[var(--border)]">
            <span className="text-[var(--accent)] mr-2 font-mono text-xs">{fmtTime(activeHit.start)}</span>
            {activeHit.text}
          </p>
          {file.type === "video" ? (
            <div className="rounded-lg overflow-hidden bg-black">
              <ReactPlayer
                key={`${file.file_id}-${startSec}`}
                url={file.file_url}
                controls
                width="100%"
                height="auto"
                config={{
                  file: {
                    attributes: { poster: activeHit.thumb_url ?? undefined },
                    forceVideo: true,
                  },
                }}
                onReady={(p) => p.seekTo(startSec, "seconds")}
              />
            </div>
          ) : (
            <ReactPlayer
              key={`${file.file_id}-${startSec}`}
              url={file.file_url}
              controls
              width="100%"
              height="50px"
              config={{ file: { forceAudio: true } }}
              onReady={(p) => p.seekTo(startSec, "seconds")}
            />
          )}
        </div>
      )}
    </MagicCard>
  );
}

function TimelineBar({
  file,
  activeHit,
  onPickHit,
}: {
  file: TimelineFile;
  activeHit: TimelineHit | null;
  onPickHit: (h: TimelineHit) => void;
}) {
  const duration =
    file.file_duration ?? Math.max(0.001, ...file.hits.map((h) => h.end ?? h.start ?? 0));

  return (
    <div className="space-y-2">
      <div className="relative h-10 rounded-md bg-[var(--surface)] border border-[var(--border)]">
        {file.hits.map((hit, i) => {
          if (hit.start === null) return null;
          const leftPct = Math.min(100, (hit.start / duration) * 100);
          const isActive = activeHit === hit;
          return (
            <button
              key={i}
              onClick={() => onPickHit(hit)}
              title={`${fmtTime(hit.start)} · score ${hit.score.toFixed(2)} · ${hit.text.slice(0, 80)}${hit.text.length > 80 ? "..." : ""}`}
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-all ${
                isActive
                  ? "h-4 w-4 bg-[var(--accent)] ring-4 ring-[var(--accent-soft)]"
                  : "h-2.5 w-2.5 bg-[var(--accent)]/60 hover:h-3.5 hover:w-3.5 hover:bg-[var(--accent)]"
              }`}
              style={{ left: `${leftPct}%` }}
            />
          );
        })}
        <div className="absolute inset-x-0 bottom-0 flex justify-between px-1 text-[10px] text-[var(--muted-soft)] pointer-events-none">
          <span>0:00</span>
          <span>{fmtTime(duration)}</span>
        </div>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {file.hits.map((hit, i) => (
          <button
            key={i}
            onClick={() => onPickHit(hit)}
            className={`text-[10px] px-2 py-0.5 rounded-full border transition tabular-nums ${
              activeHit === hit
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            }`}
          >
            {fmtTime(hit.start)} · {hit.score.toFixed(2)}
          </button>
        ))}
      </div>
    </div>
  );
}
