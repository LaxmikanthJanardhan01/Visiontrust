"""Dataset image fingerprinting, quality metrics extraction, and manifest integrity checks."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from app.core.exceptions import InvalidInputError
from app.security.crypto import sha256_file
from app.security.sandbox import ALLOWED_IMAGE_EXTENSIONS, validate_image_file
from app.utils.canonical import canonical_json_str, canonical_sha256_hex


@dataclass(frozen=True)
class FingerprintedSample:
    sample_id: str
    rel_path: str
    file_size_bytes: int
    image_sha256: str
    image_phash: str | None
    width: int | None
    height: int | None
    format_ext: str | None
    declared_label: str | None
    contributor_id: str | None
    batch_id: str | None
    readable: bool
    validation_error: str | None
    quality_metrics: dict[str, float]


def compute_dhash_hex(gray_image: Image.Image) -> str:
    """Compute a deterministic 64-bit difference hash (dHash) using Pillow + NumPy."""
    resized = gray_image.resize((9, 8), Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.int16)
    diff = arr[:, 1:] > arr[:, :-1]
    bits = diff.flatten()
    value = 0
    for bit in bits:
        value = (value << 1) | int(bool(bit))
    return f"{value:016x}"


def extract_cpu_quality_metrics(path: Path) -> tuple[str, dict[str, float]]:
    """Compute 64-bit dHash plus CPU brightness, contrast, Laplacian blur, and RGB stats."""
    with Image.open(path) as img:
        rgb = img.convert("RGB")
        gray = rgb.convert("L")
        dhash_hex = compute_dhash_hex(gray)

        # Downsample large images cleanly for bounded CPU feature computation
        max_side = 256
        w, h = rgb.size
        if max(w, h) > max_side:
            scale = max_side / float(max(w, h))
            rgb_calc = rgb.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.BILINEAR)
            gray_calc = rgb_calc.convert("L")
        else:
            rgb_calc = rgb
            gray_calc = gray

        rgb_arr = np.asarray(rgb_calc, dtype=np.float32)
        gray_arr = np.asarray(gray_calc, dtype=np.float32)

        mean_brightness = float(np.mean(gray_arr))
        contrast_std = float(np.std(gray_arr))

        if gray_arr.shape[0] >= 3 and gray_arr.shape[1] >= 3:
            center = gray_arr[1:-1, 1:-1]
            lap = (
                gray_arr[:-2, 1:-1]
                + gray_arr[2:, 1:-1]
                + gray_arr[1:-1, :-2]
                + gray_arr[1:-1, 2:]
                - 4.0 * center
            )
            blur_laplacian_var = float(np.var(lap))
        else:
            blur_laplacian_var = 0.0

        channel_means = np.mean(rgb_arr, axis=(0, 1))
        mean_r, mean_g, mean_b = float(channel_means[0]), float(channel_means[1]), float(channel_means[2])
        color_imbalance = float(max(mean_r, mean_g, mean_b) - min(mean_r, mean_g, mean_b))
        aspect_ratio = float(w) / float(max(1, h))
        pixel_area = float(w * h)

        return dhash_hex, {
            "mean_brightness": round(mean_brightness, 4),
            "contrast_std": round(contrast_std, 4),
            "blur_laplacian_var": round(blur_laplacian_var, 4),
            "mean_r": round(mean_r, 4),
            "mean_g": round(mean_g, 4),
            "mean_b": round(mean_b, 4),
            "color_imbalance": round(color_imbalance, 4),
            "aspect_ratio": round(aspect_ratio, 4),
            "pixel_area": round(pixel_area, 1),
        }


def fingerprint_sample_file(
    *,
    sample_id: str,
    rel_path: str,
    abs_path: Path,
    declared_label: str | None,
    contributor_id: str | None,
    batch_id: str | None,
    max_image_pixels: int,
) -> FingerprintedSample:
    """Hash and safely inspect an image file without executing its contents."""
    file_size = abs_path.stat().st_size
    file_hash = sha256_file(abs_path)
    val = validate_image_file(abs_path, max_image_pixels=max_image_pixels)
    if not val.valid:
        return FingerprintedSample(
            sample_id=sample_id,
            rel_path=rel_path,
            file_size_bytes=file_size,
            image_sha256=file_hash,
            image_phash=None,
            width=val.width,
            height=val.height,
            format_ext=abs_path.suffix.lower().lstrip("."),
            declared_label=declared_label,
            contributor_id=contributor_id,
            batch_id=batch_id,
            readable=False,
            validation_error=val.error_reason,
            quality_metrics={},
        )

    dhash_hex, quality = extract_cpu_quality_metrics(abs_path)
    return FingerprintedSample(
        sample_id=sample_id,
        rel_path=rel_path,
        file_size_bytes=file_size,
        image_sha256=file_hash,
        image_phash=dhash_hex,
        width=val.width,
        height=val.height,
        format_ext=(val.detected_format or abs_path.suffix.lstrip(".")).lower(),
        declared_label=declared_label,
        contributor_id=contributor_id,
        batch_id=batch_id,
        readable=True,
        validation_error=None,
        quality_metrics=quality,
    )


def build_deterministic_manifest(
    *,
    dataset_id: str,
    name: str,
    dataset_format: str,
    classes: list[str],
    samples: list[FingerprintedSample],
) -> tuple[dict[str, Any], str, str]:
    """Construct canonical deterministic dataset manifest + content & images-only SHA-256 digests."""
    ordered_samples = sorted(samples, key=lambda s: (s.rel_path, s.sample_id))
    manifest_samples = [
        {
            "sample_id": s.sample_id,
            "rel_path": s.rel_path,
            "file_size_bytes": s.file_size_bytes,
            "image_sha256": s.image_sha256,
            "image_phash": s.image_phash,
            "width": s.width,
            "height": s.height,
            "format_ext": s.format_ext,
            "declared_label": s.declared_label,
            "contributor_id": s.contributor_id,
            "batch_id": s.batch_id,
            "readable": s.readable,
        }
        for s in ordered_samples
    ]
    manifest: dict[str, Any] = {
        "schema_version": "1.0",
        "dataset_id": dataset_id,
        "name": name,
        "format": dataset_format,
        "classes": sorted(classes),
        "total_samples": len(manifest_samples),
        "samples": manifest_samples,
    }
    images_only_payload = [
        {"rel_path": s.rel_path, "image_sha256": s.image_sha256} for s in ordered_samples
    ]
    content_digest = canonical_sha256_hex(manifest)
    images_digest = canonical_sha256_hex(images_only_payload)
    return manifest, content_digest, images_digest


def write_dataset_manifest(workspace_dir: Path, manifest: dict[str, Any]) -> Path:
    manifest_path = workspace_dir / "manifest.json"
    manifest_path.write_text(canonical_json_str(manifest), encoding="utf-8")
    return manifest_path


def verify_manifest_integrity(workspace_dir: Path, expected_content_digest: str) -> dict[str, Any]:
    """Detect missing/extra/modified dataset files or manifest tampering after ingestion."""
    manifest_path = workspace_dir / "manifest.json"
    files_dir = workspace_dir / "files"
    if not manifest_path.is_file():
        raise InvalidInputError("Dataset manifest file is missing from workspace.", code="MANIFEST_MISSING")

    import json

    raw_text = manifest_path.read_text(encoding="utf-8")
    manifest = json.loads(raw_text)
    actual_manifest_digest = canonical_sha256_hex(manifest)

    modified_files: list[dict[str, str]] = []
    missing_files: list[str] = []
    expected_rels: set[str] = set()

    for entry in manifest.get("samples", []):
        rel_path = str(entry["rel_path"])
        expected_sha = str(entry["image_sha256"])
        expected_rels.add(rel_path)

        candidate = (files_dir / rel_path).resolve()
        if not candidate.is_relative_to(files_dir.resolve()) or not candidate.is_file():
            missing_files.append(rel_path)
            continue

        actual_sha = sha256_file(candidate)
        if actual_sha != expected_sha:
            modified_files.append(
                {"rel_path": rel_path, "expected_sha256": expected_sha, "actual_sha256": actual_sha}
            )

    unexpected_files: list[str] = []
    if files_dir.exists():
        for disk_file in sorted(files_dir.rglob("*")):
            if disk_file.is_symlink():
                unexpected_files.append(f"SYMLINK:{disk_file.name}")
                continue
            if disk_file.is_file():
                rel = disk_file.relative_to(files_dir).as_posix()
                ext = disk_file.suffix.lower()
                if ext in ALLOWED_IMAGE_EXTENSIONS and rel not in expected_rels:
                    unexpected_files.append(rel)
                elif ext not in ALLOWED_IMAGE_EXTENSIONS and ext not in {".json", ".txt", ".csv"}:
                    unexpected_files.append(rel)

    manifest_digest_matches = actual_manifest_digest == expected_content_digest
    intact = manifest_digest_matches and not modified_files and not missing_files and not unexpected_files
    return {
        "intact": intact,
        "manifest_digest_matches": manifest_digest_matches,
        "expected_content_digest": expected_content_digest,
        "actual_content_digest": actual_manifest_digest,
        "modified_files": modified_files,
        "missing_files": missing_files,
        "unexpected_files": unexpected_files,
    }
