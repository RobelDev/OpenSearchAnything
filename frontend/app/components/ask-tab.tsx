"use client";

import { FormEvent, useState } from "react";
import { search, type SearchResult } from "@/lib/api";
import { AnswerCard } from "./answer-card";
import { CatalogView } from "./catalog-view";
import { SupportingClips } from "./supporting-clips";
import { ShimmerButton } from "./ui/shimmer-button";

const SUGGESTIONS = ["pricing for the pro plan", "vector database", "pizza", "snowy mountain"];

export function AskTab({ catalogVersion = 0 }: { catalogVersion?: number }) {
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runQuery(query: string) {
    if (!query) return;
    setQ(query);
    setLoading(true);
    setError(null);
    try {
      const r = await search(query);
      setResult(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : "search failed");
    } finally {
      setLoading(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    runQuery(q.trim());
  }

  const hasResults = !!result;

  return (
    <div>
      {!hasResults && !loading && (
        <div className="flex flex-col items-center pt-8 mb-10">
          <h1 className="text-5xl font-bold tracking-tight mb-2 text-center">
            Ask your <span className="text-[var(--accent)]">archive</span>.
          </h1>
          <p className="text-[var(--muted)] mb-8 text-center max-w-md">
            Search inside every video, audio, and image you&rsquo;ve ever added &mdash; in plain English.
          </p>
        </div>
      )}

      <form
        onSubmit={onSubmit}
        className={`${hasResults ? "mb-8 sticky top-14 bg-[var(--bg)] py-2 z-10" : "w-full max-w-2xl mx-auto"}`}
      >
        <SearchInput value={q} onChange={setQ} loading={loading} />
      </form>

      {!hasResults && !loading && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <span className="text-xs uppercase tracking-widest text-[var(--muted-soft)] mr-1">Try</span>
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              onClick={() => runQuery(s)}
              className="text-xs px-3 py-1 rounded-full border border-[var(--border)] text-[var(--muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      {loading && !result && (
        <div className="mt-8 text-[var(--muted)] animate-pulse">Searching the archive…</div>
      )}

      {result && result.answer && (
        <div className="card-in">
          <AnswerCard answer={result.answer} />
          <SupportingClips clips={result.supporting_clips} />
        </div>
      )}

      {result && !result.answer && result.supporting_clips.length > 0 && (
        <div className="card-in">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 mb-6 text-sm text-[var(--muted)]">
            No strong match for <span className="text-[var(--fg)] font-medium">&ldquo;{result.query}&rdquo;</span>.
            Here&rsquo;s what came closest &mdash; nothing in the archive is confidently related.
          </div>
          <SupportingClips
            clips={result.supporting_clips}
            skipFirst={false}
            heading="Possibly related"
          />
        </div>
      )}

      {result && !result.answer && result.supporting_clips.length === 0 && (
        <div className="card-in rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center text-sm text-[var(--muted)]">
          No matches in the archive for &ldquo;{result.query}&rdquo;.
        </div>
      )}

      <CatalogView reloadKey={catalogVersion} />
    </div>
  );
}

function SearchInput({
  value,
  onChange,
  loading,
}: {
  value: string;
  onChange: (v: string) => void;
  loading: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex-1">
        <SearchIcon />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="What did the CEO say about pricing?"
          autoFocus
          className="w-full rounded-full border border-[var(--border-strong)] bg-white pl-11 pr-5 py-3.5 text-base outline-none transition shadow-sm hover:shadow-md focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-soft)]"
        />
      </div>
      <ShimmerButton type="submit" disabled={loading || !value.trim()}>
        {loading ? "…" : "Ask"}
      </ShimmerButton>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted-soft)]"
    >
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5" />
      <path d="m13 13 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
