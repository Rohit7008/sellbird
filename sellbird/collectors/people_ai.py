"""Find more decision-makers on a company's own pages with one model call.

The rule-based finder (people.py) is exact but misses people written in ways
it doesn't parse. When it finds fewer than the Scout wants, the model reads
the same page text and names owners and heads of marketing, sales and
operations. A model can invent people, so every name it returns must appear
on a fetched page, word for word apart from case and spacing; anything else
is dropped. Only full names (first and last) are kept: an email address
can't be worked out from a first name alone.
"""

import logging
import re
import unicodedata

from sellbird.collectors import people
from sellbird.untrusted import UNTRUSTED_RULE, fence

logger = logging.getLogger("sellbird.people_ai")

MAX_PROMPT_CHARS = 12_000

PROMPT = """You find the decision-makers a small business names on its own website.

{rule}

From the pages below, list up to {need} people who run the business or lead
marketing, sales or operations: owner, founder, director, partner, CEO,
managing director, head or manager of marketing, sales, growth or operations.
Skip patients, customers, testimonials, junior staff and people from other
companies. Use each name exactly as the page writes it.

Respond ONLY with a JSON array: [{{"name": "First Last", "title": "their title"}}]
Return [] if the pages name nobody like that.

{pages}"""


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", text)).strip().casefold()


def _page_text(html: str) -> str:
    return "\n".join(people.page_lines(html))


def on_page(full_name: str, pages: list[tuple[str, str]]) -> str:
    """The URL of the first page whose text contains ``full_name``, or ""."""
    wanted = _norm(full_name)
    if not wanted:
        return ""
    for url, html in pages:
        if wanted in _norm(_page_text(html)):
            return url
    return ""


def _prompt(pages: list[tuple[str, str]], need: int) -> str:
    blocks, used = [], 0
    for url, html in pages:
        text = _page_text(html)[: MAX_PROMPT_CHARS - used]
        if not text:
            continue
        blocks.append(fence(text, url))
        used += len(text)
        if used >= MAX_PROMPT_CHARS:
            break
    return PROMPT.format(rule=UNTRUSTED_RULE, need=need, pages="\n\n".join(blocks))


async def extract_people(brain, pages: list[tuple[str, str]], *, need: int) -> list[dict]:
    """Up to ``need`` people the pages really name, best decision-maker first."""
    if need <= 0 or not pages:
        return []
    try:
        answer = await brain.think_json(_prompt(pages, need), agent="scout", task="extract_people")
    except Exception as e:
        logger.debug(f"People extraction failed: {e}")
        return []
    if not isinstance(answer, list):
        return []
    found, seen = [], set()
    for item in answer:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()
        title = str(item.get("title") or "").strip()
        split = people.split_person_name(name) if name else None
        if not split:
            continue
        first, last = split
        url = on_page(name, pages) or on_page(f"{first} {last}", pages)
        key = (first.casefold(), last.casefold())
        if not url or key in seen:
            continue
        seen.add(key)
        owner = people.is_owner_title(title)
        person = people._person(first, last, title, source="ai", owner=owner,
                                evidence=f"{name} — {title}", url=url)
        person["rank"] = people.owner_rank(title, owner)
        found.append(person)
    found.sort(key=lambda p: -p["rank"])
    return found[:need]
