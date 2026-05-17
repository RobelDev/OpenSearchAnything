"""Llama-3.2-3B answer synthesis via Ollama.

Given a question + top-K transcript segments, return the single best verbatim
(or near-verbatim) quote with a pointer back to its segment index.

Hard 4s timeout. On any failure (Ollama unreachable, timeout, bad JSON),
caller falls back to the top transcript segment.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from typing import Any

import httpx

from app.config import OLLAMA_MODEL_PRIMARY, OLLAMA_TIMEOUT_SECONDS

logger = logging.getLogger(__name__)

OLLAMA_URL = "http://localhost:11434/api/generate"
OLLAMA_KEEP_ALIVE = "30m"  # keep model loaded across requests

PROMPT_TEMPLATE = """You are a quote extractor for a media search tool. Below are short transcript segments retrieved for the user's question. Return the single most relevant verbatim quote (or a minimally-edited version that stays faithful to the source) that directly answers the question.

Respond with strict JSON only, no preamble:
  {{"quote": "<the quote>", "segment_index": <integer 0-based index>}}

Question: {query}

Segments:
{segments_block}
"""


@dataclass
class SynthesisResult:
    quote: str
    segment_index: int
    synthesized: bool  # False = fallback (top-segment verbatim, no LLM)


def _format_segments(segments: list[dict[str, Any]]) -> str:
    lines = []
    for i, s in enumerate(segments):
        lines.append(f"[{i}] {s.get('text', '')}")
    return "\n".join(lines)


def prewarm() -> bool:
    """Send a tiny generation call to load the model into Ollama RAM.

    Called from FastAPI lifespan startup. Returns True on success.
    First call to this on a cold Ollama takes ~15-20s; subsequent calls
    are instant because keep_alive holds the model in memory.
    """
    try:
        resp = httpx.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL_PRIMARY,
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
        logger.warning("prewarm failed: %s", e)
        return False


def synthesize(query: str, segments: list[dict[str, Any]]) -> SynthesisResult:
    """segments: list of dicts with at least a 'text' field, in score order."""
    if not segments:
        return SynthesisResult(quote="", segment_index=-1, synthesized=False)

    fallback_quote = segments[0].get("text", "")

    try:
        prompt = PROMPT_TEMPLATE.format(query=query, segments_block=_format_segments(segments[:3]))
        payload = {
            "model": OLLAMA_MODEL_PRIMARY,
            "prompt": prompt,
            "format": "json",
            "stream": False,
            "keep_alive": OLLAMA_KEEP_ALIVE,
            "options": {
                "num_predict": 80,
                "temperature": 0.1,
            },
        }
        resp = httpx.post(OLLAMA_URL, json=payload, timeout=OLLAMA_TIMEOUT_SECONDS)
        resp.raise_for_status()
        data = resp.json()
        raw = data.get("response", "").strip()
        parsed = json.loads(raw)
        quote = str(parsed.get("quote", "")).strip()
        idx = int(parsed.get("segment_index", 0))
        if not quote:
            raise ValueError("empty quote from model")
        if idx < 0 or idx >= len(segments):
            idx = 0
        return SynthesisResult(quote=quote, segment_index=idx, synthesized=True)
    except (httpx.HTTPError, httpx.TimeoutException, json.JSONDecodeError, ValueError, KeyError) as e:
        logger.warning("answer synthesis fallback: %s", e)
        return SynthesisResult(quote=fallback_quote, segment_index=0, synthesized=False)
