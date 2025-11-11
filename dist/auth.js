"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const fastify_plugin_1 = __importDefault(require("fastify-plugin"));
const fastify_jwt_1 = __importDefault(require("fastify-jwt"));
const db_1 = require("./db");
exports.default = (0, fastify_plugin_1.default)(async function (app) {
    app.register(fastify_jwt_1.default, {
        secret: process.env.JWT_SECRET || "change_me_in_prod",
        sign: { expiresIn: "8h" },
    });
    // ----- decorators -----
    app.decorateRequest("user", null);
    // verify JWT token
    app.decorate("verifyJWT", async (req, reply) => {
        try {
            await req.jwtVerify();
        }
        catch (err) {
            return reply.code(401).send({
                success: false,
                error: { code: "UNAUTH", message: "Invalid or missing token" },
            });
        }
    });
    // check role
    app.decorate("requireRole", (roleName) => {
        return async (req, reply) => {
            try {
                await req.jwtVerify();
                const payload = req.user || req.jwtPayload;
                const userId = payload?.userId;
                if (!userId) {
                    return reply.code(401).send({
                        success: false,
                        error: { code: "UNAUTH", message: "Missing user id in token" },
                    });
                }
                const r = await db_1.pool.query("SELECT r.name FROM users u JOIN roles r ON u.role_id=r.id WHERE u.id=$1", [userId]);
                const dbRole = r.rowCount ? r.rows[0].name : null;
                if (dbRole !== roleName && dbRole !== "admin") {
                    return reply.code(403).send({
                        success: false,
                        error: { code: "FORBIDDEN", message: "Insufficient privileges" },
                    });
                }
            }
            catch {
                return reply.code(401).send({
                    success: false,
                    error: { code: "UNAUTH", message: "Invalid token" },
                });
            }
        };
    });
});
