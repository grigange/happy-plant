#!/usr/bin/env python3
"""Happy Plant web service.

One small process that does two things:

  1. Subscribes to MQTT (`plant/+/telemetry`) in a background thread and writes
     every reading into a local SQLite database.
  2. Serves the single-page dashboard (static files) plus a tiny JSON API the
     page polls for live values and history.

This replaces the old Node-RED stack. No time-series database — just SQLite +
Flask here, serving the built React single-page app (Vite bundle) and a tiny
JSON API. Client-side routes (React Router) fall back to index.html.

MQTT payload contract (unchanged from the ESP32 / simulator):

    topic:   plant/<plant_id>/telemetry
    payload: {"moisture": 42.0, "temperature": 21.5, "humidity": 55.0}
"""
import json
import os
import sqlite3
import threading
import time
from pathlib import Path

import paho.mqtt.client as mqtt
from flask import Flask, jsonify, request, send_from_directory

# ── Config (all overridable via env / .env through docker-compose) ──────────
MQTT_HOST         = os.getenv("MQTT_HOST", "mqtt")
MQTT_PORT         = int(os.getenv("MQTT_PORT", "1883"))
# Base wildcard the service listens on. `+` matches a single plant id level.
MQTT_TOPIC        = os.getenv("MQTT_TOPIC", "plant/+/telemetry")
MQTT_CLIENTID     = os.getenv("MQTT_CLIENTID", "happyplant-web")

DB_PATH           = os.getenv("DB_PATH", "/data/plant.db")
WEB_PORT          = int(os.getenv("WEB_PORT", "8080"))
MOISTURE_THRESHOLD = float(os.getenv("MOISTURE_THRESHOLD", "30"))

BASE_DIR    = Path(__file__).resolve().parent
# The built Vite bundle. Overridable so `flask` can point elsewhere in dev.
STATIC_DIR  = Path(os.getenv("STATIC_DIR", BASE_DIR / "frontend" / "dist"))
PLANTS_FILE = BASE_DIR / "plants.json"

# ── Time ranges → window seconds (None = whole history) ────────────────────
DAY = 86400
RANGES = {
    "week":     7 * DAY,
    "month":    30 * DAY,
    "3months":  90 * DAY,
    "year":     365 * DAY,
    "all":      None,
}

# Bucket sizes are chosen from the data actually present, not from the range
# name. A fixed per-range bucket assumes the plant has been logging for months:
# a sensor deployed 20 minutes ago has hundreds of readings but they all fall in
# one hourly bucket, so "week" renders a single flat dot. Picking the finest
# bucket that still fits the point budget keeps a brand-new plant readable and a
# multi-year history small.
BUCKETS = [
    60, 5 * 60, 15 * 60, 30 * 60,           # minutes
    3600, 3 * 3600, 6 * 3600, 12 * 3600,    # hours
    DAY, 2 * DAY, 7 * DAY, 30 * DAY,        # days
]
TARGET_POINTS = 240


def pick_bucket(span):
    """Finest nice bucket that keeps the payload under TARGET_POINTS."""
    for b in BUCKETS:
        if span / b <= TARGET_POINTS:
            return b
    return BUCKETS[-1]


