"""Resilient HTTP client with rate limiting, Retry-After handling, and retries."""

from __future__ import annotations

import logging
import time
from email.utils import parsedate_to_datetime
from typing import Any

import requests

from pipeline.utils.constants import USER_AGENT

logger = logging.getLogger(__name__)

RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


class HttpRequestError(RuntimeError):
    """Raised when an HTTP request fails after exhausting retries."""

    def __init__(
        self, message: str, status_code: int | None = None, url: str = ""
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.url = url


def parse_retry_after(header_value: str | None) -> float | None:
    """Parse an HTTP Retry-After header (seconds or HTTP-date) into delay seconds."""
    if not header_value:
        return None
    stripped = header_value.strip()
    try:
        delay = float(stripped)
        return max(0.0, delay)
    except ValueError:
        pass
    try:
        target = parsedate_to_datetime(stripped)
        delay = target.timestamp() - time.time()
        return max(0.0, delay)
    except (TypeError, ValueError):
        return None


class HttpClient:
    """Thin requests wrapper with polite rate limiting and exponential backoff."""

    def __init__(
        self,
        *,
        timeout: float = 25.0,
        max_retries: int = 3,
        backoff_base: float = 1.5,
        min_interval: float = 0.25,
        user_agent: str = USER_AGENT,
        session: requests.Session | None = None,
    ) -> None:
        self.timeout = timeout
        self.max_retries = max_retries
        self.backoff_base = backoff_base
        self.min_interval = min_interval
        self.session = session or requests.Session()
        self.session.headers["User-Agent"] = user_agent
        self._last_request_at = 0.0
        self.request_count = 0

    def _throttle(self) -> None:
        if self.min_interval <= 0:
            return
        elapsed = time.monotonic() - self._last_request_at
        if elapsed < self.min_interval:
            time.sleep(self.min_interval - elapsed)

    def get(
        self,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> requests.Response:
        """Perform a GET request with retries, backoff, and Retry-After support."""
        last_error: Exception | None = None

        for attempt in range(self.max_retries + 1):
            self._throttle()
            self._last_request_at = time.monotonic()
            self.request_count += 1
            try:
                response = self.session.get(
                    url, params=params, headers=headers, timeout=self.timeout
                )
            except (requests.Timeout, requests.ConnectionError) as exc:
                last_error = exc
                if attempt >= self.max_retries:
                    break
                delay = self.backoff_base * (2**attempt)
                logger.warning(
                    "Request error for %s (attempt %d/%d): %s. Retrying in %.1fs",
                    url,
                    attempt + 1,
                    self.max_retries + 1,
                    exc,
                    delay,
                )
                time.sleep(delay)
                continue

            if response.status_code in RETRYABLE_STATUS_CODES:
                last_error = HttpRequestError(
                    f"HTTP {response.status_code} for {url}",
                    status_code=response.status_code,
                    url=url,
                )
                if attempt >= self.max_retries:
                    raise last_error
                retry_after = parse_retry_after(response.headers.get("Retry-After"))
                delay = (
                    min(retry_after, 60.0)
                    if retry_after is not None
                    else self.backoff_base * (2**attempt)
                )
                logger.warning(
                    "Retryable HTTP %d for %s (attempt %d/%d). Sleeping %.1fs",
                    response.status_code,
                    url,
                    attempt + 1,
                    self.max_retries + 1,
                    delay,
                )
                time.sleep(delay)
                continue

            if response.status_code >= 400:
                raise HttpRequestError(
                    f"HTTP {response.status_code} for {url}: {response.text[:240]}",
                    status_code=response.status_code,
                    url=url,
                )

            return response

        raise HttpRequestError(
            f"Failed request to {url} after {self.max_retries + 1} attempts: {last_error}",
            url=url,
        )

    def get_json(
        self,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> Any:
        """Fetch and decode JSON from an HTTP endpoint."""
        response = self.get(url, params=params, headers=headers)
        try:
            return response.json()
        except ValueError as exc:
            raise HttpRequestError(
                f"Invalid JSON returned by {url}: {exc}",
                status_code=response.status_code,
                url=url,
            ) from exc

    def close(self) -> None:
        self.session.close()
