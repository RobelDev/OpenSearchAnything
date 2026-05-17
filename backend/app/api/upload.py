"""POST /api/upload — accept any supported media file, index in background.
GET /api/status/{file_id} — poll processing status.
GET /api/files — list everything that's been indexed (so the UI can show a catalog).
"""

from __future__ import annotations

import logging
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, UploadFile
from pydantic import BaseModel

from app import state
from app.config import (
    ALLOWED_EXTS,
    MAX_AUDIO_BYTES,
    MAX_IMAGE_BYTES,
    MAX_VIDEO_BYTES,
    UPLOADS_DIR,
)
from app.services import processor

logger = logging.getLogger(__name__)
router = APIRouter()


class UploadResponse(BaseModel):
    file_id: str
    file_name: str
    status: str


class StatusResponse(BaseModel):
    file_id: str
    file_name: str
    status: str
    result: dict | None = None
    error: str | None = None


def _max_bytes_for(ext: str) -> int:
    if ext in {".mp4", ".mov", ".webm"}:
        return MAX_VIDEO_BYTES
    if ext in {".mp3", ".wav"}:
        return MAX_AUDIO_BYTES
    return MAX_IMAGE_BYTES


def _run_processing(file_id: str, staged: Path, file_name: str, file_url: str) -> None:
    state.update(file_id, status="processing")
    try:
        result = processor.process_any(
            staged, file_id=file_id, file_name=file_name, file_url=file_url
        )
        state.update(file_id, status="indexed", result=result)
    except Exception as e:
        logger.exception("processing failed for %s", file_id)
        state.update(file_id, status="failed", error=str(e))


@router.post("/api/upload", response_model=UploadResponse, status_code=202)
async def upload(
    background: BackgroundTasks,
    file: UploadFile = File(...),
) -> UploadResponse:
    if not file.filename:
        raise HTTPException(status_code=400, detail="missing filename")

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"unsupported_format: {ext}. Allowed: {sorted(ALLOWED_EXTS)}",
        )

    raw = await file.read()
    max_bytes = _max_bytes_for(ext)
    if len(raw) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"file_too_large: {len(raw)} > {max_bytes} bytes",
        )

    file_id = str(uuid.uuid4())
    staged = UPLOADS_DIR / f"{file_id}{ext}"
    staged.write_bytes(raw)
    file_url = f"/uploads/{staged.name}"

    state.put(state.Job(file_id=file_id, file_name=file.filename, status="queued"))
    background.add_task(_run_processing, file_id, staged, file.filename, file_url)

    return UploadResponse(file_id=file_id, file_name=file.filename, status="queued")


@router.get("/api/status/{file_id}", response_model=StatusResponse)
def status(file_id: str) -> StatusResponse:
    job = state.get(file_id)
    if not job:
        raise HTTPException(status_code=404, detail="unknown file_id")
    return StatusResponse(
        file_id=job.file_id,
        file_name=job.file_name,
        status=job.status,
        result=job.result or None,
        error=job.error,
    )


class FileSummary(BaseModel):
    file_id: str
    file_name: str
    status: str


class FilesResponse(BaseModel):
    files: list[FileSummary]


@router.get("/api/files", response_model=FilesResponse)
def list_files() -> FilesResponse:
    return FilesResponse(
        files=[
            FileSummary(file_id=j.file_id, file_name=j.file_name, status=j.status)
            for j in state.list_all()
        ]
    )


@router.post("/api/wipe")
def wipe_archive() -> dict[str, str]:
    """Drop both Qdrant collections + delete uploaded files. Demo prep helper."""
    import shutil

    from app.config import IMAGE_COLLECTION, TEXT_COLLECTION
    from app.services.qdrant_service import ensure_collections, get_client

    client = get_client()
    for name in (TEXT_COLLECTION, IMAGE_COLLECTION):
        try:
            client.delete_collection(collection_name=name)
        except Exception:
            pass
    ensure_collections()

    for child in UPLOADS_DIR.iterdir():
        if child.is_dir():
            shutil.rmtree(child, ignore_errors=True)
        else:
            try:
                child.unlink()
            except Exception:
                pass

    # Also clear in-memory job tracker so the UI doesn't show stale rows.
    state._jobs.clear()  # internal but acceptable for demo helper
    return {"status": "wiped"}
