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

## 5. Discord: "Ask the team" (optional)

When Compass can't answer a question, it posts it to a Discord channel. Someone
presses **Answer**, and every visitor who asked gets the reply in the widget's
chat. Compass also adds the reply to Knowledge, so it answers by itself next time.

**Create the Discord app (once):**

1. Go to https://discord.com/developers/applications → **New Application** → name it "Compass".
2. **General Information:** copy the **Application ID** and **Public Key**.
3. **Bot** → **Reset Token** → copy the token. Leave every "Privileged Gateway Intent" off.
4. **General Information → Interactions Endpoint URL:**
   `https://compassai-fm0k.onrender.com/discord/interactions`
   (save this after step 5 below, because Discord checks the URL when you save it).

**On Render:**

5. Add `DISCORD_APPLICATION_ID`, `DISCORD_PUBLIC_KEY` and `DISCORD_BOT_TOKEN`, and let it redeploy.
6. In the service's **Shell** tab, run `python manage.py discord_setup` once.
   It registers the `/compass-link` command and prints the bot's invite link.

**In Compass Studio → Ask the team:**

7. Press **Add to Discord** and pick the OpenLake server.
8. In the channel where the team should see questions, run `/compass-link code:XXXXXXXX`
   with the code shown in Studio (needs the Manage Server permission).

**Keep the backend awake.** Discord waits only 3 seconds for a reply to a button
press, and Render's free plan sleeps after 15 idle minutes and takes far longer to
wake. Make a free job at https://cron-job.org that opens
`https://compassai-fm0k.onrender.com/health` every 10 minutes. One always-on free
service fits within Render's 750 free hours a month.

Notes:
- Anyone who can see the channel can answer, so use a channel only your team sees.
- Visitors are identified only by a random id kept in their browser. Compass never
  stores or forwards their name, email or IP with the question.
- Limits stop flooding: 5 new questions per visitor per day, 30 per site per hour.

