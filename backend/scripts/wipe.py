"""Wipe everything: Qdrant collections + uploaded files.

Use when you want to start the demo with a clean corpus.

Usage:
    cd backend && source .venv/bin/activate
    python -m scripts.wipe
    python -m scripts.wipe --keep-files   (only drop Qdrant collections)
"""

import argparse
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import IMAGE_COLLECTION, TEXT_COLLECTION, UPLOADS_DIR
from app.services.qdrant_service import ensure_collections, get_client


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keep-files", action="store_true", help="don't delete uploads/")
    args = parser.parse_args()

    client = get_client()
    for name in (TEXT_COLLECTION, IMAGE_COLLECTION):
        try:
            client.delete_collection(collection_name=name)
            print(f"dropped collection: {name}")
        except Exception as e:
            print(f"could not drop {name}: {e}")

    ensure_collections()
    print("recreated empty collections")

    if not args.keep_files:
        for child in UPLOADS_DIR.iterdir():
            if child.is_dir():
                shutil.rmtree(child)
            else:
                child.unlink()
        print(f"cleared {UPLOADS_DIR}")
    else:
        print("uploads/ preserved (--keep-files)")


if __name__ == "__main__":
    main()
