"""CLIP image embeddings (ViT-B/32 → 512-d, L2-normalized).

Lazy singleton. Same model is used for both indexing video frames /
standalone images and for embedding query images at search time.
"""

from __future__ import annotations

from threading import Lock
from typing import Iterable

import torch
from PIL import Image
from transformers import CLIPModel, CLIPProcessor

from app.config import CLIP_MODEL

_model: CLIPModel | None = None
_processor: CLIPProcessor | None = None
_lock = Lock()


def _load() -> tuple[CLIPModel, CLIPProcessor]:
    global _model, _processor
    with _lock:
        if _model is None or _processor is None:
            _model = CLIPModel.from_pretrained(CLIP_MODEL).eval()
            _processor = CLIPProcessor.from_pretrained(CLIP_MODEL)
    return _model, _processor  # type: ignore[return-value]


def embed_images(images: Iterable[Image.Image]) -> list[list[float]]:
    """Return 512-d L2-normalized vectors for a batch of PIL images."""
    images = list(images)
    if not images:
        return []
    model, processor = _load()
    inputs = processor(images=images, return_tensors="pt")
    with torch.no_grad():
        feats = model.get_image_features(**inputs)
    feats = feats / feats.norm(dim=-1, keepdim=True).clamp(min=1e-12)
    return feats.cpu().tolist()


def embed_image_path(path: str) -> list[float]:
    with Image.open(path) as im:
        im = im.convert("RGB")
        return embed_images([im])[0]
