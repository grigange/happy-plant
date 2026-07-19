# Happy Plant 🌱

A lightweight IoT stack for monitoring a plant's soil moisture.

- **ESP32-C6** reads a capacitive soil sensor and publishes JSON telemetry over MQTT.
- **Raspberry Pi** (Raspberry Pi OS Lite, headless) runs the backend in Docker:
  - **Mosquitto** — MQTT broker
  - **Node-RED** — logic + web dashboard (gauge, history chart, low-moisture alert)

```
ESP32-C6  ──MQTT──▶  Mosquitto  ──▶  Node-RED  ──▶  Dashboard (browser)
 plant/happyplant/telemetry               logic + gauge/chart/alert
```

## Telemetry contract

```
topic:   plant/happyplant/telemetry
payload: {"moisture": 42, "temperature": 21.5, "humidity": 55}
```

`moisture` is the only required field (0–100 %). Others are optional.

## Deploy to the Raspberry Pi

Prereqs: Docker + Docker Compose (the `docker compose up` below builds the Node-RED
image with the dashboard baked in — no manual palette install).

```bash
# copy this project onto the Pi, e.g. via git or scp, then:
cd ~/happy-plant
docker compose up -d --build
```

Services:

| Service    | URL / port                      |
|------------|---------------------------------|
| MQTT       | `mqtt://<pi-ip>:1883`           |
| Node-RED   | `http://<pi-ip>:1880`           |
| Dashboard  | `http://<pi-ip>:1880/ui`        |

## Flash the ESP32-C6

1. Open `firmware/happy-plant/happy-plant.ino` in the Arduino IDE.
2. Install libraries: **PubSubClient**, **ArduinoJson**.
3. Edit the CONFIG block: WiFi SSID/password and `MQTT_HOST` (the Pi's LAN IP).
4. Calibrate `AIR_VALUE` / `WATER_VALUE` (see serial monitor with sensor dry vs. in water).
5. Select board **ESP32C6 Dev Module** and upload.

## Verify end-to-end

```bash
# On the Pi — publish a fake reading and watch it hit the dashboard:
docker exec -it plant_mqtt_broker \
  mosquitto_pub -t plant/happyplant/telemetry -m '{"moisture":18,"temperature":22}'
```

Open `http://<pi-ip>:1880/ui` — the gauge should show 18 % and the status should
flip to the low-moisture warning.

## Tuning

- **Alert threshold**: edit the `moisture alert` function node in Node-RED (default `< 30`).
- **Publish interval**: `PUBLISH_INTERVAL_MS` in the firmware (default 60 s).