# ── Database ────────────────────────────────────────────────────────────────
def db_connect():
    """Open a connection. check_same_thread=False so the MQTT thread and the
    Flask request threads can each open their own connections safely."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def db_init():
    Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    conn = db_connect()
    with conn:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS readings (
                plant_id    TEXT    NOT NULL,
                ts          INTEGER NOT NULL,
                moisture    REAL,
                temperature REAL,
                humidity    REAL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_readings_plant_ts "
            "ON readings(plant_id, ts)"
        )
    conn.close()


def insert_reading(plant_id, ts, moisture, temperature, humidity):
    conn = db_connect()
    with conn:
        conn.execute(
            "INSERT INTO readings (plant_id, ts, moisture, temperature, humidity) "
            "VALUES (?, ?, ?, ?, ?)",
            (plant_id, ts, moisture, temperature, humidity),
        )
    conn.close()


# ── Plant metadata ──────────────────────────────────────────────────────────
def load_plant_meta():
    """Editable display metadata: id -> {name, location, emoji}."""
    try:
        with open(PLANTS_FILE, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError) as exc:
        print(f"[web] could not read {PLANTS_FILE}: {exc}", flush=True)
        return {}


def default_meta(plant_id):
    """Sensible defaults so an unknown/new sensor 'just appears'."""
    return {
        "name": plant_id.replace("-", " ").replace("_", " ").title(),
        "location": "",
        "emoji": "🌱",
    }


# ── MQTT ingestion ──────────────────────────────────────────────────────────
def plant_id_from_topic(topic):
    """`plant/monstera/telemetry` -> `monstera`. Returns None if it doesn't fit."""
    parts = topic.split("/")
    if len(parts) >= 2 and parts[0] == "plant":
        return parts[1]
    return None


def on_connect(client, userdata, flags, rc):
    if rc == 0:
        client.subscribe(MQTT_TOPIC, qos=0)
        print(f"[web] MQTT connected, subscribed to '{MQTT_TOPIC}'", flush=True)
    else:
        print(f"[web] MQTT connect failed rc={rc}", flush=True)


