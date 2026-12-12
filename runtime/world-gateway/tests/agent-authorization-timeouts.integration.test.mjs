import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("authorization login inherits role-level server timeouts and world pool remains unchanged", {
  skip: !databaseUrl,
}, async () => {
  const worldSql = postgres(databaseUrl, { max: 1, idle_timeout: 5, connect_timeout: 5 });
  const adminSql = postgres(databaseUrl, { max: 1, idle_timeout: 5, connect_timeout: 5 });
  let authorizationSql;

  try {
    // Open the general gateway connection before changing role defaults. Existing
    // sessions keep their current settings; only new authorization logins inherit them.
    const [worldBefore] = await worldSql`SHOW statement_timeout`;
    assert.equal(worldBefore.statement_timeout, "0");

    await adminSql`ALTER ROLE CURRENT_USER SET statement_timeout = '100ms'`;
    await adminSql`ALTER ROLE CURRENT_USER SET idle_in_transaction_session_timeout = '100ms'`;

    authorizationSql = postgres(databaseUrl, { max: 1, idle_timeout: 5, connect_timeout: 5 });
    const [authorizationSetting] = await authorizationSql`SHOW statement_timeout`;
    const [idleSetting] = await authorizationSql`SHOW idle_in_transaction_session_timeout`;
    assert.equal(authorizationSetting.statement_timeout, "100ms");
    assert.equal(idleSetting.idle_in_transaction_session_timeout, "100ms");

    await assert.rejects(
      authorizationSql`SELECT pg_sleep(0.5)`,
      error => error?.code === "57014",
      "PostgreSQL must cancel an authorization statement at its role-enforced deadline",
    );

    const [recovered] = await authorizationSql`SELECT 42::int AS value`;
    assert.equal(recovered.value, 42, "the pool connection must be reusable after cancellation");

    const [worldSetting] = await worldSql`SHOW statement_timeout`;
    assert.equal(worldSetting.statement_timeout, "0",
      "the already-established world-pool session must retain its independent timeout policy");

    const [worldQuery] = await worldSql`SELECT pg_sleep(0.2), 7::int AS value`;
    assert.equal(worldQuery.value, 7,
      "a world-pool statement longer than the authorization deadline must remain unaffected");
  } finally {
    if (authorizationSql) await authorizationSql.end({ timeout: 5 });
    await worldSql.end({ timeout: 5 });
    await adminSql`ALTER ROLE CURRENT_USER RESET statement_timeout`;
    await adminSql`ALTER ROLE CURRENT_USER RESET idle_in_transaction_session_timeout`;
    await adminSql.end({ timeout: 5 });
  }
});
