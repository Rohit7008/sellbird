"""Gemini through a Google AI Studio API key, as a Brain transport.

Brain(transport=...) is the seam for API-backed models (see brain.py). This
plugs Gemini into it: one ``generateContent`` call per prompt, text only, no
tools. The free tier has per-minute and per-day request limits, so a 429
pauses calls until Google's retry time instead of failing every call in a
row; a missing or rejected key pauses until the operator fixes it.

The key travels only in the ``x-goog-api-key`` header, never in a URL, and is
never logged.
"""

import asyncio
import logging
import time

import httpx

logger = logging.getLogger("sellbird.gemini")

API_BASE = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_LIMIT_PAUSE = 60.0
KEY_REASON = "Gemini: GEMINI_API_KEY is missing or invalid. Get a free key at aistudio.google.com and put it in .env"


def _retry_delay(body: dict) -> float:
    for detail in (body.get("error") or {}).get("details") or []:
        if str(detail.get("@type", "")).endswith("RetryInfo"):
            try:
                return float(str(detail.get("retryDelay", "")).rstrip("s"))
            except ValueError:
                break
    return DEFAULT_LIMIT_PAUSE


def _json(response: httpx.Response) -> dict:
    try:
        body = response.json()
    except ValueError:
        return {}
    return body if isinstance(body, dict) else {}


OVERLOAD_RETRIES = 3
OVERLOAD_WAIT = 2.0   # seconds; waits 2, 8, 18 between tries


class GeminiTransport:
    def __init__(self, model: str, api_key: str, client: httpx.AsyncClient | None = None):
        self.model = (model or "").strip()
        self.api_key = (api_key or "").strip()
        self._client = client
        self._paused_until = 0.0
        self._key_bad = not self.api_key
        self.last_usage: dict = {}

    @property
    def paused_reason(self) -> str:
        if self._key_bad:
            return KEY_REASON
        left = self._paused_until - time.monotonic()
        if left > 0:
            return f"Gemini free-tier limit reached; resumes in ~{max(1, round(left / 60))} min"
        return ""

    async def _request(self, method: str, path: str, *, timeout: float, json: dict | None = None):
        headers = {"x-goog-api-key": self.api_key}
        if self._client is not None:
            return await self._client.request(method, f"{API_BASE}/{path}", headers=headers,
                                              json=json, timeout=timeout)
        async with httpx.AsyncClient() as client:
            return await client.request(method, f"{API_BASE}/{path}", headers=headers,
                                        json=json, timeout=timeout)

    def _note_failure(self, response: httpx.Response) -> None:
        body = _json(response)
        if response.status_code == 429:
            self._paused_until = time.monotonic() + _retry_delay(body)
            logger.info(self.paused_reason)
            return
        message = str((body.get("error") or {}).get("message", ""))
        if response.status_code in (401, 403) or (
                response.status_code == 400 and "api key" in message.lower()):
            self._key_bad = True
            logger.error(KEY_REASON)
            return
        logger.warning(f"Gemini call failed: HTTP {response.status_code}")

    async def __call__(self, prompt: str, *, agent: str, task: str, timeout: float,
                       expect_json: bool) -> str:
        if self.paused_reason:
            return ""
        payload: dict = {"contents": [{"role": "user", "parts": [{"text": prompt}]}]}
        if expect_json:
            payload["generationConfig"] = {"responseMimeType": "application/json"}
        for attempt in range(OVERLOAD_RETRIES + 1):
            try:
                response = await self._request(
                    "POST", f"models/{self.model}:generateContent", timeout=timeout, json=payload)
            except httpx.HTTPError as e:
                logger.warning(f"Gemini call failed ({agent}/{task}): {type(e).__name__}")
                return ""
            # 503 is Google saying the model is busy right now; a short wait usually clears it.
            if response.status_code != 503 or attempt == OVERLOAD_RETRIES:
                break
            await asyncio.sleep(OVERLOAD_WAIT * (attempt + 1) ** 2)
        if response.status_code != 200:
            self._note_failure(response)
            return ""
        body = _json(response)
        usage = body.get("usageMetadata") or {}
        self.last_usage = {"input_tokens": int(usage.get("promptTokenCount") or 0),
                           "output_tokens": int(usage.get("candidatesTokenCount") or 0)}
        candidates = body.get("candidates") or []
        parts = ((candidates[0].get("content") or {}).get("parts") or []) if candidates else []
        text = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict))
        if not text:
            logger.info(f"Gemini returned no text ({agent}/{task})")
        return text

    async def list_models(self) -> list[str]:
        response = await self._request("GET", "models?pageSize=200", timeout=20)
        if response.status_code != 200:
            self._note_failure(response)
            return []
        return [str(m.get("name", "")).removeprefix("models/")
                for m in _json(response).get("models") or []
                if "generateContent" in (m.get("supportedGenerationMethods") or [])]

    async def preflight(self) -> str:
        if not self.api_key:
            return "Gemini: GEMINI_API_KEY is missing. Get a free key at aistudio.google.com and put it in .env"
        if self.paused_reason:
            return self.paused_reason
        try:
            models = await self.list_models()
        except httpx.HTTPError as e:
            return f"Gemini unreachable: {type(e).__name__}"
        if self.paused_reason:
            return self.paused_reason
        if self.model not in models:
            choices = ", ".join(m for m in models if "flash" in m)[:600] or ", ".join(models)[:600]
            what = f"'{self.model}' is not available to this key" if self.model else "no model set"
            return f"Gemini: {what}. Set brain.model to one of: {choices}"
        return ""
