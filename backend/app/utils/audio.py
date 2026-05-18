"""Audio I/O helpers used by the TTS endpoint."""

from __future__ import annotations

import io

import numpy as np
import soundfile as sf


class AudioValidationError(ValueError):
    pass


def decode_upload(
    raw: bytes,
    *,
    max_seconds: float,
    max_size_mb: float,
) -> tuple[np.ndarray, int]:
    """Decode an uploaded audio blob to (mono float32 array, sample_rate).

    Raises AudioValidationError on size / duration / format issues.
    """
    if len(raw) == 0:
        raise AudioValidationError("Sample audio is empty")

    size_mb = len(raw) / (1024 * 1024)
    if size_mb > max_size_mb:
        raise AudioValidationError(
            f"Sample audio is {size_mb:.1f} MB, exceeds limit of {max_size_mb:.1f} MB"
        )

    try:
        data, sr = sf.read(io.BytesIO(raw), dtype="float32", always_2d=False)
    except Exception as e:
        raise AudioValidationError(
            f"Could not decode audio (supported: wav, flac, ogg, mp3*, m4a*): {e}"
        ) from e

    if data.ndim == 2:
        data = data.mean(axis=1)

    duration = data.shape[-1] / max(sr, 1)
    if duration > max_seconds:
        raise AudioValidationError(
            f"Sample audio is {duration:.1f}s, exceeds limit of {max_seconds:.1f}s"
        )
    if duration < 0.5:
        raise AudioValidationError(
            f"Sample audio is too short ({duration:.2f}s); use a clip of at least 0.5s"
        )

    return data, int(sr)
