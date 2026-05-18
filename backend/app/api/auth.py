"""API key authentication.

Clients must send the configured key via the `X-API-Key` header. We do a
constant-time comparison against the configured list to avoid trivial
timing leaks.
"""

from __future__ import annotations

import hmac

from fastapi import Header, HTTPException, status

from ..core.config import get_settings


def _matches(provided: str, allowed: tuple[str, ...]) -> bool:
    return any(hmac.compare_digest(provided, k) for k in allowed)


async def require_api_key(
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
) -> str:
    settings = get_settings()
    if not x_api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing X-API-Key header",
        )
    if not _matches(x_api_key, settings.api_keys):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid API key",
        )
    return x_api_key
