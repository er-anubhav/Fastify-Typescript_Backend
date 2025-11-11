import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { pool } from "../db";

export async function registerProbeRoutes(app: FastifyInstance) {
  // List all probes
  app.get(
    "/probes",
    { preHandler: (app as any).verifyJWT as any },
    async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      const result = await pool.query(
        "SELECT probe_id, firmware, last_seen, status FROM probes ORDER BY probe_id"
      );
      return reply.send({
        success: true,
        count: result.rowCount,
        timestamp: Date.now(),
        data: result.rows,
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

  // Latest metrics per probe
  interface LatestParams { id: string }
  app.get(
    "/probes/:id/latest",
    { preHandler: (app as any).verifyJWT as any },
    async (req: FastifyRequest<{ Params: LatestParams }>, reply: FastifyReply) => {
    const { id } = req.params;
    try {
      const sql = `
        SELECT DISTINCT ON (metric)
          metric, value, unit, ts
        FROM measurements
        WHERE probe_id = $1
        ORDER BY metric, ts DESC
      `;
      const res = await pool.query(sql, [id]);
      if (!res.rowCount) {
        return reply.code(404).send({
          success: false,
          error: { code: "NOT_FOUND", message: "No data for this probe" },
        });
      }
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

  // History for a specific metric
  interface HistoryParams { id: string }
  interface HistoryQuery { metric?: string; limit?: number }
  app.get(
    "/probes/:id/history",
    { preHandler: (app as any).verifyJWT as any },
    async (
      req: FastifyRequest<{ Params: HistoryParams; Querystring: HistoryQuery }>,
      reply: FastifyReply
    ) => {
    const { id } = req.params;
    const { metric, limit = 100 } = req.query ?? {};
    if (!metric)
      return reply.code(400).send({
        success: false,
        error: { code: "BAD_REQUEST", message: "metric query param required" },
      });

    try {
      const res = await pool.query(
        `
        SELECT value, ts
        FROM measurements
        WHERE probe_id=$1 AND metric=$2
        ORDER BY ts DESC
        LIMIT $3
        `,
        [id, metric, limit]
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
