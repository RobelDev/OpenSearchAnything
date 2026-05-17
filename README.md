# OpenSearchAnything

**Ask any video, audio, or image you own — in plain English. Jump to the exact moment.**

A self-hosted, all-local semantic search engine for personal media archives. Drop in a podcast, a meeting recording, a sketch, a screenshot — and search across all of them with a single text query. Every piece runs on your machine: nothing leaves it.

> *"What did the CEO say about pricing?"* → quote rendered in big type, audio auto-plays from the matched second.
>
> *"Show me every mention of revenue across the archive"* → a timeline view with dots scattered across every file at every hit.

---

## Why this exists

You have meeting recordings, podcasts, slide decks, screenshots, and you can't find anything inside them without scrubbing. Filename search doesn't work. Memory doesn't scale. Every existing tool either ships your content to a cloud or only handles one media type.

OpenSearchAnything is one search bar for all of it, running entirely locally on Apple Silicon (or any reasonable CPU). The same query reaches into transcripts, image captions, and video frames simultaneously.

---

## Features

- **One search across video + audio + image.** A query like *"pizza"* surfaces a podcast that mentions pizza, a photo of a pizza, and a cooking video showing a pizza — ranked side by side.
- **Answer cards, not result lists.** A small local LLM extracts the actual quote that answers your question and renders it as a tweetable card with the clip auto-playing from the right second.
- **Honest about confidence.** When the top match is below 0.35 cosine, the UI says *"no strong match"* and shows possibly-related items rather than confidently surfacing junk.
- **Timeline view.** See every mention of a topic across every file at once, with clickable dots positioned at each match's timestamp.
- **Archive catalog.** Paginated grid of every indexed file with thumbnails, captions, and direct playback.
- **All-local, all open weights.** Faster-whisper for transcription, sentence-transformers for text embeddings, CLIP for image embeddings, Moondream for visual captions, Llama 3.2 for answer synthesis. Nothing calls a hosted API.
- **Live upload + background indexing.** Drop a file in the browser, watch the row go queued → processing → indexed in real time.

---

## Tech stack

| Layer | Tech | Why |
|---|---|---|
| Backend | **FastAPI** (Python 3.12) | Async, typed, low overhead |
| Vector DB | **Qdrant** (Docker) | Two collections: `media-text` (384-d), `media-image` (512-d) |
| Transcription | **faster-whisper** `tiny.en` (int8, CPU) | English audio → timestamped segments |
| Text embeddings | **sentence-transformers** `all-MiniLM-L6-v2` | 384-d cosine, fast, decent quality |
| Image embeddings | **CLIP ViT-B/32** (via `transformers`) | 512-d, used for visual frame indexing |
| Visual captioning | **Moondream** via Ollama (~1.7GB) | Generates natural-language descriptions of images and video frames |
| Answer synthesis | **Llama 3.2 3B Q4** via Ollama (~2.5GB) | Extracts the verbatim quote that answers a question |
| Scene detection | **OpenCV** histogram correlation | Picks key frames where the visual changes |
| Frame extraction | **ffmpeg** subprocess | Audio + frame jpegs |
| Frontend | **Next.js 14** (App Router, TypeScript, Tailwind) | |
| Media player | **react-player** | Universal video/audio with seek-to-timestamp |
| Pagination | **react-paginate** | |

---

## Architecture

```
                ┌──────────────┐
   Upload file →│  POST /api/  │
                │   upload     │
                └──────┬───────┘
                       │  BackgroundTasks
                       ▼
        ┌─────────────────────────────────┐
        │      Indexing pipeline          │
        │                                  │
        │  AUDIO:                          │
        │    faster-whisper → segments    │
        │    → MiniLM embed → media-text  │
        │                                  │
        │  VIDEO:                          │
        │    ffmpeg → audio track          │
        │    faster-whisper → segments    │
        │    OpenCV → scene-change frames │
        │    CLIP embed each frame →      │
        │       media-image                │
        │    Moondream caption each frame │
        │    → MiniLM embed → media-text  │
        │                                  │
        │  IMAGE:                          │
        │    CLIP embed → media-image     │
        │    Moondream caption → MiniLM   │
        │       embed → media-text         │
        └─────────────────────────────────┘

   Text query
        │
        ▼
  ┌────────────────────────────────────────┐
  │  GET /api/search?q=...                 │
  │    1. MiniLM-embed query (384-d)       │
  │    2. Qdrant ANN search on media-text  │
  │    3. If top hit is a transcript:      │
  │         Llama 3.2 synthesizes the      │
  │         verbatim quote answer          │
  │    4. Return answer card + clips       │
  └────────────────────────────────────────┘

  GET /api/timeline?q=...
    Same embedding, returns ALL hits above
    score_threshold grouped by file_id for
    the timeline-strip visualization.
```

