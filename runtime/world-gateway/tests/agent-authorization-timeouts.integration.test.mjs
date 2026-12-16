import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const worldDatabaseUrl = process.env.TEST_DATABASE_URL;
const authorizationDatabaseUrl = process.env.TEST_AGENT_AUTHORIZATION_DATABASE_URL;

test("dedicated authorization login enforces role-level server timeouts and leaves world pool unchanged", {
  skip: !worldDatabaseUrl || !authorizationDatabaseUrl,
}, async () => {
  assert.notEqual(
    authorizationDatabaseUrl,
    worldDatabaseUrl,
    "authorization integration tests require a distinct least-privilege login URL",
  );

  const worldSql = postgres(worldDatabaseUrl, { max: 1, idle_timeout: 5, connect_timeout: 10 });
  const authorizationSql = postgres(authorizationDatabaseUrl, {
    max: 1,
    idle_timeout: 5,
    connect_timeout: 10,
  });

  try {
    // Open both sessions independently: role defaults must apply to the dedicated
    // authorization login, not be injected by client startup parameters.
    const [worldBefore] = await worldSql`SHOW statement_timeout`;
    const [authorizationStatementTimeout] = await authorizationSql`SHOW statement_timeout`;
    const [authorizationIdleTimeout] = await authorizationSql`SHOW idle_in_transaction_session_timeout`;

    assert.equal(worldBefore.statement_timeout, "0",
      "the general world-pool login must retain its independent timeout policy");
    assert.equal(authorizationStatementTimeout.statement_timeout, "5s",
      "the authorization login must inherit the 5-second PostgreSQL role default");
    assert.equal(authorizationIdleTimeout.idle_in_transaction_session_timeout, "5s",
      "the authorization login must inherit the 5-second idle-transaction role default");

    await assert.rejects(
      authorizationSql`SELECT pg_sleep(6)`,
      error => error?.code === "57014",
      "PostgreSQL must cancel an authorization statement at its role-enforced deadline",
    );

    const [recovered] = await authorizationSql`SELECT 42::int AS value`;
    assert.equal(recovered.value, 42,
      "the authorization pool connection must be reusable after server cancellation");

    const [worldSetting] = await worldSql`SHOW statement_timeout`;
    assert.equal(worldSetting.statement_timeout, "0",
      "the world-pool session must retain its independent timeout policy");

    const [worldQuery] = await worldSql`SELECT pg_sleep(5.2), 7::int AS value`;
    assert.equal(worldQuery.value, 7,
      "a world-pool statement longer than the authorization deadline must remain unaffected");
  } finally {
    await Promise.all([
      authorizationSql.end({ timeout: 10 }),
      worldSql.end({ timeout: 10 }),
    ]);
  }
});
