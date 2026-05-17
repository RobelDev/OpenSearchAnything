"""Vision-language model caption generation via Ollama.

Given an image, returns a single natural-language description that can be
embedded into the text-search index. Used at INDEX time only; queries
never touch the VLM.

The caption is optimized for retrieval: it describes who/what is visible,
the setting, and any visible text. It does NOT speculate about identity,
emotion, or context the model cannot verify.
"""

from __future__ import annotations

import base64
import logging
from pathlib import Path

import httpx

from app.config import OLLAMA_VISION_MODEL, OLLAMA_VISION_TIMEOUT_SECONDS

logger = logging.getLogger(__name__)

OLLAMA_URL = "http://localhost:11434/api/generate"
OLLAMA_KEEP_ALIVE = "30m"

CAPTION_PROMPT = (
    "Describe everything visible in this image in detail. Specifically describe: "
    "the subject (person, animal, object), their appearance (skin tone, hair, "
    "clothing, accessories, distinguishing features), the location and setting "
    "(indoor or outdoor, type of place, time of day), the background and "
    "surroundings, and any visible text or signage. Be thorough and specific."
)


def _read_b64(path: str) -> str:
    with open(path, "rb") as f:
        return base64.b64encode(f.read()).decode("ascii")


def caption_image_path(path: str) -> str:
    """Return a natural-language caption for the image at path.

    On any failure (Ollama down, timeout, empty response), returns an empty
    string. Callers should check and fall back appropriately (e.g., to filename).
    """
    if not Path(path).exists():
        return ""
    try:
        b64 = _read_b64(path)
        payload = {
            "model": OLLAMA_VISION_MODEL,
            "prompt": CAPTION_PROMPT,
            "images": [b64],
            "stream": False,
            "keep_alive": OLLAMA_KEEP_ALIVE,
            "options": {
                "num_predict": 200,
                "temperature": 0.2,
            },
        }
        resp = httpx.post(OLLAMA_URL, json=payload, timeout=OLLAMA_VISION_TIMEOUT_SECONDS)
        resp.raise_for_status()
        data = resp.json()
        text = str(data.get("response", "")).strip()
        return text
    except Exception as e:
        logger.warning("image caption failed for %s: %s", path, e)
        return ""


def prewarm() -> bool:
    """Load the vision model into Ollama RAM. Called from FastAPI startup."""
    try:
        # Send an empty generate with just the model name to load weights.
        resp = httpx.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_VISION_MODEL,
                "prompt": "ok",
                "stream": False,
                "keep_alive": OLLAMA_KEEP_ALIVE,
                "options": {"num_predict": 1},
            },
            timeout=60.0,
        )
        resp.raise_for_status()
        return True
    except Exception as e:
        logger.warning("vision prewarm failed: %s", e)
        return False
