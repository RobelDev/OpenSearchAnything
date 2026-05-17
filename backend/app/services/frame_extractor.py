"""Frame extraction helpers: face-freeze per transcript segment, scene-change frames.

Uses ffmpeg-python via subprocess (no Python binding overhead). Frames are saved
as JPEGs under uploads/{file_id}/.
"""

from __future__ import annotations

import subprocess
from pathlib import Path

from app.config import UPLOADS_DIR


def _file_dir(file_id: str) -> Path:
    d = UPLOADS_DIR / file_id
    d.mkdir(parents=True, exist_ok=True)
    return d


def has_audio_stream(media_path: str) -> bool:
    """ffprobe-check whether the file contains any audio stream."""
    cmd = [
        "ffprobe", "-v", "error",
        "-select_streams", "a",
        "-show_entries", "stream=index",
        "-of", "csv=p=0",
        str(media_path),
    ]
    try:
        out = subprocess.check_output(cmd, text=True, stderr=subprocess.DEVNULL).strip()
        return bool(out)
    except subprocess.CalledProcessError:
        return False


def extract_audio_track(video_path: str, file_id: str) -> Path | None:
    """Extract a 16kHz mono WAV from the video for Whisper.

    Returns the wav path on success, or None if the source has no audio stream
    or ffmpeg fails. Callers must handle None (the video is still indexable
    for scene-change frames + captions even without audio).
    """
    if not has_audio_stream(video_path):
        return None
    out = _file_dir(file_id) / "audio.wav"
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(video_path),
        "-ac", "1", "-ar", "16000",
        "-vn",
        str(out),
    ]
    try:
        subprocess.run(cmd, check=True, capture_output=True, text=True)
    except subprocess.CalledProcessError as e:
        # Surface the real ffmpeg error in logs but don't crash the pipeline.
        import logging
        logging.getLogger(__name__).warning(
            "audio extract failed for %s: %s", video_path, (e.stderr or "").strip()
        )
        return None
    return out if out.exists() and out.stat().st_size > 0 else None


def extract_jpeg_at(video_path: str, t_seconds: float, out_path: Path) -> bool:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-ss", f"{t_seconds:.3f}",
        "-i", str(video_path),
        "-frames:v", "1",
        "-q:v", "3",
        str(out_path),
    ]
    try:
        subprocess.run(cmd, check=True)
    except subprocess.CalledProcessError:
        return False
    return out_path.exists() and out_path.stat().st_size > 0


def face_freeze_path(file_id: str, segment_id: int) -> Path:
    return _file_dir(file_id) / f"seg-{segment_id}.jpg"


def scene_frame_path(file_id: str, frame_id: int) -> Path:
    return _file_dir(file_id) / f"frame-{frame_id}.jpg"


def probe_duration(media_path: str) -> float | None:
    """Return media duration in seconds via ffprobe, or None on failure."""
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(media_path),
    ]
    try:
        out = subprocess.check_output(cmd, text=True).strip()
        return float(out) if out else None
    except (subprocess.CalledProcessError, ValueError):
        return None
