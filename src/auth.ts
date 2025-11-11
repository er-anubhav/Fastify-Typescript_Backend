import fp from "fastify-plugin";
import fastifyJwt from "fastify-jwt";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { pool } from "./db";

export default fp(async function (app: FastifyInstance) {
  app.register(fastifyJwt, {
    secret: process.env.JWT_SECRET || "change_me_in_prod",
    sign: { expiresIn: "8h" },
  });

  // ----- decorators -----
  app.decorateRequest("user", null);

  // verify JWT token
  app.decorate(
    "verifyJWT",
    async (req: FastifyRequest, reply: FastifyReply) => {
      try {
        await req.jwtVerify();
      } catch (err) {
        return reply.code(401).send({
          success: false,
          error: { code: "UNAUTH", message: "Invalid or missing token" },
        });
      }
    }
  );

  // check role
  app.decorate("requireRole", (roleName: string) => {
    return async (req: FastifyRequest, reply: FastifyReply) => {
      try {
        await req.jwtVerify();
  const payload: any = (req as any).user || (req as any).jwtPayload;
        const userId = payload?.userId;
        if (!userId) {
          return reply.code(401).send({
            success: false,
            error: { code: "UNAUTH", message: "Missing user id in token" },
          });
        }
        const r = await pool.query(
          "SELECT r.name FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1",
          [userId]
        );
        const dbRole = r.rowCount ? r.rows[0].name : null;
        if (dbRole !== roleName && dbRole !== "admin") {
          return reply.code(403).send({
            success: false,
            error: { code: "FORBIDDEN", message: "Insufficient privileges" },
          });
        }
      } catch {
        return reply.code(401).send({
          success: false,
          error: { code: "UNAUTH", message: "Invalid token" },
        });
      }
    };
  });
});
