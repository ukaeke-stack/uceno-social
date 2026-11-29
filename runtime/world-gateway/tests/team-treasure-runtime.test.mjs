import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTreasureTeam, joinTreasureTeam, recordTeamTreasureDiscovery } from "../dist/team-treasure-runtime.js";

const huntId = "123e4567-e89b-42d3-a456-426614174010";
const userId = "123e4567-e89b-42d3-a456-426614174011";
const teamId = "123e4567-e89b-42d3-a456-426614174012";
const worldId = "123e4567-e89b-42d3-a456-426614174013";
const secret = "test-only-secret-that-is-at-least-32-characters";
const now = Date.now();

function fakeDb(handler) {
  const calls = [];
  const tx = { unsafe: async (query, params = []) => {
    calls.push({ query, params });
    return handler(query, params, calls) ?? [];
  }};
  return { calls, begin: fn => fn(tx) };
}

test("team create and join reject malformed UUIDs and non-finite time before database access", async () => {
  let opened = false;
  const db = { begin: fn => { opened = true; return fn({ unsafe: async () => [] }); } };
  const malformed = "------------------------------------";
  for (const result of [
    await createTreasureTeam(db, malformed, userId, worldId, 5, now, secret),
    await createTreasureTeam(db, huntId, userId, malformed, 5, now, secret),
    await createTreasureTeam(db, huntId, userId, worldId, 5, Number.NaN, secret),
    await joinTreasureTeam(db, malformed, userId, worldId, now),
    await joinTreasureTeam(db, teamId, userId, malformed, now),
    await joinTreasureTeam(db, teamId, userId, worldId, Number.NaN)
  ]) {
    assert.equal(result.ok, false);
    assert.equal(result.code, "invalid_team_identity");
  }
  assert.equal(opened, false);
});


test("ordinary team discoveries share-lock the hunt and reserve exclusive claim locking for completion", async () => {
  const calls = [];
  const db = {
    begin: async fn => fn({
      unsafe: async (query, params = []) => {
        calls.push({ query, params });
        if (query.includes("FROM virtual_world_instances")) return [{ id: "instance" }];
        if (query.includes("FROM virtual_world_treasure_team_members AS member")) return [];
        return [];
      }
    })
  };
  const result = await recordTeamTreasureDiscovery(db,
    { id: userId, worldId, x: 1, y: 1, z: 1 },
    { id: "fountain-a", cityId: "solsticebay", districtId: "central" },
    now, secret, "123e4567-e89b-42d3-a456-426614174014", userId, 1);
  assert.equal(result.handled, false);
  const discoveryLookup = calls.find(call =>
    call.query.includes("FROM virtual_world_treasure_team_members AS member"));
  assert.ok(discoveryLookup, "team discovery lookup must execute");
  assert.match(discoveryLookup.query, /FOR UPDATE OF team, progress FOR SHARE OF hunt/);
  assert.equal(calls.some(call => call.query.includes("pg_advisory_xact_lock")), false,
    "non-final discovery must not acquire the per-hunt reward-claim lock");
});

test("team creation persists one shared assignment per authored clue step", async () => {
  const points = [
    { id: "223e4567-e89b-42d3-a456-426614174020", sequence: 0, cityId: "solsticebay", districtId: "central", interactableId: "fountain-a" },
    { id: "223e4567-e89b-42d3-a456-426614174021", sequence: 0, cityId: "solsticebay", districtId: "central", interactableId: "fountain-b" },
    { id: "223e4567-e89b-42d3-a456-426614174022", sequence: 1, cityId: "solsticebay", districtId: "central", interactableId: "arch-a" },
    { id: "223e4567-e89b-42d3-a456-426614174023", sequence: 1, cityId: "solsticebay", districtId: "central", interactableId: "arch-b" }
  ];
  const db = fakeDb((query) => {
    if (query.includes("FROM virtual_world_treasure_hunts")) return [{ id: huntId }];
    if (query.includes("FROM virtual_world_treasure_team_members AS member")) return [];
    if (query.includes("INSERT INTO virtual_world_treasure_team_members")) return [{ userId }];
    if (query.includes("FROM virtual_world_treasure_spawn_points")) return points;
    return [];
  });
  const result = await createTreasureTeam(db, huntId, userId, worldId, 5, now, secret);
  assert.equal(result.ok, true);
  assert.equal(result.status, "forming");
  const huntLock = db.calls.find(call => call.query.includes("FROM virtual_world_treasure_hunts"));
  assert.match(huntLock.query, /FOR SHARE/);
  assert.equal(db.calls.filter(call => call.query.includes("INSERT INTO virtual_world_treasure_team_assignments")).length, 1);
  const routeInsert = db.calls.find(call => call.query.includes("INSERT INTO virtual_world_treasure_team_assignments"));
  assert.equal(routeInsert.params[2].length, 2);
  assert.equal(routeInsert.params[3].length, 2);
  assert.equal(db.calls.filter(call => call.query.includes("INSERT INTO virtual_world_treasure_team_progress")).length, 1);
});

