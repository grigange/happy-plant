#pragma once
// ─────────────────────────────────────────────────────────────
// Happy Plant firmware configuration TEMPLATE.
//
//   1. Copy this file to `config.h` (same folder).
//   2. Fill in your real values.
//
// `config.h` is git-ignored, so your WiFi password never gets
// committed. The sketch #includes "config.h", not this file.
// ─────────────────────────────────────────────────────────────

// ---- WiFi ----
#define WIFI_SSID       "YOUR_WIFI_SSID"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"

// ---- MQTT ----
#define MQTT_HOST       "YOUR_PI_LAN_IP"  // Raspberry Pi LAN IP, e.g. 192.168.1.50
#define MQTT_PORT       1883
#define MQTT_TOPIC      "plant/happyplant/telemetry"
#define MQTT_CLIENTID   "happyplant-esp32c6"

// ---- Soil sensor ----
#define MOISTURE_PIN    A0     // capacitive soil sensor analog pin
#define AIR_VALUE       3200   // raw 12-bit ADC reading in dry air (calibrate!)
#define WATER_VALUE     1400   // raw 12-bit ADC reading in water   (calibrate!)

// ---- Timing ----
#define PUBLISH_INTERVAL_MS 60000UL   // publish every 60 s
