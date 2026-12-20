# Single-image build used by Render (render.yaml): the FastAPI backend also serves
# the built React app, so the whole site lives on one URL.
# (docker-compose.yml uses backend/Dockerfile + frontend/Dockerfile instead.)

FROM node:22-alpine AS frontend
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    FRONTEND_DIST=/app/static \
    ENVIRONMENT=production

COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
COPY --from=frontend /frontend/dist /app/static
RUN useradd --create-home appuser && chown -R appuser /app
USER appuser

EXPOSE 10000
# Apply migrations, lock down Supabase's Data API, make sure a super admin exists, then serve.
# Render provides $PORT.
# --proxy-headers: honour X-Forwarded-Proto from Render's HTTPS proxy so redirects stay on https.
CMD ["sh", "-c", "python seed.py && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000} --proxy-headers --forwarded-allow-ips='*'"]