test("team creation refuses a weak assignment secret before opening a transaction", async () => {
  let opened = false;
  const db = { begin: fn => { opened = true; return fn({ unsafe: async () => [] }); } };
  const result = await createTreasureTeam(db, huntId, userId, worldId, 5, now, "short");
  assert.equal(result.ok, false);
  assert.equal(result.code, "treasure_assignment_secret_unavailable");
  assert.equal(opened, false);
});

test("joining a forming team activates it after the second member joins", async () => {
  const db = fakeDb((query) => {
    if (query.includes("FROM virtual_world_treasure_teams AS team")) return [{
      id: teamId, huntId, status: "forming", maxMembers: 5, enabled: true, distributionMode: "team",
      startsAt: new Date(now - 1000), endsAt: new Date(now + 60000)
    }];
    if (query.includes("SELECT 1 FROM virtual_world_treasure_team_members")) return [];
    if (query.includes("COUNT(*)::integer AS total")) return [{ total: 1 }];
    if (query.includes("INSERT INTO virtual_world_treasure_team_members")) return [{ userId }];
    return [];
  });
  const result = await joinTreasureTeam(db, teamId, userId, worldId, now);
  assert.equal(result.ok, true);
  assert.equal(result.status, "active");
  assert.equal(result.members, 2);
  const teamLock = db.calls.find(call => call.query.includes("FROM virtual_world_treasure_teams AS team"));
  assert.match(teamLock.query, /FOR UPDATE OF team FOR SHARE OF hunt/);
  assert.equal(db.calls.some(call => call.query.includes("SET status = $2")), true);
});

test("joining a full team is rejected without inserting a member", async () => {
  const db = fakeDb((query) => {
    if (query.includes("FROM virtual_world_treasure_teams AS team")) return [{
      id: teamId, huntId, status: "active", maxMembers: 2, enabled: true, distributionMode: "team",
      startsAt: new Date(now - 1000), endsAt: new Date(now + 60000)
    }];
    if (query.includes("SELECT 1 FROM virtual_world_treasure_team_members")) return [];
    if (query.includes("COUNT(*)::integer AS total")) return [{ total: 2 }];
    return [];
  });
  const result = await joinTreasureTeam(db, teamId, userId, worldId, now);
  assert.equal(result.ok, false);
  assert.equal(result.code, "team_full");
  assert.equal(db.calls.some(call => call.query.includes("INSERT INTO virtual_world_treasure_team_members")), false);
});

test("concurrent team creation returns the winning membership and removes its empty team", async () => {
  let membershipLookups = 0;
  const db = fakeDb((query) => {
    if (query.includes("FROM virtual_world_treasure_hunts")) return [{ id: huntId }];
    if (query.includes("FROM virtual_world_treasure_team_members AS member")) {
      membershipLookups++;
      return membershipLookups === 1 ? [] : [{ id: "223e4567-e89b-42d3-a456-426614174099", status: "active" }];
    }
    if (query.includes("INSERT INTO virtual_world_treasure_team_members")) return [];
    return [];
  });
  const result = await createTreasureTeam(db, huntId, userId, worldId, 5, now, secret);
  assert.equal(result.ok, false);
  assert.equal(result.code, "already_in_treasure_team");
  assert.equal(result.teamId, "223e4567-e89b-42d3-a456-426614174099");
  assert.equal(db.calls.some(call => call.query.includes("DELETE FROM virtual_world_treasure_teams")), true);
  assert.equal(db.calls.some(call => call.query.includes("FROM virtual_world_treasure_spawn_points")), false);
});

