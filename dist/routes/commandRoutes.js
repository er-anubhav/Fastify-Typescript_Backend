"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerCommandRoutes = registerCommandRoutes;
const db_1 = require("../db");
const zod_1 = require("zod");
const CommandSchema = zod_1.z.object({
    action: zod_1.z.string(),
    duration_ms: zod_1.z.number().optional(),
});
async function registerCommandRoutes(app, mqttClient) {
    app.post("/probes/:id/command", { preHandler: app.requireRole("operator") }, async (req, reply) => {
        const probeId = req.params.id;
        const body = CommandSchema.safeParse(req.body);
        if (!body.success)
            return reply.code(400).send({
                success: false,
                error: { code: "BAD_REQUEST", message: "Invalid command" },
            });
        try {
            const cmd = body.data;
            const dbRes = await db_1.pool.query(`INSERT INTO commands (probe_id, command, status, issued_by)
         VALUES ($1, $2, 'pending', $3) RETURNING id`, [probeId, cmd, "api"]);
            const cmdId = dbRes.rows[0].id;
            const topic = `probes/${probeId}/commands`;
            mqttClient.publish(topic, JSON.stringify({ id: cmdId, ...cmd }), { qos: 1 }, async (err) => {
                if (err) {
                    await db_1.pool.query("UPDATE commands SET status=$1 WHERE id=$2", ["failed", cmdId]);
                    return reply.code(500).send({
                        success: false,
                        error: { code: "MQTT_PUBLISH_FAIL", message: "Publish failed" },
                    });
                }
                await db_1.pool.query("UPDATE commands SET status='sent', sent_at=now() WHERE id=$1", [cmdId]);
                return reply.send({
                    success: true,
                    timestamp: Date.now(),
                    data: { id: cmdId, status: "sent" },
                });
            });
            return reply; // prevent Fastify double send
        }
        catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            return reply.code(500).send({
                success: false,
                error: { code: "DB_ERROR", message },
            });
        }
    });
    app.get("/probes/:id/commands", { preHandler: app.verifyJWT }, async (req, reply) => {
        const { id } = req.params;
        try {
            const res = await db_1.pool.query(`
        SELECT id, command, status, sent_at, executed_at
        FROM commands
        WHERE probe_id=$1
        ORDER BY id DESC
        LIMIT 50
        `, [id]);
            return reply.send({
                success: true,
                count: res.rowCount,
                timestamp: Date.now(),
                data: res.rows,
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
}
