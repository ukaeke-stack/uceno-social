import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const server = readFileSync(new URL("../src/server.ts", import.meta.url), "utf8");
const client = readFileSync(new URL("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/WorldGatewayClient.cs", import.meta.url), "utf8");

test("team treasure catalog responses use the Unity packet field in every outcome", () => {
  const responses = [...server.matchAll(/send\(socket, \{ type: "team_treasure_hunt_catalog", ([^}]+)\}\);/g)];
  assert.equal(responses.length, 4, "rate-limited, secret-missing, successful and failed catalog responses must all exist");
  for (const response of responses) {
    assert.match(response[1], /^teamHunts:/, "server catalog payload must populate teamHunts");
    assert.doesNotMatch(response[1], /\bhunts:/, "server must not send the unrelated history field");
  }
});

test("Unity catalog packet deserializes and publishes teamHunts", () => {
  assert.match(client, /GatewayTreasureTeamHunt\[\] teamHunts;/);
  assert.match(client, /TreasureTeamHuntsReceived\?\.Invoke\(packet\.teamHunts \?\? Array\.Empty<GatewayTreasureTeamHunt>\(\)\)/);
});

test("team reward receipts are recoverable from history after reconnect", () => {
  assert.match(server, /FROM virtual_world_treasure_team_reward_allocations AS allocation/);
  assert.match(server, /WHERE allocation\.user_id = \$\{player\.id\}::uuid AND team\.status = 'completed'/);
  assert.match(server, /teamRewards/);
  assert.match(client, /GatewayTreasureTeamRewardReceipt\[\] teamRewards;/);
  assert.match(client, /TreasureTeamRewardHistoryReceived\?\.Invoke\(packet\.teamRewards \?\? Array\.Empty<GatewayTreasureTeamRewardReceipt>\(\)\)/);
});

test("Unity treasure HUD lets players refresh team hunts and copy invite IDs", () => {
  const hud = readFileSync(new URL("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/TreasureHuntHud.cs", import.meta.url), "utf8");
  assert.match(hud, /REFRESH TEAM HUNTS/);
  assert.match(hud, /RequestTreasureTeamHunts\(\)/);
  assert.match(hud, /COPY TEAM INVITE ID/);
  assert.match(hud, /GUIUtility\.systemCopyBuffer = activeTeamId/);
  assert.match(hud, /Team invite ID copied/);
});


test("active private and team clues are restored after every world join or reconnect", () => {
  const welcomeIndex = server.indexOf('type: "welcome"');
  const restoreIndex = server.indexOf("void pushPrivateTreasureHints(player);", welcomeIndex);
  const releaseIndex = server.indexOf("let releaseStarted = false;", welcomeIndex);
  assert.notEqual(welcomeIndex, -1, "world connection must announce the authenticated player");
  assert.notEqual(restoreIndex, -1, "world connection must restore active private and team clues");
  assert.ok(restoreIndex < releaseIndex, "clue restoration must be scheduled before connection teardown handlers");
  assert.match(server, /async function pushPrivateTreasureHints\(player: Player\)/);
  assert.match(server, /loadPrivateTreasureHints\(sql, player, Date\.now\(\), TREASURE_ASSIGNMENT_SECRET\)/);
  assert.match(server, /loadTeamTreasureHints\(sql, player, Date\.now\(\)\)/);
});
