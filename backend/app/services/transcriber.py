"""faster-whisper transcription wrapper. CPU, int8.

Lazy-loaded; the model is loaded once on first use and reused.
"""

from dataclasses import dataclass
from threading import Lock

from faster_whisper import WhisperModel

from app.config import WHISPER_MODEL

_model: WhisperModel | None = None
_lock = Lock()


@dataclass
class Segment:
    segment_id: int
    start: float
    end: float
    text: str


def get_model() -> WhisperModel:
    global _model
    with _lock:
        if _model is None:
            _model = WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")
    return _model


def transcribe(audio_path: str) -> list[Segment]:
    """Transcribe an audio file to a list of Segments.

    Empty list means no speech detected.
    """
    model = get_model()
    segments_iter, _info = model.transcribe(
        audio_path,
        language="en",
        beam_size=1,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
    )

    out: list[Segment] = []
    for i, seg in enumerate(segments_iter):
        text = seg.text.strip()
        if not text:
            continue
        out.append(Segment(segment_id=i, start=float(seg.start), end=float(seg.end), text=text))
    return out
