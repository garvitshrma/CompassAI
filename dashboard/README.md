# Compass owner dashboard

The frontend in `public/` contains the landing page at `/`, accounts at
`/account`, and the owner dashboard at `/dashboard`. Django also serves these
files for local development.

## Deploy on Vercel

1. Import the CompassAI repository as a new Vercel project. Set the root
   directory to `dashboard` and the framework preset to **Other**.
   The project configuration publishes `public` and forwards the account,
   widget, and knowledge requests to the Compass Django service on Render.
2. Add the Vercel production origin to `COMPASS_FRONTEND_ORIGINS` on Render,
   for example `https://my-compass.vercel.app`. For multiple domains, list
   their exact origins separated by commas, with no trailing slashes.
3. Deploy the updated Django service. The Render Blueprint runs migrations in
   the Start Command. If the service is configured manually in Render, update
   its Start Command to match the one in `render.yaml`.
4. Open the Vercel URL and test signup, save a fact, and ask the preview about
   it. The dashboard generates its embed snippet using the Vercel origin.

Use a durable SQLite volume for public signups and saved knowledge. Set
`COMPASS_DB_PATH` to a file on that volume. The Vercel project serves the UI
and proxies API traffic. Django handles authentication and data storage.

## Local development

From the repository root, with the backend dependencies installed and
`GROQ_API_KEY` configured in `.env`:

```sh
python backend/manage.py migrate
python backend/manage.py runserver
```

Open http://127.0.0.1:8000 and create an account. In **Knowledge**, add notes
or question-and-answer pairs. Put each question on its own line, the answer
below it, and a blank line between entries. Save, then ask the preview a
question. To add website content, enter a public URL and select **Index
website**. Compass indexes public HTML pages it can fetch from that site.

**Appearance** controls the widget name, greeting, accent, and launcher
position. **Installation** gives you the script to paste before your site's
closing body tag. The embed uses the origin serving the dashboard. Use a
public HTTPS origin when installing it on a public website.

Owner accounts and knowledge are stored in `backend/sites/owners.sqlite3`
by default. For a deployment, mount durable storage there or point
`COMPASS_DB_PATH` to a SQLite file on a durable volume and run migrations
before starting Django. Docker Compose runs migrations on startup.
