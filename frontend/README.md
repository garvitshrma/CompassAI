# Compass frontend

The React app contains the dark landing page, account screens, owner dashboard,
and live chat preview. The dashboard and embedded widget both use the same
Django chat endpoint.

## Run locally

Install the Python dependencies in `backend/requirements.txt`, then run from the repository root.

```sh
python backend/manage.py migrate
python backend/manage.py runserver
```

From `frontend/`, start Vite with Node.js 22.12+ or 24.

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Vite proxies API requests to
`http://127.0.0.1:8000`. The `COMPASS_DEV_BACKEND` environment variable
overrides that address. Set `GROQ_API_KEY` in the repo's `.env` for
model-generated answers. Matching questions and relevant source excerpts
are also available through Django when the provider is unavailable.

## Deploy on Vercel and Render

Set the Vercel project root to `frontend` and select **Vite**. Vercel builds
`dist/` and proxies owner and embed API requests to the Render service named
in `vercel.json`. Update that hostname if you use a different Django service.

On Render, set `COMPASS_FRONTEND_ORIGINS` to the exact Vercel production
origin, including `https://` and with no trailing slash. Separate multiple
trusted origins with commas. Deploy the Django changes alongside the frontend.
The Start Command in `render.yaml` runs migrations before Gunicorn starts.
For durable accounts and knowledge on Render, set `COMPASS_DB_PATH` to a file
on a persistent volume.

## Set up the widget

Create an account. In **Knowledge**, index a public site or add custom notes.
For direct answers, put a question on its own line, put its answer below, and
separate pairs with a blank line. Save the changes and try a conversation in
the preview. In **Installation**, copy the script tag and place it before the
closing body tag on your website. Use a public HTTPS frontend URL when you
generate a tag for a public website.
