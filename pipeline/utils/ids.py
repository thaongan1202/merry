"""Deterministic identifier and text normalization utilities."""

from __future__ import annotations

import re
import unicodedata


def normalize_text(value: str) -> str:
    """Strip diacritics, collapse whitespace, and lowercase for fuzzy matching."""
    decomposed = unicodedata.normalize("NFKD", value)
    ascii_text = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    cleaned = re.sub(r"[^a-zA-Z0-9\s]", " ", ascii_text).lower()
    return re.sub(r"\s+", " ", cleaned).strip()


def slugify(value: str) -> str:
    """Convert text into a lowercase ASCII underscore slug."""
    normalized = normalize_text(value)
    return normalized.replace(" ", "_")


def make_city_id(country_code: str, city_name: str) -> str:
    """Generate a stable deterministic identifier like ``vn_ho_chi_minh_city``."""
    code = (country_code or "xx").strip().lower()
    slug = slugify(city_name)
    if not slug:
        raise ValueError(f"Cannot build city_id from empty city name: {city_name!r}")
    return f"{code}_{slug}"
