from fastapi.testclient import TestClient

from main import app


def test_health() -> None:
    client = TestClient(app)
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_models_returns_503_when_litellm_down() -> None:
    client = TestClient(app)
    r = client.get("/models")
    assert r.status_code == 503
