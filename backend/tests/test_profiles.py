from uuid import uuid4

from fastapi.testclient import TestClient

from main import app


def test_delete_profile_returns_204() -> None:
    with TestClient(app) as client:
        r = client.post(
            "/profiles",
            json={"name": "to-delete", "description": "", "domain_label": "", "config": {}},
        )
        assert r.status_code == 201
        pid = r.json()["id"]
        d = client.delete(f"/profiles/{pid}")
        assert d.status_code == 204
        g = client.get(f"/profiles/{pid}")
        assert g.status_code == 404


def test_delete_profile_post_returns_204() -> None:
    with TestClient(app) as client:
        r = client.post(
            "/profiles",
            json={"name": "to-delete-post", "description": "", "domain_label": "", "config": {}},
        )
        assert r.status_code == 201
        pid = r.json()["id"]
        d = client.post(f"/profiles/{pid}/delete", json={})
        assert d.status_code == 204
        g = client.get(f"/profiles/{pid}")
        assert g.status_code == 404


def test_delete_missing_profile_is_idempotent_204() -> None:
    """Stale list / DB reset must not return 404 on delete."""
    missing = str(uuid4())
    with TestClient(app) as client:
        assert client.delete(f"/profiles/{missing}").status_code == 204
        assert client.post(f"/profiles/{missing}/delete", json={}).status_code == 204
        assert client.post("/profiles/delete", json={"profile_id": missing}).status_code == 204


def test_delete_profile_post_body_returns_204() -> None:
    with TestClient(app) as client:
        r = client.post(
            "/profiles",
            json={"name": "to-delete-body", "description": "", "domain_label": "", "config": {}},
        )
        assert r.status_code == 201
        pid = r.json()["id"]
        d = client.post("/profiles/delete", json={"profile_id": pid})
        assert d.status_code == 204
        assert client.get(f"/profiles/{pid}").status_code == 404
