"""Pre-download / cache every model weight the demo needs.

Run once before the demo so first-request latency doesn't include any download.

Usage:
    cd backend && python -m scripts.warm_models
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import (
    CLIP_MODEL,
    OLLAMA_MODEL_FALLBACK,
    OLLAMA_MODEL_PRIMARY,
    TEXT_EMBED_MODEL,
    WHISPER_MODEL,
)


def warm_whisper() -> None:
    print(f"[whisper] loading {WHISPER_MODEL} (int8, cpu)...")
    t0 = time.time()
    from faster_whisper import WhisperModel

    WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")
    print(f"[whisper] cached in {time.time() - t0:.1f}s")


def warm_text_embedder() -> None:
    print(f"[text-embed] loading {TEXT_EMBED_MODEL}...")
    t0 = time.time()
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(TEXT_EMBED_MODEL)
    _ = model.encode(["warm-up sentence"])
    print(f"[text-embed] cached in {time.time() - t0:.1f}s")


def warm_clip() -> None:
    print(f"[clip] loading {CLIP_MODEL}...")
    t0 = time.time()
    from transformers import CLIPModel, CLIPProcessor

    CLIPModel.from_pretrained(CLIP_MODEL)
    CLIPProcessor.from_pretrained(CLIP_MODEL)
    print(f"[clip] cached in {time.time() - t0:.1f}s")


def warm_ollama() -> None:
    import ollama

    for model in (OLLAMA_MODEL_PRIMARY, OLLAMA_MODEL_FALLBACK):
        print(f"[ollama] pulling {model} (no-op if already present)...")
        t0 = time.time()
        try:
            ollama.pull(model)
            print(f"[ollama] {model} ready in {time.time() - t0:.1f}s")
        except Exception as e:
            print(f"[ollama] WARN: pull failed for {model}: {e}")
            print(f"[ollama] make sure `ollama serve` is running, then re-run.")


def main() -> None:
    print("Warming model cache. This takes 30-180s on first run.\n")
    warm_text_embedder()
    warm_clip()
    warm_whisper()
    warm_ollama()
    print("\nAll models warmed.")


if __name__ == "__main__":
    main()
