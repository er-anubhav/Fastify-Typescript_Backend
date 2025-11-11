import fetch from "node-fetch";

const PROBE_ID = "probe-test-1";
const command = { action: "relay_on", duration_ms: 5000 };

const res = await fetch(`http://localhost:3000/probes/${PROBE_ID}/command`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(command)
});

console.log("Status:", res.status);
console.log("Raw:", await res.text());