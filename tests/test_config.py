import pytest

from pipeline.config import log_level


def test_precedence(monkeypatch, tmp_path):
    monkeypatch.delenv("LOG_LEVEL", raising=False)
    path = tmp_path / ".env"
    assert log_level(path) == "INFO"
    path.write_text("LOG_LEVEL=debug")
    assert log_level(path) == "DEBUG"
    monkeypatch.setenv("LOG_LEVEL", "WARNING")
    assert log_level(path) == "WARNING"


def test_invalid(monkeypatch):
    monkeypatch.setenv("LOG_LEVEL", "INVALID")
    with pytest.raises(ValueError):
        log_level()
