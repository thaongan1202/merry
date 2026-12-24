"""Timezone validation and UTC/local datetime helpers."""

from __future__ import annotations

from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def utc_now() -> datetime:
    """Return the current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def format_utc_iso(dt: datetime) -> str:
    """Format a datetime as an ISO-8601 UTC timestamp ending in 'Z'."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.isoformat(timespec="seconds").replace("+00:00", "Z")


def parse_iso_to_utc(value: str, tz_name: str | None = None) -> datetime:
    """Parse an ISO-8601 string into a UTC-aware datetime.

    Naive timestamps are interpreted in ``tz_name`` when supplied, otherwise UTC.
    """
    normalized = value.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        tz = ZoneInfo(tz_name) if tz_name else timezone.utc
        dt = dt.replace(tzinfo=tz)
    return dt.astimezone(timezone.utc)


def is_valid_timezone(tz_name: str | None) -> bool:
    """Return True if ``tz_name`` is a valid IANA timezone identifier."""
    if not tz_name or not isinstance(tz_name, str):
        return False
    try:
        ZoneInfo(tz_name)
    except (ZoneInfoNotFoundError, ValueError):
        return False
    return True


def local_date_for_instant(dt_utc: datetime, tz_name: str) -> date:
    """Convert an instant to the local calendar date in ``tz_name``."""
    return dt_utc.astimezone(ZoneInfo(tz_name)).date()


def christmas_target_date(now_utc: datetime | None = None) -> date:
    """Determine the upcoming (or current) December 25 calendar date."""
    ref = (now_utc or utc_now()).astimezone(timezone.utc).date()
    if (ref.month, ref.day) <= (12, 25):
        return date(ref.year, 12, 25)
    return date(ref.year + 1, 12, 25)
