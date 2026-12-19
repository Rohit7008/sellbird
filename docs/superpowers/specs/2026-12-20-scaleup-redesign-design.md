# Scaleup web app redesign: design

Date: 2026-12-20. Owner: Rohit (Scaleyze). Status: waiting for Rohit's approval.

## Why

Scaleup is Scaleyze's lead-finding and outreach agent. Today it runs for Rohit; later it is sold as a SaaS to clients in many countries, who will also contact businesses in many countries. The current web app was inherited from the open-source project it was forked from. It is built around setup rather than daily work, splits one decision across several screens, explains itself in long paragraphs, and runs from one 6,000-line script, so every change is risky. Rohit wants a new look, new fonts, a new logo and a new layout that feels made by a person for this product, not generated.

## What success looks like

- Opening the app answers "what needs me today?" in one screen, and each item can be acted on from there (approve a draft, reply, call, WhatsApp).
- One list of businesses replaces the separate People and Companies screens.
- The look is recognisably Scaleyze (logo colours) and does not read as a template.
- The app is pleasant on a phone and on a computer.
- The new front end is split into small files so later SaaS work is safe.

## Non-goals (this project)

- Multi-tenant SaaS (sign-up, workspaces, billing). Planned next, separately.
- New agent abilities shown in the mockups but not built yet: drafts in the recipient's language, sending in the recipient's time zone, searching several countries at once, a self-built email checker, a phone-number scraper. The new screens leave room for them; they are separate projects.
- Renaming internal files (`sellbird.yaml`, `data/sellbird.db`, the Python package). Separate, backed-up step.

## Anti-goals

- Anything that looks like a generic AI/SaaS template: identical rounded cards with soft shadows, gradient washes, glowing dark mode, cream-and-serif, ALL-CAPS eyebrow labels, "·"-joined meta strings, arrows appended to buttons.
- Losing any feature people use today. Every current screen's job must have a home.
- Breaking the running server, the security layers, or the approval rule (nothing sends without approval).

## Decisions Rohit made

| Area | Decision |
|---|---|
| Colours | Only the Scaleyze logo colours: amber `#ffbd59`, violet `#5e17eb`, coral `#ff5757`, plus black `#000`, white `#fff` and neutral greys for lines and secondary text. |
| Volume | "Quiet": white page, thin lines, colour only as small marks with meaning. |
| Fonts | "Engineered": Chakra Petch for the wordmark, headings, numbers and country tags; Figtree for everything you read. |
| Logo | Three rising bars in amber, violet, coral with cut (angled) tops, next to "Scaleup" in Chakra Petch Bold. Capitals version on black for the app icon. |
| Audience | International: clients and the businesses they contact can be in any country. |

Rejected along the way (so the builder does not drift back): bright SaaS cards, dark violet glow, cream editorial serif, the loud painted-block signboard, Mumbai-specific motifs, and the Unbounded, Big Shoulders and Archivo-widths type sets.

## Approaches considered

1. **Rebuild the front end in place, no framework (chosen).** New HTML/CSS and small ES-module JavaScript files in the existing web folder, served by the existing server, calling the existing ~120 API endpoints. No build step, no new dependencies, same security model. Trade-off: we write our own small view helpers.
2. **New React/Vite front end.** Familiar component model, but adds a build pipeline and many dependencies, changes how the server serves files, and is more than this app needs before the SaaS work decides the stack.
3. **Restyle the existing script.** Fastest, but keeps the 6,000-line file and the old screen structure, which is the main problem.

Rohit agreed to approach 1 when it was proposed ("your plan is good").

## Visual system

**Colour roles** (colour always means something):
- Coral: needs you now (drafts waiting, a failure, a reply to answer), and the "what we spotted" mark on a lead.
- Violet: actions and selection (primary buttons, links, active menu item, fit bar).
- Amber: positive or informational accent (replies, the agent running). Never used for text on white.
- Black: text, country tags, strong rules. Greys (`#e3e3e3` lines, `#5c5c5c` secondary text) for everything else.
- Marks are a 3px left edge, a thin bar, or a small filled tag. No large filled colour areas, no gradients, no shadows beyond a 1px outline.

**Type:** Chakra Petch 500/600/700, Figtree 400/500/600/700. Fonts are vendored (served by the app, not a CDN), as today, because the app must work without the network. Fallback `'Noto Sans', sans-serif` for scripts the fonts lack. Sentence case everywhere; no all-caps labels except the logo's capitals version and two-letter country codes.

**The one signature detail:** the cut corner from Chakra Petch, used only on buttons, country tags and the logo bars (a `clip-path` chamfer of about 7px). Nowhere else.

