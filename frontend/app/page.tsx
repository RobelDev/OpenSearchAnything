"use client";

import { useState } from "react";
import { AskTab } from "./components/ask-tab";
import { ImageTab } from "./components/image-tab";
import { TimelineTab } from "./components/timeline-tab";
import { UploadZone } from "./components/upload-zone";

type Tab = "ask" | "image" | "timeline";

export default function Home() {
  const [tab, setTab] = useState<Tab>("ask");
  const [catalogVersion, setCatalogVersion] = useState(0);

  return (
    <main className="min-h-screen flex flex-col">
      {/* Slim top bar — logo left, tabs right */}
      <header className="border-b border-[var(--border)] bg-white/80 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-md bg-[var(--accent)] flex items-center justify-center text-white">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.5" />
                <path d="m10 10 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
            <span className="font-semibold text-sm tracking-tight">
              <span className="text-[var(--muted)]">open</span>
              <span>search</span>
              <span className="text-[var(--accent)]">Anything</span>
            </span>
          </div>
          <div className="flex items-center gap-1">
            {/* "image" tab is intentionally hidden — Find-by-Image (CLIP image→image)
                gives confusing results vs the Ask tab's caption-driven concept search.
                Code and API endpoint preserved; flip VISIBLE_TABS to re-enable. */}
            {(["ask", "timeline"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 text-xs rounded-md font-medium transition ${
                  tab === t
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface)]"
                }`}
              >
                {t === "ask" ? "Ask" : "Timeline"}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Upload strip — always visible */}
      <div className="border-b border-[var(--border)] bg-white/60 backdrop-blur-sm">
        <div className="max-w-5xl mx-auto px-6 py-4">
          <UploadZone onIndexed={() => setCatalogVersion((v) => v + 1)} />
        </div>
      </div>

      <section className="flex-1 max-w-3xl w-full mx-auto px-6 py-12">
        {tab === "ask" && <AskTab catalogVersion={catalogVersion} />}
        {tab === "image" && <ImageTab />}
        {tab === "timeline" && <TimelineTab />}
      </section>
    </main>
  );
}
