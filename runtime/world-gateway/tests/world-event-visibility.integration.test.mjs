import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("world event access query enforces visibility, membership, ownership and mutual blocks in PostgreSQL", {
  skip: !databaseUrl,
  timeout: 20000
}, async () => {
  const schema = "uceno_event_visibility_" + randomUUID().replace(/-/g, "");
  const admin = postgres(databaseUrl, { max: 1, idle_timeout: 5 });
  const scoped = new URL(databaseUrl);
  scoped.searchParams.set("options", "-csearch_path=" + schema + ",public");
  const db = postgres(scoped.toString(), { max: 2, idle_timeout: 5 });
  const actorId = randomUUID();
  const ownerId = randomUUID();

  async function access(worldId) {
    const rows = await db.unsafe(
      'SELECT w.status, w.visibility, w.owner_user_id AS "ownerUserId", ' +
      'COALESCE(m.status, \\'none\\') AS "membershipStatus", ' +
      'EXISTS (SELECT 1 FROM user_blocks b ' +
      'WHERE (b.blocker_id = $2::uuid AND b.blocked_id = w.owner_user_id) ' +
      'OR (b.blocker_id = w.owner_user_id AND b.blocked_id = $2::uuid)) AS blocked ' +
      'FROM virtual_worlds w LEFT JOIN virtual_world_memberships m ' +
      'ON m.world_id = w.id AND m.user_id = $2::uuid WHERE w.id = $1::uuid LIMIT 1',
      [worldId, actorId]
    );
    const world = rows[0];
    if (!world || world.status !== "published" || world.blocked ||
        world.membershipStatus === "banned" || world.membershipStatus === "suspended") return false;
    return world.visibility === "public" ||
      world.membershipStatus === "active" || world.ownerUserId === actorId;
  }

  async function makeWorld(scenario) {
    const worldId = randomUUID();
    const owner = scenario.owner === "actor" ? actorId : ownerId;
    await db.unsafe(
      "INSERT INTO virtual_worlds (id, status, visibility, owner_user_id) VALUES ($1, $2, $3, $4)",
      [worldId, scenario.status || "published", scenario.visibility, owner]
    );
    if (scenario.membership) {
      await db.unsafe(
        "INSERT INTO virtual_world_memberships (world_id, user_id, status) VALUES ($1, $2, $3)",
        [worldId, actorId, scenario.membership]
      );
    }
    if (scenario.blocked === "actor") {
      await db.unsafe("INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)", [actorId, owner]);
    } else if (scenario.blocked === "owner") {
      await db.unsafe("INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)", [owner, actorId]);
    }
    return worldId;
  }

  try {
    await admin.unsafe('CREATE SCHEMA "' + schema + '"');
    await db.unsafe("CREATE TABLE users (id UUID PRIMARY KEY)");
    await db.unsafe("CREATE TABLE virtual_worlds (id UUID PRIMARY KEY, status TEXT NOT NULL, visibility TEXT NOT NULL, owner_user_id UUID REFERENCES users(id))");
    await db.unsafe("CREATE TABLE virtual_world_memberships (world_id UUID NOT NULL REFERENCES virtual_worlds(id), user_id UUID NOT NULL REFERENCES users(id), status TEXT NOT NULL, PRIMARY KEY (world_id, user_id))");
    await db.unsafe("CREATE TABLE user_blocks (blocker_id UUID NOT NULL REFERENCES users(id), blocked_id UUID NOT NULL REFERENCES users(id), PRIMARY KEY (blocker_id, blocked_id), CHECK (blocker_id <> blocked_id))");
    await db.unsafe("INSERT INTO users (id) VALUES ($1), ($2)", [actorId, ownerId]);

    const scenarios = [
      ["public non-member", { visibility: "public" }, true],
      ["private non-member", { visibility: "private" }, false],
      ["unlisted non-member with known ID", { visibility: "unlisted" }, false],
      ["private active member", { visibility: "private", membership: "active" }, true],
      ["unlisted active member", { visibility: "unlisted", membership: "active" }, true],
      ["private owner", { visibility: "private", owner: "actor" }, true],
      ["unlisted owner", { visibility: "unlisted", owner: "actor" }, true],
      ["banned member on public world", { visibility: "public", membership: "banned" }, false],
      ["suspended member on public world", { visibility: "public", membership: "suspended" }, false],
      ["unpublished public world", { visibility: "public", status: "draft" }, false],
      ["actor blocks owner", { visibility: "public", blocked: "actor" }, false],
      ["owner blocks actor", { visibility: "public", blocked: "owner" }, false]
    ];

    for (const [name, scenario, expected] of scenarios) {
      const worldId = await makeWorld(scenario);
      assert.equal(await access(worldId), expected, name);
    }
  } finally {
    await db.end({ timeout: 2 }).catch(() => undefined);
    await admin.unsafe('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE').catch(() => undefined);
    await admin.end({ timeout: 2 });
  }
});
