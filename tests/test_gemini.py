"""Gemini (Google AI Studio) transport: free-tier limits pause, never crash."""

import json

import httpx
import pytest

from sellbird import gemini
from sellbird.gemini import GeminiTransport

OK = {"candidates": [{"content": {"parts": [{"text": "hi"}]}}],
      "usageMetadata": {"promptTokenCount": 3, "candidatesTokenCount": 1}}


def transport(handler, model="m", key="k"):
    calls = []

    def wrapped(request):
        calls.append(request)
        return handler(request)

    client = httpx.AsyncClient(transport=httpx.MockTransport(wrapped))
    return GeminiTransport(model, key, client=client), calls


async def ask(t, expect_json=False):
    return await t("p", agent="a", task="t", timeout=5, expect_json=expect_json)


@pytest.mark.asyncio
async def test_returns_candidate_text_and_sends_key_in_header():
    def handler(request):
        assert request.headers["x-goog-api-key"] == "k"
        assert "key=" not in str(request.url)
        assert str(request.url).endswith("/models/m:generateContent")
        return httpx.Response(200, json=OK)

    t, _ = transport(handler)
    assert await ask(t) == "hi"
    assert t.last_usage == {"input_tokens": 3, "output_tokens": 1}


@pytest.mark.asyncio
async def test_json_mode_sets_response_mime_type():
    def handler(request):
        body = json.loads(request.content)
        assert body["generationConfig"]["responseMimeType"] == "application/json"
        assert body["contents"][0]["parts"][0]["text"] == "p"
        return httpx.Response(200, json=OK)

    t, _ = transport(handler)
    assert await ask(t, expect_json=True) == "hi"


@pytest.mark.asyncio
async def test_429_pauses_until_retry_delay():
    body = {"error": {"code": 429, "details": [
        {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "3600s"}]}}
    t, calls = transport(lambda r: httpx.Response(429, json=body))
    assert await ask(t) == ""
    assert "Gemini free-tier limit" in t.paused_reason
    assert await ask(t) == ""
    assert len(calls) == 1, "a paused transport must not keep calling"


@pytest.mark.asyncio
async def test_429_without_retry_info_pauses_60s(monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(gemini.time, "monotonic", lambda: now[0])
    t, _ = transport(lambda r: httpx.Response(429, json={"error": {}}))
    await ask(t)
    assert t.paused_reason
    now[0] += 61
    assert t.paused_reason == ""


@pytest.mark.asyncio
@pytest.mark.parametrize("body", [{"candidates": []},
                                  {"candidates": [{"finishReason": "SAFETY"}]},
                                  {"promptFeedback": {"blockReason": "SAFETY"}}])
async def test_blocked_or_empty_answer_returns_empty(body):
    t, _ = transport(lambda r: httpx.Response(200, json=body))
    assert await ask(t) == ""
    assert t.paused_reason == ""


@pytest.mark.asyncio
@pytest.mark.parametrize("status,body", [
    (400, {"error": {"status": "INVALID_ARGUMENT", "message": "API key not valid. Please pass a valid API key."}}),
    (403, {"error": {"status": "PERMISSION_DENIED", "message": "denied"}}),
])
async def test_bad_key_pauses_with_clear_reason(status, body):
    t, _ = transport(lambda r: httpx.Response(status, json=body))
    assert await ask(t) == ""
    assert "GEMINI_API_KEY" in t.paused_reason


@pytest.mark.asyncio
async def test_server_errors_return_empty_without_pausing(monkeypatch):
    monkeypatch.setattr("sellbird.gemini.OVERLOAD_WAIT", 0)
    t, calls = transport(lambda r: httpx.Response(503, json={"error": {"message": "high demand"}}))
    assert await ask(t) == ""
    assert t.paused_reason == ""
    assert len(calls) == 4   # one try and three retries


@pytest.mark.asyncio
async def test_a_busy_model_is_retried_until_it_answers(monkeypatch):
    monkeypatch.setattr("sellbird.gemini.OVERLOAD_WAIT", 0)
    answers = iter([503, 503, 200])
    t, calls = transport(lambda r: httpx.Response(next(answers), json=OK))
    assert await ask(t) == "hi"
    assert len(calls) == 3


@pytest.mark.asyncio
async def test_network_error_returns_empty():
    def handler(request):
        raise httpx.ConnectError("down")

    t, _ = transport(handler)
    assert await ask(t) == ""


@pytest.mark.asyncio
async def test_missing_key_preflight_and_call():
    t = GeminiTransport("m", "")
    assert "GEMINI_API_KEY is missing" in await t.preflight()
    assert await ask(t) == ""
    assert "GEMINI_API_KEY" in t.paused_reason


@pytest.mark.asyncio
async def test_preflight_without_model_lists_choices():
    models = {"models": [
        {"name": "models/gemini-x-flash", "supportedGenerationMethods": ["generateContent"]},
        {"name": "models/text-embed", "supportedGenerationMethods": ["embedContent"]}]}
    t, _ = transport(lambda r: httpx.Response(200, json=models), model="")
    reason = await t.preflight()
    assert "brain.model" in reason and "gemini-x-flash" in reason and "embed" not in reason


@pytest.mark.asyncio
async def test_preflight_ok_when_model_is_listed():
    models = {"models": [{"name": "models/m", "supportedGenerationMethods": ["generateContent"]}]}
    t, _ = transport(lambda r: httpx.Response(200, json=models))
    assert await t.preflight() == ""
