"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import ReactPaginate from "react-paginate";
import { catalog, type CatalogFile, type CatalogResponse } from "@/lib/api";
import { FilePlayerModal } from "./file-player-modal";
import { MagicCard } from "./ui/magic-card";

const PAGE_SIZE = 12;

type TypeFilter = "all" | "video" | "audio" | "image";

function fmtTime(sec: number | null): string {
  if (sec === null || sec === undefined) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function fmtDurationShort(sec: number | null): string {
  if (sec === null || sec === undefined) return "";
  if (sec < 60) return `${Math.round(sec)}s`;
  return fmtTime(sec);
}

export function CatalogView({ reloadKey }: { reloadKey?: number }) {
  const [data, setData] = useState<CatalogResponse | null>(null);
  const [allLoaded, setAllLoaded] = useState<CatalogFile[]>([]);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [openFile, setOpenFile] = useState<CatalogFile | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const r = await catalog(0, 200);
      setData(r);
      setAllLoaded(r.files);
    } catch (e) {
      setError(e instanceof Error ? e.message : "catalog load failed");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  useEffect(() => setPage(0), [search, typeFilter]);

  const filtered = useMemo(() => {
    let out = allLoaded;
    if (typeFilter !== "all") out = out.filter((f) => f.type === typeFilter);
    if (search.trim()) {
      const s = search.toLowerCase();
      out = out.filter(
        (f) => f.file_name.toLowerCase().includes(s) || f.preview.toLowerCase().includes(s)
      );
    }
    return out;
  }, [allLoaded, search, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageFiles = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  if (loading && !data) {
    return <div className="mt-10 text-sm text-[var(--muted)] animate-pulse">Loading archive…</div>;
  }
  if (error) {
    return (
      <div className="mt-10 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--danger)]">
        {error}
      </div>
    );
  }
  if (!data) return null;

  return (
    <section className="mt-16">
      <IndexBadge index={data.index} />

      <FilterBar
        search={search}
        setSearch={setSearch}
        typeFilter={typeFilter}
        setTypeFilter={setTypeFilter}
        total={filtered.length}
        unfilteredTotal={allLoaded.length}
      />

      {filtered.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-white/60 p-10 text-center text-sm text-[var(--muted)]">
          {allLoaded.length === 0
            ? "Your archive is empty. Drop a file in the upload zone above to start indexing."
            : "No files match the current filters."}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {pageFiles.map((f) => (
              <CatalogCard key={f.file_id} file={f} onOpen={() => setOpenFile(f)} />
            ))}
          </div>

          {totalPages > 1 && (
            <ReactPaginate
              pageCount={totalPages}
              forcePage={page}
              onPageChange={({ selected }) => setPage(selected)}
              pageRangeDisplayed={3}
              marginPagesDisplayed={1}
              previousLabel="← Prev"
              nextLabel="Next →"
              breakLabel="…"
              renderOnZeroPageCount={null}
              containerClassName="mt-8 flex items-center justify-center gap-1 text-xs"
              pageClassName=""
              pageLinkClassName="min-w-[32px] h-8 px-2 inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-white text-[var(--muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] transition tabular-nums"
              activeClassName=""
              activeLinkClassName="!border-[var(--accent)] !bg-[var(--accent)] !text-white font-medium"
              previousClassName=""
              previousLinkClassName="h-8 px-3 inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-white text-[var(--muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] transition mr-2"
              nextClassName=""
              nextLinkClassName="h-8 px-3 inline-flex items-center justify-center rounded-md border border-[var(--border)] bg-white text-[var(--muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] transition ml-2"
              disabledLinkClassName="opacity-40 cursor-not-allowed"
              breakClassName=""
              breakLinkClassName="px-2 text-[var(--muted-soft)]"
            />
          )}
        </>
      )}

      <FilePlayerModal file={openFile} onClose={() => setOpenFile(null)} />
    </section>
  );
}

/* ─────────────────────────────  IndexBadge  ────────────────────────────── */

function IndexBadge({ index }: { index: CatalogResponse["index"] }) {
  return (
    <MagicCard className="rounded-2xl border border-[var(--border)] bg-white shadow-sm p-5 mb-5">
      <div className="flex items-start justify-between gap-4 mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="h-5 w-5 rounded-md bg-[var(--accent)] flex items-center justify-center text-white">
              <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
                <circle cx="4.5" cy="4.5" r="3.5" stroke="currentColor" strokeWidth="1.3" />
                <path d="m8 8 2.5 2.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
            </div>
            <h3 className="font-semibold text-sm tracking-tight">{index.name}</h3>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] uppercase tracking-wider font-medium">
              all-local
            </span>
          </div>
          <p className="text-xs text-[var(--muted)]">{index.description}</p>
        </div>
        <div className="text-right">
          <div className="text-2xl font-bold tracking-tight tabular-nums">
            {index.totals.files}
          </div>
          <div className="text-[10px] uppercase tracking-widest text-[var(--muted-soft)]">
            files
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-3">
        {index.collections.map((c) => (
          <div
            key={c.name}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
          >
            <div className="flex items-baseline justify-between mb-0.5">
              <code className="text-xs font-mono font-semibold text-[var(--fg)]">{c.name}</code>
              <span className="text-[10px] text-[var(--muted-soft)] tabular-nums">{c.dim}d</span>
            </div>
            <div className="text-[10px] text-[var(--muted)] leading-tight">{c.purpose}</div>
            <div className="text-[10px] text-[var(--muted-soft)] tabular-nums mt-0.5">
              {c.points} points
            </div>
          </div>
        ))}
      </div>

      <details className="group">
        <summary className="cursor-pointer text-[11px] uppercase tracking-widest text-[var(--muted-soft)] hover:text-[var(--muted)] transition select-none">
          <span className="group-open:hidden">▸ stack details</span>
          <span className="hidden group-open:inline">▾ stack details</span>
        </summary>
        <dl className="mt-3 grid grid-cols-[140px_1fr] gap-x-3 gap-y-1.5 text-xs">
          {Object.entries(index.stack).map(([k, v]) => (
            <Fragment key={k}>
              <dt className="text-[var(--muted-soft)] uppercase tracking-wider text-[10px] pt-0.5">
                {k.replace(/_/g, " ")}
              </dt>
              <dd className="text-[var(--fg-soft)] font-mono text-[11px] break-all">{v}</dd>
            </Fragment>
          ))}
        </dl>
      </details>
    </MagicCard>
  );
}

/* ─────────────────────────────  FilterBar  ────────────────────────────── */

function FilterBar({
  search,
  setSearch,
  typeFilter,
  setTypeFilter,
  total,
  unfilteredTotal,
}: {
  search: string;
  setSearch: (s: string) => void;
  typeFilter: TypeFilter;
  setTypeFilter: (t: TypeFilter) => void;
  total: number;
  unfilteredTotal: number;
}) {
  return (
    <div className="mb-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[260px]">
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-soft)]"
          >
            <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="m10 10 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter files by name or caption…"
            className="w-full rounded-md border border-[var(--border-strong)] bg-white pl-9 pr-3 py-2 text-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] transition"
          />
        </div>
        <FilterSelect
          value={typeFilter}
          onChange={(v) => setTypeFilter(v as TypeFilter)}
          options={[
            { v: "all", label: "Any type" },
            { v: "video", label: "Video" },
            { v: "audio", label: "Audio" },
            { v: "image", label: "Image" },
          ]}
        />
      </div>
      <div className="mt-2 text-[11px] text-[var(--muted-soft)] uppercase tracking-widest">
        {total === unfilteredTotal
          ? `Showing all ${total}`
          : `Showing ${total} of ${unfilteredTotal}`}
      </div>
    </div>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { v: string; label: string }[];
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-md border border-[var(--border-strong)] bg-white pl-3 pr-8 py-2 text-sm cursor-pointer outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)] transition"
      >
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.label}
          </option>
        ))}
      </select>
      <svg
        width="10"
        height="10"
        viewBox="0 0 10 10"
        fill="none"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
      >
        <path d="m2 4 3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/* ─────────────────────────────  CatalogCard  ────────────────────────────── */

