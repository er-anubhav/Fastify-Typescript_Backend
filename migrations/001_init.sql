-- Create probes registry
CREATE TABLE IF NOT EXISTS probes (
  id bigserial PRIMARY KEY,
  probe_id text UNIQUE NOT NULL,
  secret text NOT NULL,
  firmware text,
  last_seen timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Base measurements table
CREATE TABLE IF NOT EXISTS measurements (
  id bigserial,
  probe_id text NOT NULL REFERENCES probes(probe_id),
  metric text NOT NULL,
  value double precision NOT NULL,
  unit text,
  ts timestamptz NOT NULL,
  seq bigint
);

-- Ensure no conflicting unique constraints exist before converting to hypertable
ALTER TABLE IF EXISTS measurements DROP CONSTRAINT IF EXISTS measurements_pkey;

-- Make hypertable (Timescale)
SELECT create_hypertable('measurements', 'ts', if_not_exists => TRUE);

-- Optional: add an index optimized for common query patterns
CREATE INDEX IF NOT EXISTS idx_measurements_probe_metric_ts ON measurements (probe_id, metric, ts DESC);

-- Commands table (for HTTP->MQTT flow)
CREATE TABLE IF NOT EXISTS commands (
  id bigserial PRIMARY KEY,
  probe_id text NOT NULL,
  command jsonb NOT NULL,
  status text DEFAULT 'pending',
  issued_by text,
  created_at timestamptz DEFAULT now(),
  sent_at timestamptz
);
