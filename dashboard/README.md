# Compass owner dashboard

Django serves the landing page at `/`, username and password accounts at
`/account`, and the owner dashboard at `/dashboard`. The interface lives in
`backend/owner_ui/`.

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
