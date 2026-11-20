import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request
from types import SimpleNamespace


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


def test_public_ask_is_limited_per_ip(public_api, monkeypatch):
    import api

    settings = SimpleNamespace(
        allow_public_api=True,
        trust_proxy_headers=False,
        ask_per_minute=1,
        ask_per_hour=60,
        answer_limit=8,
    )
    monkeypatch.setattr(api, "get_settings", lambda: settings)
    monkeypatch.setattr(
        api,
        "get_rag_services",
        lambda: (_ for _ in ()).throw(RuntimeError("test upstream failure")),
    )
    api._clear_ask_rate_limits()

    first = public_api.post("/api/ask", json={"question": "What is wisdom?"})
    second = public_api.post("/api/ask", json={"question": "What is justice?"})

    assert first.status_code == 500
    assert second.status_code == 429
    assert second.json()["detail"] == "Too many questions. Please wait before trying again."
    assert second.headers["Retry-After"].isdigit()


def test_private_ask_is_not_rate_limited():
    import api

    settings = SimpleNamespace(
        allow_public_api=False,
        trust_proxy_headers=False,
        ask_per_minute=1,
        ask_per_hour=1,
    )
    request = Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/api/ask",
            "headers": [],
            "client": ("127.0.0.1", 1234),
        }
    )
    api._clear_ask_rate_limits()

    api._enforce_ask_rate_limit(request, settings)
    api._enforce_ask_rate_limit(request, settings)


def test_proxy_header_is_ignored_by_default():
    import api

    settings = SimpleNamespace(
        allow_public_api=True,
        trust_proxy_headers=False,
        ask_per_minute=10,
        ask_per_hour=60,
    )
    request = Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/api/ask",
            "headers": [(b"x-forwarded-for", b"203.0.113.10")],
            "client": ("127.0.0.1", 1234),
        }
    )

    assert api._client_ip(request, settings.trust_proxy_headers) == "127.0.0.1"
