"""Up to 4 contacts are kept per company, but only the best 2 are written to."""

from types import SimpleNamespace

import pytest

from sellbird.agents.writer import Writer, cap_per_company


def P(pid, company, score, status="new"):
    return SimpleNamespace(id=pid, company_id=company, score=score, status=status)


def test_cap_per_company_keeps_top_two():
    ps = [P("c", "c1", 50), P("a", "c1", 90), P("b", "c1", 70), P("d", "c2", 10)]
    assert [p.id for p in cap_per_company(ps, {})] == ["a", "b", "d"]


def test_cap_counts_contacts_already_written():
    ps = [P("a", "c1", 90), P("b", "c1", 70), P("d", "c2", 10)]
    assert [p.id for p in cap_per_company(ps, {"c1": 1})] == ["a", "d"]
    assert [p.id for p in cap_per_company(ps, {"c1": 2})] == ["d"]


def test_prospects_without_company_are_kept():
    ps = [P("x", "", 1), P("y", None, 2), P("z", "", 3)]
    assert len(cap_per_company(ps, {})) == 3


@pytest.mark.asyncio
async def test_already_written_counts_non_new_contacts():
    class State:
        async def get_contacts_for_company(self, cid):
            return [P("a", cid, 1, "contacted"), P("b", cid, 1, "new"), P("c", cid, 1, "replied")]

    writer = Writer.__new__(Writer)
    writer.state = State()
    assert await writer._already_written([P("n", "c1", 1)]) == {"c1": 2}
