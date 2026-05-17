"""GET /api/catalog — every indexed file grouped by file_id, plus index stats.

Branded under the "opensearchAnything index" surface so the UI can show the user
*what* backs the search (Qdrant collections, embedding models, captioner, ASR).
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.config import (
    CLIP_MODEL,
    IMAGE_COLLECTION,
    IMAGE_VECTOR_DIM,
    OLLAMA_MODEL_PRIMARY,
    OLLAMA_VISION_MODEL,
    TEXT_COLLECTION,
    TEXT_EMBED_MODEL,
    TEXT_VECTOR_DIM,
    WHISPER_MODEL,
)
from app.services import qdrant_service

router = APIRouter()


class CatalogFile(BaseModel):
    file_id: str
    file_name: str
    file_url: str
    file_duration: float | None
    type: str
    segment_count: int
    frame_count: int
    thumb_url: str | None
    preview: str  # short description or first transcript snippet


class IndexStats(BaseModel):
    name: str
    description: str
    collections: list[dict[str, Any]]
    stack: dict[str, str]
    totals: dict[str, int]


class CatalogResponse(BaseModel):
    index: IndexStats
    files: list[CatalogFile]
    total: int
    offset: int
    limit: int


def _thumb_for_payload(payload: dict[str, Any]) -> str | None:
    type_ = payload.get("type")
    source = payload.get("source", "transcript")
    file_id = payload.get("file_id")
    if file_id is None:
        return None
    if source == "transcript" and type_ == "video":
        seg_id = payload.get("segment_id")
        return f"/uploads/{file_id}/seg-{seg_id}.jpg" if seg_id is not None else None
    if source == "visual":
        if type_ == "image":
            return payload.get("file_url")
        if type_ == "video":
            frame_id = payload.get("frame_id")
            return f"/uploads/{file_id}/frame-{frame_id}.jpg" if frame_id is not None else None
    return None


def _scroll_all(client, collection: str) -> list:
    """Pull every point in a collection. Fine for hackathon-scale corpora."""
    out = []
    offset = None
    while True:
        result, next_offset = client.scroll(
            collection_name=collection,
            limit=256,
            offset=offset,
            with_payload=True,
            with_vectors=False,
        )
        out.extend(result)
        if next_offset is None:
            break
        offset = next_offset
    return out


@router.get("/api/catalog", response_model=CatalogResponse)
def catalog(offset: int = Query(0, ge=0), limit: int = Query(12, ge=1, le=500)) -> CatalogResponse:
    client = qdrant_service.get_client()
    text_points = _scroll_all(client, TEXT_COLLECTION)
    image_points = _scroll_all(client, IMAGE_COLLECTION)

    files: dict[str, dict[str, Any]] = {}

    # Pass 1: walk media-text. This gives us captions and transcript segments.
    for pt in text_points:
        pl = pt.payload
        fid = pl.get("file_id")
        if not fid:
            continue
        if fid not in files:
            files[fid] = {
                "file_id": fid,
                "file_name": pl.get("file_name", ""),
                "file_url": pl.get("file_url", ""),
                "file_duration": pl.get("file_duration"),
                "type": pl.get("type", ""),
                "segment_count": 0,
                "frame_count": 0,
                "thumb_url": None,
                "preview": "",
                "_transcript_text": "",
                "_visual_text": "",
            }
        rec = files[fid]
        src = pl.get("source", "transcript")
        if src == "transcript":
            rec["segment_count"] += 1
            if not rec["_transcript_text"]:
                rec["_transcript_text"] = pl.get("text", "")
        else:
            rec["frame_count"] += 1
            if not rec["_visual_text"]:
                rec["_visual_text"] = pl.get("text", "")
        if rec["thumb_url"] is None:
            rec["thumb_url"] = _thumb_for_payload(pl)
        if rec["file_duration"] is None:
            rec["file_duration"] = pl.get("file_duration")

    # Pass 2: walk media-image for any file that's image-only (no caption).
    for pt in image_points:
        pl = pt.payload
        fid = pl.get("file_id")
        if not fid:
            continue
        if fid not in files:
            files[fid] = {
                "file_id": fid,
                "file_name": pl.get("file_name", ""),
                "file_url": pl.get("file_url", ""),
                "file_duration": None,
                "type": pl.get("type", ""),
                "segment_count": 0,
                "frame_count": 0,
                "thumb_url": pl.get("file_url"),
                "preview": "",
                "_transcript_text": "",
                "_visual_text": "",
            }
        files[fid]["frame_count"] += 1

    # Build preview: prefer a visual caption (richer) over transcript first line.
    file_list = []
    for rec in files.values():
        preview = rec["_visual_text"] or rec["_transcript_text"] or ""
        file_list.append(
            CatalogFile(
                file_id=rec["file_id"],
                file_name=rec["file_name"],
                file_url=rec["file_url"],
                file_duration=rec["file_duration"],
                type=rec["type"],
                segment_count=rec["segment_count"],
                frame_count=rec["frame_count"],
                thumb_url=rec["thumb_url"],
                preview=preview[:240],
            )
        )

    # Sort by type (video > audio > image) then name — stable, presentable order.
    type_order = {"video": 0, "audio": 1, "image": 2}
    file_list.sort(key=lambda f: (type_order.get(f.type, 99), f.file_name.lower()))

    total = len(file_list)
    page = file_list[offset : offset + limit]

    index = IndexStats(
        name="opensearchAnything index",
        description="All-local multi-modal search. Nothing leaves your machine.",
        collections=[
            {
                "name": TEXT_COLLECTION,
                "dim": TEXT_VECTOR_DIM,
                "points": len(text_points),
                "purpose": "transcripts + image captions",
            },
            {
                "name": IMAGE_COLLECTION,
                "dim": IMAGE_VECTOR_DIM,
                "points": len(image_points),
                "purpose": "raw image embeddings (image-to-image)",
            },
        ],
        stack={
            "vector_db": "Qdrant",
            "text_embeddings": TEXT_EMBED_MODEL,
            "image_embeddings": CLIP_MODEL,
            "transcription": f"faster-whisper · {WHISPER_MODEL} (int8 CPU)",
            "image_captioning": f"ollama · {OLLAMA_VISION_MODEL}",
            "answer_synthesis": f"ollama · {OLLAMA_MODEL_PRIMARY}",
        },
        totals={
            "files": total,
            "text_points": len(text_points),
            "image_points": len(image_points),
        },
    )

    return CatalogResponse(
        index=index,
        files=page,
        total=total,
        offset=offset,
        limit=limit,
    )
