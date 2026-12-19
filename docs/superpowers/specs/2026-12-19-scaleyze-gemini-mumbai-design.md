# Scaleyze lead engine: Gemini brain, 4 decision-makers, Mumbai first

Date: 2026-12-19 · Fork: github.com/Rohit7008/sellbird · Status: approved by Rohit 2026-12-19

## Intent

A local app on Rohit's laptop that finds clients for **Scaleyze**, a Mumbai agency that does every tech service: automation, scraping, AI tools, chatbots, agentic systems, websites and social media. It starts with Mumbai and can widen to any city or country later. The fork's existing dashboard is the app. **Everything must run at zero cost.**

## Goals

1. **Gemini as a third AI option** next to Claude and Codex: `brain.provider: gemini`, `GEMINI_API_KEY` in `.env`, free-tier models only.
2. **Up to 4 decision-makers per company** (owner/founder/director, marketing, sales, operations). Gemini reads the About, Team and Contact pages when the rule-based finder finds fewer than 4.
3. **One service per email:** the strongest signal on the prospect's own site picks the single Scaleyze service the email offers.
4. **Mumbai first** through the free OpenStreetMap source, with Scaleyze's offer written into `sellbird.local.yaml`.
5. **New free signals:** NO_WHATSAPP_BUTTON, NO_CHAT_WIDGET, NO_INSTAGRAM_LINK, NOT_MOBILE_FRIENDLY.

## Non-goals (for now)

- Bulk global import from OSM country files. Any city by name already works.
- A separate frontend, hosting or user logins.
- Paid sources (DataForSEO, Hunter, paid Gemini, warmup tools), LinkedIn scraping, and cold WhatsApp.

## Anti-goals

- Emailing all 4 people at one company. Ranks 1–2 get the sequence; ranks 3–4 are stored as fallbacks.
- One email listing every service.
- Gemini taking actions. It returns text only. Approving and sending stay manual.

## Constraints

- **Zero cost.** Gemini free tier, which has per-minute and per-day request limits, so the app must pause on HTTP 429 and resume, never fail loudly. OSM is the free source. Reoon's free tier (600 checks/month) is the address checker.
- On the free tier, Google may use prompts (which include prospects' names and emails) to improve its products. Accepted by Rohit.
- Untrusted website text goes through `sellbird/untrusted.py`, and Gemini output is never executed.
- AGPL-3.0: private local use only.
- India DPDP Act: contact details a person published themselves fall outside consent rules (s.3(c)(ii)). Keep the existing opt-out handling. Not legal advice.

## Approaches considered

1. **Change the fork directly (chosen).** Gemini plugs into Brain's existing `transport` seam (`sellbird/brain.py`). The contact limit is one constant (`agents/scout.py`), and the signals extend `signals.py`. Least code; the dashboard already covers the rest.
2. A new Next.js app on Sellbird's JSON API. Rejected: it rebuilds the UI for one user.
3. Plugin only. Rejected: the AI provider and the contact cap can't be changed from a plugin.

## Design

### Gemini provider
- `config.py`: add `"gemini"` to `BRAIN_PROVIDERS`. `brain.model` holds the model ID (default: a free Flash model; `sellbird status` lists what the key can use).
- New `sellbird/gemini.py`: async transport `(prompt, *, agent, task, timeout, expect_json) -> str` over httpx, calling AI Studio `generateContent`. `expect_json` sets `responseMimeType: application/json`. It returns "" on failure and sets `paused_reason` on 429 until the retry time.
- Brain builds that transport when `provider == "gemini"`, so the six call sites don't change.

### 4 decision-makers
- `MAX_CONTACTS_PER_COMPANY = 4`.
- Gemini name extractor: one call over page text already fetched, returning `[{name, title, evidence_url}]`. A name not found word for word in the page text is dropped.
- Writer emails ranks 1–2 only.

### One service per email
- Offer file lists Scaleyze's services, each tied to the signals that justify it:
  - ads running, no booking/WhatsApp/chat → chatbot and instant lead response
  - hiring receptionist/telecaller/data entry → automation or agent
  - no or old or non-mobile site → website
  - no Instagram → social media
  - big catalogue or many listings → scraping or custom AI tool
- The writer prompt gets the top signal and the one matching service.

### Mumbai
- Default searches: Mumbai; clinics, real estate, coaching, interior designers, wedding planners, travel agents, car dealers, gyms, salons (OSM tags extended in `collectors/discover.py`).
- Send window Asia/Kolkata (existing `send_window.py`).

## Testing
- Unit: Gemini transport against a fake HTTP server (ok, JSON mode, 429 pause, timeout, missing key); contact cap of 4; extractor drops invented names; new signals on fixture HTML; offer matching.
- The full existing suite stays green.
- Manual: one Mumbai run through to drafts, nothing sent.

## Risks
- Many Mumbai SMBs use gmail.com or rediffmail addresses; check how the finder and verifier treat free-mail domains.
- Sending: with no budget, the mailbox is a free Gmail account. Cold email from a personal Gmail risks suspension, so keep volume low (start at 10–20 a day) and approve every email.
