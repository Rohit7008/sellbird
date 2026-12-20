"""The redesigned Scaleup app served at /next (docs/superpowers/plans/2026-12-20-scaleup-redesign.md)."""

import asyncio
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import sellbird.dashboard as dash
from sellbird.signals import seed_signal_catalog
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
    async def _init():
        state = StateManager(db_path=str(db))
        await state.init_db()
        await seed_signal_catalog(state)
    asyncio.run(_init())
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


def test_companies_list_carries_gaps_and_the_pitched_service(client, monkeypatch):
    import sqlite3
    import sellbird.config as sellbird_config
    from types import SimpleNamespace
    monkeypatch.setattr(sellbird_config, "load_config", lambda *a, **k: SimpleNamespace(
        icp=SimpleNamespace(industries=["dentist"], titles=["Owner"], hiring_signals=[]),
        compliance=SimpleNamespace(do_not_contact=[])))
    with sqlite3.connect(dash.DB_PATH) as c:
        c.execute("INSERT INTO companies (id, name, domain, location, source) VALUES "
                  "('c1', 'Al Noor Dental', 'alnoor.example', 'Dubai, United Arab Emirates', 'test')")
        c.executemany("INSERT INTO observations (id, company_id, prospect_id, signal_code, value_num) "
                      "VALUES (?, 'c1', '', ?, ?)",
                      [("o1", "RUNNING_GOOGLE_ADS", 1), ("o2", "NO_CHAT_WIDGET", 1), ("o3", "NO_INSTAGRAM_LINK", 0)])
    token = dash.token_store.get()
    rows = client.get("/api/companies", headers={"Authorization": f"Bearer {token}"}).json()
    row = next(r for r in rows if r["id"] == "c1")
    assert row["gaps"] == ["Running Google Ads", "No chat on the site"]
    assert row["pitch"] == "AI chatbot and instant lead follow-up"


def test_classic_serves_the_old_app(client):
    r = client.get("/classic")
    assert r.status_code == 200
    assert "/static/app.js" in r.text


OLD_PAGES_TO_NEW = {
    "today": "today", "agent": "today", "stat": "today", "log": "settings", "activity": "settings",
    "person": "lead", "companies": "leads", "prospects": "leads", "discover": "markets", "signals": "markets",
    "campaigns": "drafts", "outbox": "drafts", "conversations": "chats", "inboxes": "settings",
    "usage": "settings", "settings": "settings", "company": "settings", "controls": "settings",
}


def test_every_old_page_has_a_home():
    router = (NEXT / "js" / "router.js").read_text()
    views_dir = NEXT / "js" / "views"
    registered = "".join(p.read_text() for p in views_dir.glob("*.js"))
    for old, new in OLD_PAGES_TO_NEW.items():
        assert f"'{new}'" in router, (old, new)
        assert f"views.{new} =" in registered, (old, new)


def _next_files():
    return [p for p in NEXT.rglob("*") if p.is_file() and p.suffix in (".js", ".css", ".html", ".svg")]


def test_no_sellbird_text_in_next():
    for p in _next_files():
        # /api/sellbird/status is a server endpoint name, never shown on screen.
        text = p.read_text(encoding="utf-8").lower().replace("/api/sellbird/", "")
        assert "sellbird" not in text, p


def test_next_files_under_400_lines():
    for p in _next_files():
        assert len(p.read_text(encoding="utf-8").splitlines()) < 400, p


def test_no_uppercase_transform_in_next_css():
    for p in NEXT.glob("*.css"):
        assert "uppercase" not in p.read_text(encoding="utf-8"), p


def test_root_serves_new_app_and_classic_keeps_old(client):
    assert "/static/next/js/main.js" in client.get("/").text
    assert "/static/app.js" in client.get("/classic").text
    assert "/static/next/js/main.js" in client.get("/next").text


def test_next_assets_are_cached_but_the_api_and_classic_app_never_are(client):
    js = client.get("/static/next/js/main.js")
    assert js.headers["cache-control"] == "private, no-cache" and js.headers["etag"]
    assert client.get("/static/next/js/main.js", headers={"If-None-Match": js.headers["etag"]}).status_code == 304
    assert client.get("/static/next/fonts/figtree-variable.woff2").headers["cache-control"].startswith("private, max-age=")
    assert client.get("/static/app.js").headers["cache-control"] == "no-store"
    assert client.get("/api/today").headers["cache-control"] == "no-store"
