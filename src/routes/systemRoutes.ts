import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { pool } from "../db";
import client from "prom-client";

const counter = new client.Counter({
  name: "api_requests_total",
  help: "Total HTTP requests served",
});

export async function registerSystemRoutes(app: FastifyInstance) {
  // Health check
  app.get("/health", async (req: FastifyRequest, reply: FastifyReply) => {
    counter.inc();
    try {
      const db = await pool.query("SELECT NOW()");
      return reply.send({
        success: true,
        timestamp: Date.now(),
        data: {
          status: "ok",
          db_time: db.rows[0].now,
        },
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return reply.code(500).send({
        success: false,
        error: { code: "DB_ERROR", message },
      });
    }
  });

  // Prometheus metrics
  app.get("/metrics", async (req: FastifyRequest, reply: FastifyReply) => {
    const metrics = await client.register.metrics();
    reply.header("Content-Type", client.register.contentType);
    return reply.send(metrics);
  });
}
