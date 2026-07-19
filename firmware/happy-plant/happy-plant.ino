/*
 * Happy Plant - ESP32-C6 soil moisture sensor node
 *
 * Publishes JSON telemetry to the Raspberry Pi MQTT broker:
 *   topic:   plant/happyplant/telemetry
 *   payload: {"moisture":42,"temperature":21.5,"humidity":55}
 *
 * Libraries (install via Arduino Library Manager):
 *   - PubSubClient (by Nick O'Leary)
 *   - ArduinoJson  (by Benoit Blanchon)
 *
 * Board: "ESP32C6 Dev Module" (Arduino-ESP32 core 3.x)
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// All configuration lives in config.h (git-ignored).
// Copy config.example.h -> config.h and fill in your values.
#include "config.h"

WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
unsigned long lastPublish = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.printf("WiFi: connecting to %s", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.printf("\nWiFi: connected, IP=%s\n", WiFi.localIP().toString().c_str());
}

void connectMQTT() {
  while (!mqtt.connected()) {
    Serial.print("MQTT: connecting... ");
    if (mqtt.connect(MQTT_CLIENTID)) {
      Serial.println("connected");
    } else {
      Serial.printf("failed rc=%d, retry in 2s\n", mqtt.state());
      delay(2000);
    }
  }
}

int readMoisturePercent() {
  int raw = analogRead(MOISTURE_PIN);
  // Map raw ADC to 0-100%; dry air -> 0%, submerged -> 100%.
  int pct = map(raw, AIR_VALUE, WATER_VALUE, 0, 100);
  return constrain(pct, 0, 100);
}

void publishTelemetry() {
  JsonDocument doc;
  doc["moisture"]    = readMoisturePercent();
  doc["temperature"] = temperatureRead();  // ESP32 internal die temp (°C)
  // doc["humidity"]  = ...;                // add a DHT/SHT sensor later

  char buf[128];
  size_t n = serializeJson(doc, buf);
  bool ok = mqtt.publish(MQTT_TOPIC, buf, n);
  Serial.printf("MQTT publish [%s] %s -> %s\n", MQTT_TOPIC, buf, ok ? "ok" : "FAIL");
}

void setup() {
  Serial.begin(115200);
  delay(200);
  analogReadResolution(12);           // 0-4095
  connectWiFi();
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
}

void loop() {
  connectWiFi();
  if (!mqtt.connected()) connectMQTT();
  mqtt.loop();

  unsigned long now = millis();
  if (now - lastPublish >= PUBLISH_INTERVAL_MS || lastPublish == 0) {
    lastPublish = now;
    publishTelemetry();
  }
}
