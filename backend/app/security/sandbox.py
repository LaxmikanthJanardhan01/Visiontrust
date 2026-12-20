"""Upload sandboxing, Zip-Slip / Zip-Bomb protection, and magic-byte image validation."""

from __future__ import annotations

import posixpath
import stat
import threading
import zipfile
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, UnidentifiedImageError

from app.core.config import Settings
from app.core.exceptions import InvalidInputError, VisionTrustError

_PIL_LIMIT_LOCK = threading.Lock()

ALLOWED_IMAGE_EXTENSIONS = frozenset({".png", ".jpg", ".jpeg", ".webp"})
ALLOWED_METADATA_EXTENSIONS = frozenset({".json", ".txt", ".csv"})
BLOCKED_EXECUTABLE_EXTENSIONS = frozenset(
    {".py", ".pyc", ".sh", ".bash", ".bat", ".cmd", ".ps1", ".exe", ".dll", ".so", ".dylib", ".pkl", ".pickle"}
)

_MAGIC_SIGNATURES: dict[str, tuple[str, ...]] = {
    "PNG": ("png",),
    "JPEG": ("jpg", "jpeg"),
    "WEBP": ("webp",),
}


@dataclass(frozen=True)
class ImageValidationResult:
    valid: bool
    detected_format: str | None
    width: int | None
    height: int | None
    error_reason: str | None = None


def sanitize_filename(raw_name: str | None, fallback: str = "upload.zip") -> str:
    """Strip directories and unsafe characters from client-supplied filenames."""
    candidate = Path(raw_name or fallback).name.strip()
    cleaned = "".join(ch if ch.isalnum() or ch in ("-", "_", ".") else "_" for ch in candidate)
    if not cleaned or cleaned in (".", ".."):
        return fallback
    return cleaned[:128]


def confine_path(base_dir: Path, relative_member: str) -> Path:
    """Resolve relative_member safely inside base_dir, rejecting traversal attempts."""
    if not relative_member or relative_member.startswith(("/", "\\")):
        raise InvalidInputError("Absolute paths are prohibited.", code="PATH_TRAVERSAL_BLOCKED")
    if ":" in relative_member:
        raise InvalidInputError("Drive-qualified paths are prohibited.", code="PATH_TRAVERSAL_BLOCKED")

    normalized = relative_member.replace("\\", "/")
    parts = [p for p in normalized.split("/") if p]
    if any(part in (".", "..") for part in parts):
        raise InvalidInputError(
            f"Path traversal segment blocked: {normalized}",
            code="PATH_TRAVERSAL_BLOCKED",
        )

    base_resolved = base_dir.resolve()
    target_resolved = (base_resolved / posixpath.normpath("/".join(parts))).resolve()
    if not target_resolved.is_relative_to(base_resolved) or target_resolved == base_resolved:
        raise InvalidInputError(
            "Target path escapes confined workspace.",
            code="PATH_TRAVERSAL_BLOCKED",
        )
    return target_resolved


