"""Pick the one Scaleyze service an email should offer.

Scaleyze sells every tech service; an email listing all of them reads as
spam. The strongest finding on the prospect's own site picks one, and the
writer is told to pitch only that. Findings come from homepage checks that
can miss late-loading widgets (see site_facts.py), so the writer is also told
never to state a gap as fact.

Rules are checked in order; the first that matches wins.
"""

import re

CHATBOT = "AI chatbot and instant lead follow-up"
AUTOMATION = "Automation or an AI agent for that role"
WEBSITE = "Website design and build"
SOCIAL = "Social media management"
DATA_TOOLS = "Scraping, data and custom AI tools"

THIN_SITE_PAGES = 5
BIG_SITE_PAGES = 200
STALE_SITE_DAYS = 365
_ADMIN_ROLE = re.compile(r"reception|telecall|data entry|support|back office|admin|calling|front desk", re.I)


def _on(current: dict, code: str) -> bool:
    return current.get(code) == 1


def pick_service(current: dict, signals: list[dict]) -> tuple[str, str] | None:
    """(service, reason) for this company, or None when nothing fits."""
    ads = _on(current, "RUNNING_GOOGLE_ADS") or _on(current, "RUNNING_META_ADS")
    if ads and (_on(current, "NO_WHATSAPP_BUTTON") or _on(current, "NO_CHAT_WIDGET")):
        return CHATBOT, "they pay for ads but enquiries have no instant reply path"
    for signal in signals or []:
        role = str(signal.get("detail", "")) if signal.get("type") == "hiring" else ""
        if role and _ADMIN_ROLE.search(role):
            return AUTOMATION, f"they are hiring a {role}, work that can be automated"
    pages = current.get("SITE_PAGE_COUNT") or 0
    stale = current.get("BLOG_STALE") or 0
    if (_on(current, "NO_WEBSITE") or _on(current, "NOT_MOBILE_FRIENDLY")
            or 0 < pages <= THIN_SITE_PAGES or stale >= STALE_SITE_DAYS):
        return WEBSITE, "their website looks missing, thin, old or hard to use on a phone"
    if _on(current, "NO_INSTAGRAM_LINK"):
        return SOCIAL, "no Instagram presence was found from their site"
    if pages >= BIG_SITE_PAGES:
        return DATA_TOOLS, f"their site has about {int(pages)} pages of listings or catalogue"
    return None


async def service_line(state, company_id: str, company) -> str:
    """The prompt block naming the one service to offer, or "" when unknown.

    A failed read is "nothing known", never a reason not to write.
    """
    current: dict = {}
    lookup = getattr(state, "get_observations", None) if state is not None else None
    if lookup is not None and company_id:
        try:
            rows = await lookup(company_id=company_id, latest_only=True, limit=500)
            current = {r.get("signal_code"): r.get("value_num") for r in rows}
        except Exception:
            current = {}
    picked = pick_service(current, list(getattr(company, "signals", None) or []))
    if not picked:
        return ""
    service, reason = picked
    return ("\n\n## The offer for this email\n"
            f"Offer only this one service: {service}. Why it fits: {reason}. "
            "Base the pitch on it, but do not tell them something is missing from "
            "their site; automated checks can be wrong.\n")
