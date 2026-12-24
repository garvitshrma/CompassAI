import secrets
import uuid

from django.conf import settings
from django.db import models


def new_verification_token():
    """A public, per-workspace proof token. It is not a secret: it is meant to be
    published on the owner's site (meta tag, file or DNS record)."""
    return secrets.token_hex(16)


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
