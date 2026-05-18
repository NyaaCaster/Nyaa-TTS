"""Qwen3-TTS model wrapper.

Loads the voice-clone base model once at startup and exposes a single
`synthesize(...)` coroutine. Inference is serialized with an asyncio lock
because we share one GPU model instance across requests.
"""

from __future__ import annotations

import asyncio
import io
import logging
import time
from typing import Any

import numpy as np
import soundfile as sf

from .config import ModelConfig

log = logging.getLogger(__name__)

_DTYPE_MAP: dict[str, Any] = {}


def _resolve_dtype(name: str):
    import torch  # local import — heavy

    if not _DTYPE_MAP:
        _DTYPE_MAP.update(
            {
                "bfloat16": torch.bfloat16,
                "bf16": torch.bfloat16,
                "float16": torch.float16,
                "fp16": torch.float16,
                "float32": torch.float32,
                "fp32": torch.float32,
            }
        )
    try:
        return _DTYPE_MAP[name.lower()]
    except KeyError as e:
        raise ValueError(
            f"Unsupported dtype '{name}'. Use one of: {sorted(_DTYPE_MAP)}"
        ) from e


class TTSEngine:
    def __init__(self, cfg: ModelConfig):
        self._cfg = cfg
        self._model = None
        self._lock = asyncio.Lock()

    def load(self) -> None:
        """Synchronous load — call on app startup."""
        if self._model is not None:
            return

        import torch  # noqa: F401  (ensure torch is importable before model load)
        from qwen_tts import Qwen3TTSModel

        log.info(
            "Loading Qwen3-TTS model name=%s device=%s dtype=%s attn=%s",
            self._cfg.name,
            self._cfg.device,
            self._cfg.dtype,
            self._cfg.attn_implementation,
        )
        t0 = time.time()
        self._model = Qwen3TTSModel.from_pretrained(
            self._cfg.name,
            device_map=self._cfg.device,
            dtype=_resolve_dtype(self._cfg.dtype),
            attn_implementation=self._cfg.attn_implementation,
        )
        log.info("Model ready in %.1fs", time.time() - t0)

    @property
    def is_ready(self) -> bool:
        return self._model is not None

    async def synthesize(
        self,
        *,
        text: str,
        ref_audio: tuple[np.ndarray, int],
        ref_text: str | None,
        language: str = "Auto",
    ) -> tuple[np.ndarray, int]:
        """Run one voice-clone inference. Serialized via asyncio.Lock."""
        if self._model is None:
            raise RuntimeError("Model is not loaded yet")

        async with self._lock:
            t0 = time.time()
            wavs, sr = await asyncio.to_thread(
                self._generate_voice_clone,
                text=text,
                ref_audio=ref_audio,
                ref_text=ref_text,
                language=language,
            )
            log.info(
                "Synthesized text_len=%d ref_dur=%.2fs language=%s in %.2fs",
                len(text),
                ref_audio[0].shape[-1] / max(ref_audio[1], 1),
                language,
                time.time() - t0,
            )
            return wavs[0], sr

    def _generate_voice_clone(
        self,
        *,
        text: str,
        ref_audio: tuple[np.ndarray, int],
        ref_text: str | None,
        language: str,
    ):
        kwargs: dict[str, Any] = {
            "text": text,
            "ref_audio": ref_audio,
            "language": language,
        }
        if ref_text:
            kwargs["ref_text"] = ref_text
        else:
            kwargs["x_vector_only_mode"] = True
        return self._model.generate_voice_clone(**kwargs)


def encode_wav(samples: np.ndarray, sample_rate: int) -> bytes:
    """Encode numpy waveform to a WAV byte string (PCM_16)."""
    buf = io.BytesIO()
    sf.write(buf, samples, sample_rate, format="WAV", subtype="PCM_16")
    return buf.getvalue()


_engine: TTSEngine | None = None


def get_engine() -> TTSEngine:
    global _engine
    if _engine is None:
        from .config import get_settings

        _engine = TTSEngine(get_settings().model)
    return _engine
