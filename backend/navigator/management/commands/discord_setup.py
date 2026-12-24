"""Register Compass's /compass-link slash command with Discord.

    python manage.py discord_setup

Run it once after creating the Discord app (and again only if the command
changes). Needs DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN.
"""
from django.core.management.base import BaseCommand, CommandError

from navigator import discord


class Command(BaseCommand):
    help = "Register the /compass-link slash command with Discord."

    def handle(self, *args, **options):
        if not discord.configured():
            raise CommandError("Set DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN first.")
        commands = discord.register_commands()
        self.stdout.write(self.style.SUCCESS(f"Registered: {', '.join('/' + c['name'] for c in commands)}"))
        self.stdout.write(f"Invite the bot with:\n{discord.invite_url()}")
