#!/usr/bin/env python3
"""Happy Plant telemetry simulator.

Stands in for the ESP32-C6 so the server + dashboard can be tested before
the real hardware arrives. Publishes the identical JSON contract:

    topic:   $MQTT_TOPIC
    payload: {"moisture": 42.0, "temperature": 21.5, "humidity": 55.0}

Model:
  - soil moisture slowly drops each tick (evapotranspiration)
  - when it gets too dry it is "watered" and jumps back up
  - temperature / humidity drift on a slow diurnal curve plus noise
"""
import json
import math
import os
import random
import time

import paho.mqtt.client as mqtt

MQTT_HOST      = os.getenv("MQTT_HOST", "mqtt")
MQTT_PORT      = int(os.getenv("MQTT_PORT", "1883"))
MQTT_TOPIC     = os.getenv("MQTT_TOPIC", "plant/happyplant/telemetry")
MQTT_CLIENTID  = os.getenv("MQTT_CLIENTID", "happyplant-simulator")

INTERVAL       = float(os.getenv("SIM_INTERVAL", "5"))        # seconds between readings
WATER_AT       = float(os.getenv("SIM_WATER_AT", "25"))       # moisture % that triggers watering
DRY_RATE       = float(os.getenv("SIM_DRY_RATE", "1.2"))      # drying speed multiplier
START_MOISTURE = float(os.getenv("SIM_START_MOISTURE", "60")) # initial moisture %


def connect():
    client = mqtt.Client(client_id=MQTT_CLIENTID)
    while True:
        try:
            client.connect(MQTT_HOST, MQTT_PORT, keepalive=60)
            client.loop_start()
            print(f"[sim] connected to {MQTT_HOST}:{MQTT_PORT}, topic '{MQTT_TOPIC}'", flush=True)
            return client
        except Exception as e:
            print(f"[sim] connect failed: {e}; retrying in 3s", flush=True)
            time.sleep(3)


def main():
    moisture = START_MOISTURE
    client = connect()
    tick = 0
    while True:
        # --- soil drying ---
        moisture -= random.uniform(0.4, 1.0) * DRY_RATE
        watered = False
        if moisture <= WATER_AT:
            moisture = random.uniform(85, 95)   # someone waters the plant
            watered = True
        moisture = max(0.0, min(100.0, moisture))

        # --- environment on a slow diurnal curve ---
        phase = math.sin(tick / 40.0)
        temperature = round(21 + 3 * phase + random.uniform(-0.4, 0.4), 1)
        humidity    = round(55 - 10 * phase + random.uniform(-2, 2), 1)

        payload = {
            "moisture": round(moisture, 1),
            "temperature": temperature,
            "humidity": humidity,
        }
        client.publish(MQTT_TOPIC, json.dumps(payload), qos=0)
        print(f"[sim] -> {json.dumps(payload)}" + ("   <- watered" if watered else ""), flush=True)

        tick += 1
        time.sleep(INTERVAL)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[sim] stopped", flush=True)
