# Happy Plant 🌿

A lightweight IoT stack for monitoring your plants' soil moisture — with a
custom, earthy dashboard whose centerpiece is a **living 3D plant** that perks
up when it's happy and droops when it's thirsty.

- **ESP32-C6** reads a capacitive soil sensor and publishes JSON telemetry over MQTT.
- **Raspberry Pi** (Raspberry Pi OS Lite, headless) runs the backend in Docker:
  - **Mosquitto** — MQTT broker
  - **Web** — a small Python service that ingests telemetry into SQLite and
    serves the single-page dashboard (3D plant + moisture history graph).

```
ESP32-C6  ──MQTT──▶  Mosquitto  ──▶  Web service  ──▶  Dashboard (browser)
 plant/<id>/telemetry              SQLite history      3D plant + graph
```

Multiple plants are supported: each device/topic id (`plant/<id>/telemetry`)
becomes its own plant in the dashboard's plant picker.

## Telemetry contract

```
topic:   plant/<plant_id>/telemetry      e.g. plant/monstera/telemetry
payload: {"moisture": 42, "temperature": 21.5, "humidity": 55}
```

`moisture` is the only required field (0–100 %). Others are optional and shown
as secondary stats. The web service subscribes to the wildcard
`plant/+/telemetry`, so any new sensor "just appears".

**Naming a plant:** give it a friendly name, location and emoji by adding an
entry to `web/plants.json` keyed by its topic id. Unknown ids still show up with
a sensible default name.

## Architecture at a glance

| Service | Image / build | Port | Role |
|---------|---------------|------|------|
| `mqtt`  | `eclipse-mosquitto:2` | 1883 | MQTT broker |
| `web`   | `./web` (Python + Flask) | 8080 | MQTT→SQLite ingest + dashboard + JSON API |
| `simulator` | `./simulator` (opt-in) | — | Fakes several ESP32 sensors |

The dashboard is a **React app** (Vite build) with **React Router** for its views
— an all-plants overview, a per-plant dashboard (`/plant/:id`), and a settings
page. The 3D plant uses **Three.js** and the moisture history uses **uPlot**. The
built bundle is baked into the `web` image and served by Flask, which falls back
to `index.html` for client-side routes. Source lives in `web/frontend/`.

### Frontend development

```bash
# hot-reloading UI dev — Vite on :5173, proxying /api to the web container on :8080
docker compose up -d              # (or --profile sim) for the API + live data
npm --prefix web/frontend install # first run only
npm --prefix web/frontend run dev # open http://localhost:5173

# or just: ./scripts/dev.sh   (brings up the stack + starts Vite)
```

Ship UI-only changes to the Pi without an image rebuild via `./scripts/deploy-ui.sh`
(builds locally, copies the bundle into the running container). A full rebuild
(`docker compose up -d --build`) bakes the current UI into the image.

## Configuration (environment variables)

Nothing is hardcoded — the whole stack is driven by env files.

| File | Scope | Committed? |
|------|-------|-----------|
| `.env` | Docker stack (ports, timezone, MQTT wiring, threshold, simulator) | ❌ git-ignored |
| `.env.example` | Template for `.env` | ✅ |
| `web/plants.json` | Plant display metadata (name, location, emoji) | ✅ |
| `firmware/happy-plant/config.h` | Firmware secrets (WiFi, MQTT host, calibration) | ❌ git-ignored |
| `firmware/happy-plant/config.example.h` | Template for `config.h` | ✅ |

Key `.env` values: `WEB_PORT`, `MOISTURE_THRESHOLD`, `MQTT_SUB_TOPIC`
(wildcard the web service listens on), and the simulator's `SIM_PLANTS`.

## Deploy to the Raspberry Pi

Prereqs: Docker + Docker Compose.

```bash
# copy this project onto the Pi, e.g. via git or scp, then:
cd ~/happy-plant
cp .env.example .env          # then edit .env for this environment
docker compose up -d --build  # starts mqtt + web
```

Open the dashboard at `http://<pi-ip>:8080`.

To also run the fake-hardware simulator (several plants, no ESP32 needed):

```bash
docker compose --profile sim up -d --build
```

## Flash the ESP32-C6

1. `cp firmware/happy-plant/config.example.h firmware/happy-plant/config.h`
2. Edit `config.h`: WiFi SSID/password, `MQTT_HOST` (the Pi's LAN IP), and set
   `MQTT_TOPIC` to `plant/<your-plant-id>/telemetry`.
3. Open `firmware/happy-plant/happy-plant.ino` in the Arduino IDE.
4. Install libraries: **PubSubClient**, **ArduinoJson**.
5. Calibrate `AIR_VALUE` / `WATER_VALUE` (see serial monitor with sensor dry vs. in water).
6. Select board **ESP32C6 Dev Module** and upload.

## Verify end-to-end

```bash
# On the Pi — publish a fake reading and watch it hit the dashboard:
docker exec -it plant_mqtt_broker \
  mosquitto_pub -t plant/monstera/telemetry -m '{"moisture":18,"temperature":22}'
```

Open `http://<pi-ip>:8080` — the Monstera's 3D plant should droop, the big
number should read 18 %, and the status pill should flip to "Needs water".

## Tuning

- **Needs-water threshold**: set `MOISTURE_THRESHOLD` in `.env`, then `docker compose up -d`.
- **Ports / timezone / topics**: all in `.env`.
- **Simulated plants**: `SIM_PLANTS` (comma-separated ids) in `.env`.
- **Publish interval (real hardware)**: `PUBLISH_INTERVAL_MS` in `config.h` (default 60 s).
