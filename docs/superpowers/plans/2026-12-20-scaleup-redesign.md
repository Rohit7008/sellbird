# Scaleup Web App Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the inherited dashboard with the approved Quiet + Engineered Scaleup app (Today, Leads, Drafts, Chats, Markets, Settings), built beside the old one at `/next` and then swapped in.

**Architecture:** Plain HTML + CSS + ES modules under `sellbird/web/next/`, served by the existing FastAPI `/static` route and a new `/next` page route. Views are pure functions `render*(data) -> string` (unit-tested under node) plus thin `mount*(el)` functions that fetch from the existing API and wire events. The existing `auth.js` is loaded first as a classic script and provides `authFetch`; nothing about auth, the API or the server changes.

**Tech Stack:** Python 3 / FastAPI / pytest (server side, unchanged), vanilla JS ES modules tested with `node --test`, Chakra Petch + Figtree woff2 (SIL OFL), Chrome for visual checks.

**Spec:** `docs/superpowers/specs/2026-12-20-scaleup-redesign-design.md` (approved 2026-12-20). Visual reference: `.superpowers/brainstorm/1426342-1797707890/content/engineered-screens.html`.

## Global Constraints

- Colours only: amber `#ffbd59`, violet `#5e17eb`, coral `#ff5757`, black `#000`, white `#fff`, line grey `#e3e3e3`, secondary text `#5c5c5c`. Coral = needs you; violet = actions/selection; amber = positive/info, never text on white.
- Fonts: Chakra Petch 500/600/700 (wordmark, headings, numbers, country tags), Figtree 400/500/600/700 (reading). Vendored woff2 in `sellbird/web/next/fonts/` with OFL licence files. Fallback `'Noto Sans', sans-serif`.
- Cut-corner chamfer (`clip-path`, 7px) only on buttons, country tags and logo bars.
- No gradients, no shadows beyond a 1px outline, no ALL-CAPS labels (except the capitals logo and 2-letter country codes), no "·"-joined meta strings, no arrows appended to button text. Sentence case.
- No build step, no new runtime dependencies, no third-party requests from the page. Every file under 400 lines.
- Same API endpoints, same auth (`auth.js` Bearer token, Origin check, same-origin cookies). Nothing sends without approval.
- No "Sellbird" text in anything under `sellbird/web/next/`.
- Dark theme with the same roles; default follows `prefers-color-scheme`; override in `localStorage` key `scaleup-theme` (`light|dark|auto`).
- Run Python tests with the private env moved aside (`mv .env /tmp/claude-1000/s/842153373150/scratchpad/env.bak`, then move it back).

## Review Focus

1. API error, 401 or missing token: a view shows the lock screen or an inline error with "Try again", never a blank page or an uncaught exception. (Task 2 `api returns null and calls onLocked on 401`; Task 4 `today renders error state`.)
2. Empty data (fresh install, zero companies or drafts): each section shows a one-line next step, not an empty table. (`*_empty_state` tests in Tasks 4, 5, 7, 8.)
3. Hostile or unusual scraped text: `<script>` in names, Arabic or Devanagari names, 120-character names. Escaped, layout intact. (Task 2 `esc`; Task 5 `leads escapes and keeps unicode`.)
4. Country unknown or ambiguous ("Vasai", "Atlanta, Georgia"): no tag rather than a wrong one. (Task 2 `countryCode is certain or empty`.)
5. Double-click on Approve or a slow network: the action fires once, the button disables while pending and shows the result. (Task 7 `approve disables button and posts once`.)

---

## File Structure

```
sellbird/web/next/
  index.html            shell: head, auth.js (classic), main.js (module), lock screen, #nav #tabs #view
  tokens.css            colour/type/spacing variables, light + dark, @font-face
  base.css              reset, type scale, buttons, tags, rows, tables, forms, focus ring
  layout.css            side menu (computer), tab bar (phone), content area, breakpoints
  logo/                 mark.svg, lockup.svg, lockup-caps.svg, favicon.svg, app-icon.svg
  fonts/                chakra-petch-{500,600,700}.woff2, figtree-variable.woff2, OFL-*.txt
  js/main.js            boot: theme, routes, nav counts, lock handling
  js/api.js             api(), post(), onLocked()
  js/dom.js             esc(), raw(), h``, safeHref()
  js/format.js          countryCode(), relTime(), plural()
  js/router.js          views map, route(), navigate(), current()
  js/nav.js             renderNav(), renderTabs()
  js/views/today.js     renderToday(), mountToday()
  js/views/leads.js     filterLeads(), renderLeads(), mountLeads()
  js/views/lead.js      renderLead(), mountLead()
  js/views/drafts.js    renderDrafts(), renderDraft(), approve(), mountDrafts(), mountDraft()
  js/views/chats.js     renderChats(), mountChats()
  js/views/markets.js   renderMarkets(), mountMarkets()
  js/views/settings.js  renderSettings(), mountSettings()
  js/views/tools.js     never-email list, mentions, social, texting, activity (ported old tabs)
tests/web_next/*.test.mjs     node --test unit tests
tests/test_dashboard_next.py  pytest: routes, static files, fonts, no-Sellbird, coverage map
sellbird/dashboard.py         GET /next (Task 1); route swap (Task 12)
```

