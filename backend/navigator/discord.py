"""Discord side of "ask the team": post unanswered questions to a channel and
handle the Answer / Dismiss buttons.

Everything runs over plain HTTPS, with no always-on bot process:
  * Compass -> Discord: REST calls with the bot token (post / edit a message).
  * Discord -> Compass: Discord POSTs every slash command, button click and
    form submit to /discord/interactions, signed with the app's Ed25519 key.

Discord waits only 3 seconds for an interaction reply. On Render's free plan a
sleeping instance takes longer than that to wake, so keep it awake (see
DEPLOY.md) or the first click after a quiet spell fails and must be retried.

Environment: DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY, DISCORD_BOT_TOKEN.
"""
import json
import logging
import threading

import requests
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from django.conf import settings
from django.db import close_old_connections
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

API = "https://discord.com/api/v10"
# View channel (1024) + send messages (2048) + embed links (16384).
PERMISSIONS = 1024 + 2048 + 16384
INK, GREEN, GREY = 0x17160F, 0x3BA55C, 0x99AAB5
log = logging.getLogger("compass")


def configured():
    return bool(settings.DISCORD_APPLICATION_ID and settings.DISCORD_PUBLIC_KEY and settings.DISCORD_BOT_TOKEN)


def invite_url():
    return (f"https://discord.com/oauth2/authorize?client_id={settings.DISCORD_APPLICATION_ID}"
            f"&scope=bot+applications.commands&permissions={PERMISSIONS}")


class DiscordError(Exception):
    """A refused Discord call, with a hint the site owner can act on."""
    def __init__(self, status, code, message):
        self.status, self.code = status, code
        super().__init__(f"Discord said {status}: {message}")

    def hint(self, channel=""):
        where = f"#{channel}" if channel else "the linked channel"
        if self.status == 401:
            return "Discord rejected the bot token. Copy the current token (Bot → Reset Token) into DISCORD_BOT_TOKEN on Render."
        if self.code in (50001, 50013) or self.status == 403:
            return (f"The bot can’t see or post in {where}. In Discord, open the channel’s settings → Permissions, "
                    "add the Compass bot and allow View Channel, Send Messages and Embed Links.")
        if self.code == 10003 or self.status == 404:
            return f"Discord can’t find {where} any more. Run /compass-link again in the channel you want."
        return str(self)


def api(method, path, payload=None):
    response = requests.request(
        method, API + path, json=payload, timeout=8,
        headers={"Authorization": f"Bot {settings.DISCORD_BOT_TOKEN}",
                 "User-Agent": "DiscordBot (https://github.com/garvitshrma/compassai, 1.0)"})
    if response.status_code >= 400:
        try:
            body = response.json()
        except ValueError:
            body = {}
        raise DiscordError(response.status_code, body.get("code"), body.get("message") or response.reason)
    return response.json() if response.content else None


def dispatch(function, *args):
    """Run a Discord call without making the visitor wait for it. Tests set
    DISCORD_SYNC so the call happens inline and can be checked."""
    if getattr(settings, "DISCORD_SYNC", False):
        return function(*args)

    def run():
        close_old_connections()
        try:
            function(*args)
        except Exception as exc:  # A failed post must never break the widget.
            log.warning("Discord call failed (%s)", exc)
        finally:
            close_old_connections()
    threading.Thread(target=run, daemon=True).start()


def clip(text, limit):
    text = " ".join(str(text).split()) if limit <= 256 else str(text)
    return text if len(text) <= limit else text[: limit - 1] + "…"


def site_label(workspace):
    return workspace.verified_domain or workspace.website or workspace.name


# ---- messages ---------------------------------------------------------------
def message(question):
    """The Discord message for a question in its current state."""
    from navigator.models import OpenQuestion
    asked = f"Asked by {question.ask_count} visitor{'s' if question.ask_count != 1 else ''}"
    embed = {
        "author": {"name": f"Unanswered on {clip(site_label(question.workspace), 200)}"},
        "title": clip(question.question, 256),
        "color": INK,
        "footer": {"text": asked},
        "timestamp": question.created_at.isoformat(),
    }
    components = [{"type": 1, "components": [
        {"type": 2, "style": 1, "label": "Answer", "custom_id": f"compass:answer:{question.pk}"},
        {"type": 2, "style": 2, "label": "Dismiss", "custom_id": f"compass:dismiss:{question.pk}"},
    ]}]
    if question.status == OpenQuestion.ANSWERED:
        embed.update(color=GREEN, fields=[{"name": "Answer", "value": clip(question.answer, 1024)}],
                     footer={"text": f"{asked} · answered by {question.answered_by} · sent to them in the widget"})
        components = []
    elif question.status == OpenQuestion.DISMISSED:
        embed.update(color=GREY, footer={"text": f"{asked} · dismissed by {question.answered_by}"})
        components = []
    return {"embeds": [embed], "components": components, "allowed_mentions": {"parse": []}}


def post_question(pk):
    from navigator.models import OpenQuestion
    question = OpenQuestion.objects.select_related("workspace").get(pk=pk)
    channel = question.workspace.discord_channel_id
    if not channel:
        return
    sent = api("POST", f"/channels/{channel}/messages", message(question))
    OpenQuestion.objects.filter(pk=pk).update(discord_message_id=sent["id"])


