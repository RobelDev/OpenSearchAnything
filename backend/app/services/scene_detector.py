"""Scene-change frame timestamp detection for video.

Approach:
  1. Open the video, sample one frame per second.
  2. Compute color histograms; compare adjacent frames with correlation.
  3. Mark a scene-change timestamp whenever correlation < SCENE_THRESHOLD.

Fallback (built in): if fewer than MIN_SCENE_FRAMES are detected in a
video longer than MIN_VIDEO_FOR_FALLBACK_SECONDS, fall back to uniform
sampling every UNIFORM_INTERVAL_SECONDS, capped at MAX_UNIFORM_FRAMES.

Returned timestamps are floats in seconds.
"""

from __future__ import annotations

import cv2
import numpy as np

SCENE_THRESHOLD = 0.6
SAMPLE_FPS = 1.0
MIN_SCENE_FRAMES = 3
MIN_VIDEO_FOR_FALLBACK_SECONDS = 60.0
UNIFORM_INTERVAL_SECONDS = 30.0
MAX_UNIFORM_FRAMES = 20


def _hist(frame_bgr: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2HSV)
    h = cv2.calcHist([hsv], [0, 1], None, [50, 60], [0, 180, 0, 256])
    cv2.normalize(h, h)
    return h


def detect_scene_timestamps(video_path: str) -> list[float]:
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return []
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    duration = total_frames / fps if fps > 0 else 0.0
    step = max(1, int(round(fps / SAMPLE_FPS)))

    timestamps: list[float] = []
    prev_hist: np.ndarray | None = None
    frame_idx = 0
    # Always include t=0 as the first scene
    while True:
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
        ret, frame = cap.read()
        if not ret:
            break
        t = frame_idx / fps
        h = _hist(frame)
        if prev_hist is None:
            timestamps.append(round(t, 2))
        else:
            corr = float(cv2.compareHist(prev_hist, h, cv2.HISTCMP_CORREL))
            if corr < SCENE_THRESHOLD:
                timestamps.append(round(t, 2))
        prev_hist = h
        frame_idx += step
        if frame_idx >= total_frames:
            break
    cap.release()

    if len(timestamps) < MIN_SCENE_FRAMES and duration >= MIN_VIDEO_FOR_FALLBACK_SECONDS:
        return _uniform(duration)
    return timestamps


def _uniform(duration: float) -> list[float]:
    n = min(MAX_UNIFORM_FRAMES, int(duration // UNIFORM_INTERVAL_SECONDS) + 1)
    return [round(i * UNIFORM_INTERVAL_SECONDS, 2) for i in range(n)]


def extract_frame_at(video_path: str, t_seconds: float):
    """Return a PIL.Image (RGB) at the given timestamp, or None on failure."""
    from PIL import Image

    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return None
    cap.set(cv2.CAP_PROP_POS_MSEC, t_seconds * 1000.0)
    ret, frame = cap.read()
    cap.release()
    if not ret:
        return None
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    return Image.fromarray(rgb)
