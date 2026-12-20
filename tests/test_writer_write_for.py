"""Write a draft on one lead: Writer.write_for writes for the chosen person only, with the heartbeat's checks."""

import pytest

from sellbird.agents.writer import Writer
from tests.test_writer_min_score import add, config
from tests.test_writer_retry import GOOD, FakeBrain, state, status  # noqa: F401  (state is a fixture)


@pytest.mark.asyncio
async def test_writes_a_sequence_and_queues_the_person(state):
    pid = await add(state, 1, 50)
    brain = FakeBrain(reply=GOOD)
    result = await Writer(brain, state, config(), None).write_for(await state.get_prospect(pid))
    assert result["success"] and result["campaign_id"]
    assert await status(state, pid) == "queued"


@pytest.mark.asyncio
async def test_an_unchecked_address_is_refused_without_a_model_call(state):
    pid = await add(state, 1, 50)
    await state.update_prospect_status(pid, "new")
    person = await state.get_prospect(pid)
    person.email_status = "guess"
    brain = FakeBrain(reply=GOOD)
    result = await Writer(brain, state, config(), None).write_for(person)
    assert not result["success"] and "checked" in result["message"]
    assert brain.calls == 0


@pytest.mark.asyncio
async def test_someone_already_written_to_is_refused(state):
    pid = await add(state, 1, 50)
    writer = Writer(FakeBrain(reply=GOOD), state, config(), None)
    await writer.write_for(await state.get_prospect(pid))
    again = await writer.write_for(await state.get_prospect(pid))
    assert not again["success"] and "already" in again["message"]
