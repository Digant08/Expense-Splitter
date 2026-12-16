from pathlib import Path

from fastapi import UploadFile

from app.core.errors import ApiError

EXTENSION_TO_MIME: dict[str, str] = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}

MIME_TO_EXTENSION: dict[str, str] = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}


def detect_image_mime(data: bytes) -> str | None:
    """Sniff image file magic bytes for JPEG, PNG, and WebP payloads."""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


async def validate_and_read_image_upload(
    file: UploadFile,
    *,
    max_bytes: int,
    label: str = "Image",
) -> tuple[bytes, str, str]:
    """Read and validate an image upload by extension, MIME header, size, and magic bytes.

    Returns ``(raw_bytes, canonical_mime, canonical_extension)``.
    """
    filename = file.filename or ""
    ext = Path(filename).suffix.lower()
    expected_mime = EXTENSION_TO_MIME.get(ext)
    if expected_mime is None:
        raise ApiError(
            400,
            "invalid_image_type",
            "Only JPEG, PNG, and WebP images are supported.",
        )

    declared_mime = (file.content_type or "").lower()
    if declared_mime not in MIME_TO_EXTENSION or declared_mime != expected_mime:
        raise ApiError(
            400,
            "invalid_image_type",
            "File content type must match the image extension.",
        )

    raw_bytes = await file.read(max_bytes + 1)
    if not raw_bytes:
        raise ApiError(400, "invalid_image", "Uploaded image file is empty.")
    if len(raw_bytes) > max_bytes:
        limit_mb = max(1, max_bytes // (1024 * 1024))
        raise ApiError(
            413,
            "file_too_large",
            f"{label} image must be {limit_mb} MB or smaller.",
        )

    detected_mime = detect_image_mime(raw_bytes)
    if detected_mime != expected_mime:
        raise ApiError(
            400,
            "invalid_image_signature",
            "Uploaded file does not match a valid JPEG, PNG, or WebP image.",
        )

    return raw_bytes, expected_mime, MIME_TO_EXTENSION[expected_mime]
