"""Deterministic canonical JSON serialization and domain-separated signing input builder.

Canonicalization Scheme (VISIONTRUST JCS-v1):
1. All floating-point numbers must be finite (`NaN`, `Infinity`, `-Infinity` rejected).
2. IEEE-754 negative zero (`-0.0`) is normalized to `0.0`; integral floats are kept finite.
3. Dictionary keys must be strings and are sorted lexicographically by Unicode code point.
4. Compact UTF-8 JSON emitted with `separators=(",", ":")`, `ensure_ascii=False`, `allow_nan=False`.
5. Domain separation for cryptographic signatures covers exact bytes:
   `b"VISIONTRUST:v1:" + domain.encode("ascii") + b"\\x00" + sha256(canonical_json_utf8).digest()`
"""

from __future__ import annotations

import hashlib
import json
import math
from typing import Any

from app.core.exceptions import CanonicalizationError

SUPPORTED_SIGNATURE_DOMAINS = frozenset(
    {
        "INFERENCE_RECEIPT",
        "CUSTODY_EVENT",
        "LEDGER_ENTRY",
        "MERKLE_CHECKPOINT",
        "TRUST_PASSPORT",
        "FOUNDATION_TEST",
    }
)


def normalize_for_canonical(value: Any) -> Any:
    """Validate and normalize Python data structures into canonical JSON-ready primitives."""
    if value is None or isinstance(value, (bool, str, int)):
        return value

    if isinstance(value, float):
        if not math.isfinite(value):
            raise CanonicalizationError(f"Non-finite float not permitted in canonical JSON: {value!r}")
        if value == 0.0:
            return 0.0
        return value

    if isinstance(value, dict):
        normalized: dict[str, Any] = {}
        for k, v in value.items():
            if not isinstance(k, str):
                raise CanonicalizationError(f"Canonical JSON object keys must be strings, got {type(k).__name__}")
            normalized[k] = normalize_for_canonical(v)
        return normalized

    if isinstance(value, (list, tuple)):
        return [normalize_for_canonical(item) for item in value]

    raise CanonicalizationError(f"Unsupported type in canonical JSON payload: {type(value).__name__}")


def canonical_json_str(payload: Any) -> str:
    """Serialize payload to a deterministic compact JSON string."""
    normalized = normalize_for_canonical(payload)
    try:
        return json.dumps(
            normalized,
            sort_keys=True,
            separators=(",", ":"),
            ensure_ascii=False,
            allow_nan=False,
        )
    except (TypeError, ValueError) as exc:
        raise CanonicalizationError(f"Failed to serialize canonical JSON: {exc}") from exc


def canonical_json_bytes(payload: Any) -> bytes:
    """Encode canonical JSON payload strictly as UTF-8 bytes."""
    return canonical_json_str(payload).encode("utf-8")


def canonical_sha256_hex(payload: Any) -> str:
    """Compute lowercase SHA-256 hex digest of canonical JSON UTF-8 bytes."""
    return hashlib.sha256(canonical_json_bytes(payload)).hexdigest()


def build_domain_signing_input(domain: str, payload: Any) -> bytes:
    """Construct domain-separated bytes signed by Ed25519 for a specific VISIONTRUST domain."""
    if domain not in SUPPORTED_SIGNATURE_DOMAINS:
        raise CanonicalizationError(f"Unknown signature domain: {domain!r}")
    digest = hashlib.sha256(canonical_json_bytes(payload)).digest()
    return b"VISIONTRUST:v1:" + domain.encode("ascii") + b"\x00" + digest
