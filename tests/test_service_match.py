"""One Scaleyze service per email, picked from what the prospect's site shows."""

import pytest

from sellbird.service_match import pick_service, service_line


def test_ads_without_instant_contact_get_chatbot():
    s = pick_service({"RUNNING_META_ADS": 1, "NO_WHATSAPP_BUTTON": 1, "NO_CHAT_WIDGET": 1}, [])
    assert s[0] == "AI chatbot and instant lead follow-up"


def test_ads_with_whatsapp_and_chat_do_not_get_chatbot():
    s = pick_service({"RUNNING_GOOGLE_ADS": 1, "NO_WHATSAPP_BUTTON": 0, "NO_CHAT_WIDGET": 0}, [])
    assert s is None


@pytest.mark.parametrize("role", ["Receptionist", "Telecaller", "Data Entry Operator",
                                  "Customer Support Executive"])
def test_hiring_admin_roles_get_automation(role):
    s = pick_service({}, [{"type": "hiring", "detail": role}])
    assert s[0] == "Automation or an AI agent for that role"
    assert role in s[1]


def test_hiring_unrelated_role_is_ignored():
    assert pick_service({}, [{"type": "hiring", "detail": "Senior Dentist"}]) is None


@pytest.mark.parametrize("current", [{"NO_WEBSITE": 1}, {"NOT_MOBILE_FRIENDLY": 1},
                                     {"SITE_PAGE_COUNT": 3}, {"BLOG_STALE": 400}])
def test_no_or_weak_site_gets_website(current):
    assert pick_service(current, [])[0] == "Website design and build"


def test_no_instagram_gets_social():
    assert pick_service({"NO_INSTAGRAM_LINK": 1}, [])[0] == "Social media management"


def test_big_site_gets_data_tools():
    assert pick_service({"SITE_PAGE_COUNT": 400}, [])[0] == "Scraping, data and custom AI tools"


def test_chatbot_outranks_website():
    s = pick_service({"RUNNING_META_ADS": 1, "NO_CHAT_WIDGET": 1, "NO_WEBSITE": 1}, [])
    assert s[0] == "AI chatbot and instant lead follow-up"


def test_nothing_known_returns_none():
    assert pick_service({}, []) is None
    assert pick_service({"SITE_PAGE_COUNT": None, "NO_WEBSITE": 0}, []) is None


class _State:
    def __init__(self, current):
        self.current = current

    async def get_observations(self, company_id="", signal_code="", latest_only=False, limit=500):
        return [{"signal_code": k, "value_num": v} for k, v in self.current.items()]


@pytest.mark.asyncio
async def test_service_line_wording():
    line = await service_line(_State({"NO_WEBSITE": 1}), "c1", company=None)
    assert "Offer only this one service" in line and "Website design and build" in line
    assert "do not tell them" in line.lower()


@pytest.mark.asyncio
async def test_service_line_empty_when_unknown_or_broken():
    assert await service_line(_State({}), "c1", company=None) == ""
    assert await service_line(None, "c1", company=None) == ""

    class Broken:
        async def get_observations(self, **kw):
            raise RuntimeError("db")

    assert await service_line(Broken(), "c1", company=None) == ""


@pytest.mark.asyncio
async def test_service_line_uses_company_hiring_signals():
    class Company:
        signals = [{"type": "hiring", "detail": "Telecaller"}]

    line = await service_line(_State({}), "c1", company=Company())
    assert "Automation or an AI agent for that role" in line
