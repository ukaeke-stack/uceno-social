import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("authorization pool cancels slow statements and recovers without changing the world pool", {
  skip: !databaseUrl,
}, async () => {
  const worldSql = postgres(databaseUrl, { max: 1, idle_timeout: 5, connect_timeout: 5 });
  const authorizationSql = postgres(databaseUrl, {
    max: 1,
    idle_timeout: 5,
    connect_timeout: 5,
    connection: {
      application_name: "uceno-agent-authorization-timeout-test",
      statement_timeout: 100,
      idle_in_transaction_session_timeout: 100,
    },
  });

  try {
    const [authorizationSetting] = await authorizationSql`SHOW statement_timeout`;
    const [idleSetting] = await authorizationSql`SHOW idle_in_transaction_session_timeout`;
    assert.equal(authorizationSetting.statement_timeout, "100ms");
    assert.equal(idleSetting.idle_in_transaction_session_timeout, "100ms");

    await assert.rejects(
      authorizationSql`SELECT pg_sleep(0.5)`,
      error => error?.code === "57014",
      "PostgreSQL must cancel an authorization statement at its server-side deadline",
    );

    const [recovered] = await authorizationSql`SELECT 42::int AS value`;
    assert.equal(recovered.value, 42, "the pool connection must be reusable after cancellation");

    const [worldSetting] = await worldSql`SHOW statement_timeout`;
    assert.equal(worldSetting.statement_timeout, "0",
      "the general world pool must retain its independent timeout policy");

    const [worldQuery] = await worldSql`SELECT pg_sleep(0.2), 7::int AS value`;
    assert.equal(worldQuery.value, 7,
      "a world-pool statement longer than the authorization deadline must remain unaffected");
  } finally {
    await Promise.all([
      authorizationSql.end({ timeout: 5 }),
      worldSql.end({ timeout: 5 }),
    ]);
  }
});
