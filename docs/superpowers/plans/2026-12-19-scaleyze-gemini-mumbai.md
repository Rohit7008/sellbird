# Scaleyze lead engine (Gemini, 4 contacts, Mumbai) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Sellbird fork think with a free Gemini model, save up to 4 decision-makers per company (email only the top 2), pitch one Scaleyze service per email, and search Mumbai through OpenStreetMap.

**Architecture:** Gemini is a `transport` plugged into Brain's existing seam (`sellbird/brain.py`), selected by `brain.provider: gemini`. New free homepage signals feed a pure `pick_service` mapping that adds one offer line to the writer's prompt. A Gemini name extractor tops up the rule-based team-page finder, keeping only names found word for word in the page.

**Tech Stack:** Python 3.11+, httpx (already a dependency), pydantic, aiosqlite, pytest + pytest-asyncio. Google AI Studio REST `v1beta` (`generateContent`, `models.list`).

**Spec:** `docs/superpowers/specs/2026-12-19-scaleyze-gemini-mumbai-design.md`

## Global Constraints

- Zero cost: free-tier Gemini only; no new paid service or dependency.
- API key comes from env `GEMINI_API_KEY`, is sent only in the `x-goog-api-key` header (never in a URL or a log line).
- Gemini output is text only; nothing it returns is executed. Website text sent to it goes through `sellbird.untrusted.fence(text, source)`.
- `MAX_CONTACTS_PER_COMPANY = 4`; at most `MAX_WRITE_PER_COMPANY = 2` prospects per company are ever written for.
- One service per email; the email never claims a widget or link is missing (homepage checks miss late-loading widgets — see `sellbird/site_facts.py` docstring).
- Existing suite stays green: `pytest -q`.
- Commits are local to the fork; push only when Rohit asks.

## Review Focus

1. Missing or wrong `GEMINI_API_KEY` → Brain pauses with "Gemini: GEMINI_API_KEY is missing/invalid", heartbeat keeps running non-AI stages, key never printed. (Task 1, Task 2 tests)
2. Free daily quota used up (HTTP 429 with a long `retryDelay`) → calls skipped until that time, then resume on their own. (Task 1 test)
3. Gemini blocks a prompt (no `candidates`, or `finishReason: SAFETY`) → `""`, never an exception. (Task 1 test)
4. Extractor returns a person not on the page, or a single-word name ("Priya") → dropped. (Task 3 test)
5. Page text in Devanagari or with accents → word-for-word check compares NFC-normalised, case-folded text. (Task 3 test)

---

### Task 1: Gemini transport

**Files:**
- Create: `sellbird/gemini.py`
- Test: `tests/test_gemini.py`

**Interfaces:**
- Produces:
  - `class GeminiTransport` with `__init__(self, model: str, api_key: str, client: httpx.AsyncClient | None = None)`
  - `async __call__(self, prompt: str, *, agent: str, task: str, timeout: float, expect_json: bool) -> str`
  - attribute `paused_reason: str` (property; "" when usable)
  - `last_usage: dict` → `{"input_tokens": int, "output_tokens": int}` after each call
  - `async preflight(self) -> str` → "" or the reason it can't be used
  - `async list_models(self) -> list[str]` → model IDs (without `models/`) supporting `generateContent`
  - constant `API_BASE = "https://generativelanguage.googleapis.com/v1beta"`

- [ ] **Step 1: Write the failing tests** (use `httpx.MockTransport` for the client)

