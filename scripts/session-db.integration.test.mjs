import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";

const databaseUrl = process.env.UCENO_TEST_DATABASE_URL;

test("PostgreSQL session registry integration", { skip: !databaseUrl && "UCENO_TEST_DATABASE_URL is not set; CI supplies an isolated PostgreSQL service" }, async (t) => {
  const { Pool } = pg;
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  const client = await pool.connect();
  const schema = `session_test_${randomUUID().replaceAll("-", "")}`;

  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}", public`);
    await client.query(`
      CREATE TABLE users (
        id UUID PRIMARY KEY,
        handle VARCHAR(24) NOT NULL UNIQUE,
        moderation_status VARCHAR(12) NOT NULL DEFAULT 'active'
          CHECK (moderation_status IN ('active', 'suspended', 'disabled')),
        suspended_until TIMESTAMPTZ
      )
    `);
    const migration = await readFile(new URL("../db/migrations/046_user_sessions.sql", import.meta.url), "utf8");
    await client.query(migration);
    const deviceMetadataMigration = await readFile(new URL("../db/migrations/047_session_device_metadata.sql", import.meta.url), "utf8");
    await client.query(deviceMetadataMigration);
    const loginThrottleMigration = await readFile(new URL("../db/migrations/048_login_attempt_throttling.sql", import.meta.url), "utf8");
    await client.query(loginThrottleMigration);

    const userA = randomUUID();
    const userB = randomUUID();
    const userC = randomUUID();
    await client.query(
      "INSERT INTO users (id, handle) VALUES ($1, 'session-a'), ($2, 'session-b'), ($3, 'session-c')",
      [userA, userB, userC]
    );

    await t.test("migration creates a constrained session registry", async () => {
      const indexes = await client.query(
        "SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND tablename = 'user_sessions'",
        [schema]
      );
      assert.ok(indexes.rows.some((row) => row.indexname === "user_sessions_active_user_idx"));
      assert.ok(indexes.rows.some((row) => row.indexname === "user_sessions_expiry_idx"));
      const metadata = await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'user_sessions' AND column_name = 'device_label'", [schema]);
      assert.equal(metadata.rowCount, 1);
      const rawMetadata = await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = 'user_sessions' AND column_name = 'user_agent'", [schema]);
      assert.equal(rawMetadata.rowCount, 0, "raw User-Agent must not be persisted");
      await assert.rejects(
        client.query("INSERT INTO user_sessions (id, user_id, expires_at, device_label) VALUES ($1, $2, NOW() + INTERVAL '1 day', $3)", [randomUUID(), userA, "Mozilla/5.0"]),
        /user_sessions_device_label_allowed/
      );
      await assert.rejects(
        client.query("INSERT INTO user_sessions (id, user_id, expires_at) VALUES ($1, $2, NOW())", [randomUUID(), userA]),
        /user_sessions_expiry_after_creation/
      );
    });

    await t.test("active lookup binds session to the matching user and rejects revoked rows", async () => {
      const sessionId = randomUUID();
      await client.query(
        "INSERT INTO user_sessions (id, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 day')",
        [sessionId, userA]
      );
      const active = await client.query(
        "SELECT s.id FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.user_id = $2 AND s.revoked_at IS NULL AND s.expires_at > NOW()",
        [sessionId, userA]
      );
      const wrongUser = await client.query(
        "SELECT s.id FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.user_id = $2 AND s.revoked_at IS NULL AND s.expires_at > NOW()",
        [sessionId, userB]
      );
      assert.equal(active.rowCount, 1);
      assert.equal(wrongUser.rowCount, 0);
      await client.query("UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1", [sessionId]);
      const revoked = await client.query(
        "SELECT id FROM user_sessions WHERE id = $1 AND revoked_at IS NULL AND expires_at > NOW()",
        [sessionId]
      );
      assert.equal(revoked.rowCount, 0);
    });

    await t.test("revoke-all invalidates every active session for one account only", async () => {
      const first = randomUUID();
      const second = randomUUID();
      const other = randomUUID();
      await client.query(
        "INSERT INTO user_sessions (id, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 day'), ($3, $2, NOW() + INTERVAL '1 day'), ($4, $5, NOW() + INTERVAL '1 day')",
        [first, userA, second, other, userB]
      );
      await client.query("UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL", [userA]);
      const own = await client.query("SELECT id FROM user_sessions WHERE user_id = $1 AND revoked_at IS NULL", [userA]);
      const unrelated = await client.query("SELECT id FROM user_sessions WHERE id = $1 AND revoked_at IS NULL", [other]);
      assert.equal(own.rowCount, 0);
      assert.equal(unrelated.rowCount, 1);
    });

    await t.test("session revocation is scoped to the authenticated account", async () => {
      const ownSession = randomUUID();
      const otherSession = randomUUID();
      await client.query("INSERT INTO user_sessions (id, user_id, expires_at, device_label) VALUES ($1, $2, NOW() + INTERVAL '1 day', $3), ($4, $5, NOW() + INTERVAL '1 day', $3)", [ownSession, userA, "mobile_chrome", otherSession, userB]);
      const revoked = await client.query("UPDATE user_sessions SET revoked_at = NOW() WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL RETURNING id", [ownSession, userA]);
      const unrelated = await client.query("SELECT id FROM user_sessions WHERE id = $1 AND revoked_at IS NULL", [otherSession]);
      assert.equal(revoked.rowCount, 1);
      assert.equal(unrelated.rowCount, 1);
    });

    await t.test("expired sessions are excluded even when not revoked", async () => {
      const id = randomUUID();
      await client.query(
        "INSERT INTO user_sessions (id, user_id, created_at, expires_at) VALUES ($1, $2, NOW() - INTERVAL '2 days', NOW() - INTERVAL '1 day')",
        [id, userC]
      );
      const result = await client.query(
        "SELECT id FROM user_sessions WHERE id = $1 AND revoked_at IS NULL AND expires_at > NOW()",
        [id]
      );
      assert.equal(result.rowCount, 0);
    });

    await t.test("user deletion cascades to session records", async () => {
      const id = randomUUID();
      await client.query(
        "INSERT INTO user_sessions (id, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 day')",
        [id, userC]
      );
      await client.query("DELETE FROM users WHERE id = $1", [userC]);
      const result = await client.query("SELECT id FROM user_sessions WHERE id = $1", [id]);
      assert.equal(result.rowCount, 0);
    });

    await t.test("moderation states are returned to the session authorization boundary", async () => {
      await client.query(
        "UPDATE users SET moderation_status = 'disabled' WHERE id = $1",
        [userA]
      );
      await client.query(
        "UPDATE users SET moderation_status = 'suspended', suspended_until = NOW() + INTERVAL '1 day' WHERE id = $1",
        [userB]
      );
      const states = await client.query(
        "SELECT moderation_status AS \"moderationStatus\", suspended_until AS \"suspendedUntil\" FROM users WHERE id = ANY($1::uuid[]) ORDER BY handle",
        [[userA, userB]]
      );
      assert.equal(states.rows[0].moderationStatus, "disabled");
      assert.equal(states.rows[1].moderationStatus, "suspended");
      assert.ok(new Date(states.rows[1].suspendedUntil).getTime() > Date.now());
    });

    await t.test("retention cleanup removes at most 1,000 aged rows per batch", async () => {
      const insert = await client.query(
        "INSERT INTO user_sessions (id, user_id, created_at, expires_at, revoked_at) SELECT gen_random_uuid(), $1, NOW() - INTERVAL '40 days', NOW() - INTERVAL '35 days', NOW() - INTERVAL '31 days' FROM generate_series(1, 1001)",
        [userA]
      );
      assert.equal(insert.rowCount, 1001);
      const cleanup = async () => client.query(
        `DELETE FROM user_sessions
         WHERE id IN (
           SELECT id FROM user_sessions
           WHERE (revoked_at IS NOT NULL AND revoked_at < NOW() - make_interval(days => $1))
              OR (revoked_at IS NULL AND expires_at < NOW() - make_interval(days => $1))
           ORDER BY COALESCE(revoked_at, expires_at) ASC
           LIMIT 1000
         )
         RETURNING id`,
        [30]
      );
      const firstBatch = await cleanup();
      const secondBatch = await cleanup();
      assert.equal(firstBatch.rowCount, 1000);
      assert.equal(secondBatch.rowCount, 1);
    });

    await t.test("login throttle atomically blocks repeated attempts and stores only a keyed digest", async () => {
      const { createHash } = await import("node:crypto");
      const digest = createHash("sha256").update("integration-test-keyed-identifier").digest("hex");
      const consume = () => client.query(`
        INSERT INTO login_attempt_buckets (identifier_hash, window_started_at, attempts, updated_at)
        VALUES ($1, NOW(), 1, NOW())
        ON CONFLICT (identifier_hash) DO UPDATE SET
          window_started_at = CASE
            WHEN login_attempt_buckets.window_started_at < NOW() - INTERVAL '15 minutes' THEN NOW()
            ELSE login_attempt_buckets.window_started_at END,
          attempts = CASE
            WHEN login_attempt_buckets.window_started_at < NOW() - INTERVAL '15 minutes' THEN 1
            ELSE login_attempt_buckets.attempts + 1 END,
          blocked_until = CASE
            WHEN login_attempt_buckets.blocked_until > NOW() THEN login_attempt_buckets.blocked_until
            WHEN login_attempt_buckets.window_started_at < NOW() - INTERVAL '15 minutes' THEN NULL
            WHEN login_attempt_buckets.attempts + 1 >= 10 THEN NOW() + INTERVAL '15 minutes'
            ELSE NULL END,
          updated_at = NOW()
        RETURNING attempts, blocked_until
      `, [digest]);
      const results = await Promise.all(Array.from({ length: 12 }, () => consume()));
      const allowed = results.filter(result => !result.rows[0].blocked_until);
      const blocked = results.filter(result => result.rows[0].blocked_until);
      assert.equal(allowed.length, 9);
      assert.equal(blocked.length, 3);
      const stored = await client.query("SELECT identifier_hash, attempts FROM login_attempt_buckets WHERE identifier_hash = $1", [digest]);
      assert.equal(stored.rowCount, 1);
      assert.equal(stored.rows[0].attempts, 12);
      assert.equal(stored.rows[0].identifier_hash.length, 64);
      await client.query("DELETE FROM login_attempt_buckets WHERE identifier_hash = $1", [digest]);
      assert.equal((await client.query("SELECT 1 FROM login_attempt_buckets WHERE identifier_hash = $1", [digest])).rowCount, 0);
    });
  } finally {
    await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    client.release();
    await pool.end();
  }
});
