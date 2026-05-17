const BASE = "";

export type SourceKind = "transcript" | "visual";

export type Answer = {
  text: string;
  synthesized: boolean;
  source_file_id: string;
  source_file_name: string;
  source_file_url: string;
  source_segment_id: number;
  source_start: number | null;
  source_end: number | null;
  thumb_url: string | null;
  source_type: "video" | "audio" | "image" | string;
  source_kind: SourceKind;
};

export type SupportingClip = {
  file_id: string;
  file_name: string;
  file_url: string;
  segment_id: number;
  text: string;
  start: number | null;
  end: number | null;
  score: number;
  type: "video" | "audio" | "image" | string;
  source: SourceKind;
  thumb_url: string | null;
};

export type SearchResult = {
  query: string;
  answer: Answer | null;
  supporting_clips: SupportingClip[];
};

export async function search(query: string): Promise<SearchResult> {
  const res = await fetch(`${BASE}/api/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error(`search failed: ${res.status}`);
  return res.json();
}

export type ImageHit = {
  file_id: string;
  file_name: string;
  file_url: string;
  frame_url: string;
  frame_id: number;
  start: number | null;
  score: number;
  type: "video" | "audio" | "image" | string;
};

export type ImageSearchResult = { results: ImageHit[] };

export async function searchByImage(file: File): Promise<ImageSearchResult> {
  const form = new FormData();
  form.append("image", file);
  const res = await fetch(`${BASE}/api/search-by-image`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`image search failed: ${res.status}`);
  return res.json();
}

export type TimelineHit = {
  segment_id: number;
  frame_id: number | null;
  text: string;
  start: number | null;
  end: number | null;
  score: number;
  source: SourceKind;
  thumb_url: string | null;
};

export type TimelineFile = {
  file_id: string;
  file_name: string;
  file_url: string;
  file_duration: number | null;
  type: "video" | "audio" | "image" | string;
  hits: TimelineHit[];
};

export type TimelineResult = { query: string; files: TimelineFile[] };

export async function timeline(query: string, scoreThreshold = 0.3): Promise<TimelineResult> {
  const res = await fetch(
    `${BASE}/api/timeline?q=${encodeURIComponent(query)}&score_threshold=${scoreThreshold}`
  );
  if (!res.ok) throw new Error(`timeline failed: ${res.status}`);
  return res.json();
}

export async function health(): Promise<{ status: string }> {
  const res = await fetch(`${BASE}/health`);
  return res.json();
}

// --- Uploads ---

export type UploadResponse = {
  file_id: string;
  file_name: string;
  status: "queued" | "processing" | "indexed" | "failed";
};

export type StatusResponse = {
  file_id: string;
  file_name: string;
  status: "queued" | "processing" | "indexed" | "failed";
  result: Record<string, unknown> | null;
  error: string | null;
};

export async function uploadFile(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}/api/upload`, { method: "POST", body: form });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`upload failed (${res.status}): ${body}`);
  }
  return res.json();
}

export async function getStatus(fileId: string): Promise<StatusResponse> {
  const res = await fetch(`${BASE}/api/status/${encodeURIComponent(fileId)}`);
  if (!res.ok) throw new Error(`status failed: ${res.status}`);
  return res.json();
}

export type FileSummary = { file_id: string; file_name: string; status: string };
export async function listFiles(): Promise<{ files: FileSummary[] }> {
  const res = await fetch(`${BASE}/api/files`);
  if (!res.ok) throw new Error(`list failed: ${res.status}`);
  return res.json();
}

export async function wipeArchive(): Promise<void> {
  const res = await fetch(`${BASE}/api/wipe`, { method: "POST" });
  if (!res.ok) throw new Error(`wipe failed: ${res.status}`);
}

// --- Catalog ---

export type CatalogFile = {
  file_id: string;
  file_name: string;
  file_url: string;
  file_duration: number | null;
  type: "video" | "audio" | "image" | string;
  segment_count: number;
  frame_count: number;
  thumb_url: string | null;
  preview: string;
};

export type IndexStats = {
  name: string;
  description: string;
  collections: Array<{ name: string; dim: number; points: number; purpose: string }>;
  stack: Record<string, string>;
  totals: Record<string, number>;
};

export type CatalogResponse = {
  index: IndexStats;
  files: CatalogFile[];
  total: number;
  offset: number;
  limit: number;
};

export async function catalog(offset = 0, limit = 12): Promise<CatalogResponse> {
  const res = await fetch(`${BASE}/api/catalog?offset=${offset}&limit=${limit}`);
  if (!res.ok) throw new Error(`catalog failed: ${res.status}`);
  return res.json();
}
