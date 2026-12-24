"""Ask the team: questions Compass can't answer go to the site's team on
Discord, and the team's reply comes back to every visitor who asked.

Flow:
  record()  - widget question not found -> OpenQuestion (+ Follower) -> Discord
  resolve() - team presses Answer in Discord -> answer saved, added to the
              workspace's knowledge, queued for each follower
  inbox()   - the widget collects replies waiting for its visitor id
"""
import re

from django.core.cache import cache
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from navigator import chat, discord
from navigator.models import Follower, OpenQuestion

VISITOR = re.compile(r"^[a-f0-9]{16,64}$")
KNOWLEDGE_LIMIT = 16000
# Caps that stop one visitor (or a script) from flooding the team's channel.
PER_VISITOR_PER_DAY = 5
PER_SITE_PER_HOUR = 30


def valid_visitor(value):
    return isinstance(value, str) and bool(VISITOR.match(value))


def available(workspace):
    return bool(discord.configured() and workspace.discord_channel_id)


def over_limit(key, limit, window):
    if cache.add(key, 1, window):
        return False
    try:
        return cache.incr(key) > limit
    except ValueError:
        return False


def record(workspace, question, visitor_id):
    """Queue an unanswered question for the team. Returns True when the visitor
    will get the team's reply in the widget."""
    if not available(workspace) or not valid_visitor(visitor_id):
        return False
    normalized = chat.normalize(question)[:500]
    if len(normalized) < 3:
        return False
    with transaction.atomic():
        item = (OpenQuestion.objects.select_for_update()
                .filter(workspace=workspace, normalized=normalized, status=OpenQuestion.OPEN).first())
        created = item is None
        if created:
            day = timezone.now().strftime("%Y%m%d")
            hour = timezone.now().strftime("%Y%m%d%H")
            if (over_limit(f"ask-team:v:{workspace.pk}:{visitor_id}:{day}", PER_VISITOR_PER_DAY, 86400)
                    or over_limit(f"ask-team:s:{workspace.pk}:{hour}", PER_SITE_PER_HOUR, 3600)):
                return False
            item = OpenQuestion.objects.create(workspace=workspace, question=question.strip()[:500],
                                               normalized=normalized)
        _, new_follower = Follower.objects.get_or_create(question=item, visitor_id=visitor_id)
        if not created and new_follower:
            OpenQuestion.objects.filter(pk=item.pk).update(ask_count=F("ask_count") + 1)
    if created or not item.discord_message_id:
        # New, or an earlier post failed (say, the bot couldn't see the channel).
        discord.dispatch(discord.post_question, item.pk)
    elif new_follower:
        discord.dispatch(discord.refresh_question, item.pk)
    return True


def knowledge_entry(question, answer):
    title = " ".join(question.split()).rstrip(" ?.!") + "?"
    # Blank lines separate knowledge entries, so keep the answer in one block.
    body = re.sub(r"\n\s*\n+", "\n", answer.strip())
    return f"{title}\n{body}"


def resolve(item, answer, who):
    """Save the team's answer. It also becomes owner knowledge, so Compass can
    answer the same question by itself next time (if there's room left)."""
    answer = answer.strip()[:1500]
    item.status = OpenQuestion.ANSWERED
    item.answer = answer
    item.answered_by = who
    item.answered_at = timezone.now()
    item.save(update_fields=["status", "answer", "answered_by", "answered_at"])
    workspace = item.workspace
    entry = knowledge_entry(item.question, answer)
    current = workspace.knowledge.rstrip()
    combined = f"{current}\n\n{entry}" if current else entry
    added = len(combined) <= KNOWLEDGE_LIMIT
    if added:
        workspace.knowledge = combined
        workspace.save(update_fields=["knowledge"])
    return added


def dismiss(item, who):
    item.status = OpenQuestion.DISMISSED
    item.answered_by = who
    item.answered_at = timezone.now()
    item.save(update_fields=["status", "answered_by", "answered_at"])


def inbox(workspace, visitor_id):
    """Replies waiting for this visitor (marked delivered as they're handed
    over) and whether anything they asked is still waiting."""
    waiting = Follower.objects.filter(question__workspace=workspace, visitor_id=visitor_id, delivered=False)
    ready = list(waiting.filter(question__status=OpenQuestion.ANSWERED).select_related("question"))
    Follower.objects.filter(pk__in=[follower.pk for follower in ready]).update(delivered=True)
    pending = waiting.filter(question__status=OpenQuestion.OPEN).exists()
    return {
        "items": [{"id": follower.pk, "question": follower.question.question, "answer": follower.question.answer,
                   "at": follower.question.answered_at.isoformat()} for follower in ready],
        "pending": pending,
    }
