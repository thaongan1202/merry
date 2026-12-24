"""Phase 2: Scrape national capitals from Wikipedia and assemble target candidates."""

from __future__ import annotations

import logging
import re
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup, Tag

from pipeline.utils.constants import (
    TARGET_CITIES,
    WIKIPEDIA_CAPITALS_URL,
    CuratedCitySpec,
)
from pipeline.utils.http import HttpClient
from pipeline.utils.ids import make_city_id, normalize_text
from pipeline.utils.io import write_json_atomic
from pipeline.utils.paths import RAW
from pipeline.utils.time_utils import format_utc_iso, utc_now

logger = logging.getLogger(__name__)

_CITATION_RE = re.compile(r"\[[^\]]*\]")
_PAREN_RE = re.compile(r"\([^)]*\)")
_WS_RE = re.compile(r"\s+")


def clean_wiki_text(raw: str) -> str:
    """Remove citation brackets, footnote markers, and excess whitespace."""
    text = _CITATION_RE.sub("", raw)
    text = text.replace("\xa0", " ").replace("\u200b", "")
    return _WS_RE.sub(" ", text).strip()


def clean_wiki_name_for_match(raw: str) -> str:
    """Remove parenthetical qualifier notes for fuzzy city/country matching."""
    return clean_wiki_text(_PAREN_RE.sub("", clean_wiki_text(raw)))


def expand_html_table(table: Tag) -> list[list[str]]:
    """Expand a BeautifulSoup table into a rectangular grid handling rowspan/colspan."""
    rows = table.find_all("tr")
    grid: list[list[str]] = []
    # Map (row_idx, col_idx) -> cell text for cells spanned from earlier rows.
    spans: dict[tuple[int, int], str] = {}

    for r_idx, tr in enumerate(rows):
        cells = tr.find_all(["th", "td"], recursive=False)
        if not cells:
            tbody_cells = tr.find_all(["th", "td"])
            cells = tbody_cells
        row_values: list[str] = []
        c_idx = 0
        cell_iter = iter(cells)
        while True:
            while (r_idx, c_idx) in spans:
                row_values.append(spans.pop((r_idx, c_idx)))
                c_idx += 1
            try:
                cell = next(cell_iter)
            except StopIteration:
                break

            # Strip inline citation tags without mutating original if reused.
            for sup in cell.find_all("sup", class_="reference"):
                sup.decompose()
            text = clean_wiki_text(cell.get_text(" ", strip=True))

            try:
                rowspan = max(1, int(cell.get("rowspan", 1)))
            except (TypeError, ValueError):
                rowspan = 1
            try:
                colspan = max(1, int(cell.get("colspan", 1)))
            except (TypeError, ValueError):
                colspan = 1

            for dc in range(colspan):
                row_values.append(text)
                for dr in range(1, rowspan):
                    spans[(r_idx + dr, c_idx + dc)] = text
            c_idx += colspan
        if row_values:
            grid.append(row_values)
    return grid


def _find_capitals_table(
    soup: BeautifulSoup,
) -> tuple[list[str], list[list[str]]] | None:
    """Locate the capitals wikitable by expected header names rather than index."""
    for table in soup.find_all("table", class_="wikitable"):
        grid = expand_html_table(table)
        if len(grid) < 2:
            continue
        headers = [normalize_text(h) for h in grid[0]]
        has_city = any("city" in h or "capital" in h or "town" in h for h in headers)
        has_country = any(
            "country" in h or "territory" in h or "state" in h for h in headers
        )
        if has_city and has_country:
            return grid[0], grid[1:]
    return None


def parse_wikipedia_capitals(html: str, source_url: str) -> list[dict[str, Any]]:
    """Parse Wikipedia's List of national capitals HTML into cleaned records."""
    soup = BeautifulSoup(html, "lxml")
    found = _find_capitals_table(soup)
    if not found:
        raise ValueError(
            "Could not locate a capitals wikitable with expected City/Country headers."
        )
    raw_headers, data_rows = found
    norm_headers = [normalize_text(h) for h in raw_headers]

    city_col = next(
        i
        for i, h in enumerate(norm_headers)
        if "city" in h or "capital" in h or "town" in h
    )
    country_col = next(
        i for i, h in enumerate(norm_headers) if "country" in h or "territory" in h
    )
    continent_col = next(
        (i for i, h in enumerate(norm_headers) if "continent" in h or "region" in h),
        None,
    )
    notes_col = next((i for i, h in enumerate(norm_headers) if "note" in h), None)

    records: list[dict[str, Any]] = []
    seen_keys: set[tuple[str, str]] = set()

    for row in data_rows:
        if len(row) <= max(city_col, country_col):
            continue
        city_raw = row[city_col]
        country_raw = row[country_col]
        if not city_raw or not country_raw:
            continue

        continent_raw = (
            row[continent_col]
            if continent_col is not None and continent_col < len(row)
            else ""
        )
        notes_raw = (
            row[notes_col] if notes_col is not None and notes_col < len(row) else ""
        )

        # Clean parenthetical descriptions and keep primary label.
        city_clean = clean_wiki_name_for_match(city_raw)
        country_clean = clean_wiki_name_for_match(country_raw)
        if not city_clean or not country_clean:
            continue

        dedupe_key = (normalize_text(city_clean), normalize_text(country_clean))
        if dedupe_key in seen_keys:
            continue
        seen_keys.add(dedupe_key)

        is_territory = (
            "territory" in notes_raw.lower()
            or "dependency" in notes_raw.lower()
            or "overseas" in notes_raw.lower()
        )
        records.append(
            {
                "city": city_clean,
                "city_raw": city_raw,
                "country": country_clean,
                "country_raw": country_raw,
                "continent": continent_raw or None,
                "notes": notes_raw or None,
                "is_territory": is_territory,
                "source": "wikipedia",
                "source_url": source_url,
            }
        )
    return records


