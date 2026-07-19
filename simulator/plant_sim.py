#!/usr/bin/env python3
"""Happy Plant telemetry simulator (multi-plant).

Stands in for the ESP32-C6 sensors so the server + dashboard can be tested
before the real hardware arrives. Publishes the identical JSON contract, one
message per plant per tick:

    topic:   plant/<plant_id>/telemetry     (from MQTT_TOPIC_TEMPLATE)
    payload: {"moisture": 42.0, "temperature": 21.5, "humidity": 55.0}

Model (per plant, independent state):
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
MQTT_CLIENTID  = os.getenv("MQTT_CLIENTID", "happyplant-simulator")
# `{plant}` is substituted with each plant id.
TOPIC_TEMPLATE = os.getenv("MQTT_TOPIC_TEMPLATE", "plant/{plant}/telemetry")

SIM_PLANTS     = [p.strip() for p in os.getenv("SIM_PLANTS", "monstera,basil,fern").split(",") if p.strip()]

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
            print(f"[sim] connected to {MQTT_HOST}:{MQTT_PORT}, plants={SIM_PLANTS}", flush=True)
            return client
        except Exception as e:
            print(f"[sim] connect failed: {e}; retrying in 3s", flush=True)
            time.sleep(3)


def new_plant_state(idx):
    """Give each plant slightly different starting conditions + drying speed so
    they don't move in lockstep."""
    return {
        "moisture": START_MOISTURE + random.uniform(-15, 20),
        "dry_rate": DRY_RATE * random.uniform(0.7, 1.3),
        "tick": idx * 7,  # phase-offset the diurnal curve
    }


def step(state):
    """Advance one plant one tick; return (payload, watered)."""
    state["moisture"] -= random.uniform(0.4, 1.0) * state["dry_rate"]
    watered = False
    if state["moisture"] <= WATER_AT:
        state["moisture"] = random.uniform(85, 95)   # someone waters the plant
        watered = True
    state["moisture"] = max(0.0, min(100.0, state["moisture"]))

    phase = math.sin(state["tick"] / 40.0)
    temperature = round(21 + 3 * phase + random.uniform(-0.4, 0.4), 1)
    humidity    = round(55 - 10 * phase + random.uniform(-2, 2), 1)
    state["tick"] += 1

    payload = {
        "moisture": round(state["moisture"], 1),
        "temperature": temperature,
        "humidity": humidity,
    }
    return payload, watered


def main():
    states = {pid: new_plant_state(i) for i, pid in enumerate(SIM_PLANTS)}
    client = connect()
    while True:
        for pid in SIM_PLANTS:
            payload, watered = step(states[pid])
            topic = TOPIC_TEMPLATE.format(plant=pid)
            client.publish(topic, json.dumps(payload), qos=0)
            print(
                f"[sim] {pid:>10} -> {json.dumps(payload)}"
                + ("   <- watered" if watered else ""),
                flush=True,
            )
        time.sleep(INTERVAL)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[sim] stopped", flush=True)
