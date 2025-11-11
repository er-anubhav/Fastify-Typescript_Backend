// run: node test/publish.js
const mqtt = require('mqtt');
const crypto = require('crypto');

const MQTT_URL = process.env.MQTT_URL || 'mqtt://localhost:1883';
const client = mqtt.connect(MQTT_URL);

const secret = 'test-secret-123'; // this must match the probes.secret DB value for probeId
const probeId = 'probe-test-1';

function canonical(payload) {
  return JSON.stringify({
    probeId: payload.probeId,
    timestamp: payload.timestamp,
    seq: payload.seq ?? null,
    samples: payload.samples ?? [],
    diagnostics: payload.diagnostics ?? null,
    metadata: payload.metadata ?? null
  });
}

client.on('connect', () => {
  console.log('connected to mqtt');
  const payload = {
    probeId,
    timestamp: new Date().toISOString(),
    seq: Date.now(),
    samples: [
      { name: 'temperature', value: 26.5, unit: 'C' },
      { name: 'moisture', value: 42, unit: '%' }
    ],
    diagnostics: { battery: 92 },
    metadata: { gps: { lat: 28.6, lon: 77.2 } }
  };
  const sig = crypto.createHmac('sha256', secret).update(canonical(payload)).digest('hex');
  payload.signature = sig;

  client.publish(`probes/${probeId}/telemetry`, JSON.stringify(payload), { qos: 1 }, (err) => {
    if (err) console.error('publish err', err);
    else console.log('published payload');
    process.exit(0);
  });
});
