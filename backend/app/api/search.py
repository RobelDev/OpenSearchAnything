"""GET /api/search?q=... → answer card + supporting clips."""

from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.config import ANSWER_MIN_SCORE
from app.services import answer_synthesizer, qdrant_service, text_embedder

router = APIRouter()


class Answer(BaseModel):
    text: str
    synthesized: bool
    source_file_id: str
    source_file_name: str
    source_file_url: str
    source_segment_id: int
    source_start: float | None
    source_end: float | None
    thumb_url: str | None
    source_type: str
    source_kind: str  # "transcript" | "visual"


class SupportingClip(BaseModel):
    file_id: str
    file_name: str
    file_url: str
    segment_id: int
    text: str
    start: float | None
    end: float | None
    score: float
    type: str
    source: str  # "transcript" | "visual"
    thumb_url: str | None


class SearchResponse(BaseModel):
    query: str
    answer: Answer | None
    supporting_clips: list[SupportingClip]


def _build_thumb_url(payload: dict[str, Any]) -> str | None:
    """Return a thumbnail URL appropriate for this result.

    transcript on video → speaker-face freeze at the segment midpoint
    visual on video     → the scene-change frame
    visual on image     → the image file itself
    transcript on audio → None (no visual)
    """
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

    if source == "visual":
        if type_ == "image":
            return payload.get("file_url")
        if type_ == "video":
            frame_id = payload.get("frame_id")
            if frame_id is None:
                return None
            return f"/uploads/{file_id}/frame-{frame_id}.jpg"
    return None


@router.get("/api/search", response_model=SearchResponse)
def search(q: str = Query(..., min_length=1), top_k: int = Query(5, ge=1, le=20)) -> SearchResponse:
    vec = text_embedder.embed_one(q)
    hits = qdrant_service.search_text(vec, limit=top_k)

    if not hits:
        return SearchResponse(query=q, answer=None, supporting_clips=[])

    clips = [
        SupportingClip(
            file_id=h.payload.get("file_id", ""),
            file_name=h.payload.get("file_name", ""),
            file_url=h.payload.get("file_url", ""),
            segment_id=int(h.payload.get("segment_id", 0)),
            text=h.payload.get("text", ""),
            start=h.payload.get("start"),
            end=h.payload.get("end"),
            score=h.score,
            type=h.payload.get("type", ""),
            source=h.payload.get("source", "transcript"),
            thumb_url=_build_thumb_url(h.payload),
        )
        for h in hits
    ]

    # Top hit wins, regardless of source. Earlier code biased toward transcripts,
    # which made a transcript at 0.07 outrank a visual caption at 0.45.
    top_clip = clips[0]
    src_payload = hits[0].payload

    # Don't promote a low-confidence hit to the answer card — return clips only
    # so the UI can render a soft "no strong match" message.
    if top_clip.score < ANSWER_MIN_SCORE:
        return SearchResponse(query=q, answer=None, supporting_clips=clips)

    if top_clip.source == "transcript":
        # Run quote synthesis over the top-3 *transcript* hits only.
        transcript_clips = [c for c in clips if c.source == "transcript"]
        segments_for_synth = [
            {"text": c.text, "file_id": c.file_id, "segment_id": c.segment_id}
            for c in transcript_clips[:3]
        ]
        synth = answer_synthesizer.synthesize(q, segments_for_synth)
        src_clip = (
            transcript_clips[synth.segment_index]
            if 0 <= synth.segment_index < len(transcript_clips)
            else transcript_clips[0]
        )
        src_payload = hits[clips.index(src_clip)].payload
        answer_text = synth.quote or src_clip.text
        synthesized = synth.synthesized
    else:
        # Top hit is a visual caption — present it as the answer verbatim, no LLM.
        src_clip = top_clip
        answer_text = top_clip.text
        synthesized = False

    answer = Answer(
        text=answer_text,
        synthesized=synthesized,
        source_file_id=src_clip.file_id,
        source_file_name=src_clip.file_name,
        source_file_url=src_clip.file_url,
        source_segment_id=src_clip.segment_id,
        source_start=src_clip.start,
        source_end=src_clip.end,
        thumb_url=_build_thumb_url(src_payload),
        source_type=src_clip.type,
        source_kind=src_clip.source,
    )

    return SearchResponse(query=q, answer=answer, supporting_clips=clips)
