import os
from pathlib import Path

from dotenv import dotenv_values

from pipeline.utils.paths import ROOT


def log_level(path: Path = ROOT / ".env") -> str:
    level = (
        os.getenv("LOG_LEVEL") or dotenv_values(path).get("LOG_LEVEL") or "INFO"
    ).upper()
    if level not in {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}:
        raise ValueError("Invalid LOG_LEVEL")
    return level
