from pathlib import Path

from pipeline.utils.paths import DATABASE, PROCESSED, PUBLIC, RAW, ROOT


def test_paths(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    assert ROOT == Path(__file__).resolve().parents[1]
    for path, name in [
        (RAW, "data/raw"),
        (PROCESSED, "data/processed"),
        (DATABASE, "database"),
        (PUBLIC, "frontend/public/data"),
    ]:
        assert path == ROOT / name and path.is_dir()