```python
async def test_returns_candidate_text_and_sends_key_in_header():
    # handler asserts request.headers["x-goog-api-key"] == "k" and "k" not in str(request.url)
    # responds {"candidates":[{"content":{"parts":[{"text":"hi"}]}}],
    #           "usageMetadata":{"promptTokenCount":3,"candidatesTokenCount":1}}
    assert await t("p", agent="a", task="t", timeout=5, expect_json=False) == "hi"
    assert t.last_usage == {"input_tokens": 3, "output_tokens": 1}

async def test_json_mode_sets_response_mime_type():
    # handler asserts body["generationConfig"]["responseMimeType"] == "application/json"

async def test_429_pauses_until_retry_delay():
    # responds 429 {"error":{"details":[{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"3600s"}]}}
    assert await t(...) == ""
    assert "Gemini free-tier limit" in t.paused_reason
    # a second call makes no request (handler call count stays 1)

async def test_429_without_retry_info_pauses_60s():
    # monkeypatch time.monotonic; paused_reason clears after 61s

async def test_blocked_or_empty_answer_returns_empty():
    # {"candidates":[]} and {"candidates":[{"finishReason":"SAFETY"}]} both -> ""

async def test_bad_key_pauses_with_clear_reason():
    # 400 {"error":{"status":"INVALID_ARGUMENT","message":"API key not valid"}} or 403
    assert await t(...) == "" and "GEMINI_API_KEY" in t.paused_reason

async def test_missing_key_preflight():
    assert "GEMINI_API_KEY is missing" in await GeminiTransport("m", "").preflight()

async def test_preflight_without_model_lists_choices():
    # models.list returns two models, one without generateContent
    reason = await GeminiTransport("", "k", client).preflight()
    assert "brain.model" in reason and "gemini-x-flash" in reason and "embed" not in reason
```

- [ ] **Step 2: Run to verify they fail**

Run: `pytest tests/test_gemini.py -v`
Expected: FAIL, `ModuleNotFoundError: sellbird.gemini`

- [ ] **Step 3: Implement `sellbird/gemini.py`**

