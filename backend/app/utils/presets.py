"""Preset voice scanner.

Layout under presets_dir:

    presets/
      <name>/
        sample.wav         (required)
        sample.txt         (optional — improves clone quality)
        meta.yaml          (optional — fields: description, language)

Empty directory is fine; the API simply returns [].
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

import yaml

log = logging.getLogger(__name__)

_AUDIO_EXTS = (".wav", ".flac", ".ogg", ".mp3", ".m4a")


@dataclass(frozen=True)
class Preset:
    name: str
    audio_path: Path
    text: str | None
    description: str | None
    language: str | None

    def to_public(self) -> dict:
        return {
            "name": self.name,
            "description": self.description,
            "language": self.language,
            "has_text": self.text is not None,
        }


def _find_audio(folder: Path) -> Path | None:
    for ext in _AUDIO_EXTS:
        p = folder / f"sample{ext}"
        if p.exists():
            return p
    return None


def scan_presets(root: Path) -> list[Preset]:
    if not root.exists() or not root.is_dir():
        log.warning("Presets directory %s does not exist; returning empty list", root)
        return []

    presets: list[Preset] = []
    for child in sorted(root.iterdir()):
        if not child.is_dir() or child.name.startswith("."):
            continue
        audio = _find_audio(child)
        if audio is None:
            log.warning("Skipping preset folder %s — no sample.* audio file", child)
            continue
        text_path = child / "sample.txt"
        text = text_path.read_text(encoding="utf-8").strip() if text_path.exists() else None

        meta_path = child / "meta.yaml"
        description = None
        language = None
        if meta_path.exists():
            try:
                meta = yaml.safe_load(meta_path.read_text(encoding="utf-8")) or {}
                description = meta.get("description")
                language = meta.get("language")
            except Exception as e:
                log.warning("Failed to parse %s: %s", meta_path, e)

        presets.append(
            Preset(
                name=child.name,
                audio_path=audio,
                text=text,
                description=description,
                language=language,
            )
        )
    return presets


def find_preset(root: Path, name: str) -> Preset | None:
    for p in scan_presets(root):
        if p.name == name:
            return p
    return None
