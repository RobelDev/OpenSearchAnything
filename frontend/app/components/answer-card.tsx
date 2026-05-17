"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Answer } from "@/lib/api";
import { MagicCard } from "./ui/magic-card";
import { ShinyText } from "./ui/shiny-text";

const ReactPlayer = dynamic(() => import("react-player"), { ssr: false });

function fmtTime(sec: number | null): string {
  if (sec === null || sec === undefined) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function AnswerCard({ answer }: { answer: Answer }) {
  // Keyed by the current answer so seeking applies on mount only.
  const [, force] = useState(0);
  useEffect(() => {
    force((n) => n + 1);
  }, [answer.source_file_url, answer.source_start]);

  const isAudio = answer.source_type === "audio";
  const isVideo = answer.source_type === "video";
  const isImage = answer.source_type === "image";
  const isVisual = answer.source_kind === "visual";
  const startSec = answer.source_start ?? 0;

  return (
    <MagicCard className="rounded-2xl border border-[var(--border)] bg-white shadow-sm p-7">
      <div className="flex items-center justify-between mb-4 text-[11px] uppercase tracking-widest">
        <span>
          {answer.synthesized ? (
            <ShinyText>Synthesized answer</ShinyText>
          ) : (
            <span className="text-[var(--muted)]">
              {isVisual ? "Image description match" : "Top transcript match"}
            </span>
          )}
        </span>
        <span className="text-[var(--muted)]">
          {answer.source_file_name}
          {answer.source_start !== null && (
            <>
              {" · "}
              <span className="text-[var(--accent)] font-medium">{fmtTime(answer.source_start)}</span>
            </>
          )}
        </span>
      </div>

      <blockquote
        className={`text-2xl md:text-[28px] font-semibold leading-snug tracking-tight mb-6 ${
          isVisual ? "text-[var(--fg-soft)]" : "text-[var(--fg)]"
        }`}
      >
        {isVisual ? answer.text : <>&ldquo;{answer.text}&rdquo;</>}
      </blockquote>

      {isImage && answer.thumb_url && (
        <img
          src={answer.thumb_url}
          alt={answer.source_file_name}
          className="w-full rounded-xl bg-[var(--surface)] max-h-[60vh] object-contain"
        />
      )}

      {isVideo && (
        <div className="space-y-2">
          {answer.thumb_url && (
            <p className="text-xs text-[var(--muted)]">Matched frame at {fmtTime(answer.source_start)}</p>
          )}
          <div className="rounded-xl overflow-hidden bg-black">
            <ReactPlayer
              key={`${answer.source_file_url}-${startSec}`}
              url={answer.source_file_url}
              controls
              width="100%"
              height="auto"
              config={{
                file: {
                  attributes: { poster: answer.thumb_url ?? undefined },
                  forceVideo: true,
                },
              }}
              onReady={(p) => p.seekTo(startSec, "seconds")}
            />
          </div>
        </div>
      )}

      {isAudio && (
        <div className="space-y-3">
          <div className="h-20 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center">
            <span className="text-[var(--muted)] text-xs uppercase tracking-widest">
              audio · {answer.source_file_name}
            </span>
          </div>
          <ReactPlayer
            key={`${answer.source_file_url}-${startSec}`}
            url={answer.source_file_url}
            controls
            width="100%"
            height="50px"
            config={{ file: { forceAudio: true } }}
            onReady={(p) => p.seekTo(startSec, "seconds")}
          />
        </div>
      )}
    </MagicCard>
  );
}
