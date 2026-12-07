FROM node:24-slim AS frontend

WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim

WORKDIR /app

COPY backend/requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ .
COPY --from=frontend /frontend/dist/ owner_ui/
COPY widget/compass-widget.js .

RUN python -c "from core.retrieval import model; model(); print('embedder cached')"

RUN useradd --create-home --uid 1000 appuser && chown -R appuser:appuser /app

USER appuser

EXPOSE 8000

CMD ["sh", "-c", "mkdir -p sites && python manage.py migrate && exec gunicorn compass.wsgi:application --bind 0.0.0.0:8000 --workers 1 --threads 8 --timeout 180"]
