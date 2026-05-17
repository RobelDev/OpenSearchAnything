"""POST /api/search-by-image — upload an image, find matching video frames."""

import io

from fastapi import APIRouter, File, HTTPException, UploadFile
from PIL import Image
from pydantic import BaseModel

from app.config import MAX_IMAGE_BYTES
from app.services import clip_service, qdrant_service

router = APIRouter()


class ImageHit(BaseModel):
    file_id: str
    file_name: str
    file_url: str
    frame_url: str
    frame_id: int
    start: float | None
    score: float
    type: str


class ImageSearchResponse(BaseModel):
    results: list[ImageHit]


def _build_frame_url(payload: dict) -> str:
    file_id = payload.get("file_id", "")
    frame_id = payload.get("frame_id")
    if payload.get("type") == "image":
        # standalone image — the file itself IS the frame
        return payload.get("file_url", "")
    if frame_id is None:
        return ""
    return f"/uploads/{file_id}/frame-{int(frame_id)}.jpg"


@router.post("/api/search-by-image", response_model=ImageSearchResponse)
async def search_by_image(image: UploadFile = File(...)) -> ImageSearchResponse:
    raw = await image.read()
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="image_too_large")
    try:
        im = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="invalid_image")

    vec = clip_service.embed_images([im])[0]
    hits = qdrant_service.search_image(vec, limit=5)

    return ImageSearchResponse(
        results=[
            ImageHit(
                file_id=h.payload.get("file_id", ""),
                file_name=h.payload.get("file_name", ""),
                file_url=h.payload.get("file_url", ""),
                frame_url=_build_frame_url(h.payload),
                frame_id=int(h.payload.get("frame_id", 0)),
                start=h.payload.get("start"),
                score=h.score,
                type=h.payload.get("type", ""),
            )
            for h in hits
        ]
    )
