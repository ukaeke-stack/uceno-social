import test from "node:test";
import assert from "node:assert/strict";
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