test("join membership uniqueness conflict returns without aborting the transaction", async () => {
  const db = fakeDb((query) => {
    if (query.includes("FROM virtual_world_treasure_teams AS team")) return [{
      id: teamId, huntId, status: "forming", maxMembers: 5, enabled: true, distributionMode: "team",
      startsAt: new Date(now - 1000), endsAt: new Date(now + 60000)
    }];
    if (query.includes("SELECT 1 FROM virtual_world_treasure_team_members")) return [];
    if (query.includes("COUNT(*)::integer AS total")) return [{ total: 1 }];
    if (query.includes("INSERT INTO virtual_world_treasure_team_members")) return [];
    return [];
  });
  const result = await joinTreasureTeam(db, teamId, userId, worldId, now);
  assert.equal(result.ok, false);
  assert.equal(result.code, "already_in_another_team_for_hunt");
  assert.equal(db.calls.some(call => call.query.includes("SET status = $2")), false);
});

test("team creation rejects more than 10000 authored spawn points instead of truncating", async () => {
  const oversized = Array.from({ length: 10001 }, (_, index) => ({
    id: "223e4567-e89b-42d3-a456-" + String(index).padStart(12, "0"),
    sequence: index % 2,
    cityId: "solsticebay",
    districtId: "central",
    interactableId: "interactable-" + index
  }));
  const db = fakeDb((query) => {
    if (query.includes("FROM virtual_world_treasure_hunts")) return [{ id: huntId }];
    if (query.includes("FROM virtual_world_treasure_team_members AS member")) return [];
    if (query.includes("INSERT INTO virtual_world_treasure_team_members")) return [{ userId }];
    if (query.includes("FROM virtual_world_treasure_spawn_points")) {
      assert.match(query, /LIMIT 10001/);
      return oversized;
    }
    return [];
  });
  await assert.rejects(
    () => createTreasureTeam(db, huntId, userId, worldId, 5, now, secret),
    /team_treasure_authored_route_unavailable/
  );
  assert.equal(db.calls.some(call => call.query.includes("INSERT INTO virtual_world_treasure_team_assignments")), false);
});

test("team assignment secrets are validated by UTF-8 byte length and runtime type", async () => {
  let opened = false;
  const db = { begin: fn => {
    opened = true;
    return fn({ unsafe: async () => [] });
  }};
  const nonString = await createTreasureTeam(db, huntId, userId, worldId, 5, now, { value: "x".repeat(40) });
  assert.equal(nonString.code, "treasure_assignment_secret_unavailable");
  assert.equal(opened, false);

  const unicodeSecret = await createTreasureTeam(db, huntId, userId, worldId, 5, now, "é".repeat(16));
  assert.equal(opened, true);
  assert.equal(unicodeSecret.code, "team_hunt_unavailable");
});


const secondUserId = "123e4567-e89b-42d3-a456-426614174015";
const instanceId = "123e4567-e89b-42d3-a456-426614174014";
const spawnPointId = "223e4567-e89b-42d3-a456-426614174020";

