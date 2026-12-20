"""Ed25519 cryptographic utilities, key pinning, and domain-separated verification."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from app.core.exceptions import CryptographicError
from app.utils.canonical import build_domain_signing_input


@dataclass(frozen=True)
class Ed25519KeyMaterial:
    private_key_pem: str
    public_key_pem: str
    public_key_sha256: str


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path, *, chunk_size: int = 1024 * 1024) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(chunk_size):
            digest.update(chunk)
    return digest.hexdigest()


def public_key_fingerprint(public_key_pem: str) -> str:
    """Return canonical SHA-256 fingerprint of the DER-encoded SubjectPublicKeyInfo."""
    pub = load_public_key_pem(public_key_pem)
    spki_der = pub.public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    return hashlib.sha256(spki_der).hexdigest()


def generate_ed25519_keypair() -> Ed25519KeyMaterial:
    """Generate a new Ed25519 keypair serialized as PKCS#8 private PEM and SPKI public PEM."""
    priv = Ed25519PrivateKey.generate()
    pub = priv.public_key()
    priv_pem = priv.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("ascii")
    pub_pem = pub.public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    ).decode("ascii")
    spki_der = pub.public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    return Ed25519KeyMaterial(
        private_key_pem=priv_pem,
        public_key_pem=pub_pem,
        public_key_sha256=hashlib.sha256(spki_der).hexdigest(),
    )


def load_private_key_pem(private_key_pem: str) -> Ed25519PrivateKey:
    try:
        key = serialization.load_pem_private_key(private_key_pem.encode("ascii"), password=None)
    except Exception as exc:
        raise CryptographicError(f"Invalid Ed25519 private key PEM: {exc}", code="INVALID_PRIVATE_KEY") from exc
    if not isinstance(key, Ed25519PrivateKey):
        raise CryptographicError("Key is not an Ed25519 private key.", code="INVALID_PRIVATE_KEY")
    return key


def load_public_key_pem(public_key_pem: str) -> Ed25519PublicKey:
    try:
        key = serialization.load_pem_public_key(public_key_pem.encode("ascii"))
    except Exception as exc:
        raise CryptographicError(f"Invalid Ed25519 public key PEM: {exc}", code="INVALID_PUBLIC_KEY") from exc
    if not isinstance(key, Ed25519PublicKey):
        raise CryptographicError("Key is not an Ed25519 public key.", code="INVALID_PUBLIC_KEY")
    return key


def sign_canonical(domain: str, payload: Any, private_key_pem: str) -> str:
    """Sign domain-separated canonical SHA-256 bytes using Ed25519 and return lowercase hex."""
    private_key = load_private_key_pem(private_key_pem)
    signing_input = build_domain_signing_input(domain, payload)
    return private_key.sign(signing_input).hex()


def verify_canonical_pinned(
    *,
    domain: str,
    payload: Any,
    signature_hex: str,
    pinned_public_key_pem: str,
    expected_fingerprint: str | None = None,
    key_status: str = "ACTIVE",
) -> bool:
    """Verify an Ed25519 signature strictly against a pinned, non-revoked public key."""
    if key_status != "ACTIVE":
        return False
    if not pinned_public_key_pem or not signature_hex:
        return False

    try:
        pub = load_public_key_pem(pinned_public_key_pem)
        if expected_fingerprint is not None:
            actual_fp = public_key_fingerprint(pinned_public_key_pem)
            if actual_fp != expected_fingerprint:
                return False
        sig_bytes = bytes.fromhex(signature_hex)
        signing_input = build_domain_signing_input(domain, payload)
        pub.verify(sig_bytes, signing_input)
        return True
    except (ValueError, InvalidSignature, CryptographicError):
        return False
