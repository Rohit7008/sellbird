"""The redesigned Scaleup app served at /next (docs/superpowers/plans/2026-12-20-scaleup-redesign.md)."""

import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import sellbird.dashboard as dash
from sellbird.state import StateManager

ORIGIN = "http://127.0.0.1:5555"
WEB = Path(dash.WEB_DIR)
NEXT = WEB / "next"


@pytest.fixture
def client(tmp_path, monkeypatch):
    (tmp_path / "data").mkdir()
    db = tmp_path / "data" / "sellbird.db"
    monkeypatch.setattr(dash, "ENV_FILE", tmp_path / ".env")
    monkeypatch.setattr(dash, "DB_PATH", db)
    dash.token_store.configure(tmp_path / "data" / "dashboard-token")
    asyncio.run(StateManager(db_path=str(db)).init_db())
    with TestClient(dash.app, base_url=ORIGIN) as c:
        yield c


def test_next_serves_the_new_shell(client):
    r = client.get("/next")
    assert r.status_code == 200
    assert '<script src="/static/auth.js"></script>' in r.text
    assert '<script type="module" src="/static/next/js/main.js"></script>' in r.text
    assert "Scaleup" in r.text and "sellbird" not in r.text.lower()


def test_next_page_needs_no_token_but_its_api_still_does(client):
    assert client.get("/next").status_code == 200
    assert client.get("/api/today").status_code == 401


def test_next_fonts_are_vendored_with_licences():
    root = NEXT / "fonts"
    for f in ("chakra-petch-500.woff2", "chakra-petch-600.woff2", "chakra-petch-700.woff2",
              "figtree-variable.woff2", "OFL-ChakraPetch.txt", "OFL-Figtree.txt"):
        assert (root / f).is_file(), f


def test_next_page_makes_no_third_party_requests(client):
    text = client.get("/next").text + (NEXT / "tokens.css").read_text()
    assert "fonts.googleapis" not in text
    assert "https://" not in text.replace("https://www.w3.org", "")


def test_next_static_assets_are_served(client):
    for p in ("tokens.css", "base.css", "layout.css", "logo/mark.svg", "logo/lockup.svg",
              "logo/lockup-caps.svg", "logo/favicon.svg", "logo/app-icon.svg",
              "fonts/figtree-variable.woff2"):
        assert client.get(f"/static/next/{p}").status_code == 200, p
