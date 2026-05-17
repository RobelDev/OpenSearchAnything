"""sentence-transformers embedding wrapper.

all-MiniLM-L6-v2 → 384-dim cosine. Lazy-loaded singleton.
"""

from threading import Lock

from sentence_transformers import SentenceTransformer

from app.config import TEXT_EMBED_MODEL

_model: SentenceTransformer | None = None
_lock = Lock()


def get_model() -> SentenceTransformer:
    global _model
    with _lock:
        if _model is None:
            _model = SentenceTransformer(TEXT_EMBED_MODEL)
    return _model


def embed(texts: list[str]) -> list[list[float]]:
    """Embed a batch of strings. Returns list of 384-dim float vectors."""
    if not texts:
        return []
    model = get_model()
    vecs = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
    return vecs.tolist()


def embed_one(text: str) -> list[float]:
    return embed([text])[0]
