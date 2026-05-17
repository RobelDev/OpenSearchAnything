from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
UPLOADS_DIR = BACKEND_DIR / "uploads"
MODELS_DIR = BACKEND_DIR / "models"

QDRANT_HOST = "localhost"
QDRANT_PORT = 6333

TEXT_COLLECTION = "media-text"
IMAGE_COLLECTION = "media-image"

TEXT_VECTOR_DIM = 384
IMAGE_VECTOR_DIM = 512

TEXT_EMBED_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
CLIP_MODEL = "openai/clip-vit-base-patch32"
WHISPER_MODEL = "tiny.en"

OLLAMA_MODEL_PRIMARY = "llama3.2:3b-instruct-q4_K_M"
OLLAMA_MODEL_FALLBACK = "llama3.2:1b-instruct-q4_K_M"
OLLAMA_TIMEOUT_SECONDS = 4.0

# Vision-language model: describes images in natural language at index time.
# moondream (~1.7GB) is fast (~3-15s/image) but hedges on identity descriptors.
# llama3.2-vision:11b (~7.9GB) describes richer details (incl. skin tone, ambiance)
# but is much slower on CPU+Metal (~30-150s/image first run). Swap if you have
# time to bake the corpus ahead of demo day.
OLLAMA_VISION_MODEL = "moondream"
OLLAMA_VISION_TIMEOUT_SECONDS = 60.0

MAX_DURATION_SECONDS = 600

# Minimum top-hit score required to promote a result into the answer card.
# Below this, /api/search returns answer=null but still includes supporting clips
# so the UI can show "no strong match — maybe one of these?" instead of a
# misleading confidently-wrong answer.
ANSWER_MIN_SCORE = 0.35
MAX_VIDEO_BYTES = 500 * 1024 * 1024
MAX_AUDIO_BYTES = 50 * 1024 * 1024
MAX_IMAGE_BYTES = 20 * 1024 * 1024

ALLOWED_VIDEO_EXTS = {".mp4", ".mov", ".webm"}
ALLOWED_AUDIO_EXTS = {".mp3", ".wav"}
ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png"}
ALLOWED_EXTS = ALLOWED_VIDEO_EXTS | ALLOWED_AUDIO_EXTS | ALLOWED_IMAGE_EXTS

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
MODELS_DIR.mkdir(parents=True, exist_ok=True)
