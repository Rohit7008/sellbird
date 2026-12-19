"""Gemini tops up the team-page finder; only names really on the page survive."""

import pytest

from sellbird.collectors.people_ai import extract_people, on_page

TEAM = ("https://clinic.example.in/team",
        "<h2>Our team</h2><p>Dr.  Anjali   DESHMUKH</p><p>Founder</p>"
        "<p>Rahul K. Mehta, Marketing Head</p><p>Priya</p><p>Front desk</p>")


class Brain:
    def __init__(self, answer):
        self.answer, self.prompts = answer, []

    async def think_json(self, prompt, **kw):
        self.prompts.append((prompt, kw))
        return self.answer


def test_on_page_matches_across_case_and_spacing():
    assert on_page("Anjali Deshmukh", [TEAM]) == TEAM[0]
    assert on_page("anjali deshmukh", [("u", "<b>ANJALI</b> <i>Deshmukh</i>")]) == "u"
    assert on_page("अंजलि देशमुख", [("u", "<p>अंजलि  देशमुख</p>")]) == "u"
    assert on_page("Sunil Shah", [TEAM]) == ""


@pytest.mark.asyncio
async def test_extract_keeps_only_real_full_names():
    brain = Brain([{"name": "Anjali Deshmukh", "title": "Founder"},
                   {"name": "Rahul K. Mehta", "title": "Marketing Head"},
                   {"name": "Sunil Shah", "title": "CEO"},       # not on the page
                   {"name": "Priya", "title": "Front desk"},     # no surname
                   "junk", {"title": "no name"}])
    found = await extract_people(brain, [TEAM], need=4)
    assert [p["full_name"] for p in found] == ["Anjali Deshmukh", "Rahul Mehta"]
    first = found[0]
    assert first["owner"] is True and first["source"] == "ai"
    assert first["evidence_url"] == TEAM[0] and first["rank"] >= found[1]["rank"]


@pytest.mark.asyncio
async def test_extract_respects_need():
    brain = Brain([{"name": "Anjali Deshmukh", "title": "Founder"},
                   {"name": "Rahul Mehta", "title": "Marketing Head"}])
    assert len(await extract_people(brain, [TEAM], need=1)) == 1


@pytest.mark.asyncio
async def test_extract_fences_page_text_and_labels_the_call():
    brain = Brain([])
    await extract_people(brain, [TEAM], need=2)
    prompt, kw = brain.prompts[0]
    assert "<untrusted" in prompt and "DESHMUKH" in prompt
    assert kw["agent"] == "scout" and kw["task"] == "extract_people"


@pytest.mark.asyncio
@pytest.mark.parametrize("answer", [None, {"name": "x"}, "not json"])
async def test_extract_handles_bad_answers(answer):
    assert await extract_people(Brain(answer), [TEAM], need=2) == []


@pytest.mark.asyncio
async def test_extract_skips_call_when_nothing_needed_or_no_pages():
    brain = Brain([{"name": "Anjali Deshmukh", "title": "Founder"}])
    assert await extract_people(brain, [TEAM], need=0) == []
    assert await extract_people(brain, [], need=2) == []
    assert brain.prompts == []


@pytest.mark.asyncio
async def test_extract_survives_brain_errors():
    class Boom:
        async def think_json(self, prompt, **kw):
            raise RuntimeError("down")

    assert await extract_people(Boom(), [TEAM], need=2) == []