function CatalogCard({ file, onOpen }: { file: CatalogFile; onOpen: () => void }) {
  const [copied, setCopied] = useState(false);

  const isImage = file.type === "image";
  const isVideo = file.type === "video";
  const isAudio = file.type === "audio";

  const collections: string[] = [];
  if (file.segment_count > 0 || file.frame_count > 0) collections.push("media-text");
  if (isImage || isVideo) collections.push("media-image");

  const tags: string[] = [];
  if (file.file_duration !== null) tags.push(fmtDurationShort(file.file_duration));
  if (file.segment_count > 0) tags.push(`${file.segment_count} transcripts`);
  if (file.frame_count > 0) tags.push(`${file.frame_count} ${isImage ? "caption" : "frames"}`);

  function copySlug(e: React.MouseEvent) {
    e.stopPropagation();
    navigator.clipboard.writeText(file.file_id).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  return (
    <MagicCard
      onClick={onOpen}
      className="rounded-xl border border-[var(--border)] bg-white shadow-sm hover:shadow-md hover:border-[var(--accent)] transition-all flex flex-col overflow-hidden cursor-pointer"
    >
      {/* === MEDIA PREVIEW — front and center === */}
      <MediaPreview file={file} />

      {/* Header: title + subtitle */}
      <div className="p-4 pb-2">
        <h4 className="font-semibold text-[15px] text-[var(--fg)] truncate" title={file.file_name}>
          {file.file_name}
        </h4>
        <p className="text-xs text-[var(--muted)] mt-0.5">
          <span className="capitalize">{file.type}</span>
          {file.file_duration !== null && (
            <>
              <span className="mx-1.5 text-[var(--muted-soft)]">·</span>
              <span>{fmtDurationShort(file.file_duration)}</span>
            </>
          )}
        </p>
      </div>

      <p className="px-4 text-[13px] text-[var(--fg-soft)] leading-relaxed line-clamp-3 min-h-[60px]">
        {file.preview || <span className="text-[var(--muted-soft)] italic">No description yet.</span>}
      </p>

      {tags.length > 0 && (
        <div className="px-4 mt-3 flex flex-wrap gap-1.5">
          {tags.map((t, i) => (
            <span
              key={t}
              className={`text-[11px] px-1.5 py-0.5 rounded border tabular-nums ${
                i === 0
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                  : "border-[var(--border)] bg-white text-[var(--muted)]"
              }`}
            >
              {t}
            </span>
          ))}
        </div>
      )}

      <div className="px-4 mt-3">
        <div className="text-[10px] uppercase tracking-widest text-[var(--muted-soft)] mb-1.5">
          Indexed in
        </div>
        <div className="flex flex-wrap gap-1.5">
          {collections.map((c) => (
            <span
              key={c}
              className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border border-[var(--border)] bg-white"
            >
              <CollectionDot name={c} />
              <code className="font-mono text-[10px] text-[var(--fg-soft)]">{c}</code>
            </span>
          ))}
        </div>
      </div>

      <div className="mt-auto px-4 py-2.5 border-t border-[var(--border)] flex items-center justify-between text-[11px]">
        <code className="font-mono text-[var(--muted-soft)] truncate" title={file.file_id}>
          {file.file_id.slice(0, 8)}…
        </code>
        <div className="flex items-center gap-1">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="px-2 py-1 rounded text-[var(--accent)] hover:bg-[var(--accent-soft)] transition font-medium"
          >
            Open
          </button>
          <button
            onClick={copySlug}
            className="px-2 py-1 rounded text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface)] transition font-medium"
          >
            {copied ? "Copied" : "Copy id"}
          </button>
        </div>
      </div>
    </MagicCard>
  );
}

/* ─────────────────────────  MediaPreview (upfront)  ───────────────────── */

function MediaPreview({ file }: { file: CatalogFile }) {
  const isImage = file.type === "image";
  const isVideo = file.type === "video";
  const isAudio = file.type === "audio";

  // Image — show the image itself
  if (isImage) {
    return (
      <div className="aspect-video w-full bg-[var(--surface)] overflow-hidden relative">
        <img
          src={file.file_url}
          alt={file.file_name}
          className="w-full h-full object-cover transition-transform group-hover:scale-[1.02]"
        />
        <TypeBadge label="image" />
      </div>
    );
  }

  // Video — poster frame + play overlay
  if (isVideo) {
    return (
      <div className="aspect-video w-full bg-black overflow-hidden relative">
        {file.thumb_url ? (
          <img src={file.thumb_url} alt="" className="w-full h-full object-cover opacity-95" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/40">
            <VideoIcon />
          </div>
        )}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="h-14 w-14 rounded-full bg-white/95 flex items-center justify-center shadow-lg backdrop-blur-sm">
            <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
              <path
                d="M7 5.5v11l9-5.5-9-5.5z"
                fill="var(--accent)"
                stroke="var(--accent)"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
        <TypeBadge label="video" />
        {file.file_duration !== null && (
          <span className="absolute bottom-2 right-2 text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-black/70 text-white font-medium">
            {fmtTime(file.file_duration)}
          </span>
        )}
      </div>
    );
  }

  // Audio — waveform-style bars + play overlay
  if (isAudio) {
    return (
      <div className="aspect-video w-full bg-gradient-to-br from-purple-50 to-pink-50 overflow-hidden relative flex items-center justify-center">
        <WaveformDecoration />
        <div className="relative h-14 w-14 rounded-full bg-white flex items-center justify-center shadow-lg">
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
            <path
              d="M7 5.5v11l9-5.5-9-5.5z"
              fill="var(--accent)"
              stroke="var(--accent)"
              strokeWidth="1"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <TypeBadge label="audio" />
        {file.file_duration !== null && (
          <span className="absolute bottom-2 right-2 text-[10px] tabular-nums px-1.5 py-0.5 rounded bg-white/80 text-purple-700 font-medium">
            {fmtTime(file.file_duration)}
          </span>
        )}
      </div>
    );
  }

  return null;
}

function TypeBadge({ label }: { label: string }) {
  return (
    <span className="absolute top-2 left-2 text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-black/60 text-white font-medium">
      {label}
    </span>
  );
}

function WaveformDecoration() {
  // Decorative SVG bars in the background of the audio preview
  const bars = Array.from({ length: 32 }, (_, i) => {
    const h = 12 + Math.abs(Math.sin(i * 0.7) * 28) + (i % 3) * 4;
    return { x: i * 8 + 4, h };
  });
  return (
    <svg
      className="absolute inset-0 w-full h-full opacity-40"
      viewBox="0 0 260 120"
      preserveAspectRatio="none"
    >
      {bars.map((b, i) => (
        <rect
          key={i}
          x={b.x}
          y={(120 - b.h) / 2}
          width="3"
          height={b.h}
          rx="1.5"
          fill="rgb(168 85 247)"
        />
      ))}
    </svg>
  );
}

function CollectionDot({ name }: { name: string }) {
  const color = name === "media-text" ? "bg-[var(--accent)]" : "bg-[var(--fg-soft)]";
  return <span className={`h-1.5 w-1.5 rounded-full ${color}`} />;
}

function VideoIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
      <rect x="6" y="12" width="28" height="24" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M34 18l8-4v20l-8-4" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
