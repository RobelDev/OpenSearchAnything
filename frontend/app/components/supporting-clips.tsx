"use client";

import type { SupportingClip } from "@/lib/api";
import { MagicCard } from "./ui/magic-card";

function fmtTime(sec: number | null): string {
  if (sec === null || sec === undefined) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function typeBadge(type: string, source: string): string {
  if (source === "visual" && type === "image") return "image";
  if (source === "visual" && type === "video") return "frame";
  if (type === "video") return "video";
  if (type === "audio") return "audio";
  return type;
}

export function SupportingClips({
  clips,
  skipFirst = true,
  heading = "Also relevant",
}: {
  clips: SupportingClip[];
  skipFirst?: boolean;
  heading?: string;
}) {
  const visible = skipFirst ? clips.slice(1) : clips;
  if (visible.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-[11px] uppercase tracking-widest text-[var(--muted)] mb-3">{heading}</h2>
      <ul className="grid gap-2">
        {visible.map((c, i) => (
          <li key={`${c.file_id}-${c.segment_id}-${i}`}>
            <MagicCard className="rounded-xl border border-[var(--border)] bg-white shadow-sm hover:shadow-md transition-shadow p-4 flex gap-4">
              {c.thumb_url ? (
                <img
                  src={c.thumb_url}
                  alt=""
                  className="h-20 w-28 object-cover rounded-lg bg-[var(--surface)] flex-shrink-0"
                />
              ) : (
                <div className="h-20 w-28 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center flex-shrink-0 text-[10px] uppercase tracking-widest text-[var(--muted-soft)]">
                  {typeBadge(c.type, c.source)}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between text-[11px] mb-1.5 gap-2">
                  <span className="truncate text-[var(--muted)]">
                    <span className="uppercase tracking-wider text-[10px] text-[var(--muted-soft)] mr-2">
                      {typeBadge(c.type, c.source)}
                    </span>
                    {c.file_name}
                  </span>
                  <span className="flex-shrink-0 text-[var(--muted-soft)]">
                    {c.start !== null && <>{fmtTime(c.start)} · </>}
                    <span className="tabular-nums">{c.score.toFixed(2)}</span>
                  </span>
                </div>
                <p className="text-sm text-[var(--fg-soft)] leading-snug line-clamp-2">{c.text}</p>
              </div>
            </MagicCard>
          </li>
        ))}
      </ul>
    </section>
  );
}