def inspect_image_bytes_magic(data: bytes) -> str | None:
    """Detect PNG, JPEG, or WEBP strictly from file header bytes."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "PNG"
    if data.startswith(b"\xff\xd8\xff"):
        return "JPEG"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "WEBP"
    return None


def validate_image_file(path: Path, *, max_image_pixels: int) -> ImageValidationResult:
    """Validate image magic signature, PIL integrity, dimensions, and pixel ceiling."""
    try:
        raw_header = path.read_bytes()[:16]
    except OSError as exc:
        return ImageValidationResult(False, None, None, None, f"Unreadable image file: {type(exc).__name__}")

    header_fmt = inspect_image_bytes_magic(raw_header)
    if header_fmt is None:
        return ImageValidationResult(
            False,
            None,
            None,
            None,
            "File magic bytes do not match supported PNG, JPEG, or WEBP image signatures.",
        )

    with _PIL_LIMIT_LOCK:
        prior_max_pixels = Image.MAX_IMAGE_PIXELS
        Image.MAX_IMAGE_PIXELS = max_image_pixels
        try:
            with Image.open(path) as img:
                img.verify()
            with Image.open(path) as img:
                fmt = (img.format or "").upper()
                if fmt not in _MAGIC_SIGNATURES:
                    return ImageValidationResult(
                        False, fmt, None, None, f"Unsupported decoded image format: {fmt or 'UNKNOWN'}"
                    )
                width, height = img.size
                if width <= 0 or height <= 0:
                    return ImageValidationResult(False, fmt, width, height, "Image dimensions must be positive.")
                img.load()
                return ImageValidationResult(True, fmt, int(width), int(height), None)
        except Image.DecompressionBombError:
            return ImageValidationResult(
                False, header_fmt, None, None, f"Image exceeds pixel limit ({max_image_pixels})."
            )
        except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as exc:
            return ImageValidationResult(
                False, header_fmt, None, None, f"Corrupt or unreadable image ({type(exc).__name__})."
            )
        finally:
            Image.MAX_IMAGE_PIXELS = prior_max_pixels


def is_zip_magic(header: bytes) -> bool:
    return header.startswith((b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"))


def safe_extract_zip(archive_path: Path, dest_dir: Path, settings: Settings) -> list[Path]:
    """Validate and safely extract a dataset ZIP archive into dest_dir."""
    max_upload_bytes = settings.max_upload_mb * 1024 * 1024
    archive_size = archive_path.stat().st_size
    if archive_size == 0:
        raise InvalidInputError("Uploaded archive is empty.", code="EMPTY_UPLOAD")
    if archive_size > max_upload_bytes:
        raise VisionTrustError(
            status_code=413,
            code="UPLOAD_TOO_LARGE",
            message=f"Archive exceeds maximum upload size ({settings.max_upload_mb} MB).",
        )

    with archive_path.open("rb") as fh:
        if not is_zip_magic(fh.read(4)):
            raise InvalidInputError(
                "Uploaded dataset archive must be a valid ZIP file.",
                code="INVALID_ARCHIVE_SIGNATURE",
            )

    try:
        zf = zipfile.ZipFile(archive_path, "r")
    except zipfile.BadZipFile as exc:
        raise InvalidInputError("Corrupt ZIP archive.", code="CORRUPT_ARCHIVE") from exc

    max_single_bytes = settings.max_single_file_mb * 1024 * 1024
    extracted_paths: list[Path] = []
    file_count = 0
    total_uncompressed = 0
    actual_total_written = 0

    dest_dir.mkdir(parents=True, exist_ok=True)
    with zf:
        infos = zf.infolist()
        if not infos:
            raise InvalidInputError("Archive contains no entries.", code="EMPTY_ARCHIVE")

        for info in infos:
            # Skip directory entries cleanly after path confinement check
            raw_name = info.filename
            if stat.S_ISLNK(info.external_attr >> 16):
                raise InvalidInputError(
                    f"Symbolic link prohibited in archive: {raw_name}",
                    code="SYMLINK_PROHIBITED",
                )

            if info.is_dir():
                clean_dir = raw_name.rstrip("/\\")
                if clean_dir:
                    confine_path(dest_dir, clean_dir)
                continue

            file_count += 1
            if file_count > settings.max_extract_files:
                raise InvalidInputError(
                    f"Archive exceeds maximum entry count ({settings.max_extract_files}).",
                    code="TOO_MANY_FILES",
                )

            if info.file_size > max_single_bytes:
                raise VisionTrustError(
                    status_code=413,
                    code="ARCHIVE_MEMBER_TOO_LARGE",
                    message=f"Archive entry exceeds {settings.max_single_file_mb} MB cap.",
                )

            total_uncompressed += info.file_size
            if total_uncompressed > settings.max_extract_bytes:
                raise VisionTrustError(
                    status_code=413,
                    code="ARCHIVE_SIZE_QUOTA_EXCEEDED",
                    message="Archive uncompressed size exceeds configured dataset quota.",
                )

            if info.compress_size > 0 and (info.file_size / info.compress_size) > settings.max_compression_ratio:
                raise InvalidInputError(
                    "Archive entry compression ratio exceeds safety threshold.",
                    code="ZIP_BOMB_SUSPECTED",
                )

            target_path = confine_path(dest_dir, raw_name)
            ext = target_path.suffix.lower()
            if ext in BLOCKED_EXECUTABLE_EXTENSIONS:
                raise InvalidInputError(
                    f"Executable or script extension not permitted in dataset archive: {target_path.name}",
                    code="UNSAFE_ARCHIVE_MEMBER",
                )
            if ext not in ALLOWED_IMAGE_EXTENSIONS and ext not in ALLOWED_METADATA_EXTENSIONS:
                raise InvalidInputError(
                    f"Unsupported file type '{ext or '<none>'}' in dataset archive: {target_path.name}",
                    code="UNSUPPORTED_FILE_TYPE",
                )

            target_path.parent.mkdir(parents=True, exist_ok=True)
            entry_written = 0
            with zf.open(info, "r") as src, target_path.open("wb") as dst:
                while chunk := src.read(65536):
                    entry_written += len(chunk)
                    actual_total_written += len(chunk)
                    if entry_written > max_single_bytes:
                        raise VisionTrustError(
                            status_code=413,
                            code="ARCHIVE_MEMBER_TOO_LARGE",
                            message=f"Decompressed archive entry exceeds {settings.max_single_file_mb} MB cap.",
                        )
                    if actual_total_written > settings.max_extract_bytes:
                        raise VisionTrustError(
                            status_code=413,
                            code="ARCHIVE_SIZE_QUOTA_EXCEEDED",
                            message="Actual decompressed archive size exceeds dataset quota.",
                        )
                    dst.write(chunk)

            extracted_paths.append(target_path)

    if not extracted_paths:
        raise InvalidInputError("Archive contained no valid files.", code="EMPTY_ARCHIVE")
    return extracted_paths
