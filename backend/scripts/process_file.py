"""CLI wrapper around the shared processing pipeline.

Usage:
    cd backend && source .venv/bin/activate
    python -m scripts.process_file path/to/file.mp4
    python -m scripts.process_file path/to/file.mp4 --file-id custom-id
"""

import argparse
import shutil
import sys
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import UPLOADS_DIR
from app.services import processor, qdrant_service


def _stage_file(src: Path, file_id: str) -> Path:
    dest = UPLOADS_DIR / f"{file_id}{src.suffix.lower()}"
    if not dest.exists():
        shutil.copy2(src, dest)
    return dest


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path)
    parser.add_argument("--file-id", default=None)
    args = parser.parse_args()

    src: Path = args.path.resolve()
    if not src.exists():
        raise SystemExit(f"not found: {src}")

    file_id = args.file_id or str(uuid.uuid4())
    qdrant_service.ensure_collections()
    staged = _stage_file(src, file_id)
    file_url = f"/uploads/{staged.name}"

    print(f"[{file_id}] processing {src.name}...")
    result = processor.process_any(
        staged, file_id=file_id, file_name=src.name, file_url=file_url
    )
    print(f"[{file_id}] DONE — {result}")


if __name__ == "__main__":
    main()
