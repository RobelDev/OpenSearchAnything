from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import asyncio
import logging

from app.api import catalog as catalog_api
from app.api import search as search_api
from app.api import search_by_image as search_by_image_api
from app.api import timeline as timeline_api
from app.api import upload as upload_api
from app.config import UPLOADS_DIR
from app.services.answer_synthesizer import prewarm as ollama_prewarm
from app.services.qdrant_service import ensure_collections

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_collections()
    # Fire-and-forget pre-warm — don't block startup.
    asyncio.create_task(asyncio.to_thread(ollama_prewarm))
    logger.info("startup complete; Ollama pre-warm scheduled in background")
    yield


app = FastAPI(title="Semantic Media Search", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

app.include_router(search_api.router)
app.include_router(search_by_image_api.router)
app.include_router(timeline_api.router)
app.include_router(upload_api.router)
app.include_router(catalog_api.router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
