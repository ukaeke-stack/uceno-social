import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";
import { createServer } from "node:http";
import { createAgentAuthorizationHttpHandler } from "../dist/agent-authorization-http.js";
import { createAgentAuthorizationSqlPool } from "../dist/agent-authorization-sql.js";

test("authorization pool applies PostgreSQL-side statement deadlines", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const sql = createAgentAuthorizationSqlPool(process.env.TEST_DATABASE_URL);
  try {
    const settings = await sql`SELECT
      current_setting('statement_timeout') AS statement_timeout,
      current_setting('idle_in_transaction_session_timeout') AS idle_timeout`;
    assert.equal(settings[0].statement_timeout, "5s");
    assert.equal(settings[0].idle_timeout, "5s");

    const startedAt = Date.now();
    await assert.rejects(
      sql`SELECT pg_sleep(8)`,
      error => error?.code === "57014",
      "PostgreSQL must cancel a statement that exceeds its server-side deadline",
    );
    const elapsedMs = Date.now() - startedAt;
    assert.ok(elapsedMs >= 4_500, `cancellation occurred too early: ${elapsedMs}ms`);
    assert.ok(elapsedMs < 7_500, `cancellation exceeded expected bound: ${elapsedMs}ms`);
  } finally {
    await sql.end({ timeout: 2 });
  }
});


const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test("PostgreSQL terminates a session left idle inside a transaction", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const sql = createAgentAuthorizationSqlPool(process.env.TEST_DATABASE_URL);
  const observer = postgres(process.env.TEST_DATABASE_URL, { max: 1, connect_timeout: 5 });
  let backendPid;
  try {
    await assert.rejects(sql.begin(async tx => {
      const [row] = await tx`SELECT pg_backend_pid() AS pid`;
      backendPid = row.pid;
      await delay(6_500);
      await tx`SELECT 1`;
    }), error => error instanceof Error,
    "PostgreSQL must terminate a transaction left idle beyond its server-side deadline");

    assert.ok(Number.isInteger(backendPid), "the transaction backend PID must be captured");
    const rows = await observer`
      SELECT count(*)::int AS active
      FROM pg_stat_activity
      WHERE pid = ${backendPid}
    `;
    assert.equal(rows[0].active, 0, "the timed-out transaction backend must no longer exist");
  } finally {
    await Promise.all([
      sql.end({ timeout: 2 }),
      observer.end({ timeout: 2 }),
    ]);
  }
});

test("HTTP authorization releases its lease after PostgreSQL cancels the active query", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const sql = createAgentAuthorizationSqlPool(process.env.TEST_DATABASE_URL);
  let releaseCount = 0;
  const server = createServer((req, res) => {
    void createAgentAuthorizationHttpHandler({
      enabled: true,
      sessionSecret: "s".repeat(48),
      rateLimiter: { allow: () => true },
      concurrencyLimiter: {
        acquire: async () => async () => { releaseCount += 1; },
      },
      authorizationTimeoutMs: 15_000,
      authorize: async () => {
        await sql`SELECT pg_sleep(8)`;
        return {
          authenticated: true,
          session: {},
          authorization: { decision: { allowed: true, code: "authorized" } },
        };
      },
    })(req, res);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        assertion: "signed-social-assertion",
        grantId: "grant-123",
        agentId: "agent-123",
        capability: "world.read",
        worldId: "world-123",
      }),
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "agent_authorization_unavailable" });
    assert.equal(releaseCount, 1, "the concurrency lease must be released after query cancellation");
    const rows = await sql`SELECT 1 AS healthy`;
    assert.equal(rows[0].healthy, 1, "the pool must remain usable after statement cancellation");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await sql.end({ timeout: 2 });
  }
});

test("HTTP deadline retains its concurrency lease until PostgreSQL cancels the active query", {
  skip: !process.env.TEST_DATABASE_URL,
}, async () => {
  const sql = createAgentAuthorizationSqlPool(process.env.TEST_DATABASE_URL);
  let releaseCount = 0;
  let authorizationStartedAt = 0;
  const server = createServer((req, res) => {
    void createAgentAuthorizationHttpHandler({
      enabled: true,
      sessionSecret: "s".repeat(48),
      rateLimiter: { allow: () => true },
      concurrencyLimiter: {
        acquire: async () => async () => { releaseCount += 1; },
      },
      authorizationTimeoutMs: 1_000,
      authorize: async () => {
        authorizationStartedAt = Date.now();
        await sql`SELECT pg_sleep(8)`;
        return {
          authenticated: true,
          session: {},
          authorization: { decision: { allowed: true, code: "authorized" } },
        };
      },
    })(req, res);
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        assertion: "signed-social-assertion",
        grantId: "grant-123",
        agentId: "agent-123",
        capability: "world.read",
        worldId: "world-123",
      }),
    });

    assert.equal(response.status, 504, "the HTTP deadline must respond before the database query finishes");
    assert.deepEqual(await response.json(), { error: "agent_authorization_timeout" });
    assert.ok(authorizationStartedAt > 0, "authorization query must have started");
    assert.equal(releaseCount, 0, "the concurrency lease must remain held after the HTTP timeout response");

    const waitStartedAt = Date.now();
    while (releaseCount === 0 && Date.now() - waitStartedAt < 7_500) await delay(50);
    assert.equal(releaseCount, 1, "the lease must release after PostgreSQL cancels the query");
    const elapsedMs = Date.now() - authorizationStartedAt;
    assert.ok(elapsedMs >= 4_500, `database cancellation occurred too early: ${elapsedMs}ms`);
    assert.ok(elapsedMs < 7_500, `database cancellation exceeded its expected bound: ${elapsedMs}ms`);

    const rows = await sql`SELECT 1 AS healthy`;
    assert.equal(rows[0].healthy, 1, "the authorization pool must remain usable after cancellation");
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    await sql.end({ timeout: 2 });
  }
});