function completedTeamDb({ allocationAmounts = ["7", "4"], ledgerAmounts = ["7", "4"] } = {}) {
  const calls = [];
  const members = [
    { userId, points: 2 },
    { userId: secondUserId, points: 1 }
  ];
  const db = {
    calls,
    begin: async fn => fn({
      unsafe: async (query, params = []) => {
        calls.push({ query, params });
        if (query.includes("FROM virtual_world_instances")) return [{ id: instanceId }];
        if (query.includes("hunt.reward_earned_credits AS reward")) return [{
          huntId, teamId, ownerUserId: userId, reward: "11", maxRewardClaims: null,
          sequence: 1, spawnPointId, status: "active"
        }];
        if (query.includes("SELECT COUNT(*)::integer AS total") &&
            query.includes("virtual_world_treasure_team_assignments")) return [{ total: 2 }];
        if (query.includes("INSERT INTO virtual_world_treasure_team_discoveries")) return [{ id: "discovery-id" }];
        if (query.includes("SELECT COUNT(*)::integer AS total") &&
            query.includes("virtual_world_treasure_global_claims")) return [{ total: 0 }];
        if (query.includes("virtual_world_treasure_team_reward_allocations") &&
            query.includes("amount::text AS amount") && query.includes("SELECT")) {
          return [
            { userId, points: 2, amount: allocationAmounts[0] },
            { userId: secondUserId, points: 1, amount: allocationAmounts[1] }
          ];
        }
        if (query.includes("contribution_points AS points")) return members;
        if (query.includes("virtual_world_earned_credit_ledger") &&
            query.includes("idempotency_key LIKE") && query.includes("SELECT")) {
          return [
            { userId, amount: ledgerAmounts[0] },
            { userId: secondUserId, amount: ledgerAmounts[1] }
          ];
        }
        if (query.includes("SELECT user_id AS \"userId\" FROM virtual_world_treasure_team_members")) {
          return members.map(member => ({ userId: member.userId }));
        }
        if (query.includes("FROM virtual_world_treasure_reward_items")) return [];
        if (query.includes("UPDATE virtual_world_treasure_team_progress") &&
            query.includes("reward_issued_at")) return [{ team_id: teamId }];
        return [];
      }
    })
  };
  return db;
}

test("final team clue conserves the complete Earned Credits reward across verified contributors", async () => {
  const db = completedTeamDb();
  let result;
  try {
    result = await recordTeamTreasureDiscovery(db,
      { id: userId, worldId, x: 1, y: 1, z: 1 },
      { id: "arch-a", cityId: "solsticebay", districtId: "central" },
      now, secret, instanceId, userId, 1);
  } catch (error) {
    error.message += "\\nSQL calls:\\n" + db.calls.map((call, index) =>
      index + ": " + call.query.replace(/\\s+/g, " ").trim()).join("\\n");
    throw error;
  }

  assert.equal(result.handled, true);
  assert.equal(result.discovered, true);
  assert.equal(result.completed, true);
  assert.equal(result.rewardEarnedCredits, "7");
  assert.equal(result.teamId, teamId);

  const allocationInsert = db.calls.find(call =>
    call.query.includes("INSERT INTO virtual_world_treasure_team_reward_allocations"));
  assert.ok(allocationInsert, "every verified contributor must receive a persisted allocation");
  const ledgerInsert = db.calls.filter(call =>
    call.query.includes("INSERT INTO virtual_world_earned_credit_ledger"));
  assert.equal(ledgerInsert.length, 2, "each positive share must be credited exactly once");
  assert.ok(db.calls.some(call => call.query.includes("pg_advisory_xact_lock")),
    "the final reward-claim cap section must be serialized");
  assert.ok(db.calls.some(call => call.query.includes("reward_issued_at IS NULL")),
    "the completion receipt must only be issued once");
});

test("team completion aborts if persisted allocations disagree with the deterministic split", async () => {
  const db = completedTeamDb({ allocationAmounts: ["8", "3"] });
  await assert.rejects(
    () => recordTeamTreasureDiscovery(db,
      { id: userId, worldId, x: 1, y: 1, z: 1 },
      { id: "arch-a", cityId: "solsticebay", districtId: "central" },
      now, secret, instanceId, userId, 1),
    /team_treasure_allocation_integrity_mismatch/
  );
  assert.equal(db.calls.some(call => call.query.includes("reward_issued_at IS NULL")), false,
    "a mismatched allocation must not be marked as successfully issued");
});


test("Unity treasure HUD displays persisted team reward receipts in history", () => {
  const hud = readFileSync(new URL("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/TreasureHuntHud.cs", import.meta.url), "utf8");
  assert.match(hud, /TreasureTeamRewardHistoryReceived\s*\+=\s*HandleTeamRewardHistory/);
  assert.match(hud, /TreasureTeamRewardHistoryReceived\s*-=\s*HandleTeamRewardHistory/);
  assert.match(hud, /teamRewards\s*=\s*receipts\s*\?\?\s*new GatewayTreasureTeamRewardReceipt\[0\]/);
  assert.match(hud, /TEAM REWARD HISTORY/);
  assert.match(hud, /receipt\.rewardEarnedCredits/);
  assert.match(hud, /receipt\.contributionPoints/);
});
