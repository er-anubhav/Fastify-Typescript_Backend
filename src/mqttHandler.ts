import mqtt from 'mqtt';
import { pool } from './db';
import { PayloadSchema, verifyHMAC } from './validation';
import Redis from 'ioredis';

// Initialize Redis with URL if provided, otherwise default to localhost
const redis = process.env.REDIS_URL ? new Redis(process.env.REDIS_URL) : new Redis();

export function startMqttAndSubscribe(mqttUrl: string) {
  const client = mqtt.connect(mqttUrl, { reconnectPeriod: 2000 });
  client.on('connect', () => {
    console.log('MQTT connected');
    client.subscribe('probes/+/telemetry', { qos: 1 }, (err) => {
      if (err) console.error('sub error', err);
    });
  });

  client.on('message', async (topic, msgBuffer) => {
    try {
      const payload = JSON.parse(msgBuffer.toString());
      const parse = PayloadSchema.safeParse(payload);
      if (!parse.success) {
        console.warn('invalid payload schema', parse.error.errors);
        return;
      }
      const data = parse.data;
      // Lookup secret
      const res = await pool.query('SELECT secret FROM probes WHERE probe_id=$1', [data.probeId]);
      if (!res.rowCount) {
        console.warn('unknown probe', data.probeId);
        return;
      }
      const secret = res.rows[0].secret;
      // HMAC verify
      if (!verifyHMAC(secret, data)) {
        console.warn('bad signature for probe', data.probeId);
        return;
      }
      // replay protection using seq in redis
      if (data.seq != null) {
        const key = `seq:${data.probeId}`;
        const last = await redis.get(key);
        if (last && parseInt(last) >= data.seq) {
          console.warn('replayed or out-of-order seq', data.probeId, data.seq);
          return;
        }
        await redis.set(key, data.seq);
      }

      // Insert each sample
      const clientPg = await pool.connect();
      try {
        await clientPg.query('BEGIN');
        for (const s of data.samples) {
          await clientPg.query(
            `INSERT INTO measurements (probe_id, metric, value, unit, ts, seq) VALUES ($1,$2,$3,$4,$5,$6)`,
            [data.probeId, s.name, s.value, s.unit || null, data.timestamp, data.seq ?? null]
          );
        }
        // update last_seen
        await clientPg.query('UPDATE probes SET last_seen = now() WHERE probe_id=$1', [data.probeId]);
        await clientPg.query('COMMIT');
      } catch (e) {
        await clientPg.query('ROLLBACK');
        console.error('db insert failed', e);
      } finally {
        clientPg.release();
      }
    } catch (e) {
      console.error('mqtt message handler error', e);
    }
  });

  client.on('error', (err) => console.error('mqtt error', err));
  return client;
}
