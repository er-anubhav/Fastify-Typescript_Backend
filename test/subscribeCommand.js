import mqtt from "mqtt";

const MQTT_URL = "mqtt://localhost:1883";
const PROBE_ID = "probe-test-1";
const topic = `probes/${PROBE_ID}/commands`;

const client = mqtt.connect(MQTT_URL);
client.on("connect", () => {
  console.log("connected to MQTT, waiting for commands…");
  client.subscribe(topic);
});

client.on("message", (t, msg) => {
  console.log(`topic: ${t}`);
  console.log("payload:", msg.toString());
});