Node test command throughout: `node --test tests/web_next/` (passing output ends with `# fail 0`).

---

### Task 1: `/next` route, fonts, tokens and logo

**Files:**
- Create: `sellbird/web/next/index.html`, `tokens.css`, `base.css`, `layout.css`, `logo/*.svg`, `fonts/*`
- Modify: `sellbird/dashboard.py` (add `/next` beside `@app.get("/")`)
- Test: `tests/test_dashboard_next.py`

**Interfaces:**
- Produces: `GET /next`; assets under `/static/next/...`; CSS variables `--am --vi --co --ink --paper --line --mute --f-head --f-body`; classes `.cut .btn .btn-ghost .tag-cc .row .mark-co .mark-vi .mark-am .clamp`.

- [ ] **Step 1: Write the failing tests** (reuse the `env`/`client` fixture pattern from `tests/test_dashboard_companies.py`; `WEB = Path(dash.WEB_DIR)`):

```python
def test_next_serves_the_new_shell(client):
    r = client.get("/next")
    assert r.status_code == 200
    assert '<script src="/static/auth.js"></script>' in r.text
    assert '<script type="module" src="/static/next/js/main.js"></script>' in r.text
    assert "Scaleup" in r.text and "sellbird" not in r.text.lower()

def test_next_fonts_are_vendored_with_licences():
    root = WEB / "next" / "fonts"
    for f in ("chakra-petch-500.woff2", "chakra-petch-600.woff2", "chakra-petch-700.woff2",
              "figtree-variable.woff2", "OFL-ChakraPetch.txt", "OFL-Figtree.txt"):
        assert (root / f).is_file(), f

def test_next_page_makes_no_third_party_requests(client):
    text = client.get("/next").text + (WEB / "next" / "tokens.css").read_text()
    assert "fonts.googleapis" not in text
    assert "https://" not in text.replace("https://www.w3.org", "")
```

- [ ] **Step 2: Run** `.venv/bin/python -m pytest -q tests/test_dashboard_next.py` → FAIL (404, missing files).
- [ ] **Step 3: Add the route** `dashboard_next()` returning `(WEB_DIR / "next" / "index.html").read_text(encoding="utf-8")`.
- [ ] **Step 4: Vendor fonts.** Fetch from the google/fonts GitHub repo `ofl/chakrapetch/ChakraPetch-{Medium,SemiBold,Bold}.ttf`, `ofl/figtree/Figtree[wght].ttf` and each `OFL.txt` into a throwaway scratch folder; convert in a throwaway venv with `pip install fonttools brotli` and `pyftsubset <ttf> --unicodes='U+0000-024F,U+1E00-1EFF,U+2000-206F,U+20A0-20CF' --flavor=woff2 --output-file=<name>.woff2`.
- [ ] **Step 5: Write the CSS, logo and shell** from the visual reference. Logo mark: three bars 9px wide, heights 14/21/28, gap 3px, amber/violet/coral, each clipped `polygon(0 3px,100% 0,100% 100%,0 100%)`; lockup = mark + "Scaleup" in Chakra Petch 700; `lockup-caps.svg` = mark + "SCALEUP" on black; favicon and 512px app icon = mark only (icon on black). Shell holds `#lock` (hidden), `#nav`, `#tabs`, `#view`, favicon link.
- [ ] **Step 6: Run tests** → PASS. Open `http://127.0.0.1:5555/next` in Chrome: empty shell, logo, fonts load from `/static/next/fonts`.
- [ ] **Step 7: Commit** `git add sellbird/web/next sellbird/dashboard.py tests/test_dashboard_next.py && git commit -m "feat(next): new shell, fonts, tokens and logo at /next"`

