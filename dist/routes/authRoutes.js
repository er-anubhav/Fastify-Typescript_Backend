"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerAuthRoutes = registerAuthRoutes;
const bcrypt_1 = __importDefault(require("bcrypt"));
const db_1 = require("../db");
async function registerAuthRoutes(app) {
    // ---- login ----
    app.post("/auth/login", async (req, reply) => {
        const { username, password } = req.body;
        if (!username || !password) {
            return reply.code(400).send({
                success: false,
                error: { code: "BAD_REQUEST", message: "username & password required" },
            });
        }
        try {
            const res = await db_1.pool.query("SELECT id, password_hash FROM users WHERE username=$1", [username]);
            if (!res.rowCount)
                return reply
                    .code(401)
                    .send({ success: false, error: { code: "UNAUTH", message: "Invalid credentials" } });
            const row = res.rows[0];
            const ok = await bcrypt_1.default.compare(password, row.password_hash);
            if (!ok)
                return reply
                    .code(401)
                    .send({ success: false, error: { code: "UNAUTH", message: "Invalid credentials" } });
            const token = app.jwt.sign({ userId: row.id });
            await db_1.pool.query("UPDATE users SET last_login=now() WHERE id=$1", [row.id]);
            return reply.send({
                success: true,
                timestamp: Date.now(),
                data: { token },
            });
        }
        catch (err) {
            return reply
                .code(500)
                .send({ success: false, error: { code: "DB_ERROR", message: err.message } });
        }
    });
    // ---- admin-only: create user ----
    app.post("/auth/create-user", { preHandler: app.requireRole("admin") }, async (req, reply) => {
        const { username, password, role = "operator" } = req.body;
        if (!username || !password) {
            return reply.code(400).send({
                success: false,
                error: { code: "BAD_REQUEST", message: "username & password required" },
            });
        }
        try {
            const hash = await bcrypt_1.default.hash(password, 10);
            const roleRes = await db_1.pool.query("SELECT id FROM roles WHERE name=$1", [role]);
            if (!roleRes.rowCount)
                return reply
                    .code(400)
                    .send({
                    success: false,
                    error: { code: "BAD_ROLE", message: "Unknown role" },
                });
            await db_1.pool.query("INSERT INTO users (username,password_hash,role_id) VALUES ($1,$2,$3)", [username, hash, roleRes.rows[0].id]);
            return reply.send({ success: true });
        }
        catch (err) {
            return reply
                .code(500)
                .send({ success: false, error: { code: "DB_ERROR", message: err.message } });
        }
    });
}
