import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarIdentitySyncClient.cs", import.meta.url),
  "utf8"
);

test("replacing the authenticated session clears all cached account identity state", () => {
  const initialize = source.match(/public void Initialize\(WorldSessionClient worldSession\)[\s\S]*?\n        }/);
  assert.ok(initialize, "Initialize method must exist");
  assert.match(initialize[0], /availableCharacters = Array\.Empty<AvatarCharacterOption>\(\)/);
  assert.match(initialize[0], /selectedCharacterId = string\.Empty/);
  assert.match(initialize[0], /identityVersion = 0/);
  assert.match(initialize[0], /HasSaveConflict = false/);
  assert.match(initialize[0], /HasUnavailableSelection = false/);
  assert.match(initialize[0], /IdentityChanged\?\.Invoke\(\)/);
});

test("avatar identity client uses the authenticated account identity endpoint", () => {
  assert.match(source, /"\/api\/worlds\/"/);
  assert.match(source, /"\/avatar-identity"/);
  assert.match(source, /UnityWebRequest\.EscapeURL\(requestSession\.WorldId\)/);
  assert.match(source, /SetRequestHeader\("Authorization", "Bearer " \+ requestSession\.AccessToken\)/);
  assert.match(source, /UnityWebRequest\.Get\(url\)/);
  assert.match(source, /new UnityWebRequest\(IdentityUrl\(requestSession\), "PUT"\)/);
});

test("avatar identity saves use optimistic concurrency and stop on conflicts", () => {
  assert.match(source, /expectedVersion = identityVersion/);
  assert.match(source, /request\.responseCode == 409/);
  assert.match(source, /HasSaveConflict = true/);
  assert.match(source, /ReloadAfterConflict/);
});

test("character selection is blocked until the account identity has loaded", () => {
  assert.match(source, /if \(!hasLoaded\)[\s\S]*?Load the account avatar identity before selecting a character\./);
});

test("only server-catalogued characters with versioned asset metadata can be selected", () => {
  assert.match(source, /FindCharacter\(characterId\)/);
  assert.match(source, /option\.assetVersion <= 0/);
  assert.match(source, /string\.IsNullOrWhiteSpace\(option\.assetKey\)/);
  assert.match(source, /string\.IsNullOrWhiteSpace\(option\.rigProfile\)/);
});

test("the identity client does not invent local prefab fallbacks or persist bearer tokens", () => {
  assert.doesNotMatch(source, /Resources\.Load/);
  assert.doesNotMatch(source, /PlayerPrefs/);
  assert.doesNotMatch(source, /File\.WriteAllText/);
});


test("session replacement invalidates in-flight avatar identity requests", () => {
  assert.match(source, /private int sessionGeneration/);
  const initialize = source.match(/public void Initialize\(WorldSessionClient worldSession\)[\s\S]*?\n        }/);
  assert.ok(initialize, "Initialize method must exist");
  assert.match(initialize[0], /sessionGeneration\+\+/);
  assert.match(initialize[0], /loading = false/);
  assert.match(initialize[0], /saving = false/);
  assert.match(source, /LoadRoutine\(WorldSessionClient requestSession, int generation/);
  assert.match(source, /SaveRoutine\(WorldSessionClient requestSession, int generation/);
  assert.match(source, /generation != sessionGeneration \|\| requestSession != session/);
});

test("in-flight identity requests use the session snapshot they were started with", () => {
  assert.match(source, /IdentityUrl\(requestSession\)/);
  assert.match(source, /Bearer " \+ requestSession\.AccessToken/);
  assert.match(source, /IdentityUrl\(WorldSessionClient requestSession\)/);
});


test("stale session responses do not invoke callbacks belonging to the replaced account", () => {
  const loadGuard = source.match(/if \(generation != sessionGeneration \|\| requestSession != session\)[\s\S]*?yield break;/);
  assert.ok(loadGuard, "load request must reject stale sessions");
  assert.doesNotMatch(loadGuard[0], /completed\?\.Invoke/);
  const saveStart = source.indexOf("private IEnumerator SaveRoutine");
  const saveGuard = source.slice(saveStart).match(/if \(generation != sessionGeneration \|\| requestSession != session\)[\s\S]*?yield break;/);
  assert.ok(saveGuard, "save request must reject stale sessions");
  assert.doesNotMatch(saveGuard[0], /completed\?\.Invoke/);
});
