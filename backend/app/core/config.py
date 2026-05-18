"""Configuration loader.

Loads `config/config.yaml` (path override via NYAA_TTS_CONFIG env var)
and exposes a typed singleton for the rest of the app.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

import yaml


@dataclass(frozen=True)
class ModelConfig:
    name: str = "Qwen/Qwen3-TTS-12Hz-0.6B-Base"
    device: str = "cuda:0"
    dtype: str = "bfloat16"
    attn_implementation: str = "sdpa"


@dataclass(frozen=True)
class LimitsConfig:
    max_text_chars: int = 1000
    max_sample_seconds: float = 30.0
    max_sample_size_mb: float = 20.0


@dataclass(frozen=True)
class ServerConfig:
    host: str = "0.0.0.0"
    port: int = 8000


@dataclass(frozen=True)
class Settings:
    api_keys: tuple[str, ...] = ()
    model: ModelConfig = field(default_factory=ModelConfig)
    limits: LimitsConfig = field(default_factory=LimitsConfig)
    server: ServerConfig = field(default_factory=ServerConfig)
    presets_dir: Path = Path("/app/presets")
    default_language: str = "Auto"


def _config_path() -> Path:
    override = os.environ.get("NYAA_TTS_CONFIG")
    if override:
        return Path(override)
    return Path("/app/config/config.yaml")


def load_settings() -> Settings:
    path = _config_path()
    if not path.exists():
        raise FileNotFoundError(
            f"Config file not found at {path}. "
            f"Copy config/config.yaml.example to config/config.yaml and fill in api_keys."
        )

    with path.open("r", encoding="utf-8") as f:
        raw = yaml.safe_load(f) or {}

    api_keys = tuple(str(k).strip() for k in (raw.get("api_keys") or []) if str(k).strip())
    if not api_keys:
        raise ValueError(
            "config.yaml must declare at least one entry under `api_keys:`. "
            "Without it the service has no way to authenticate callers."
        )

    model_raw = raw.get("model") or {}
    model = ModelConfig(
        name=model_raw.get("name", ModelConfig.name),
        device=model_raw.get("device", ModelConfig.device),
        dtype=model_raw.get("dtype", ModelConfig.dtype),
        attn_implementation=model_raw.get(
            "attn_implementation", ModelConfig.attn_implementation
        ),
    )

    limits_raw = raw.get("limits") or {}
    limits = LimitsConfig(
        max_text_chars=int(limits_raw.get("max_text_chars", LimitsConfig.max_text_chars)),
        max_sample_seconds=float(
            limits_raw.get("max_sample_seconds", LimitsConfig.max_sample_seconds)
        ),
        max_sample_size_mb=float(
            limits_raw.get("max_sample_size_mb", LimitsConfig.max_sample_size_mb)
        ),
    )

    server_raw = raw.get("server") or {}
    server = ServerConfig(
        host=server_raw.get("host", ServerConfig.host),
        port=int(server_raw.get("port", ServerConfig.port)),
    )

    presets_dir = Path(raw.get("presets_dir", "/app/presets"))

    return Settings(
        api_keys=api_keys,
        model=model,
        limits=limits,
        server=server,
        presets_dir=presets_dir,
        default_language=raw.get("default_language", "Auto"),
    )


_settings: Settings | None = None


def get_settings() -> Settings:
    global _settings
    if _settings is None:
        _settings = load_settings()
    return _settings
