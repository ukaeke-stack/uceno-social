import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { canAccessWorld } from "../../lib/world-event-access.mjs";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("shared world access policy enforces visibility, membership, publication and blocks", {
  skip: !databaseUrl,
  timeout: 20000
}, async () => {
  const schema = "uceno_world_access_" + randomUUID().replace(/-/g, "");
  const admin = postgres(databaseUrl, { max: 2, idle_timeout: 5 });
  const scoped = new URL(databaseUrl);
  scoped.searchParams.set("options", `-csearch_path=${schema},public`);
  const db = postgres(scoped.toString(), { max: 2, idle_timeout: 5 });

  const owner = randomUUID();
  const visitor = randomUUID();
  const member = randomUUID();
  const banned = randomUUID();
  const suspended = randomUUID();
  const publicWorld = randomUUID();
  const privateWorld = randomUUID();
  const unlistedWorld = randomUUID();
  const draftWorld = randomUUID();

  try {
    await admin.unsafe(`CREATE SCHEMA "${schema}"`);
    await db.unsafe(`CREATE TABLE virtual_worlds (
      id UUID PRIMARY KEY, owner_user_id UUID, visibility TEXT NOT NULL,
      status TEXT NOT NULL
    )`);
    await db.unsafe(`CREATE TABLE virtual_world_memberships (
      world_id UUID NOT NULL, user_id UUID NOT NULL, status TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member', PRIMARY KEY (world_id, user_id)
    )`);
    await db.unsafe(`CREATE TABLE user_blocks (
      blocker_id UUID NOT NULL, blocked_id UUID NOT NULL,
      PRIMARY KEY (blocker_id, blocked_id)
    )`);

    await db`INSERT INTO virtual_worlds (id, owner_user_id, visibility, status) VALUES
      (${publicWorld}::uuid, ${owner}::uuid, 'public', 'published'),
      (${privateWorld}::uuid, ${owner}::uuid, 'private', 'published'),
      (${unlistedWorld}::uuid, ${owner}::uuid, 'unlisted', 'published'),
      (${draftWorld}::uuid, ${owner}::uuid, 'public', 'draft')`;
    await db`INSERT INTO virtual_world_memberships (world_id, user_id, status) VALUES
      (${privateWorld}::uuid, ${member}::uuid, 'active'),
      (${unlistedWorld}::uuid, ${member}::uuid, 'active'),
      (${privateWorld}::uuid, ${banned}::uuid, 'banned'),
      (${publicWorld}::uuid, ${banned}::uuid, 'banned'),
      (${privateWorld}::uuid, ${suspended}::uuid, 'suspended')`;

    assert.equal(await canAccessWorld(db, publicWorld, visitor), true, "public world is discoverable");
    assert.equal(await canAccessWorld(db, privateWorld, visitor), false, "private world hides from non-members");
    assert.equal(await canAccessWorld(db, privateWorld, member), true, "active private member is admitted");
    assert.equal(await canAccessWorld(db, unlistedWorld, member), true, "active unlisted member is admitted");
    assert.equal(await canAccessWorld(db, unlistedWorld, owner), true, "world owner can access unlisted world");
    assert.equal(await canAccessWorld(db, privateWorld, owner), true, "world owner can access private world");
    assert.equal(await canAccessWorld(db, publicWorld, banned), false, "banned member is denied even on public world");
    assert.equal(await canAccessWorld(db, privateWorld, suspended), false, "suspended member is denied");
    assert.equal(await canAccessWorld(db, draftWorld, owner), false, "unpublished world is denied");

    await db`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${visitor}::uuid, ${owner}::uuid)`;
    assert.equal(await canAccessWorld(db, publicWorld, visitor), false, "block in either direction denies access");
    await db`DELETE FROM user_blocks`;
    await db`INSERT INTO user_blocks (blocker_id, blocked_id) VALUES (${owner}::uuid, ${visitor}::uuid)`;
    assert.equal(await canAccessWorld(db, publicWorld, visitor), false, "reverse block also denies access");
  } finally {
    await db.end({ timeout: 2 }).catch(() => undefined);
    await admin.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
    await admin.end({ timeout: 2 });
  }
});
