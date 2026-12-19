"""Free homepage checks for WhatsApp, chat widgets, Instagram and mobile layout."""

import pytest

from sellbird.collectors.profile import contact_gaps
from sellbird.signals import SIGNAL_CATALOG as SIGNALS

CODES = {"NO_WHATSAPP_BUTTON", "NO_CHAT_WIDGET", "NO_INSTAGRAM_LINK", "NOT_MOBILE_FRIENDLY"}


@pytest.mark.parametrize("html", ['<a href="https://wa.me/919800000000">Chat</a>',
                                  '<a href="https://api.whatsapp.com/send?phone=91">',
                                  '<a href="https://web.whatsapp.com/send?phone=91">'])
def test_whatsapp_links_count_as_present(html):
    assert contact_gaps(html)["NO_WHATSAPP_BUTTON"] == 0


@pytest.mark.parametrize("src", ["embed.tawk.to", "widget.intercom.io", "js.driftt.com",
                                 "client.crisp.chat", "static.zdassets.com", "wati.io",
                                 "app.interakt.ai", "code.jivosite.com", "tidio.co"])
def test_chat_widgets_detected(src):
    assert contact_gaps(f'<script src="https://{src}/x.js"></script>')["NO_CHAT_WIDGET"] == 0


def test_instagram_profile_link_but_not_post_or_cdn():
    assert contact_gaps('<a href="https://www.instagram.com/brand/">')["NO_INSTAGRAM_LINK"] == 0
    assert contact_gaps('<img src="https://scontent.cdninstagram.com/x.jpg">')["NO_INSTAGRAM_LINK"] == 1
    assert contact_gaps('<a href="https://instagram.com/p/abc123">')["NO_INSTAGRAM_LINK"] == 1


def test_viewport_meta_means_mobile_friendly():
    html = '<meta name="viewport" content="width=device-width, initial-scale=1">'
    assert contact_gaps(html)["NOT_MOBILE_FRIENDLY"] == 0
    assert contact_gaps("<META NAME='Viewport' CONTENT='width=device-width'>")["NOT_MOBILE_FRIENDLY"] == 0


def test_bare_page_has_every_gap():
    assert contact_gaps("<html></html>") == dict.fromkeys(CODES, 1)
    assert contact_gaps("") == dict.fromkeys(CODES, 1)


def test_catalog_has_the_new_codes():
    by_code = {s["code"]: s for s in SIGNALS}
    assert CODES <= set(by_code)
    for code in CODES:
        assert by_code[code]["collector"] == "profile" and by_code[code]["value_type"] == "bool"
