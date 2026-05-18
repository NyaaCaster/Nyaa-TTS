"""FastAPI application entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from .api.routes import router
from .core.config import get_settings
from .core.tts import get_engine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s — %(message)s",
)
log = logging.getLogger("nyaa-tts")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    log.info(
        "Starting Nyaa-TTS — model=%s presets_dir=%s api_keys=%d",
        settings.model.name,
        settings.presets_dir,
        len(settings.api_keys),
    )
    get_engine().load()
    yield
    log.info("Shutting down Nyaa-TTS")


app = FastAPI(
    title="Nyaa-TTS",
    description="Voice-clone TTS service backed by Qwen3-TTS.",
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url=None,
    openapi_url="/api/openapi.json",
)

app.include_router(router)
