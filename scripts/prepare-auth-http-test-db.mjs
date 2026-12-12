import { readFile } from "node:fs/promises";
import pg from "pg";
import { hash } from "bcryptjs";
import { randomUUID } from "node:crypto";

const baseUrl = process.env.UCENO_TEST_DATABASE_ADMIN_URL;
if (!baseUrl) throw new Error("UCENO_TEST_DATABASE_ADMIN_URL is required; never use a production connection string.");
const { Pool, Client } = pg;
const admin = new Client({ connectionString: baseUrl });
await admin.connect();
try {
  const exists = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'uceno_http_test'");
  if (!exists.rowCount) await admin.query('CREATE DATABASE uceno_http_test');
} finally { await admin.end(); }

const url = new URL(baseUrl);
url.pathname = "/uceno_http_test";
const pool = new Pool({ connectionString: url.toString() });
try {
  await pool.query(`
    CREATE TABLE users (
      id UUID PRIMARY KEY,
      display_name VARCHAR(70) NOT NULL,
      handle VARCHAR(24) NOT NULL UNIQUE,
      email VARCHAR(254) UNIQUE,
      phone VARCHAR(16) UNIQUE,
      password_hash TEXT NOT NULL,
      moderation_status VARCHAR(12) NOT NULL DEFAULT 'active'
        CHECK (moderation_status IN ('active', 'suspended', 'disabled')),
      suspended_until TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  for (const file of ["046_user_sessions.sql", "047_session_device_metadata.sql", "048_login_attempt_throttling.sql"]) {
    await pool.query(await readFile(new URL(`../db/migrations/${file}`, import.meta.url), "utf8"));
  }
  const passwordHash = await hash("Http-test-password-2026!", 4);
  await pool.query(
    "INSERT INTO users (id, display_name, handle, email, phone, password_hash) VALUES ($1, 'HTTP Test User A', 'http_test_a', 'http-a@example.test', '+2348000000001', $3), ($2, 'HTTP Test User B', 'http_test_b', 'http-b@example.test', '+2348000000002', $3)",
    [randomUUID(), randomUUID(), passwordHash]
  );
  console.log("Isolated HTTP-test database prepared.");
} finally { await pool.end(); }