**Two Qdrant collections** because text and image embeddings have different dimensions:

| Collection | Dim | What's in it | Used by |
|---|---|---|---|
| `media-text` | 384 | Whisper transcripts + Moondream captions | `/api/search`, `/api/timeline` |
| `media-image` | 512 | CLIP embeddings of video frames + standalone images | `/api/search-by-image` (currently hidden from UI) |

---

## Quick start

### Prerequisites

- macOS or Linux (Apple Silicon recommended — Llama 3.2 3B answer synthesis runs ~3× faster with Metal)
- **Docker** (for Qdrant)
- **Python 3.12** (3.14 lacks ML wheels for torch / ctranslate2)
- **Node 20+** and **pnpm**
- **ffmpeg** + **ffprobe**
- **Ollama** ([install](https://ollama.com/download))

### Install

```bash
# 1. Clone
git clone https://github.com/RobelDev/OpenSearchAnything.git
cd OpenSearchAnything

# 2. Start Qdrant
docker compose up -d qdrant

# 3. Backend
cd backend
uv venv --python 3.12 .venv          # or: python3.12 -m venv .venv
source .venv/bin/activate
uv pip install -r requirements.txt   # or: pip install -r requirements.txt

# 4. Pull Ollama models (one-time, ~3GB total)
ollama pull llama3.2:3b-instruct-q4_K_M
ollama pull moondream

# 5. Warm model caches so first request is fast
python -m scripts.warm_models

# 6. Frontend deps
cd ../frontend
pnpm install
```

### Run

```bash
# Terminal A — backend (FastAPI)
cd backend && source .venv/bin/activate
TOKENIZERS_PARALLELISM=false uvicorn app.main:app --port 8000 --reload

# Terminal B — frontend (Next.js)
cd frontend && pnpm dev
```

Open **http://localhost:3000** (or whichever port Next picks). Drop a file in the upload zone, watch it index, then ask anything.

### Try it without your own files

The repo ships with three tiny test images and a synthetic test audio in `backend/test_data/`. From the backend dir:

```bash
python -m scripts.process_file test_data/sample.mp3
python -m scripts.process_file test_data/sample_video.mp4
```

Then in the browser, search *"pricing,"* *"revenue,"* *"engineering team."*

---

## How it works

### Indexing

When a file lands in `/uploads/{file_id}.{ext}`, a FastAPI `BackgroundTask` dispatches to the right pipeline:

- **Audio** → `faster-whisper` produces timestamped segments → MiniLM embeds each segment text → Qdrant upserts into `media-text`.
- **Video** → ffmpeg extracts the audio track (same audio pipeline as above), then OpenCV samples frames at 1 fps and marks scene-change boundaries via HSV histogram correlation (threshold 0.6, with a uniform-sample fallback for video without much visual change). For each scene-change frame: CLIP-embed and store in `media-image`; Moondream caption and store in `media-text` (so visual content becomes searchable by natural-language text). One face-freeze JPEG per transcript segment is also extracted for the answer card.
- **Image** → CLIP-embed into `media-image`, Moondream-caption → MiniLM-embed → `media-text`.

### Searching

`GET /api/search?q=...`:

1. Embed query with sentence-transformers (384-d).
2. Qdrant ANN search on `media-text`, top-5.
3. If the top hit's cosine < **0.35**, return `answer: null` + the clips list (the UI renders a "no strong match" message).
4. If the top hit is a transcript, hand the top-3 transcript hits to **Llama 3.2 3B** via Ollama with a strict JSON prompt — it returns `{"quote": "<text>", "segment_index": N}`. Hard 4-second timeout; on any failure the system falls back to the verbatim top transcript.
5. If the top hit is a visual caption, present the caption verbatim (no LLM call — captions are descriptions, not quotes to extract).

`GET /api/timeline?q=...&score_threshold=0.3`:

Same query embedding, but returns up to 100 hits grouped by `file_id`, each with timestamps. The frontend renders one horizontal bar per file with clickable dots at each hit's `start` second.

### Why this beats single-modality search

The same text query reaches transcripts AND visual captions. *"Dog"* surfaces a podcast that says "dog" AND a dog photo (because Moondream wrote *"a brown and white dog with a black collar"* into the index). *"Pizza"* hits a recipe podcast (audio) and a pizza photo (image caption) and a cooking video (both narration and visual caption).

---

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/upload` | Upload a file (multipart), returns `file_id`, indexes in background |
| GET | `/api/status/{file_id}` | Poll job status: queued / processing / indexed / failed |
| GET | `/api/files` | List in-memory job records |
| GET | `/api/catalog?offset=&limit=` | Paginated catalog of every indexed file + index stats |
| GET | `/api/search?q=&top_k=5` | Answer card + supporting clips |
| GET | `/api/timeline?q=&score_threshold=0.3&limit=100` | All hits grouped by file with timestamps |
| POST | `/api/search-by-image` | Upload an image, get visually similar frames (CLIP cosine). Hidden from UI by default — visual matching is confusing without context. |
| POST | `/api/wipe` | Drop both Qdrant collections + delete `/uploads/`. Demo prep helper. |
| GET | `/health` | Liveness probe |

OpenAPI docs at `http://localhost:8000/docs` once the backend is running.

---

## Project structure

```
backend/
  app/
    main.py                    FastAPI app + lifespan (ensure_collections + Ollama prewarm)
    config.py                  All tunables: model names, thresholds, paths
    state.py                   In-memory job tracker (hackathon-grade)
    api/
      catalog.py               GET /api/catalog
      search.py                GET /api/search (text + LLM synthesis)
      search_by_image.py       POST /api/search-by-image (CLIP image→image)
      timeline.py              GET /api/timeline (grouped by file)
      upload.py                POST /api/upload + status polling
    services/
      processor.py             End-to-end indexing pipelines (audio/video/image)
      transcriber.py           faster-whisper wrapper
      text_embedder.py         sentence-transformers wrapper
      clip_service.py          CLIP ViT-B/32 wrapper
      image_captioner.py       Moondream via Ollama
      answer_synthesizer.py    Llama 3.2 via Ollama with JSON-format prompt
      scene_detector.py        OpenCV histogram-based scene-change detection
      frame_extractor.py       ffmpeg subprocess for audio + frame JPEGs
      qdrant_service.py        Both collections + upsert/search helpers
  scripts/
    warm_models.py             One-time model cache warmer
    process_file.py            CLI: process a file end-to-end
    search_demo.py             CLI: run a search query
    wipe.py                    CLI: drop collections + uploads
  requirements.txt
  test_data/                   Tiny sample files for smoke-testing
docker-compose.yml             Qdrant
frontend/
  app/
    page.tsx                   Top bar + upload strip + tab routing
    layout.tsx
    globals.css                Design tokens + magic-card / shimmer CSS
    components/
      ask-tab.tsx              Hero search + answer card + supporting clips
      timeline-tab.tsx         Per-file timeline bars
      image-tab.tsx            Hidden by default; CLIP image→image
      catalog-view.tsx         Paginated grid + filter toolbar + index badge
      answer-card.tsx          Big-type quote + react-player auto-seek
      file-player-modal.tsx    Centered lightbox for catalog items
      upload-zone.tsx          Drag-drop + status-polling rows
      supporting-clips.tsx     "Also relevant" list
      ui/                      Re-usable MagicCard / ShimmerButton / ShinyText
  lib/api.ts                   Typed fetch wrappers for every endpoint
```

---

## Limitations

- **Apple Silicon recommended.** Llama 3.2 3B answer synthesis runs ~2.5s warm on M-series, ~5–10s on Intel x86 CPU. Sub-3s is achievable only with Metal.
- **Whisper is `tiny.en` (English only).** Bumping to `small` or `medium` improves accuracy at the cost of indexing time.
- **Moondream hedges on identity.** It will say "a man with curly hair" but not "a Black man" or "Apple Park" — vision-language models are conservative about identity / location descriptors. For richer captions, swap `OLLAMA_VISION_MODEL` to `llama3.2-vision:11b` in `backend/app/config.py` (7.9GB, much slower per-image indexing).
- **No auth.** Single-user local app. Wide open by design.
- **In-memory job tracker.** Upload jobs are lost on backend restart (indexed data persists in Qdrant). Trivially upgradeable to Redis if needed.
- **Max 10-min file** and ~500MB video / ~50MB audio / ~20MB image per file (tunable in `backend/app/config.py`).

---

## Roadmap

- Speaker diarization via `pyannote.audio` so the answer card can name the speaker.
- Pre-computed answer cards for known demo queries (no LLM latency on stage).
- Manual tagging on upload (for things VLMs miss, like specific place names).
- Hybrid retrieval (BM25 + vector) for better keyword recall.
- Highlight-reel generator: type a topic, get a 30-second auto-edited montage.

---

## License

MIT.

---

## Credits

Built in 24 hours using [gstack](https://github.com/garryslist/gstack)'s `/office-hours` and `/ship` skills. Inspiration from Perplexity for the answer-card pattern and from the open-source Whisper / CLIP / Moondream / Llama ecosystem for making all-local multi-modal search a thing one person can build on a laptop.
