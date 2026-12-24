"""Strict UTF-8 JSON I/O utilities preventing NaN/Infinity and partial writes."""

from __future__ import annotations

import json
import math
import os
import tempfile
from pathlib import Path
from typing import Any


def sanitize_json_value(value: Any) -> Any:
    """Recursively replace NaN/Inf floats with None and normalize -0.0 to 0.0."""
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return None
        return 0.0 if value == 0.0 else value
    if isinstance(value, dict):
        return {k: sanitize_json_value(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [sanitize_json_value(v) for v in value]
    return value


def read_json(path: Path) -> Any:
    """Read a UTF-8 JSON file."""
    return json.loads(path.read_text(encoding="utf-8"))


def write_json_atomic(
    path: Path, data: Any, *, indent: int | None = 2, sort_keys: bool = False
) -> Path:
    """Write strict JSON atomically via temp file + os.replace."""
    path.parent.mkdir(parents=True, exist_ok=True)
    sanitized = sanitize_json_value(data)
    payload = (
        json.dumps(
            sanitized,
            ensure_ascii=False,
            allow_nan=False,
            indent=indent,
            sort_keys=sort_keys,
        )
        + "\n"
    )
    fd, tmp_name = tempfile.mkstemp(
        dir=path.parent, prefix=f".{path.name}.", suffix=".tmp"
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(payload)
        os.chmod(tmp_name, 0o644)
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise
    return path
