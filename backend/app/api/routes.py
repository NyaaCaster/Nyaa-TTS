"""HTTP routes."""

from __future__ import annotations

import logging
from typing import Annotated

import soundfile as sf
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status

from ..core.config import get_settings
from ..core.tts import encode_wav, get_engine
from ..utils.audio import AudioValidationError, decode_upload
from ..utils.presets import find_preset, scan_presets
from .auth import require_api_key

log = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1")


@router.get("/health", summary="Liveness / readiness check")
async def health() -> dict:
    engine = get_engine()
    return {"status": "ok", "model_loaded": engine.is_ready}


@router.get("/presets", summary="List available preset voices")
async def list_presets(_: Annotated[str, Depends(require_api_key)]) -> dict:
    settings = get_settings()
    presets = scan_presets(settings.presets_dir)
    return {"presets": [p.to_public() for p in presets]}


@router.post(
    "/tts",
    summary="Synthesize speech using a sample audio (voice clone)",
    responses={
        200: {
            "content": {"audio/wav": {}},
            "description": "Generated WAV audio (PCM_16).",
        }
    },
)
async def tts(
    _: Annotated[str, Depends(require_api_key)],
    text: Annotated[str, Form(description="The text to synthesize.")],
    sample_audio: Annotated[
        UploadFile | None,
        File(description="A short reference clip (~3–15 s). Required unless `preset` is given."),
    ] = None,
    sample_text: Annotated[
        str | None,
        Form(description="Transcript of the sample audio. Optional but improves quality."),
    ] = None,
    preset: Annotated[
        str | None,
        Form(description="Use a server-side preset voice instead of uploading a sample."),
    ] = None,
    language: Annotated[
        str | None,
        Form(description="Target language hint, e.g. 'Chinese', 'English'. 'Auto' detects."),
    ] = None,
) -> Response:
    settings = get_settings()
    engine = get_engine()
    if not engine.is_ready:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Model is still loading; try again in a moment",
        )

    text = (text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="`text` is required")
    if len(text) > settings.limits.max_text_chars:
        raise HTTPException(
            status_code=400,
            detail=f"`text` exceeds limit of {settings.limits.max_text_chars} characters",
        )

    if (sample_audio is None) == (preset is None):
        raise HTTPException(
            status_code=400,
            detail="Provide exactly one of `sample_audio` or `preset`",
        )

    if preset:
        p = find_preset(settings.presets_dir, preset)
        if p is None:
            raise HTTPException(status_code=404, detail=f"Unknown preset '{preset}'")
        try:
            data, sr = sf.read(p.audio_path, dtype="float32", always_2d=False)
        except Exception as e:
            log.exception("Failed to load preset %s", preset)
            raise HTTPException(status_code=500, detail=f"Failed to load preset: {e}") from e
        if data.ndim == 2:
            data = data.mean(axis=1)
        ref_audio = (data, int(sr))
        ref_text = sample_text.strip() if sample_text and sample_text.strip() else p.text
        ref_language = language or p.language or settings.default_language
    else:
        assert sample_audio is not None  # narrowed by the XOR check above
        raw = await sample_audio.read()
        try:
            ref_audio = decode_upload(
                raw,
                max_seconds=settings.limits.max_sample_seconds,
                max_size_mb=settings.limits.max_sample_size_mb,
            )
        except AudioValidationError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        ref_text = sample_text.strip() if sample_text and sample_text.strip() else None
        ref_language = language or settings.default_language

    try:
        wav, sr = await engine.synthesize(
            text=text,
            ref_audio=ref_audio,
            ref_text=ref_text,
            language=ref_language,
        )
    except Exception as e:
        log.exception("Synthesis failed")
        raise HTTPException(status_code=500, detail=f"Synthesis failed: {e}") from e

    body = encode_wav(wav, sr)
    return Response(
        content=body,
        media_type="audio/wav",
        headers={
            "Content-Disposition": 'attachment; filename="nyaa-tts.wav"',
            "X-Sample-Rate": str(sr),
        },
    )
