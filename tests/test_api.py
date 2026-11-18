import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def public_api(monkeypatch):
    monkeypatch.setenv("ALLOW_PUBLIC_API", "true")
    monkeypatch.setenv(
        "CORS_ORIGINS",
        "https://mzb2599.github.io,http://localhost:5173",
    )

    import api

    with TestClient(api.app) as client:
        yield client


def test_health_endpoint(public_api):
    response = public_api.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ask_requires_a_question(public_api):
    response = public_api.post("/api/ask", json={})

    assert response.status_code == 422
    assert response.json()["detail"] == "A question is required."
