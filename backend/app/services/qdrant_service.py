"""Qdrant client + collection setup + upsert/search helpers.

Two collections: media-text (384-d) for transcript segments,
media-image (512-d) for CLIP frame embeddings.
"""

import uuid
from dataclasses import dataclass
from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.http.models import Distance, PointStruct, VectorParams

from app.config import (
    IMAGE_COLLECTION,
    IMAGE_VECTOR_DIM,
    QDRANT_HOST,
    QDRANT_PORT,
    TEXT_COLLECTION,
    TEXT_VECTOR_DIM,
)

_client: QdrantClient | None = None


def get_client() -> QdrantClient:
    global _client
    if _client is None:
        _client = QdrantClient(host=QDRANT_HOST, port=QDRANT_PORT)
    return _client


def ensure_collections() -> None:
    client = get_client()
    existing = {c.name for c in client.get_collections().collections}

    if TEXT_COLLECTION not in existing:
        client.create_collection(
            collection_name=TEXT_COLLECTION,
            vectors_config=VectorParams(size=TEXT_VECTOR_DIM, distance=Distance.COSINE),
        )

    if IMAGE_COLLECTION not in existing:
        client.create_collection(
            collection_name=IMAGE_COLLECTION,
            vectors_config=VectorParams(size=IMAGE_VECTOR_DIM, distance=Distance.COSINE),
        )


@dataclass
class TextHit:
    score: float
    payload: dict[str, Any]


@dataclass
class ImageHit:
    score: float
    payload: dict[str, Any]


def upsert_text_segments(
    *,
    file_id: str,
    file_name: str,
    file_url: str,
    media_type: str,
    segments: list[dict[str, Any]],
    vectors: list[list[float]],
    file_duration: float | None = None,
) -> None:
    """Insert text segments into the media-text collection.

    Each segment dict supports:
      segment_id: int (required) — monotonic per file
      text: str (required)
      start: float | None — for video/audio transcript segments and video frame captions
      end:   float | None — for transcript segments
      source: "transcript" | "visual" (default: "transcript") — visual=VLM caption
      frame_id: int | None — only when source="visual" and media_type="video"
    """
    if not segments:
        return
    client = get_client()
    points = [
        PointStruct(
            id=str(uuid.uuid4()),
            vector=vec,
            payload={
                "type": media_type,
                "source": seg.get("source", "transcript"),
                "file_id": file_id,
                "file_name": file_name,
                "file_url": file_url,
                "file_duration": file_duration,
                "segment_id": int(seg["segment_id"]),
                "frame_id": int(seg["frame_id"]) if seg.get("frame_id") is not None else None,
                "text": seg["text"],
                "start": float(seg["start"]) if seg.get("start") is not None else None,
                "end": float(seg["end"]) if seg.get("end") is not None else None,
            },
        )
        for seg, vec in zip(segments, vectors)
    ]
    client.upsert(collection_name=TEXT_COLLECTION, points=points)


def upsert_image_frames(
    *,
    file_id: str,
    file_name: str,
    file_url: str,
    media_type: str,
    frames: list[dict[str, Any]],
    vectors: list[list[float]],
) -> None:
    """Each frame must contain frame_id and optionally start (seconds in video)."""
    if not frames:
        return
    client = get_client()
    points = [
        PointStruct(
            id=str(uuid.uuid4()),
            vector=vec,
            payload={
                "type": media_type,
                "file_id": file_id,
                "file_name": file_name,
                "file_url": file_url,
                "frame_id": int(frame["frame_id"]),
                "start": float(frame["start"]) if frame.get("start") is not None else None,
            },
        )
        for frame, vec in zip(frames, vectors)
    ]
    client.upsert(collection_name=IMAGE_COLLECTION, points=points)


def search_text(vector: list[float], limit: int = 5, score_threshold: float | None = None) -> list[TextHit]:
    client = get_client()
    res = client.search(
        collection_name=TEXT_COLLECTION,
        query_vector=vector,
        limit=limit,
        score_threshold=score_threshold,
        with_payload=True,
    )
    return [TextHit(score=float(p.score), payload=dict(p.payload or {})) for p in res]


def search_image(vector: list[float], limit: int = 5) -> list[ImageHit]:
    client = get_client()
    res = client.search(
        collection_name=IMAGE_COLLECTION,
        query_vector=vector,
        limit=limit,
        with_payload=True,
    )
    return [ImageHit(score=float(p.score), payload=dict(p.payload or {})) for p in res]


def delete_by_file_id(collection: str, file_id: str) -> None:
    """Idempotent: re-processing a file should not duplicate points."""
    from qdrant_client.http.models import FieldCondition, Filter, FilterSelector, MatchValue

    client = get_client()
    client.delete(
        collection_name=collection,
        points_selector=FilterSelector(
            filter=Filter(must=[FieldCondition(key="file_id", match=MatchValue(value=file_id))])
        ),
    )