def on_message(client, userdata, msg):
    plant_id = plant_id_from_topic(msg.topic)
    if not plant_id:
        return
    try:
        payload = json.loads(msg.payload.decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        print(f"[web] bad payload on {msg.topic}", flush=True)
        return

    moisture = payload.get("moisture")
    if not isinstance(moisture, (int, float)):
        print(f"[web] no numeric 'moisture' on {msg.topic}", flush=True)
        return

    insert_reading(
        plant_id,
        int(time.time()),
        float(moisture),
        _num(payload.get("temperature")),
        _num(payload.get("humidity")),
    )


def _num(v):
    return float(v) if isinstance(v, (int, float)) else None


def start_mqtt():
    client = mqtt.Client(client_id=MQTT_CLIENTID)
    client.on_connect = on_connect
    client.on_message = on_message
    while True:
        try:
            client.connect(MQTT_HOST, MQTT_PORT, keepalive=60)
            break
        except Exception as exc:  # noqa: BLE001 - retry any connect error
            print(f"[web] MQTT connect error: {exc}; retrying in 3s", flush=True)
            time.sleep(3)
    # loop_forever handles reconnects; runs in its own daemon thread.
    client.loop_forever()


# ── Flask app + API ─────────────────────────────────────────────────────────
app = Flask(__name__)


def status_for(moisture):
    if moisture is None:
        return "unknown"
    return "healthy" if moisture >= MOISTURE_THRESHOLD else "needs_water"


@app.get("/api/plants")
def api_plants():
    """Every plant we've ever heard from, merged with editable metadata, each
    carrying its most recent reading + derived status."""
    meta = load_plant_meta()
    conn = db_connect()
    # Latest row per plant_id.
    rows = conn.execute(
        """
        SELECT r.plant_id, r.ts, r.moisture, r.temperature, r.humidity
        FROM readings r
        JOIN (
            SELECT plant_id, MAX(ts) AS mx
            FROM readings GROUP BY plant_id
        ) last ON last.plant_id = r.plant_id AND last.mx = r.ts
        """
    ).fetchall()
    conn.close()

    seen = {row["plant_id"]: row for row in rows}
    # Union of plants that have data and plants declared in plants.json.
    ids = sorted(set(seen) | set(meta))

    plants = []
    for pid in ids:
        m = meta.get(pid) or default_meta(pid)
        row = seen.get(pid)
        latest = None
        if row is not None:
            latest = {
                "ts": row["ts"],
                "moisture": row["moisture"],
                "temperature": row["temperature"],
                "humidity": row["humidity"],
            }
        plants.append({
            "id": pid,
            "name": m.get("name", pid),
            "location": m.get("location", ""),
            "emoji": m.get("emoji", "🌱"),
            "latest": latest,
            "status": status_for(latest["moisture"]) if latest else "unknown",
        })
    return jsonify({"plants": plants, "threshold": MOISTURE_THRESHOLD})


@app.get("/api/plants/<plant_id>/latest")
def api_latest(plant_id):
    conn = db_connect()
    row = conn.execute(
        "SELECT ts, moisture, temperature, humidity FROM readings "
        "WHERE plant_id = ? ORDER BY ts DESC LIMIT 1",
        (plant_id,),
    ).fetchone()
    conn.close()
    if row is None:
        return jsonify({"latest": None, "status": "unknown"})
    latest = dict(row)
    return jsonify({"latest": latest, "status": status_for(latest["moisture"])})


@app.get("/api/plants/<plant_id>/history")
def api_history(plant_id):
    range_key = request.args.get("range", "week")
    if range_key not in RANGES:
        range_key = "week"
    window = RANGES[range_key]

    since = None if window is None else int(time.time()) - window

    conn = db_connect()

    # How much data is actually in the window? The bucket follows from that.
    span_sql = "SELECT MIN(ts) AS lo, MAX(ts) AS hi FROM readings WHERE plant_id = ?"
    span_params = [plant_id]
    if since is not None:
        span_sql += " AND ts >= ?"
        span_params.append(since)
    span_row = conn.execute(span_sql, span_params).fetchone()

    if span_row["lo"] is None:
        conn.close()
        return jsonify({"range": range_key, "bucket": None, "t": [], "moisture": []})

    bucket = pick_bucket(span_row["hi"] - span_row["lo"])

    # Average moisture per time bucket so payloads stay small even for "all".
    sql = (
        "SELECT (ts / ?) * ? AS bucket, AVG(moisture) AS moisture "
        "FROM readings WHERE plant_id = ?"
    )
    params = [bucket, bucket, plant_id]
    if since is not None:
        sql += " AND ts >= ?"
        params.append(since)
    sql += " GROUP BY bucket ORDER BY bucket ASC"

    rows = conn.execute(sql, params).fetchall()
    conn.close()

    return jsonify({
        "range": range_key,
        # The client formats axis ticks from the real span, not the range name.
        "bucket": bucket,
        "t": [row["bucket"] for row in rows],
        "moisture": [
            round(row["moisture"], 1) if row["moisture"] is not None else None
            for row in rows
        ],
    })


@app.get("/")
def index():
    return send_from_directory(STATIC_DIR, "index.html")


@app.get("/<path:filename>")
def static_or_spa(filename):
    """Serve a real built asset if it exists; otherwise fall back to index.html
    so client-side routes (e.g. /plant/monstera, /settings) resolve on refresh /
    deep-link. The /api/* routes are registered above and still take precedence."""
    target = STATIC_DIR / filename
    if target.is_file():
        return send_from_directory(STATIC_DIR, filename)
    return send_from_directory(STATIC_DIR, "index.html")


def main():
    db_init()
    debug = os.getenv("FLASK_DEBUG") == "1"
    if debug:
        # Don't let the browser cache static files during development.
        app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0
    # Under the debug reloader the module is imported twice (a watcher parent
    # and the serving child). Only the serving child sets WERKZEUG_RUN_MAIN, so
    # gate the MQTT subscription on it to avoid two subscribers double-writing.
    if not debug or os.environ.get("WERKZEUG_RUN_MAIN") == "true":
        threading.Thread(target=start_mqtt, name="mqtt", daemon=True).start()
    print(f"[web] serving on 0.0.0.0:{WEB_PORT} (debug={debug})", flush=True)
    app.run(host="0.0.0.0", port=WEB_PORT, debug=debug,
            use_reloader=debug, threaded=True)


if __name__ == "__main__":
    main()
