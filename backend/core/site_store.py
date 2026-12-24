"""
core/site_store.py — where per-site index files live.

Each crawled site has a few small files: chunks.json, embeddings.npy and (for
/ingest) meta.json. They used to sit in backend/sites/<site_id>/ on disk. On
Render the disk is wiped on every deploy and every spin-down, so a site crawled
at 10am was gone by lunch.

Now they live in Postgres (Supabase), in the navigator_sitefile table, one row
per (site_id, file name). The rest of the code keeps asking for "chunks.json of
openlake.in" and does not care where the bytes come from.

Reads fall back to the folder on disk, so the openlake.in index committed to
the repo still works on a fresh database. Outside Django (the scripts in
tools/) everything uses the folder, as before.
"""

from pathlib import Path

SITES_DIR = Path(__file__).resolve().parent.parent / "sites"


def _model():
    """The SiteFile model, or None when Django is not set up (plain scripts)."""
    try:
        from django.apps import apps
        if not apps.ready:
            return None
        return apps.get_model("navigator", "SiteFile")
    except Exception:
        return None


def read(site_id, name):
    """Return the file's bytes, or None if the site has no such file."""
    SiteFile = _model()
    if SiteFile is not None:
        row = SiteFile.objects.filter(site_id=site_id, name=name).only("data").first()
        if row is not None:
            return bytes(row.data)
    path = SITES_DIR / site_id / name
    return path.read_bytes() if path.is_file() else None


def write(site_id, name, data):
    """Save the file's bytes, replacing any earlier version."""
    if isinstance(data, str):
        data = data.encode("utf-8")
    SiteFile = _model()
    if SiteFile is not None:
        SiteFile.objects.update_or_create(site_id=site_id, name=name, defaults={"data": data})
        return
    folder = SITES_DIR / site_id
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_bytes(data)


def exists(site_id, name):
    SiteFile = _model()
    if SiteFile is not None and SiteFile.objects.filter(site_id=site_id, name=name).exists():
        return True
    return (SITES_DIR / site_id / name).is_file()


def site_ids():
    """Every site that has a chunks.json, in the database or on disk."""
    found = set()
    SiteFile = _model()
    if SiteFile is not None:
        found.update(SiteFile.objects.filter(name="chunks.json").values_list("site_id", flat=True))
    if SITES_DIR.is_dir():
        found.update(d.name for d in SITES_DIR.iterdir() if (d / "chunks.json").is_file())
    return sorted(found)
