"""Widget style options: defaults and validation.

Stored as one JSON object on Workspace.style. Every key is optional in the
database; `merged()` fills the gaps from DEFAULTS, so adding an option later
needs no migration.
"""

from urllib.parse import urlsplit

DEFAULTS = {
    "theme": "auto",          # auto = use the host site's colours
    "launcher": "sonar",      # sonar | chat | label
    "label": "Ask us",        # text on the "label" launcher
    "radius": "rounded",      # sharp | rounded | round
    "placeholder": "Ask a question",
    "suggestions": [],        # starter questions; empty = taken from knowledge
    "offset": 22,             # px from the bottom and side of the screen
    "auto_open": 0,           # seconds before opening by itself, 0 = never
    "hide_mobile": False,
    "link_label": "",         # optional button under the welcome message
    "link_url": "",
    "home_title": "How can we help?",  # big line on the widget's home screen
}

CHOICES = {
    "theme": {"auto", "light", "dark"},
    "launcher": {"sonar", "chat", "label"},
    "radius": {"sharp", "rounded", "round"},
}
TEXT_LIMITS = {"label": 30, "placeholder": 60, "link_label": 40, "link_url": 300, "home_title": 60}
MAX_SUGGESTIONS = 4
SUGGESTION_LIMIT = 80


def merged(style):
    return {**DEFAULTS, **{k: v for k, v in (style or {}).items() if k in DEFAULTS}}


def clean(raw):
    """Return (style, None) when valid, or (None, message) for the owner."""
    if not isinstance(raw, dict):
        return None, "Check the widget style settings."
    style = merged(raw)
    for key, options in CHOICES.items():
        if style[key] not in options:
            return None, f"Choose a valid {key} option."
    for key, limit in TEXT_LIMITS.items():
        value = style[key]
        if not isinstance(value, str) or len(value.strip()) > limit:
            return None, f"Check the {key} field. It can contain up to {limit} characters."
        style[key] = value.strip()
    if style["launcher"] == "label" and not style["label"]:
        return None, "Enter the text for your launcher button."
    if not style["home_title"]:
        style["home_title"] = DEFAULTS["home_title"]
    if bool(style["link_label"]) != bool(style["link_url"]):
        return None, "Add both a button label and a link, or leave both empty."
    if style["link_url"]:
        parts = urlsplit(style["link_url"])
        if parts.scheme not in {"http", "https"} or not parts.netloc:
            return None, "Enter a link that starts with https://"
    suggestions = style["suggestions"]
    if not isinstance(suggestions, list) or len(suggestions) > MAX_SUGGESTIONS or any(
            not isinstance(item, str) or len(item.strip()) > SUGGESTION_LIMIT for item in suggestions):
        return None, f"Add up to {MAX_SUGGESTIONS} starter questions, each up to {SUGGESTION_LIMIT} characters."
    style["suggestions"] = [item.strip() for item in suggestions if item.strip()]
    for key, low, high in (("offset", 8, 64), ("auto_open", 0, 60)):
        value = style[key]
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            return None, f"Choose a {key.replace('_', ' ')} between {low} and {high}."
    if not isinstance(style["hide_mobile"], bool):
        return None, "Check the mobile setting."
    return style, None