def _match_spec_to_scraped(
    spec: CuratedCitySpec, scraped: list[dict[str, Any]]
) -> dict[str, Any] | None:
    target_city = normalize_text(spec.city)
    target_country = normalize_text(spec.country)
    # Country alias adjustments for common Wikipedia naming differences.
    country_aliases = {
        "czechia": {"czechia", "czech republic"},
        "south korea": {"south korea", "korea south"},
        "united states": {"united states", "united states of america"},
        "greenland": {"greenland", "denmark"},
        "russia": {"russia", "russian federation"},
    }
    valid_countries = country_aliases.get(target_country, {target_country})

    # City alias adjustments.
    city_aliases = {
        "bogota": {"bogota"},
        "nuuk": {"nuuk"},
        "new delhi": {"new delhi"},
        "mexico city": {"mexico city"},
        "cape town": {"cape town"},
    }
    valid_cities = city_aliases.get(target_city, {target_city})

    for rec in scraped:
        rec_city = normalize_text(rec["city"])
        rec_country = normalize_text(rec["country"])
        if rec_city in valid_cities and (
            rec_country in valid_countries
            or any(alias in rec_country for alias in valid_countries)
        ):
            return rec
        # Handle multi-capital cells like "Pretoria / Cape Town" or "Hanoi".
        if any(vc == rec_city for vc in valid_cities) and any(
            alias in normalize_text(rec.get("country_raw", ""))
            for alias in valid_countries
        ):
            return rec
    return None


def build_candidate_catalog(
    scraped_records: list[dict[str, Any]],
    source_url: str,
    retrieved_at: str,
) -> list[dict[str, Any]]:
    """Combine scraped Wikipedia capitals with documented curated destinations."""
    candidates: list[dict[str, Any]] = []
    for spec in TARGET_CITIES:
        match = _match_spec_to_scraped(spec, scraped_records)
        city_id = make_city_id(spec.country_code, spec.city)
        is_wiki = match is not None
        candidates.append(
            {
                "city_id": city_id,
                "city": spec.city,
                "country": spec.country,
                "country_code": spec.country_code,
                "continent": spec.continent,
                "category": spec.category,
                "query": spec.query,
                "admin1": spec.admin1,
                "expected_lat": spec.expected_lat,
                "expected_lon": spec.expected_lon,
                "preferred_timezone": spec.preferred_timezone,
                "source": "wikipedia" if is_wiki else "curated",
                "source_url": source_url if is_wiki else "curated://merrymetrics",
                "wikipedia_match": match["city_raw"] if match else None,
                "wikipedia_notes": match["notes"] if match else None,
                "note": spec.note or (match["notes"] if match else ""),
                "retrieved_at": retrieved_at,
            }
        )
    return candidates


def scrape_cities(
    url: str = WIKIPEDIA_CAPITALS_URL,
    *,
    output_dir: Path | None = None,
    use_cached_html: bool = False,
    http_client: HttpClient | None = None,
) -> Path:
    """Scrape Wikipedia national capitals and write candidate city records."""
    base_dir = output_dir if isinstance(output_dir, Path) else RAW
    wiki_dir = base_dir / "wikipedia"
    cand_dir = base_dir / "candidates"
    html_path = wiki_dir / "list_of_national_capitals.html"
    scraped_path = wiki_dir / "capitals_scraped.json"
    candidates_path = cand_dir / "city_candidates.json"

    retrieved_at = format_utc_iso(utc_now())
    if use_cached_html and html_path.exists():
        html = html_path.read_text(encoding="utf-8")
        logger.info("Using cached Wikipedia HTML from %s", html_path)
    else:
        own_client = http_client is None
        client = http_client or HttpClient(min_interval=0.5)
        try:
            logger.info("Fetching %s", url)
            resp = client.get(url)
            html = resp.text
        finally:
            if own_client:
                client.close()
        wiki_dir.mkdir(parents=True, exist_ok=True)
        html_path.write_text(html, encoding="utf-8")

    scraped = parse_wikipedia_capitals(html, url)
    candidates = build_candidate_catalog(scraped, url, retrieved_at)

    wiki_count = sum(1 for c in candidates if c["source"] == "wikipedia")
    curated_count = len(candidates) - wiki_count
    logger.info(
        "Scraped %d Wikipedia capital entries; built %d candidates (%d wikipedia, %d curated)",
        len(scraped),
        len(candidates),
        wiki_count,
        curated_count,
    )

    write_json_atomic(
        scraped_path,
        {
            "source_url": url,
            "retrieved_at": retrieved_at,
            "record_count": len(scraped),
            "records": scraped,
        },
    )
    write_json_atomic(
        candidates_path,
        {
            "source_url": url,
            "retrieved_at": retrieved_at,
            "scraped_capital_count": len(scraped),
            "candidate_count": len(candidates),
            "wikipedia_matched_count": wiki_count,
            "curated_supplement_count": curated_count,
            "candidates": candidates,
        },
    )
    return candidates_path