def send_test(workspace):
    """Post a test message, then any waiting questions that never reached
    Discord. Raises DiscordError so the dashboard can show what went wrong."""
    from navigator.models import OpenQuestion
    api("POST", f"/channels/{workspace.discord_channel_id}/messages", {
        "content": f"✅ Compass test: unanswered questions from **{clip(site_label(workspace), 200)}** will appear here.",
        "allowed_mentions": {"parse": []}})
    unsent = OpenQuestion.objects.filter(workspace=workspace, status=OpenQuestion.OPEN, discord_message_id="")
    sent = 0
    for pk in unsent.values_list("pk", flat=True)[:10]:
        post_question(pk)
        sent += 1
    return sent


def refresh_question(pk):
    """Update the "Asked by N visitors" count on the existing message."""
    from navigator.models import OpenQuestion
    question = OpenQuestion.objects.select_related("workspace").get(pk=pk)
    if question.discord_message_id and question.workspace.discord_channel_id:
        api("PATCH", f"/channels/{question.workspace.discord_channel_id}/messages/{question.discord_message_id}",
            message(question))


def register_commands():
    """Create /compass-link (run once per deploy of a new command shape)."""
    return api("PUT", f"/applications/{settings.DISCORD_APPLICATION_ID}/commands", [{
        "name": "compass-link",
        "type": 1,
        "description": "Send this site's unanswered visitor questions to this channel",
        "default_member_permissions": "32",  # Manage Server
        "contexts": [0],                     # servers only, not DMs
        "options": [{"type": 3, "name": "code", "required": True, "max_length": 16,
                     "description": "The code shown in Compass Studio under Discord"}],
    }])


# ---- interactions -------------------------------------------------------------
def verified(request):
    try:
        key = Ed25519PublicKey.from_public_bytes(bytes.fromhex(settings.DISCORD_PUBLIC_KEY))
        signature = bytes.fromhex(request.headers.get("X-Signature-Ed25519", ""))
        timestamp = request.headers.get("X-Signature-Timestamp", "").encode()
        key.verify(signature, timestamp + request.body)
        return True
    except (InvalidSignature, ValueError):
        return False


def reply(content, private=True):
    return JsonResponse({"type": 4, "data": {"content": content, "flags": 64 if private else 0,
                                              "allowed_mentions": {"parse": []}}})


def link_channel(data, guild):
    from navigator.models import Workspace, new_link_code
    if not guild:
        return reply("Run this command in a server channel.")
    options = {option["name"]: option.get("value") for option in data.get("data", {}).get("options", [])}
    code = str(options.get("code", "")).strip().upper()
    workspace = Workspace.objects.filter(discord_link_code=code).first() if code else None
    if not workspace:
        return reply("That code isn’t valid any more. Copy the current one from Compass Studio → Discord.")
    channel = data.get("channel") or {}
    workspace.discord_guild_id = guild
    workspace.discord_channel_id = str(data.get("channel_id", ""))
    workspace.discord_channel_name = clip(channel.get("name", ""), 100)
    workspace.discord_link_code = new_link_code()
    workspace.save(update_fields=["discord_guild_id", "discord_channel_id", "discord_channel_name",
                                  "discord_link_code"])
    return reply(f"✅ Compass is linked. Questions it can’t answer on **{clip(site_label(workspace), 200)}** "
                 "will appear in this channel. Press **Answer** on one and the visitor gets your reply.",
                 private=False)


@csrf_exempt
@require_POST
def interactions(request):
    from navigator import followup
    from navigator.models import OpenQuestion
    if not configured():
        return HttpResponse(status=404)
    if not verified(request):
        return HttpResponse("invalid request signature", status=401)
    try:
        data = json.loads(request.body)
    except ValueError:
        return HttpResponse(status=400)
    kind = data.get("type")
    if kind == 1:  # Discord checking the endpoint
        return JsonResponse({"type": 1})
    guild = str(data.get("guild_id", ""))
    user = (data.get("member") or {}).get("user") or data.get("user") or {}
    who = clip(user.get("global_name") or user.get("username") or "the team", 100)

    if kind == 2 and data.get("data", {}).get("name") == "compass-link":
        return link_channel(data, guild)
    if kind not in (3, 5):
        return reply("Compass didn’t understand that.")

    parts = str(data.get("data", {}).get("custom_id", "")).split(":")
    if len(parts) != 3 or parts[0] != "compass" or not parts[2].isdigit():
        return reply("Compass didn’t understand that.")
    action, pk = parts[1], int(parts[2])
    question = OpenQuestion.objects.select_related("workspace").filter(pk=pk).first()
    if not question or not guild or question.workspace.discord_guild_id != guild:
        return reply("This question isn’t linked to this server any more.")
    if question.status != OpenQuestion.OPEN:
        return JsonResponse({"type": 7, "data": message(question)})

    if kind == 3 and action == "answer":
        return JsonResponse({"type": 9, "data": {
            "custom_id": f"compass:reply:{pk}",
            "title": "Answer a visitor",
            "components": [{"type": 1, "components": [{
                "type": 4, "custom_id": "answer", "style": 2, "required": True,
                "label": clip(question.question, 45), "min_length": 2, "max_length": 1500,
                "placeholder": "Everyone who asked gets this, and Compass learns it for next time.",
            }]}],
        }})
    if kind == 3 and action == "dismiss":
        followup.dismiss(question, who)
        return JsonResponse({"type": 7, "data": message(question)})
    if kind == 5 and action == "reply":
        text = ""
        for row in data.get("data", {}).get("components", []):
            for field in row.get("components", []):
                if field.get("custom_id") == "answer":
                    text = str(field.get("value", ""))
        if len(text.strip()) < 2:
            return reply("Write an answer first.")
        followup.resolve(question, text, who)
        return JsonResponse({"type": 7, "data": message(question)})
    return reply("Compass didn’t understand that.")
