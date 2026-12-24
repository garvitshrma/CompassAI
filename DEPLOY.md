# Deploying Compass

| Part | Where | What lives there |
|---|---|---|
| Dashboard (`frontend/`) | Vercel | Static React build. Proxies `/owner`, `/embed`, `/compass-widget.js` to Render (`frontend/vercel.json`). |
| API (`backend/`) | Render | Django + gunicorn. Holds nothing that must survive a restart. |
| Data | Supabase Postgres | Accounts, sessions, workspaces (website, knowledge, crawled sections), visitor questions, and crawled site indexes (`navigator_sitefile`). |

## 1. Supabase

1. Create a project. Save the database password.
2. Click **Connect**, choose **Session pooler**, copy the URI:
   `postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`
   (Don't use the "Direct connection" one: it is IPv6-only and Render can't reach it.)

## 2. Copy existing data into Supabase (once, from your machine)

From `backend/`, with your venv active:

```powershell
# a) dump the local SQLite data (account + workspace + questions)
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
python manage.py dumpdata auth.user navigator.workspace navigator.visitorquestion -o ..\..\compass-data.json

# b) point at Supabase, create the tables, load the dump, import crawled sites
$env:DATABASE_URL = "<session pooler URI>"
python manage.py migrate
python manage.py loaddata ..\..\compass-data.json
python manage.py import_sites
Remove-Item Env:DATABASE_URL
```

Keep `compass-data.json` out of git: it holds password hashes.

## 3. Render (backend)

Service settings: root directory `backend`, build `pip install -r requirements.txt`
(render.yaml already says this). Environment variables:

- `DATABASE_URL`: the Supabase session pooler URI
- `COMPASS_FRONTEND_ORIGINS`: your Vercel URL, e.g. `https://compass.vercel.app`
- `GROQ_API_KEY`, `ADMIN_TOKEN`, `DJANGO_SECRET_KEY` (keep the existing value so sessions stay valid),
  `DJANGO_DEBUG=false`, `COMPASS_EMBEDDINGS=off`

The start command runs `migrate` itself on every deploy.

## 4. Vercel (frontend)

Import the repo, set **Root Directory** to `frontend`. Framework: Vite (auto-detected).
If the Render URL changes, update the three rewrite destinations in `frontend/vercel.json`.
