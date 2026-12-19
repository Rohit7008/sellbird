"""brain.provider: gemini — Brain thinks through GeminiTransport and counts
Gemini calls separately from Claude and Codex."""

import os
import tempfile

import pytest
import pytest_asyncio

from sellbird.brain import Brain
from sellbird.config import BrainConfig
from sellbird.gemini import GeminiTransport
from sellbird.state import StateManager


@pytest_asyncio.fixture
async def state():
    with tempfile.TemporaryDirectory() as tmpdir:
        sm = StateManager(os.path.join(tmpdir, "test.db"))
        await sm.init_db()
        yield sm


def gemini_brain(state, monkeypatch, answer="ok"):
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    brain = Brain(state, BrainConfig(provider="gemini", model="m"))

    async def fake_call(prompt, *, agent, task, timeout, expect_json):
        brain.transport.last_usage = {"input_tokens": 5, "output_tokens": 2}
        return answer

    brain.transport = _Wrap(brain.transport, fake_call)
    return brain


class _Wrap:
    """Keeps GeminiTransport's attributes but answers without HTTP."""

    def __init__(self, inner, call):
        self._inner, self._call = inner, call

    def __getattr__(self, name):
        return getattr(self._inner, name)

    async def __call__(self, *a, **kw):
        return await self._call(*a, **kw)


def test_config_accepts_gemini():
    assert BrainConfig(provider="gemini", model="gemini-x-flash").provider == "gemini"


def test_brain_builds_gemini_transport(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    brain = Brain(None, BrainConfig(provider="gemini", model="m"))
    assert isinstance(brain.transport, GeminiTransport)
    assert brain.transport.model == "m" and brain.provider_label == "Gemini"


@pytest.mark.asyncio
async def test_gemini_calls_are_counted_and_logged(state, monkeypatch):
    brain = gemini_brain(state, monkeypatch)
    assert await brain.think("hi", agent="writer", task="email") == "ok"
    assert await state.get_usage_today("gemini") == 1
    assert await state.get_usage_today("claude") == 0
    rows = await state.usage_by_provider(days=1)
    assert [r["provider"] for r in rows] == ["gemini"]


@pytest.mark.asyncio
async def test_empty_answer_is_not_counted(state, monkeypatch):
    brain = gemini_brain(state, monkeypatch, answer="")
    assert await brain.think("hi") == ""
    assert await state.get_usage_today("gemini") == 0


@pytest.mark.asyncio
async def test_gemini_budget_falls_back_to_call_count(state, monkeypatch):
    brain = gemini_brain(state, monkeypatch)
    assert await brain.is_within_budget(max_daily_calls=1, max_percent=80)
    await brain.think("hi")
    assert not await brain.is_within_budget(max_daily_calls=1, max_percent=80)


@pytest.mark.asyncio
async def test_preflight_reports_missing_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    brain = Brain(None, BrainConfig(provider="gemini", model="m"))
    assert "GEMINI_API_KEY" in await brain.preflight()
    assert "GEMINI_API_KEY" in brain.paused_reason


@pytest.mark.asyncio
async def test_hosted_transport_is_not_counted_as_gemini(state):
    async def t(prompt, *, agent, task, timeout, expect_json):
        return "ok"

    brain = Brain(state, transport=t)
    assert await brain.think("hi") == "ok"
    assert await state.get_usage_today("gemini") == 0
