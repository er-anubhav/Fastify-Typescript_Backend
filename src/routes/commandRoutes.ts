import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { pool } from "../db";
import mqtt from "mqtt";
import { z } from "zod";

const CommandSchema = z.object({
  action: z.string(),
  duration_ms: z.number().optional(),
});

export async function registerCommandRoutes(
  app: FastifyInstance,
  mqttClient: mqtt.MqttClient
) {
  // Publish command (already working)
  interface CommandParams { id: string }
  type CommandBody = z.infer<typeof CommandSchema>
  app.post(
    "/probes/:id/command",
    { preHandler: (app as any).requireRole("operator") as any },
    async (
      req: FastifyRequest<{ Params: CommandParams; Body: CommandBody }>,
      reply: FastifyReply
    ) => {
    const probeId = req.params.id;
    const body = CommandSchema.safeParse(req.body);
    if (!body.success)
      return reply.code(400).send({
        success: false,
        error: { code: "BAD_REQUEST", message: "Invalid command" },
      });

    try {
      const cmd = body.data;
      const dbRes = await pool.query(
        `INSERT INTO commands (probe_id, command, status, issued_by)
         VALUES ($1, $2, 'pending', $3) RETURNING id`,
        [probeId, cmd, "api"]
      );
      const cmdId = dbRes.rows[0].id;
      const topic = `probes/${probeId}/commands`;

      mqttClient.publish(topic, JSON.stringify({ id: cmdId, ...cmd }), { qos: 1 }, async (err?: Error) => {
        if (err) {
          await pool.query("UPDATE commands SET status=$1 WHERE id=$2", ["failed", cmdId]);
          return reply.code(500).send({
            success: false,
            error: { code: "MQTT_PUBLISH_FAIL", message: "Publish failed" },
          });
        }
        await pool.query("UPDATE commands SET status='sent', sent_at=now() WHERE id=$1", [cmdId]);
        return reply.send({
          success: true,
          timestamp: Date.now(),
          data: { id: cmdId, status: "sent" },
        });
      });

      return reply; // prevent Fastify double send
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(500).send({
        success: false,
        error: { code: "DB_ERROR", message },
      });
    }
  }
  );

  // List command history
  interface ListParams { id: string }
  app.get(
    "/probes/:id/commands",
    { preHandler: (app as any).verifyJWT as any },
    async (req: FastifyRequest<{ Params: ListParams }>, reply: FastifyReply) => {
    const { id } = req.params;
    try {
      const res = await pool.query(
        `
        SELECT id, command, status, sent_at, executed_at
        FROM commands
        WHERE probe_id=$1
        ORDER BY id DESC
        LIMIT 50
        `,
        [id]
      );
      return reply.send({
        success: true,
        count: res.rowCount,
        timestamp: Date.now(),
        data: res.rows,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(500).send({
        success: false,
        error: { code: "DB_ERROR", message },
      });
    }
  }
  );
}
