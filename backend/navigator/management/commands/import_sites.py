"""
python manage.py import_sites

Copies every site index under backend/sites/<site_id>/ (chunks.json,
embeddings.npy, meta.json) into the database. Run it once against Supabase to
move the indexes you already have; running it again just overwrites them.
"""

from django.core.management.base import BaseCommand

from core.site_store import SITES_DIR
from navigator.models import SiteFile

FILES = ("chunks.json", "embeddings.npy", "meta.json")


class Command(BaseCommand):
    help = "Copy site indexes from backend/sites/ on disk into the database."

    def handle(self, *args, **options):
        if not SITES_DIR.is_dir():
            self.stdout.write("No sites/ folder found. Nothing to import.")
            return
        count = 0
        for folder in sorted(SITES_DIR.iterdir()):
            if not (folder / "chunks.json").is_file():
                continue
            for name in FILES:
                path = folder / name
                if path.is_file():
                    SiteFile.objects.update_or_create(
                        site_id=folder.name, name=name, defaults={"data": path.read_bytes()})
                    count += 1
            self.stdout.write(f"imported {folder.name}")
        self.stdout.write(self.style.SUCCESS(f"Done: {count} file(s) saved to the database."))
