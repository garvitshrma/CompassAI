import uuid

from django.conf import settings
from django.db import models


class Workspace(models.Model):
    owner = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    public_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    name = models.CharField(max_length=60, default="Compass")
    greeting = models.CharField(max_length=240, default="Hi! Ask me a question and I'll help you find your way.")
    accent = models.CharField(max_length=7, blank=True)
    side = models.CharField(max_length=5, choices=[("right", "Right"), ("left", "Left")], default="right")
    website = models.URLField(blank=True)
    knowledge = models.TextField(blank=True)
    indexed_website = models.URLField(blank=True)
    sections = models.JSONField(default=list, blank=True)
    crawled_at = models.DateTimeField(null=True, blank=True)
