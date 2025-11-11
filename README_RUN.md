<div align="center">

# Fertobot Backend

Fastify + TypeScript backend for telemetry ingestion, storage (TimescaleDB), command dispatch over MQTT, and a simple JWT-based auth layer.

</div>

## ✨ Features

- MQTT ingestion (EMQX broker) with HMAC validation (probe secret)
- Time-series storage on TimescaleDB (Postgres)
- HTTP API for probes, metrics, and command history
- Command dispatch HTTP -> MQTT
- JWT auth with role-based access (admin/operator)
- Prometheus `/metrics` endpoint

## 🧩 Architecture

- Fastify server (Node 18, TypeScript)
- EMQX as MQTT broker (port 1883)
- TimescaleDB for measurements and metadata
- Redis available (future caching/queues)
- Docker Compose for local dev

```
ESP32 Probe → MQTT (EMQX) → Backend → Postgres/Timescale
								↑                 ↓
					 Commands  ←  HTTP API (JWT)
```

## 🚀 Quick start (Docker Compose)

1) Start the stack:

```powershell
docker compose up -d
```

2) Initialize the database schema:

```powershell
# Option A: run migration file inside the DB container
docker exec -i timescaledb psql -U postgres -d telemetry -f /usr/src/app/migrations/001_init.sql

# Fallback (depending on where migrations are mounted in your setup):
docker exec -it timescaledb bash -c "psql -U postgres -d telemetry -f /var/lib/postgresql/data/migrations/001_init.sql"
```

3) Seed minimal data (a probe and auth tables):

```sql
-- Create roles/users tables if not present (required by the app's auth)
CREATE TABLE IF NOT EXISTS roles (
	id SERIAL PRIMARY KEY,
	name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
	id SERIAL PRIMARY KEY,
	username TEXT UNIQUE NOT NULL,
	password_hash TEXT NOT NULL,
	role_id INT NOT NULL REFERENCES roles(id),
	last_login timestamptz
);

INSERT INTO roles (name) VALUES ('admin') ON CONFLICT DO NOTHING;
INSERT INTO roles (name) VALUES ('operator') ON CONFLICT DO NOTHING;

-- Example probe (the secret is used to sign telemetry payloads)
INSERT INTO probes (probe_id, secret) VALUES ('probe-test-1', 'test-secret-123')
ON CONFLICT (probe_id) DO NOTHING;
```

4) Create an admin user:

```js
// One-off: generate bcrypt(10) hash in Node REPL or a file
require('bcrypt').hash('yourPassword', 10).then(console.log)
```

```sql
INSERT INTO users (username, password_hash, role_id)
VALUES ('admin', 'PASTE_BCRYPT_HASH_HERE', (SELECT id FROM roles WHERE name='admin'));
```

5) Get a JWT and call a protected endpoint:

```powershell
$token = (curl -Method POST -Uri http://localhost:3000/auth/login -H 'Content-Type: application/json' -Body '{"username":"admin","password":"yourPassword"}' | ConvertFrom-Json).data.token
curl http://localhost:3000/probes -H "Authorization: Bearer $token"
```

## 🔧 Configuration

Environment variables (see `docker-compose.yml` for defaults):

- `PORT` (default 3000)
- `MQTT_URL` (e.g., `mqtt://emqx:1883` in Docker; `mqtt://localhost:1883` locally)
- `DATABASE_URL` (e.g., `postgres://postgres:postgres@timescaledb:5432/telemetry`)
- `JWT_SECRET` (default is a dev fallback; set a strong secret in prod)

Local development without Docker:

```powershell
npm install
npm run dev
```

Build & run (Node):

```powershell
npm run build
npm start
```

## 📡 Sending telemetry (test script)

Publish sample telemetry to MQTT using the provided script:

```powershell
node test/publish.js
```

Then verify in DB:

```sql
SELECT * FROM measurements WHERE probe_id='probe-test-1' ORDER BY ts DESC LIMIT 10;
```

## 🔐 Authentication & Authorization

Public endpoints:
- `GET /` alive
- `GET /health`
- `GET /metrics`
- `POST /auth/login` → returns `{ data: { token } }`

JWT required:
- `GET /probes`
- `GET /probes/:id/latest`
- `GET /probes/:id/history?metric=...`
- `GET /probes/:id/commands`

Roles:
- `POST /probes/:id/command` → operator or admin
- `POST /auth/create-user` → admin only

Send header: `Authorization: Bearer <token>`

## 📘 API overview

| Method | Path                       | Auth     | Description                      |
|-------:|----------------------------|----------|----------------------------------|
| GET    | /                          | Public   | Liveness                         |
| GET    | /health                    | Public   | DB health check                  |
| GET    | /metrics                   | Public   | Prometheus metrics               |
| POST   | /auth/login                | Public   | Issue JWT                        |
| POST   | /auth/create-user          | Admin    | Create a new user                |
| GET    | /probes                    | JWT      | List probes                      |
| GET    | /probes/:id/latest         | JWT      | Latest metrics per probe         |
| GET    | /probes/:id/history        | JWT      | Metric history (query: metric)   |
| GET    | /probes/:id/commands       | JWT      | Command history                  |
| POST   | /probes/:id/command        | Operator | Send command to probe            |

## 🧪 Dev tips

- Logs (Docker):
```powershell
docker compose logs -f app
```

- MQTT dashboard (optional): EMQX may expose a dashboard on 8083 depending on the image/config.

## 🛡️ Production notes

- Set a strong `JWT_SECRET`.
- Use Node 18+ and build a production image (multi-stage) if you prefer.
- Restrict `/metrics` if required.
- Harden EMQX and Postgres with proper users/passwords, TLS, and network policies.

## ❓ Troubleshooting

- 401 UNAUTH: missing/invalid token → login again, check header.
- 403 FORBIDDEN: valid token but insufficient role → use an operator/admin token.
- DB errors: ensure migrations ran, and `DATABASE_URL` is correct.
- MQTT publish fails: verify EMQX is up and `MQTT_URL` is reachable from the app.