POST `{API_BASE}/models/{model}:generateContent` with body `{"contents":[{"role":"user","parts":[{"text": prompt}]}]}` plus `generationConfig.responseMimeType` when `expect_json`. Concatenate `candidates[0].content.parts[*].text`. Pause state is `_paused_until: float` (monotonic) plus `_pause_kind` (`"limit"` → `"Gemini free-tier limit reached; resumes in ~N min"`, `"key"` → `"Gemini: GEMINI_API_KEY is missing or invalid"`; key pauses don't expire). Parse `retryDelay` as `float(value.rstrip("s"))`, default 60. Any other HTTP or network error → log at warning (status code only, never headers) and return "".

- [ ] **Step 4: Run to verify they pass**

Run: `pytest tests/test_gemini.py -v` → all PASS

- [ ] **Step 5: Commit**

```bash
git add sellbird/gemini.py tests/test_gemini.py
git commit -m "feat: Gemini AI Studio transport with free-tier pause handling"
```

---

### Task 2: Wire Gemini as a Brain provider

**Files:**
- Modify: `sellbird/config.py` (`BRAIN_PROVIDERS`), `sellbird/brain.py` (`PROVIDER_LABELS`, `__init__`, `preflight`, `_think_transport`), `sellbird/state.py` (new migration, `_USAGE_LOG_COLUMN`, today's-usage query near line 3632), `sellbird/cli.py` (provider label dicts at lines ~326 and ~368), `.env.example`, `sellbird.yaml` (comment under `brain:`)
- Test: `tests/test_brain_gemini.py`

**Interfaces:**
- Consumes: `GeminiTransport` (Task 1)
- Produces: `Brain(state, BrainConfig(provider="gemini", model=...))` thinks through Gemini; `state.increment_usage(provider="gemini")` / `get_usage_today(provider="gemini")` work.

- [ ] **Step 1: Write the failing tests**

```python
def test_config_accepts_gemini():
    assert BrainConfig(provider="gemini", model="gemini-x-flash").provider == "gemini"

async def test_brain_builds_gemini_transport(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "k")
    b = Brain(state, BrainConfig(provider="gemini", model="m"))
    assert isinstance(b.transport, GeminiTransport) and b.provider_label == "Gemini"

async def test_gemini_calls_are_counted(tmp_state, monkeypatch):
    # stub transport returns "ok"; after one think(), get_usage_today("gemini") == 1
    # and get_usage_today("claude") == 0

async def test_gemini_budget_falls_back_to_call_count(tmp_state):
    # is_within_budget(max_daily_calls=1, max_percent=80) is True before a call, False after

async def test_preflight_reports_missing_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert "GEMINI_API_KEY" in await Brain(state, BrainConfig(provider="gemini", model="m")).preflight()

async def test_existing_db_migrates_gemini_column(tmp_path):
    # open a DB created by the previous schema version (copy of current migration list minus new one),
    # run StateManager.initialize(); increment_usage("gemini") succeeds
```

- [ ] **Step 2: Run to verify they fail**

Run: `pytest tests/test_brain_gemini.py -v` → FAIL on `'gemini' is not a supported brain provider`

- [ ] **Step 3: Implement**
  - `BRAIN_PROVIDERS = ("claude", "codex", "gemini")`; `PROVIDER_LABELS["gemini"] = "Gemini"`.
  - `Brain.__init__`: when `provider == "gemini"` and no `transport` was passed, set `self.transport = GeminiTransport(self.model, os.getenv("GEMINI_API_KEY", ""))` and `self.quota` to an object whose `async get_utilization()` returns `None` (forces the call-count budget).
  - `preflight`: when `provider == "gemini"`, return `await self.transport.preflight()`.
  - `_think_transport`: after a non-empty reply and `self.provider == "gemini"` and `self.state` is not None, `await self.state.increment_usage(provider="gemini")` (hosted transports keep today's behaviour).
  - state: append migration `ALTER TABLE usage_log ADD COLUMN gemini_calls INTEGER DEFAULT 0;`, add `"gemini": "gemini_calls"`, include `gemini_calls` in the stats query and return it as `gemini_today` next to `codex_today`.
  - cli label dicts gain `"gemini": "Gemini"`; `.env.example` gains a commented `GEMINI_API_KEY=` block (where to get a free key: aistudio.google.com → Get API key).

- [ ] **Step 4: Run**

Run: `pytest tests/test_brain_gemini.py tests/test_brain_provider.py tests/test_brain_transport.py tests/test_config.py -v` → PASS

- [ ] **Step 5: Commit**

```bash
git add sellbird/config.py sellbird/brain.py sellbird/state.py sellbird/cli.py .env.example sellbird.yaml tests/test_brain_gemini.py
git commit -m "feat: brain.provider gemini with its own usage counter"
```

---

### Task 3: Up to 4 decision-makers, AI top-up, write for top 2

**Files:**
- Create: `sellbird/collectors/people_ai.py`, `prompts/people_extract.md`
- Modify: `sellbird/agents/scout.py` (`MAX_CONTACTS_PER_COMPANY`, `_scrape_team_page`), `sellbird/agents/writer.py` (prospect selection ~line 262), `sellbird/state.py` (new `count_written_at_company`)
- Test: `tests/test_people_ai.py`, `tests/test_writer_company_cap.py`

**Interfaces:**
- Produces:
  - `async def extract_people(brain, pages: list[tuple[str, str]], *, need: int) -> list[dict]` — dicts in the `people._person` shape plus `"rank"`, `"source": "ai"`.
  - `def on_page(full_name: str, pages: list[tuple[str, str]]) -> str` — the URL whose text contains the name (NFC + casefold, whitespace collapsed), or "".
  - `async StateManager.count_written_at_company(company_id: str) -> int` — prospects at that company whose status is not `'new'`.
  - `def cap_per_company(prospects: list, already: dict[str, int], cap: int = 2) -> list` in `writer.py` — keeps highest `score` first.

- [ ] **Step 1: Write the failing tests**

```python
def test_on_page_matches_across_case_accents_and_spacing():
    pages = [("https://x.in/team", "<p>Dr.  Anjali   DESHMUKH — Founder</p>")]
    assert on_page("Anjali Deshmukh", pages) == "https://x.in/team"
    assert on_page("अंजलि देशमुख", [("u", "<p>अंजलि देशमुख</p>")]) == "u"

async def test_extract_drops_invented_and_single_names():
    # stub brain.think_json returns
    # [{"name":"Anjali Deshmukh","title":"Founder"},{"name":"Rahul Mehta","title":"CMO"},{"name":"Priya","title":"Sales"}]
    # page contains only Anjali Deshmukh and "Priya"
    found = await extract_people(brain, pages, need=3)
    assert [p["full_name"] for p in found] == ["Anjali Deshmukh"]
    assert found[0]["owner"] is True and found[0]["source"] == "ai"

async def test_extract_sends_fenced_page_text_and_handles_bad_json():
    # prompt contains fence(...) markers; think_json returning None -> []

async def test_scout_keeps_four(monkeypatch):
    # rule finder returns 1 member, extractor returns 4 → _contacts_from_company considers at most 4

def test_cap_per_company_keeps_top_two():
    ps = [P("a", "c1", 90), P("b", "c1", 70), P("c", "c1", 50), P("d", "c2", 10)]
    assert [p.id for p in cap_per_company(ps, {})] == ["a", "b", "d"]
    assert [p.id for p in cap_per_company(ps, {"c1": 1})] == ["a", "d"]
```

- [ ] **Step 2: Run**: `pytest tests/test_people_ai.py tests/test_writer_company_cap.py -v` → FAIL (imports)

- [ ] **Step 3: Implement**
  - `MAX_CONTACTS_PER_COMPANY = 4`.
  - `extract_people`: one `brain.think_json(prompt, agent="scout", task="extract_people")` with `prompts/people_extract.md` (asks for a JSON array of `{name, title}` for owner/founder/director, marketing, sales and operations heads, at most `need`), page text via `people.page_lines` joined, each page wrapped by `fence(text, url)`, total capped at 12,000 chars. Keep an item only if `people.split_person_name(name)` succeeds and `on_page` finds it; `owner = people.is_owner_title(title)`, `rank = people.owner_rank(title, owner)`.
  - `_scrape_team_page`: after the existing finders, if fewer than 4 people were found and `self.brain.paused_reason == ""`, append `extract_people(..., need=4 - len(found))` results not already present (by lowercased full name), then sort by rank.
  - writer: after the colleague filter, build `already = {cid: await state.count_written_at_company(cid)}` for the companies present and apply `cap_per_company`.

- [ ] **Step 4: Run**: same command plus `pytest tests/test_scout*.py tests/test_writer*.py -q` → PASS

- [ ] **Step 5: Commit**

```bash
git add sellbird/collectors/people_ai.py prompts/people_extract.md sellbird/agents/scout.py sellbird/agents/writer.py sellbird/state.py tests/test_people_ai.py tests/test_writer_company_cap.py
git commit -m "feat: up to 4 decision-makers with verified AI top-up; email top 2 per company"
```

---

### Task 4: New free homepage signals

**Files:**
- Modify: `sellbird/collectors/profile.py` (patterns + `add(...)` next to `NO_ONLINE_BOOKING`, ~line 1176), `sellbird/signals.py` (4 catalog entries, `category: "profile"`, `value_type: "bool"`, `cost_note: "free (homepage HTML)"`), `sellbird/dashboard.py` (list at ~line 2690)
- Test: `tests/test_contact_gaps.py`

**Interfaces:**
- Produces: `def contact_gaps(home_html: str) -> dict[str, int]` in `profile.py` returning exactly the keys `NO_WHATSAPP_BUTTON`, `NO_CHAT_WIDGET`, `NO_INSTAGRAM_LINK`, `NOT_MOBILE_FRIENDLY` with 1 (gap) or 0.

- [ ] **Step 1: Write the failing tests**

```python
def test_whatsapp_links_count_as_present():
    for html in ('<a href="https://wa.me/919800000000">', '<a href="https://api.whatsapp.com/send?phone=91">'):
        assert contact_gaps(html)["NO_WHATSAPP_BUTTON"] == 0

def test_chat_widgets_detected():
    for src in ("embed.tawk.to", "widget.intercom.io", "js.driftt.com", "client.crisp.chat",
                "static.zdassets.com", "wati.io", "interakt"):
        assert contact_gaps(f'<script src="https://{src}/x.js">')["NO_CHAT_WIDGET"] == 0

def test_instagram_profile_link_but_not_share_or_cdn():
    assert contact_gaps('<a href="https://instagram.com/brand">')["NO_INSTAGRAM_LINK"] == 0
    assert contact_gaps('<img src="https://scontent.cdninstagram.com/x.jpg">')["NO_INSTAGRAM_LINK"] == 1

def test_viewport_meta_means_mobile_friendly():
    assert contact_gaps('<meta name="viewport" content="width=device-width">')["NOT_MOBILE_FRIENDLY"] == 0
    assert contact_gaps("<html></html>") == {"NO_WHATSAPP_BUTTON": 1, "NO_CHAT_WIDGET": 1,
                                             "NO_INSTAGRAM_LINK": 1, "NOT_MOBILE_FRIENDLY": 1}

def test_catalog_has_the_new_codes():
    codes = {s["code"] for s in SIGNALS}
    assert {"NO_WHATSAPP_BUTTON", "NO_CHAT_WIDGET", "NO_INSTAGRAM_LINK", "NOT_MOBILE_FRIENDLY"} <= codes
```

- [ ] **Step 2: Run**: `pytest tests/test_contact_gaps.py -v` → FAIL

- [ ] **Step 3: Implement** `contact_gaps` with case-insensitive regexes (WhatsApp: `wa\.me/|api\.whatsapp\.com|web\.whatsapp\.com`; Instagram: `instagram\.com/(?!p/|reel/|share)[A-Za-z0-9_.]+`), then `for code, num in contact_gaps(home).items(): add(code, num=num)` after the booking line. Do not add these to `site_facts.py` (they must never be stated as facts in an email).

- [ ] **Step 4: Run**: `pytest tests/test_contact_gaps.py tests/test_collectors_profile.py tests/test_dashboard_signals.py -q` → PASS

- [ ] **Step 5: Commit**

```bash
git add sellbird/collectors/profile.py sellbird/signals.py sellbird/dashboard.py tests/test_contact_gaps.py
git commit -m "feat: WhatsApp, chat widget, Instagram and mobile homepage signals"
```

---

### Task 5: One Scaleyze service per email

**Files:**
- Create: `sellbird/service_match.py`
- Modify: `sellbird/agents/writer.py` (both prompt builders, after `prompt += offer_block(self.config)` at ~line 614 and the sequence builder ~line 711)
- Test: `tests/test_service_match.py`

**Interfaces:**
- Consumes: observation codes from Task 4 and existing `RUNNING_GOOGLE_ADS`, `RUNNING_META_ADS`, `NO_ONLINE_BOOKING`, `NO_WEBSITE`, `SITE_PAGE_COUNT`, `BLOG_STALE`; `company.signals` entries with `type == "hiring"`.
- Produces:
  - `def pick_service(current: dict[str, float | None], signals: list[dict]) -> tuple[str, str] | None` → `(service, reason)`
  - `async def service_line(state, company_id: str, company) -> str` → prompt block or ""

- [ ] **Step 1: Write the failing tests** (rules are checked in this order; first match wins)

```python
def test_ads_without_instant_contact_get_chatbot():
    s = pick_service({"RUNNING_META_ADS": 1, "NO_WHATSAPP_BUTTON": 1, "NO_CHAT_WIDGET": 1}, [])
    assert s[0] == "AI chatbot and instant lead follow-up"

def test_hiring_admin_roles_get_automation():
    for role in ("Receptionist", "Telecaller", "Data Entry Operator", "Customer Support Executive"):
        assert pick_service({}, [{"type": "hiring", "detail": role}])[0] == "Automation or an AI agent for that role"

def test_no_or_weak_site_gets_website():
    assert pick_service({"NO_WEBSITE": 1}, [])[0] == "Website design and build"
    assert pick_service({"NOT_MOBILE_FRIENDLY": 1}, [])[0] == "Website design and build"
    assert pick_service({"SITE_PAGE_COUNT": 3}, [])[0] == "Website design and build"

def test_no_instagram_gets_social():
    assert pick_service({"NO_INSTAGRAM_LINK": 1}, [])[0] == "Social media management"

def test_big_site_gets_data_tools():
    assert pick_service({"SITE_PAGE_COUNT": 400}, [])[0] == "Scraping, data and custom AI tools"

def test_nothing_known_returns_none():
    assert pick_service({}, []) is None

async def test_service_line_wording():
    line = await service_line(state_with({"NO_WEBSITE": 1}), "c1", company=None)
    assert "Offer only this one service" in line and "Website design and build" in line
    assert "do not tell them" in line.lower()  # never claim the gap as fact
```

- [ ] **Step 2: Run**: `pytest tests/test_service_match.py -v` → FAIL

- [ ] **Step 3: Implement** the ordered rules: ads (Google or Meta) and (WhatsApp or chat gap) → chatbot; hiring role matching `reception|telecall|data entry|support|back office|admin|calling` → automation; `NO_WEBSITE` or `NOT_MOBILE_FRIENDLY` or `0 < SITE_PAGE_COUNT <= 5` or `BLOG_STALE >= 365` → website; `NO_INSTAGRAM_LINK` → social; `SITE_PAGE_COUNT >= 200` → data tools. `service_line` reads `state.get_observations(company_id=..., latest_only=True, limit=500)` the way `site_facts.py` does and returns `"\n\n## The offer for this email\nOffer only this one service: {service}. Why it fits: {reason}. Base the pitch on it, but do not tell them something is missing from their site; automated checks can be wrong.\n"`. Writer appends it when non-empty.

- [ ] **Step 4: Run**: `pytest tests/test_service_match.py tests/test_writer*.py -q` → PASS

- [ ] **Step 5: Commit**

```bash
git add sellbird/service_match.py sellbird/agents/writer.py tests/test_service_match.py
git commit -m "feat: pick one Scaleyze service per email from site signals"
```

---

### Task 6: Mumbai search terms and Scaleyze offer

**Files:**
- Modify: `sellbird/collectors/discover.py` (`OpenStreetMap.TAG_MAP`)
- Create: `sellbird.local.yaml` (gitignored — check `.gitignore`; if it is tracked, write `docs/scaleyze.local.example.yaml` instead and copy it)
- Test: `tests/test_discover.py` (add one test)

**Interfaces:**
- Produces: `OpenStreetMap()._tags(term)` resolves the Mumbai terms below.

- [ ] **Step 1: Write the failing test**

```python
@pytest.mark.parametrize("term,tag", [
    ("clinic", "amenity=clinic"), ("real estate agent", "office=estate_agent"),
    ("coaching institute", "amenity=college"), ("interior designer", "shop=interior_decoration"),
    ("travel agency", "shop=travel_agency"), ("car dealer", "shop=car"),
    ("gym", "leisure=fitness_centre"), ("salon", "shop=hairdresser"), ("salon", "shop=beauty"),
    ("wedding planner", "office=event_management"),
])
def test_mumbai_terms_map_to_osm_tags(term, tag):
    assert tag in D.OpenStreetMap()._tags(term)
```

- [ ] **Step 2: Run**: `pytest tests/test_discover.py -k mumbai -v` → FAIL

- [ ] **Step 3: Implement** — add keys `"clinic"`, `"real estate"`, `"coaching"` (`amenity=college`, `office=educational_institution`), `"interior"`, `"travel agen"`, `"car dealer"`, `"gym"` (`leisure=fitness_centre`), `"salon"` (`shop=hairdresser`, `shop=beauty`), `"wedding"` (`office=event_management`, `shop=wedding`). Keep new keys after the existing ones so current matches don't change. Write the offer file: product name Scaleyze, description from the spec's intent, key benefits = the five services from `service_match.py`, persona Rohit, tone "plain, short, Mumbai business English", `brain: {provider: gemini, model: ""}`, discovery location "Mumbai, India".

- [ ] **Step 4: Run**: `pytest -q` (full suite) → PASS

- [ ] **Step 5: Commit**

```bash
git add sellbird/collectors/discover.py tests/test_discover.py   # plus the example yaml if tracked
git commit -m "feat: Mumbai OSM terms and Scaleyze offer"
```

---

### Task 7: Manual smoke run (no sending)

- [ ] `pip install -e .` in a venv; put a free key in `.env` as `GEMINI_API_KEY`.
- [ ] `sellbird status` → shows Gemini; with `model: ""` it lists free models — pick a Flash one into `sellbird.local.yaml`.
- [ ] `sellbird sending pause`, then `sellbird discover` for "dentist" in Mumbai → companies appear.
- [ ] `sellbird run` for one cycle → profiles show the new signals; a company shows up to 4 contacts; drafts in Outbox name one service each.
- [ ] Record results in the fork's `CHANGELOG.md` under an "Unreleased (Scaleyze fork)" heading.
