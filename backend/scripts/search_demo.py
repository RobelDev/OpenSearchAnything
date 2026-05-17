"""Quick sanity check: run text queries against the media-text collection.

Usage:
    python -m scripts.search_demo "what did the CEO say about pricing"
    python -m scripts.search_demo  (runs a built-in query suite)
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services import qdrant_service, text_embedder

DEFAULT_QUERIES = [
    "what did the CEO say about pricing",
    "quarterly revenue projections",
    "when is the engineering team shipping",
    "blockchain quantum AI",
]


def run(q: str) -> None:
    vec = text_embedder.embed_one(q)
    hits = qdrant_service.search_text(vec, limit=3)
    print(f"\n[query] {q!r}")
    if not hits:
        print("  (no hits)")
        return
    for h in hits:
        text = h.payload.get("text", "")
        start = h.payload.get("start")
        end = h.payload.get("end")
        ts = f" [{start:.1f}-{end:.1f}s]" if start is not None else ""
        print(f"  score={h.score:.3f}{ts} | {text}")


def main() -> None:
    queries = sys.argv[1:] or DEFAULT_QUERIES
    for q in queries:
        run(q)


if __name__ == "__main__":
    main()
