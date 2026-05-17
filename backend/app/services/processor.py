"""End-to-end processing pipelines, importable from both the CLI and the API.

Each function takes an already-staged file under uploads/ and returns a small
result dict for status reporting.
"""

from __future__ import annotations

import time
from pathlib import Path
from typing import Any

from PIL import Image

from app.config import (
    ALLOWED_AUDIO_EXTS,
    ALLOWED_IMAGE_EXTS,
    ALLOWED_VIDEO_EXTS,
    IMAGE_COLLECTION,
    TEXT_COLLECTION,
)
from app.services import (
    clip_service,
    frame_extractor,
    image_captioner,
    qdrant_service,
    scene_detector,
    text_embedder,
    transcriber,
)


def classify_ext(ext: str) -> str:
    if ext in ALLOWED_VIDEO_EXTS:
        return "video"
    if ext in ALLOWED_AUDIO_EXTS:
        return "audio"
    if ext in ALLOWED_IMAGE_EXTS:
        return "image"
    raise ValueError(f"unsupported extension: {ext}")


def process_audio(
    staged: Path, *, file_id: str, file_name: str, file_url: str, media_type: str = "audio"
) -> dict[str, Any]:
    duration = frame_extractor.probe_duration(str(staged))
    t0 = time.time()
    segments = transcriber.transcribe(str(staged))
    transcribe_s = time.time() - t0
    if not segments:
        return {"segments": 0, "frames": 0, "duration": duration, "transcribe_s": transcribe_s, "error": "no_speech_detected"}

    vectors = text_embedder.embed([s.text for s in segments])
    qdrant_service.delete_by_file_id(TEXT_COLLECTION, file_id)
    qdrant_service.upsert_text_segments(
        file_id=file_id,
        file_name=file_name,
        file_url=file_url,
        media_type=media_type,
        file_duration=duration,
        segments=[
            {"segment_id": s.segment_id, "text": s.text, "start": s.start, "end": s.end}
            for s in segments
        ],
        vectors=vectors,
    )
    return {"segments": len(segments), "frames": 0, "duration": duration, "transcribe_s": transcribe_s}


def process_video(
    staged: Path, *, file_id: str, file_name: str, file_url: str
) -> dict[str, Any]:
    duration = frame_extractor.probe_duration(str(staged))
    audio_path = frame_extractor.extract_audio_track(str(staged), file_id)

    n_segments_text = 0
    segments = transcriber.transcribe(str(audio_path)) if audio_path else []
    if segments:
        vectors = text_embedder.embed([s.text for s in segments])
        qdrant_service.delete_by_file_id(TEXT_COLLECTION, file_id)
        qdrant_service.upsert_text_segments(
            file_id=file_id,
            file_name=file_name,
            file_url=file_url,
            media_type="video",
            file_duration=duration,
            segments=[
                {"segment_id": s.segment_id, "text": s.text, "start": s.start, "end": s.end}
                for s in segments
            ],
            vectors=vectors,
        )
        n_segments_text = len(segments)

        # face-freeze per segment
        for s in segments:
            t_mid = (s.start + s.end) / 2.0
            out = frame_extractor.face_freeze_path(file_id, s.segment_id)
            frame_extractor.extract_jpeg_at(str(staged), t_mid, out)

    # scene-change frames + CLIP + VLM captions
    n_frames = 0
    timestamps = scene_detector.detect_scene_timestamps(str(staged))
    if timestamps:
        pil_frames: list[Image.Image] = []
        frame_records: list[dict] = []
        frame_paths: list[Path] = []
        for frame_id, t in enumerate(timestamps):
            out = frame_extractor.scene_frame_path(file_id, frame_id)
            if frame_extractor.extract_jpeg_at(str(staged), t, out):
                with Image.open(out) as im:
                    pil_frames.append(im.convert("RGB"))
                frame_records.append({"frame_id": frame_id, "start": t})
                frame_paths.append(out)

        if pil_frames:
            vectors = clip_service.embed_images(pil_frames)
            qdrant_service.delete_by_file_id(IMAGE_COLLECTION, file_id)
            qdrant_service.upsert_image_frames(
                file_id=file_id,
                file_name=file_name,
                file_url=file_url,
                media_type="video",
                frames=frame_records,
                vectors=vectors,
            )
            n_frames = len(frame_records)

            captions = [image_captioner.caption_image_path(str(p)) for p in frame_paths]
            kept = [(rec, cap) for rec, cap in zip(frame_records, captions) if cap]
            if kept:
                cap_texts = [cap for _, cap in kept]
                cap_vectors = text_embedder.embed(cap_texts)
                visual_segments = [
                    {
                        "segment_id": 10_000 + rec["frame_id"],
                        "frame_id": rec["frame_id"],
                        "text": cap,
                        "start": rec["start"],
                        "end": None,
                        "source": "visual",
                    }
                    for (rec, cap) in kept
                ]
                qdrant_service.upsert_text_segments(
                    file_id=file_id,
                    file_name=file_name,
                    file_url=file_url,
                    media_type="video",
                    file_duration=duration,
                    segments=visual_segments,
                    vectors=cap_vectors,
                )

    return {"segments": n_segments_text, "frames": n_frames, "duration": duration}


def process_image(
    staged: Path, *, file_id: str, file_name: str, file_url: str
) -> dict[str, Any]:
    vec = clip_service.embed_image_path(str(staged))
    qdrant_service.delete_by_file_id(IMAGE_COLLECTION, file_id)
    qdrant_service.upsert_image_frames(
        file_id=file_id,
        file_name=file_name,
        file_url=file_url,
        media_type="image",
        frames=[{"frame_id": 0, "start": None}],
        vectors=[vec],
    )

    caption = image_captioner.caption_image_path(str(staged))
    if caption:
        cap_vec = text_embedder.embed_one(caption)
        qdrant_service.delete_by_file_id(TEXT_COLLECTION, file_id)
        qdrant_service.upsert_text_segments(
            file_id=file_id,
            file_name=file_name,
            file_url=file_url,
            media_type="image",
            file_duration=None,
            segments=[
                {
                    "segment_id": 0,
                    "frame_id": 0,
                    "text": caption,
                    "start": None,
                    "end": None,
                    "source": "visual",
                }
            ],
            vectors=[cap_vec],
        )
        return {"segments": 1, "frames": 1, "caption": caption}
    return {"segments": 0, "frames": 1}


def process_any(
    staged: Path, *, file_id: str, file_name: str, file_url: str
) -> dict[str, Any]:
    """Dispatch by extension. Caller must have already staged the file."""
    kind = classify_ext(staged.suffix.lower())
    if kind == "audio":
        return process_audio(staged, file_id=file_id, file_name=file_name, file_url=file_url)
    if kind == "video":
        return process_video(staged, file_id=file_id, file_name=file_name, file_url=file_url)
    if kind == "image":
        return process_image(staged, file_id=file_id, file_name=file_name, file_url=file_url)
    raise ValueError(f"unhandled kind: {kind}")
