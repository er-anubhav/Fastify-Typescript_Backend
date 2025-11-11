import Fastify from "fastify";
import dotenv from "dotenv";
dotenv.config();
import mqtt from "mqtt";
import authPlugin from "./auth";
import { registerAuthRoutes } from "./routes/authRoutes";
import { startMqttAndSubscribe } from "./mqttHandler";
import { registerCommandRoutes } from "./routes/commandRoutes";
import { registerProbeRoutes } from "./routes/probeRoutes";
import { registerSystemRoutes } from "./routes/systemRoutes";

const fastify = Fastify({ logger: true });
registerAuthRoutes(fastify);

const MQTT_URL = process.env.MQTT_URL || "mqtt://localhost:1883";
const mqttClient = mqtt.connect(MQTT_URL);

fastify.get("/", async () => ({ success: true, message: "Backend alive" }));

// Register routes
registerCommandRoutes(fastify, mqttClient);
registerProbeRoutes(fastify);
registerSystemRoutes(fastify);

const start = async () => {
  await fastify.register(authPlugin);
  startMqttAndSubscribe(MQTT_URL);
  await fastify.listen({ port: Number(process.env.PORT || 3000), host: "0.0.0.0" });
};
start().catch((err) => {
  console.error(err);
  process.exit(1);
});