---

### Task 2: Core modules (api, dom, format, router)

**Files:** Create `sellbird/web/next/js/{api,dom,format,router}.js`; Test `tests/web_next/core.test.mjs`

**Interfaces:**
- Produces:
  - `api(path: string, opts?: RequestInit) -> Promise<object|null>` via `globalThis.authFetch`; 401/403/503 → calls the `onLocked` hook and returns `null`; network error or non-OK GET → `null`; non-OK POST → `{success:false, ...body}`.
  - `onLocked(fn: (status: number, message: string) => void) -> void`
  - `post(path: string, body?: object) -> Promise<object|null>`
  - `esc(value) -> string`, `raw(html: string) -> {html}`, `` h`...` -> string `` (escapes values unless `raw`), `safeHref(url: string) -> string` (http, https, mailto, tel only; same rules as the old `app.js` `safeHref`).
  - `countryCode(location: string) -> string` (ISO alpha-2 or `''`), `relTime(iso: string, now?: Date) -> string`, `plural(n: number, one: string, many: string) -> string`.
  - `views: Record<string, (el: HTMLElement, params: object) => void>`, `navigate(hash: string)`, `current() -> {name: string, params: object}`, `startRouter(el: HTMLElement)`. Routes: `#today` (default), `#leads`, `#lead/<id>`, `#drafts`, `#draft/<id>`, `#chats`, `#markets`, `#settings`, `#settings/<section>`.

- [ ] **Step 1: Write the failing tests**

```js
import test from 'node:test'; import assert from 'node:assert/strict';
import { esc, h, raw, safeHref } from '../../sellbird/web/next/js/dom.js';
import { countryCode, plural, relTime } from '../../sellbird/web/next/js/format.js';
import { api, onLocked } from '../../sellbird/web/next/js/api.js';

test('esc escapes markup and keeps unicode', () => {
  assert.equal(esc('<script>"x"&\'y\''), '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;');
  assert.equal(esc('مطعم النور मुंबई'), 'مطعم النور मुंबई');
  assert.equal(esc(null), '');
});
test('h escapes values unless raw', () => {
  assert.equal(h`<b>${'<i>'}</b>${raw('<br>')}`, '<b>&lt;i&gt;</b><br>');
});
test('safeHref refuses script urls', () => {
  for (const u of ['javascript:alert(1)', ' JaVaScRiPt:x', 'data:text/html,x', '//evil.example'])
    assert.equal(safeHref(u), '');
  assert.equal(safeHref('tel:+919800000001'), 'tel:+919800000001');
});
test('countryCode is certain or empty', () => {
  assert.equal(countryCode('Mumbai, India'), 'IN');
  assert.equal(countryCode('Mumbai, Maharashtra'), 'IN');
  assert.equal(countryCode('Austin, Texas'), 'US');
  assert.equal(countryCode('Berlin, Germany'), 'DE');
  assert.equal(countryCode('Dubai, United Arab Emirates'), 'AE');
  assert.equal(countryCode('Leeds, United Kingdom'), 'GB');
  assert.equal(countryCode('Vasai'), '');
  assert.equal(countryCode('Atlanta, Georgia'), '');
  assert.equal(countryCode(''), '');
});
test('plural formats thousands', () => {
  assert.equal(plural(1, 'draft', 'drafts'), '1 draft');
  assert.equal(plural(1284, 'business', 'businesses'), '1,284 businesses');
});
test('relTime', () => {
  const now = new Date('2026-12-20T10:00:00Z');
  assert.equal(relTime('2026-12-20T09:55:00Z', now), '5 min ago');
  assert.equal(relTime('2026-12-19T09:00:00Z', now), 'yesterday');
});
test('api returns null and calls onLocked on 401', async () => {
  let seen = null; onLocked((s) => { seen = s; });
  globalThis.authFetch = async () => new Response('{}', { status: 401 });
  assert.equal(await api('/api/today'), null);
  assert.equal(seen, 401);
});
```

- [ ] **Step 2: Run** `node --test tests/web_next/` → FAIL (modules missing).
- [ ] **Step 3: Implement.** `countryCode`: take the last comma part, trimmed and lower-cased; look it up in a country-name table with common aliases (about 80 countries: UK, USA, UAE, Deutschland, …); else in unambiguous region tables (US states except Georgia, Indian states and union territories, UAE emirates, German Länder, England/Scotland/Wales/Northern Ireland); else `''`.
- [ ] **Step 4: Run** → `# fail 0`.
- [ ] **Step 5: Commit** `feat(next): api, dom, format and router modules`.

