-- NEXUS INFINITY AI 2.0 initial D1 schema
-- Apply with: npx wrangler d1 execute nexus-infinity-ai-v2 --file=./schema.sql
-- The user_memory table is reserved; do not use until authentication is implemented.

CREATE TABLE IF NOT EXISTS mining_telemetry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  worker_name TEXT NOT NULL,
  pool TEXT NOT NULL,
  hashrate REAL NOT NULL,
  temperature REAL,
  accepted_shares INTEGER,
  rejected_shares INTEGER,
  recorded_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mining_telemetry_recorded_at
ON mining_telemetry(recorded_at DESC);

CREATE TABLE IF NOT EXISTS user_memory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  memory_key TEXT NOT NULL,
  memory_value TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_memory_user_id
ON user_memory(user_id);
