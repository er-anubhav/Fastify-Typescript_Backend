"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerSystemRoutes = registerSystemRoutes;
const db_1 = require("../db");
const prom_client_1 = __importDefault(require("prom-client"));
const counter = new prom_client_1.default.Counter({
    name: "api_requests_total",
    help: "Total HTTP requests served",
});
async function registerSystemRoutes(app) {
    // Health check
    app.get("/health", async (req, reply) => {
        counter.inc();
        try {
            const db = await db_1.pool.query("SELECT NOW()");
            return reply.send({
                success: true,
                timestamp: Date.now(),
                data: {
                    status: "ok",
                    db_time: db.rows[0].now,
                },
            });
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            return reply.code(500).send({
                success: false,
                error: { code: "DB_ERROR", message },
            });
        }
    });
    // Prometheus metrics
    app.get("/metrics", async (req, reply) => {
        const metrics = await prom_client_1.default.register.metrics();
        reply.header("Content-Type", prom_client_1.default.register.contentType);
        return reply.send(metrics);
    });
}
