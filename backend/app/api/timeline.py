"""GET /api/timeline?q=... → all matches above threshold, grouped by file.

Used by the Timeline tab to render one horizontal row per file with dots
positioned at each hit's timestamp. Lets users see "every mention of X
across my whole archive" at a glance.
"""

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.services import qdrant_service, text_embedder

router = APIRouter()


class TimelineHit(BaseModel):
    segment_id: int
    frame_id: int | None
    text: str
    start: float | None
    end: float | None
    score: float
    source: str  # "transcript" | "visual"
    thumb_url: str | None


class TimelineFile(BaseModel):
    file_id: str
    file_name: str
    file_url: str
    file_duration: float | None
    type: str
    hits: list[TimelineHit]


class TimelineResponse(BaseModel):
    query: str
    files: list[TimelineFile]


def _thumb_for_hit(payload: dict) -> str | None:
    """Mirror of search._build_thumb_url, scoped to the fields we use here."""
    type_ = payload.get("type")
    source = payload.get("source", "transcript")
    file_id = payload.get("file_id")
    if file_id is None:
        return None
    if source == "transcript":
        if type_ == "video":
            seg_id = payload.get("segment_id")
            if seg_id is None:
                return None
            return f"/uploads/{file_id}/seg-{seg_id}.jpg"
        return None
    # source == "visual"
    if type_ == "image":
        return payload.get("file_url")
    if type_ == "video":
        frame_id = payload.get("frame_id")
        if frame_id is None:
            return None
        return f"/uploads/{file_id}/frame-{frame_id}.jpg"
    return None


@router.get("/api/timeline", response_model=TimelineResponse)
def timeline(
    q: str = Query(..., min_length=1),
    score_threshold: float = Query(0.3, ge=0.0, le=1.0),
    limit: int = Query(100, ge=1, le=500),
) -> TimelineResponse:
    """Group all hits above score_threshold by file_id, preserving rank order."""
    vec = text_embedder.embed_one(q)
    hits = qdrant_service.search_text(vec, limit=limit, score_threshold=score_threshold)

    by_file: dict[str, dict] = {}
    for h in hits:
        fid = h.payload.get("file_id")
        if not fid:
            continue
        if fid not in by_file:
            by_file[fid] = {
                "file_id": fid,
                "file_name": h.payload.get("file_name", ""),
                "file_url": h.payload.get("file_url", ""),
                "file_duration": h.payload.get("file_duration"),
                "type": h.payload.get("type", ""),
                "hits": [],
            }
        by_file[fid]["hits"].append(
            TimelineHit(
                segment_id=int(h.payload.get("segment_id", 0)),
                frame_id=h.payload.get("frame_id"),
                text=h.payload.get("text", ""),
                start=h.payload.get("start"),
                end=h.payload.get("end"),
                score=h.score,
                source=h.payload.get("source", "transcript"),
                thumb_url=_thumb_for_hit(h.payload),
            )
        )

    # Sort files by best-hit score (descending) and hits within each file by start time.
    files = []
    for fid, rec in by_file.items():
        rec["hits"].sort(key=lambda x: (x.start if x.start is not None else 0.0))
        files.append(TimelineFile(**rec))
    files.sort(key=lambda f: max(h.score for h in f.hits), reverse=True)

    return TimelineResponse(query=q, files=files)
