from importlib import import_module
from inspect import signature

import pytest

from pipeline.main import main
from pipeline.utils.paths import ROOT


def test_startup(capsys, monkeypatch):
    monkeypatch.setenv("LOG_LEVEL", "INFO")
    main()
    output = capsys.readouterr().out
    for message in [
        "MerryMetrics",
        "Configuration loaded (INFO)",
        "ETL pending",
        "No stages executed",
    ]:
        assert message in output


@pytest.mark.parametrize(
    "path",
    sorted(
        p
        for p in (ROOT / "pipeline").glob("*/*.py")
        if p.parent.name != "utils" and p.stem != "__init__"
    ),
)
def test_pending(path, tmp_path):
    module = import_module(f"pipeline.{path.parent.name}.{path.stem}")
    stage = getattr(module, path.stem)
    with pytest.raises(NotImplementedError):
        stage(*(tmp_path for _ in signature(stage).parameters))
