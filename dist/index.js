"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fastify_1 = __importDefault(require("fastify"));
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const mqtt_1 = __importDefault(require("mqtt"));
const auth_1 = __importDefault(require("./auth"));
const authRoutes_1 = require("./routes/authRoutes");
const mqttHandler_1 = require("./mqttHandler");
const commandRoutes_1 = require("./routes/commandRoutes");
const probeRoutes_1 = require("./routes/probeRoutes");
const systemRoutes_1 = require("./routes/systemRoutes");
const fastify = (0, fastify_1.default)({ logger: true });
(0, authRoutes_1.registerAuthRoutes)(fastify);
const MQTT_URL = process.env.MQTT_URL || "mqtt://localhost:1883";
const mqttClient = mqtt_1.default.connect(MQTT_URL);
fastify.get("/", async () => ({ success: true, message: "Backend alive" }));
// Register routes
(0, commandRoutes_1.registerCommandRoutes)(fastify, mqttClient);
(0, probeRoutes_1.registerProbeRoutes)(fastify);
(0, systemRoutes_1.registerSystemRoutes)(fastify);
const start = async () => {
    await fastify.register(auth_1.default);
    (0, mqttHandler_1.startMqttAndSubscribe)(MQTT_URL);
    await fastify.listen({ port: Number(process.env.PORT || 3000), host: "0.0.0.0" });
};
start().catch((err) => {
    console.error(err);
    process.exit(1);
});
