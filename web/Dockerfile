# ── Stage 1: build the React (Vite) frontend ───────────────────────────────
FROM node:20-slim AS build
WORKDIR /app/frontend

# Install deps first for better layer caching.
COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build          # → /app/frontend/dist

# ── Stage 2: Python runtime that serves the bundle + JSON API ───────────────
FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py /app/app.py
COPY plants.json /app/plants.json
COPY --from=build /app/frontend/dist /app/frontend/dist

EXPOSE 8080

# -u = unbuffered so `docker logs` shows ingestion live
CMD ["python", "-u", "app.py"]
