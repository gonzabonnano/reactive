-- Esquema para Cloudflare D1 (binding: DB)
-- Ejecutar con: npx wrangler d1 execute reactive-db --remote --file=./schema.sql

CREATE TABLE IF NOT EXISTS client_avatars (
  dni TEXT PRIMARY KEY,
  avatar_base64 TEXT,
  updated_at TEXT NOT NULL
);
