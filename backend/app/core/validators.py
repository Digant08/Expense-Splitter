"""Shared Pydantic validation types and normalizers across API routers."""

import re
from typing import Annotated

from pydantic import AfterValidator

EMAIL_REGEX = re.compile(
    r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$"
)


def _normalize_email(value: str) -> str:
    cleaned = value.strip().lower()
    if len(cleaned) > 320 or not EMAIL_REGEX.fullmatch(cleaned):
        raise ValueError("Enter a valid email address.")
    return cleaned


CleanEmail = Annotated[str, AfterValidator(_normalize_email)]
