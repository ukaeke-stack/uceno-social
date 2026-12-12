import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import postgres from "postgres";
import { createPostgresTransactionalAgentAuthorizer } from "../dist/agent-authorization-transaction.js";

const databaseUrl = process.env.TEST_DATABASE_URL;

async function fixture() {
  const schema = "agent_auth_it_" + randomBytes(8).toString("hex");
  const admin = postgres(databaseUrl, { max: 1 });
  await admin.unsafe(`CREATE SCHEMA ${schema}`);
  await admin.unsafe(`SET search_path TO ${schema}`);
  await admin.unsafe(`
    CREATE TABLE virtual_world_agent_permission_grants (
      grant_id text PRIMARY KEY, agent_id text NOT NULL, owner_user_id text NOT NULL,
      world_ids text[] NOT NULL, capabilities text[] NOT NULL, resource_ids text[],
      issued_at timestamptz NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz
    );
    CREATE TABLE virtual_world_agent_consents (
      consent_id text PRIMARY KEY, owner_user_id text NOT NULL, agent_id text NOT NULL,
      grant_id text NOT NULL REFERENCES virtual_world_agent_permission_grants(grant_id),
      world_id text NOT NULL, capabilities text[] NOT NULL, resource_ids text[],
      consent_version integer NOT NULL, granted_at timestamptz NOT NULL,
      expires_at timestamptz NOT NULL, revoked_at timestamptz
    );
    CREATE TABLE virtual_world_agent_authorization_audit (
      id bigserial PRIMARY KEY, event_type text NOT NULL, grant_id text NOT NULL,
      agent_id text NOT NULL, owner_user_id text NOT NULL, capability text NOT NULL,
      world_id text NOT NULL, resource_id text, allowed boolean NOT NULL,
      decision_code text NOT NULL, occurred_at timestamptz NOT NULL
    );
    INSERT INTO virtual_world_agent_permission_grants
      (grant_id,agent_id,owner_user_id,world_ids,capabilities,resource_ids,issued_at,expires_at)
    VALUES ('grant-1','agent-1','owner-1',ARRAY['world-1'],ARRAY['world.read'],NULL,
      to_timestamp(1),to_timestamp(9));
    INSERT INTO virtual_world_agent_consents
      (consent_id,owner_user_id,agent_id,grant_id,world_id,capabilities,resource_ids,
       consent_version,granted_at,expires_at)
    VALUES ('consent-1','owner-1','agent-1','grant-1','world-1',ARRAY['world.read'],
      NULL,1,to_timestamp(1),to_timestamp(9));
  `);
  const authorize = createPostgresTransactionalAgentAuthorizer(admin);
  const request = {
    authenticatedOwnerUserId: "owner-1", grantId: "grant-1", agentId: "agent-1",
    capability: "world.read", worldId: "world-1", now: 2_000,
  };
  return {
    admin, authorize, request, schema,
    async close() {
      await admin.unsafe("RESET search_path");
      await admin.unsafe(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end({ timeout: 2 });
    },
  };
}

test("transactional authorizer uses real PostgreSQL and records allowed decisions", {
  skip: !databaseUrl,
}, async () => {
  const db = await fixture();
  try {
    const result = await db.authorize(db.request);
    assert.equal(result.allowed, true);
    assert.equal(result.decision.code, "authorized");
    const rows = await db.admin`SELECT allowed, decision_code FROM virtual_world_agent_authorization_audit`;
    assert.deepEqual(rows.map(row => [row.allowed, row.decision_code]), [[true, "authorized"]]);
  } finally { await db.close(); }
});

test("expired, revoked and resource-mismatched grants fail closed in PostgreSQL", {
  skip: !databaseUrl,
}, async () => {
  const db = await fixture();
  try {
    const expired = await db.authorize({ ...db.request, now: 9_000 });
    assert.equal(expired.decision.code, "grant_expired");
    await db.admin`UPDATE virtual_world_agent_permission_grants SET revoked_at=to_timestamp(1.5)`;
    const revoked = await db.authorize(db.request);
    assert.equal(revoked.decision.code, "grant_revoked");
    await db.admin`UPDATE virtual_world_agent_permission_grants SET revoked_at=NULL, resource_ids=ARRAY['room-1']`;
    const resourceMismatch = await db.authorize(db.request);
    assert.equal(resourceMismatch.decision.code, "resource_not_granted");
    const audit = await db.admin`SELECT decision_code FROM virtual_world_agent_authorization_audit ORDER BY id`;
    assert.deepEqual(audit.map(row => row.decision_code),
      ["grant_expired", "grant_revoked", "resource_not_granted"]);
  } finally { await db.close(); }
});

test("audit insertion failure rolls back the authorization transaction", {
  skip: !databaseUrl,
}, async () => {
  const db = await fixture();
  try {
    await db.admin`CREATE FUNCTION reject_agent_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'audit_insert_rejected'; END $$`;
    await db.admin`CREATE TRIGGER reject_agent_audit BEFORE INSERT ON virtual_world_agent_authorization_audit
      FOR EACH ROW EXECUTE FUNCTION reject_agent_audit()`;
    await assert.rejects(db.authorize(db.request), /audit_insert_rejected/);
    const rows = await db.admin`SELECT count(*)::int AS count FROM virtual_world_agent_authorization_audit`;
    assert.equal(rows[0].count, 0);
  } finally { await db.close(); }
});

test("grant revocation waits for an authorization transaction holding the grant lock", {
  skip: !databaseUrl,
}, async () => {
  const db = await fixture();
  const writer = postgres(databaseUrl, { max: 1 });
  try {
    await writer.unsafe(`SET search_path TO ${db.schema}`);
    await db.admin`CREATE FUNCTION pause_agent_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_sleep(0.6); RETURN NEW; END $$`;
    await db.admin`CREATE TRIGGER pause_agent_audit BEFORE INSERT ON virtual_world_agent_authorization_audit
      FOR EACH ROW EXECUTE FUNCTION pause_agent_audit()`;
    const authorization = db.authorize(db.request);
    await new Promise(resolve => setTimeout(resolve, 100));
    const revokeStarted = Date.now();
    const revocation = writer`UPDATE virtual_world_agent_permission_grants
      SET revoked_at=to_timestamp(3) WHERE grant_id='grant-1' AND owner_user_id='owner-1'`;
    const [decision, changed] = await Promise.all([authorization, revocation]);
    const blockedFor = Date.now() - revokeStarted;
    assert.equal(decision.allowed, true, "authorization acquired the grant lock before revocation");
    assert.equal(changed.count, 1);
    assert.ok(blockedFor >= 300, `revocation should wait for the authorization commit; waited ${blockedFor}ms`);
    const stored = await db.admin`SELECT revoked_at IS NOT NULL AS revoked FROM virtual_world_agent_permission_grants`;
    assert.equal(stored[0].revoked, true);
  } finally {
    await writer.end({ timeout: 2 });
    await db.close();
  }
});

test("consent withdrawal waits for an authorization transaction holding the consent lock", {
  skip: !databaseUrl,
}, async () => {
  const db = await fixture();
  const writer = postgres(databaseUrl, { max: 1 });
  const observer = postgres(databaseUrl, { max: 1 });
  try {
    await writer.unsafe(`SET search_path TO ${db.schema}`);
    await db.admin`CREATE FUNCTION pause_agent_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_sleep(0.6); RETURN NEW; END $$`;
    await db.admin`CREATE TRIGGER pause_agent_audit BEFORE INSERT ON virtual_world_agent_authorization_audit
      FOR EACH ROW EXECUTE FUNCTION pause_agent_audit()`;
    const authorization = db.authorize(db.request);
    const deadline = Date.now() + 5_000;
    let auditInsertActive = false;
    while (Date.now() < deadline && !auditInsertActive) {
      const active = await observer`
        SELECT count(*)::int AS count FROM pg_stat_activity
        WHERE datname = current_database() AND state = 'active'
          AND query LIKE 'INSERT INTO virtual_world_agent_authorization_audit%'
      `;
      auditInsertActive = active[0].count > 0;
      if (!auditInsertActive) await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal(auditInsertActive, true, "authorization must hold grant and consent locks before withdrawal starts");
    const revokeStarted = Date.now();
    const withdrawal = writer`UPDATE virtual_world_agent_consents
      SET revoked_at=to_timestamp(3)
      WHERE consent_id='consent-1' AND owner_user_id='owner-1' AND revoked_at IS NULL`;
    const [decision, changed] = await Promise.all([authorization, withdrawal]);
    const blockedFor = Date.now() - revokeStarted;
    assert.equal(decision.allowed, true, "authorization acquired the consent lock before withdrawal");
    assert.equal(changed.count, 1);
    assert.ok(blockedFor >= 300, `consent withdrawal should wait for authorization commit; waited ${blockedFor}ms`);
    const stored = await db.admin`SELECT revoked_at IS NOT NULL AS revoked FROM virtual_world_agent_consents`;
    assert.equal(stored[0].revoked, true);
  } finally {
    await observer.end({ timeout: 2 });
    await writer.end({ timeout: 2 });
    await db.close();
  }
});
