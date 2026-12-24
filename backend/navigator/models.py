import secrets
import uuid

from django.conf import settings
from django.db import models


def new_verification_token():
    """A public, per-workspace proof token. It is not a secret: it is meant to be
    published on the owner's site (meta tag, file or DNS record)."""
    return secrets.token_hex(16)


def new_link_code():
    """Short one-time code typed in Discord to link a channel. Not guessable in
    practice (32^8 values), rotated after every successful link."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(secrets.choice(alphabet) for _ in range(8))


class Workspace(models.Model):
    owner = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    name = models.CharField(max_length=60, default="Compass")
    greeting = models.CharField(max_length=240, default="Hi! Ask me a question and I'll help you find your way.")
    accent = models.CharField(max_length=7, blank=True)
    side = models.CharField(max_length=5, choices=[("right", "Right"), ("left", "Left")], default="right")
    website = models.URLField(blank=True)
    knowledge = models.TextField(blank=True)
    # Extra widget options (theme, launcher, corners, placeholder, starter
    # questions, offset, auto-open, mobile). Validated in navigator/style.py;
    # missing keys fall back to style.DEFAULTS, so new options need no migration.
    style = models.JSONField(default=dict, blank=True)
    indexed_website = models.URLField(blank=True)
    sections = models.JSONField(default=list, blank=True)
    crawled_at = models.DateTimeField(null=True, blank=True)

    # ---- ownership verification ------------------------------------------
    # A workspace is verified for exactly one domain. Changing the website to
    # another domain makes `verified_domain` stale, which counts as unverified.
    verification_token = models.CharField(max_length=64, default=new_verification_token)
    verified_domain = models.CharField(max_length=253, blank=True)
    verification_method = models.CharField(max_length=10, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)

    # ---- installation detection ------------------------------------------
    # Updated when the widget loads from the verified domain.
    last_seen_origin = models.CharField(max_length=300, blank=True)
    last_seen_at = models.DateTimeField(null=True, blank=True)

    # ---- Discord: where unanswered questions go --------------------------
    # The owner adds the Compass bot to their server and runs
    # /compass-link <code> in a channel; that channel is stored here.
    discord_link_code = models.CharField(max_length=16, default=new_link_code)
    discord_guild_id = models.CharField(max_length=32, blank=True)
    discord_channel_id = models.CharField(max_length=32, blank=True)
    discord_channel_name = models.CharField(max_length=100, blank=True)


class VisitorQuestion(models.Model):
    """One question asked through the widget. Kept so owners can see what
    visitors look for and what Compass could not answer."""
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="questions")
    question = models.CharField(max_length=500)
    found = models.BooleanField()
    preview = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class SiteFile(models.Model):
    """One file of a crawled site's search index (chunks.json, embeddings.npy,
    meta.json). Kept in the database so a redeploy or spin-down on Render no
    longer wipes the sites Compass has indexed. See core/site_store.py."""
    site_id = models.CharField(max_length=253, db_index=True)
    name = models.CharField(max_length=64)
    data = models.BinaryField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["site_id", "name"], name="unique_site_file")]


class OpenQuestion(models.Model):
    """A question Compass could not answer, waiting for the site's team.

    Visitors who asked the same thing (same normalized text) share one row, so
    the team answers once and everybody who asked gets the reply."""
    OPEN, ANSWERED, DISMISSED = "open", "answered", "dismissed"
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="open_questions")
    question = models.CharField(max_length=500)
    normalized = models.CharField(max_length=500, db_index=True)
    status = models.CharField(max_length=10, default=OPEN,
                              choices=[(OPEN, "Open"), (ANSWERED, "Answered"), (DISMISSED, "Dismissed")])
    ask_count = models.PositiveIntegerField(default=1)
    answer = models.TextField(blank=True)
    answered_by = models.CharField(max_length=100, blank=True)
    discord_message_id = models.CharField(max_length=32, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]


class Follower(models.Model):
    """One visitor waiting for an OpenQuestion. `visitor_id` is a random id the
    widget keeps in the visitor's browser: no name, email or IP is stored."""
    question = models.ForeignKey(OpenQuestion, on_delete=models.CASCADE, related_name="followers")
    visitor_id = models.CharField(max_length=64, db_index=True)
    delivered = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["question", "visitor_id"], name="unique_follower")]