**Shape and spacing:** cards are rare; lists are rows separated by 1px lines. Radius only on the outer frame on phones. 8px spacing grid.

**Country tag:** two-letter ISO code in a small black chamfered tag on every business, derived from its address or location; omitted when unknown, never guessed.

**Dark mode:** keep a dark theme (the current app has one) with the same colour roles. Default follows the device.

**Accessibility:** WCAG AA contrast, visible keyboard focus, reduced motion respected, every action reachable by keyboard.

## Layout and navigation

Computer: fixed left menu, content on the right. Phone: bottom tab bar with Today, Leads, Drafts, Chats, More (More holds Markets and Settings).

Menu counts are in Chakra Petch; a count turns coral when it needs you.

| New section | Replaces today's screens |
|---|---|
| Today | today, agent, stat, activity summary |
| Leads | companies, prospects, person, discover results |
| Drafts | outbox, campaigns |
| Chats | conversations, inbound leads |
| Markets | discover settings, target customer (industries, places, titles), signals |
| Settings | company and offer, inboxes, sending and keys, controls, usage, full activity log, help, appearance |

The menu foot shows agent status in one line, for example "Agent running. Next search in 11 min. 9 of 20 address checks left today."

## Screens

**Today.** Greeting and one sentence about what happened overnight. Three numbers with colour edges: drafts waiting (coral), new businesses (violet), replies (amber). Below, the things that need you, newest first, each with one primary action: Review draft, Reply, or Fix (for a setup problem). If setup is incomplete, the list starts with the next setup step instead of a 9-step checklist.

**Leads.** Heading, one-line summary ("1,284 businesses in 6 countries, best fit first"), filter buttons (country, has phone, has website, draft ready) and search. Table on a computer, rows on a phone. Columns: country tag, business and city, fit (number plus thin violet bar), what we spotted (coral edge) and the pitched service, next step (Review draft, Call, WhatsApp, or a status like "Finding people"). Clicking a business opens its detail.

**Lead detail.** Business name, country, website, phone with Call and WhatsApp links, people found (name, role, email status), what we spotted with evidence links, the service chosen and why, and its drafts and conversation history.

**Drafts.** Queue of drafts waiting for approval. Opening one shows the email (to, from, send time, subject, body) beside a "Why this email" panel: each signal with its evidence, the person and email check result, and the service picked. Actions: Approve and schedule, Edit, Skip this lead. Bulk approve stays available.

**Chats.** Conversations and replies, newest first, with the agent's suggested answer where there is one. Same approval rule.

**Markets.** Where and what to search: places, industries, job titles, and the signals that define a good lead (today's Signals screen), each explained in one plain sentence.

**Settings.** Same fields and save behaviour as today, regrouped.

Copy rules: plain verbs, sentence case, a button says what happens ("Approve and schedule" confirms with "Scheduled"). Empty screens say what to do next. Errors say what went wrong and how to fix it.

## Logo deliverables

SVG mark (three cut-top bars), SVG lockup (mark plus "Scaleup"), capitals lockup on black, favicon (16 and 32 px), app icon (mark on black, 512 px). They replace the current `scaleup-mark.svg` and the inherited `sellbird-signature.svg`.

## Constraints

- Same server, same API endpoints, same security layers: loopback-only dashboard, Bearer token handled by `auth.js`, Origin check, and the Google sign-in gate on the hosted copy (API calls send same-origin cookies). No new third-party requests from the page.
- No build step and no new runtime dependencies: plain HTML, CSS and ES modules.
- Fonts vendored under the web folder with their SIL Open Font License files.
- Front-end files small and focused (aim under 400 lines each).
- Free to run. AGPL licence notices in source stay.

## Rollout

1. Build the new app side by side at `/next` while the current app stays at `/`. Rohit can use both.
2. When every section is done and checked, swap: new app at `/`, old app at `/classic` for a few weeks, then remove it.
3. Deploy to the Oracle server the same way as today (pull, rsync, restart the dashboard).

## Testing

- Existing server and API tests keep passing unchanged, since the API does not change.
- Tests that check the old page's HTML stay with the old app until it is removed. The new app gets its own: it loads, each section renders from the API, approve/skip/edit flows work, an auth failure shows the lock screen, and no "Sellbird" text appears.
- Browser checks at phone and computer widths, light and dark, keyboard only. Screenshots reviewed against the approved mockup (`engineered-screens.html`).

## Left to the builder

File split inside the web folder, the small view helpers, exact spacing values, icon set (simple line icons, vendored, permissive licence), how the country code is parsed from addresses, the table-to-rows breakpoint, and build order (Today, Leads, Drafts first).