---

### Task 3: App frame (menu, tabs, lock screen, theme)

**Files:** Create `sellbird/web/next/js/{main,nav}.js`; Test `tests/web_next/nav.test.mjs`

**Interfaces:**
- Consumes: Task 2 `api`, `onLocked`, `views`, `startRouter`, `h`, `plural`.
- Produces: `renderNav(counts: {leads: number, drafts: number, chats: number}, active: string, status: {running: boolean, line: string}) -> string`; `renderTabs(counts, active) -> string`. Each view module registers itself (`views.today = mountToday`); `main.js` imports every view module.

- [ ] **Step 1: Write the failing tests**

```js
test('nav marks the active section and colours counts that need you', () => {
  const html = renderNav({ leads: 1284, drafts: 7, chats: 0 }, 'leads', { running: true, line: 'Agent running.' });
  assert.match(html, /aria-current="page"[^>]*>Leads/);
  assert.match(html, /class="count need">7</);
  assert.doesNotMatch(html, /class="count need">0</);
  assert.match(html, /1,284/);
  for (const s of ['Today', 'Leads', 'Drafts', 'Chats', 'Markets', 'Settings']) assert.match(html, new RegExp(`>${s}<`));
});
test('tabs show five items with More last', () => {
  const html = renderTabs({ leads: 1, drafts: 0, chats: 0 }, 'today');
  assert.deepEqual([...html.matchAll(/data-tab="(\w+)"/g)].map(m => m[1]), ['today', 'leads', 'drafts', 'chats', 'more']);
});
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Counts from `/api/today` (drafts waiting, replies) and `/api/companies` length; status line from `/api/sellbird/status` and `/api/limits`; refresh every 60 s while the page is visible. Lock screen messages ported from the old `app.js` `lockIfRefused` (503 server token problem, used sign-in link, rejected token, no token). Theme from `localStorage['scaleup-theme']` sets `data-theme` on `<html>`.
- [ ] **Step 4: Run** → pass; Chrome at 1280px (side menu) and 390px (tab bar).
- [ ] **Step 5: Commit** `feat(next): app frame, navigation, lock screen and theme`.

---

### Task 4: Today

**Files:** Create `sellbird/web/next/js/views/today.js`; Test `tests/web_next/today.test.mjs`

**Interfaces:**
- Consumes: `/api/today` (shape in `get_today()`, `sellbird/dashboard.py:4119`), `/api/setup-status`, `/api/company` (`persona.name`).
- Produces: `renderToday(data: {name: string, overnight: {found: number, countries: number}, counts: {drafts: number, found: number, replies: number}, items: Array<{kind: 'draft'|'reply'|'setup', id: string, title: string, cc: string, text: string, hash?: string}>} | null, error?: string) -> string`; `mountToday(el)` maps API JSON into that shape.

- [ ] **Step 1: Failing tests:** `today shows three numbers with the right marks` (drafts `mark-co`, found `mark-vi`, replies `mark-am`); `today item has one primary action per kind` (draft "Review draft" → `#draft/<id>`, reply "Reply" → `#chats`, setup "Fix" → its `hash`); `today_empty_state` (no items → "Nothing needs you right now."); `today renders error state` (`renderToday(null, 'Could not load')` has a "Try again" button).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Greeting by local hour: "Good morning/afternoon/evening, {name}". If setup is incomplete, the next setup step is the first item.
- [ ] **Step 4: Run** → pass; Chrome check against the phone mockup.
- [ ] **Step 5: Commit** `feat(next): Today`.

---

### Task 5: Leads

**Files:** Create `sellbird/web/next/js/views/leads.js`; Test `tests/web_next/leads.test.mjs`

**Interfaces:**
- Consumes: `/api/companies` rows (`id, name, domain, website, phone, location, industry, fit, fit_reasons, register_status, register_why, contact_count, created_at`).
- Produces: `filterLeads(rows, f: {country: string, hasPhone: boolean, hasWebsite: boolean, draftReady: boolean, q: string}) -> rows`; `renderLeads(rows, f, page: number) -> string` (50 per page); `phoneLinks(phone: string) -> string`; `mountLeads(el)`.

- [ ] **Step 1: Failing tests:** `leads columns` (country tag, name + city, fit number and bar width `NN%`, spotted with `mark-co`, next step); `leads filters by country and phone`; `leads_empty_state` ("No businesses yet. Set where to search in Markets." linking `#markets`); `leads escapes and keeps unicode` (`<img src=x onerror=1>` escaped, Arabic name unchanged, 120-char name row has `clamp`); `leads paginates at 50`; `phoneLinks gives call and WhatsApp` (`tel:+919800000001` and `https://wa.me/919800000001`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** Country filter buttons: "All countries" plus the 5 most common codes present. "What we spotted" = first `fit_reasons` entry; next step from `register_status`. Search matches name, domain, location.
- [ ] **Step 4: Run** → pass; Chrome with live data (600+ rows): first paint under 1 s.
- [ ] **Step 5: Commit** `feat(next): Leads with filters`.

---

### Task 6: Lead detail

**Files:** Create `sellbird/web/next/js/views/lead.js`; Test `tests/web_next/lead.test.mjs`

**Interfaces:** Consumes `/api/companies/{id}/profile`, `/api/companies/{id}/contacts`. Produces `renderLead(company, profile, contacts) -> string`, `mountLead(el, id)`; uses Task 5 `phoneLinks`.

- [ ] **Step 1: Failing tests:** `lead shows contact links` (website through `safeHref`, phone through `phoneLinks`); `lead lists people with email status`; `lead lists spotted signals with evidence links` (from `profile.observations`); `lead with no contacts says so` ("No people found yet.").
- [ ] **Step 2–4:** run (FAIL), implement, run (pass), Chrome check.
- [ ] **Step 5: Commit** `feat(next): lead detail`.

---

### Task 7: Drafts (queue and review)

**Files:** Create `sellbird/web/next/js/views/drafts.js`; Test `tests/web_next/drafts.test.mjs`

**Interfaces:**
- Consumes: `GET /api/outbox` (`get_outbox_api`, `sellbird/dashboard.py:2773`), `POST /api/outbox/{id}/approve`, `POST /api/outbox/{id}/edit` with `{subject, body}`, `POST /api/outbox/{id}/reject`, `POST /api/outbox/approve-all`, `GET /api/prospects/{id}`, `POST /api/sending/resume`.
- Produces: `renderDrafts(outbox) -> string`, `renderDraft(item, prospect) -> string`, `approve(id: string, button: HTMLButtonElement) -> Promise<void>`, `mountDrafts(el)`, `mountDraft(el, id)`.

- [ ] **Step 1: Failing tests:** `draft review shows to, send time, subject, body and why panel`; `why panel lists signals, person and service`; `drafts_empty_state` ("No drafts waiting. New ones appear here after the agent writes them."); `approve disables button and posts once` (stub `authFetch` counting calls; two rapid `approve()` calls → one POST; button disabled during the request; label "Scheduled" on success; error text on `{success:false}`); `sending paused banner` (paused mode shows "Sending is paused. Approved emails wait until you resume." with a Resume button).
- [ ] **Step 2–4:** run (FAIL), implement, run (pass), Chrome check against the draft mockup. Approve a real draft only with Rohit watching.
- [ ] **Step 5: Commit** `feat(next): Drafts queue and review`.

---

### Task 8: Chats

**Files:** Create `sellbird/web/next/js/views/chats.js`; Test `tests/web_next/chats.test.mjs`

**Interfaces:** Consumes `GET /api/conversations?awaiting=true|false`, `POST /api/conversations/{id}/status`, `GET /api/leads`, `POST /api/leads/{id}/answer`, `POST /api/leads/{id}/dismiss`. Produces `renderChats(convos, leads) -> string`, `mountChats(el)`.

- [ ] **Step 1: Failing tests:** `chats lists newest first with awaiting marked coral`; `suggested answer shown with Approve`; `chats_empty_state` ("No replies yet.").
- [ ] **Step 2–5:** run, implement, run, Chrome check, commit `feat(next): Chats`.

---

### Task 9: Markets

**Files:** Create `sellbird/web/next/js/views/markets.js`; Test `tests/web_next/markets.test.mjs`

**Interfaces:** Consumes `GET/POST /api/company` (`icp.industries`, `icp.geography`, `icp.titles`, `icp.company_size`), `GET /api/signals`, `POST /api/signals/status`, `POST /api/discover/run`, `POST /api/discover/stop`, `GET /api/live-status`. Produces `renderMarkets(company, signals, live) -> string`, `mountMarkets(el)`.

- [ ] **Step 1: Failing tests:** `markets shows places, industries, titles as editable lists`; `signals grouped with one-line explanations and on/off state`; `paid signals show their cost and stay off unless switched on`; `save posts only icp fields`.
- [ ] **Step 2–5:** run, implement, run, Chrome check (save a harmless change, then revert it), commit `feat(next): Markets`.

---

### Task 10: Settings and tools

**Files:** Create `sellbird/web/next/js/views/settings.js`, `sellbird/web/next/js/views/tools.js`; Test `tests/web_next/settings.test.mjs`, `tests/test_dashboard_next.py`

**Interfaces:** Consumes `GET /api/settings`, `POST /api/settings/env`, `GET/POST /api/offer`, `GET/POST /api/company`, `GET/POST /api/sending-mode`, `POST /api/sending/{action}`, `GET /api/usage`, `GET /api/activity`, `GET/POST /api/suppressions` (+ remove, CSV), `GET /api/mentions`, `GET /api/social`, `GET /api/texting`, `GET /api/agents/connect`. Produces `renderSettings(section: string, data: object) -> string`, `mountSettings(el, section)`; sections `company inboxes keys controls usage activity never-email mentions social texting help appearance`.

- [ ] **Step 1: Failing tests:** `settings lists every section`; `keys form never echoes a saved secret` (saved key shows "Saved" and a Replace button, input empty); `controls show pause and daily limit`; `appearance writes scaleup-theme`.
- [ ] **Step 2: Failing coverage test** `test_every_old_page_has_a_home` in `tests/test_dashboard_next.py`: a dict from each old page id (`today agent person stat log signals discover companies prospects campaigns outbox conversations activity inboxes usage settings company controls`) to a new route hash; assert each hash's route name appears in `sellbird/web/next/js/router.js`.
- [ ] **Step 3–5:** implement, run both suites, Chrome check each section, commit `feat(next): Settings and tools`.

---

### Task 11: Quality pass

**Files:** Modify `sellbird/web/next/**` as needed; Test `tests/test_dashboard_next.py`

- [ ] **Step 1: Failing tests:** `test_no_sellbird_text_in_next` (no case-insensitive "sellbird" in any file under `sellbird/web/next/`); `test_next_files_under_400_lines`; `test_no_uppercase_transform_in_next_css`.
- [ ] **Step 2: Run** → fix until pass.
- [ ] **Step 3: Visual check in Chrome** at 390px and 1280px, light and dark, keyboard only (Tab from Today to a draft's Approve). Save screenshots to `/tmp/claude-1000/s/842153373150/scratchpad/next-*.png`, compare with `engineered-screens.html`, fix contrast (white on violet/coral at ≥14px bold; no amber text on white).
- [ ] **Step 4: Full suites:** `node --test tests/web_next/` and `.venv/bin/python -m pytest -q -p no:warnings tests/` (env moved aside) → all pass.
- [ ] **Step 5: Commit** `chore(next): quality pass`.

---

### Task 12: Swap and deploy (ask Rohit first)

**Files:** Modify `sellbird/dashboard.py`; tests that fetch the old page at `/` (`tests/test_dashboard_frame.py` and other `client.get("/")` callers) move to `/classic`.

- [ ] **Step 1: Failing test** `test_root_serves_new_app_and_classic_keeps_old`: `GET /` contains `/static/next/js/main.js`; `GET /classic` contains `/static/app.js`; `GET /next` still works.
- [ ] **Step 2: Implement** the route swap; repoint old-frame tests to `/classic`.
- [ ] **Step 3: Run** both full suites → pass.
- [ ] **Step 4: Deploy:** `git push`; on the server `cd /opt/scaleup/src && sudo -u scaleup git pull -q && sudo rsync -a --exclude .git --exclude .env --exclude sellbird.local.yaml --exclude data --exclude skills/product_knowledge.md /opt/scaleup/src/ /opt/scaleup/ && sudo chown -R scaleup: /opt/scaleup && sudo systemctl restart scaleup-dashboard`. Check `https://130-210-47-141.sslip.io/` (new app after Google sign-in) and `/classic` (old app).
- [ ] **Step 5: Commit** `feat: Scaleup redesign is the default app; old one at /classic`.
