import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarIdentitySyncClient.cs", import.meta.url),
  "utf8"
);

test("avatar identity client uses the authenticated account identity endpoint", () => {
  assert.match(source, /"\/api\/worlds\/"/);
  assert.match(source, /"\/avatar-identity"/);
  assert.match(source, /UnityWebRequest\.EscapeURL\(session\.WorldId\)/);
  assert.match(source, /SetRequestHeader\("Authorization", "Bearer " \+ session\.AccessToken\)/);
  assert.match(source, /UnityWebRequest\.Get\(url\)/);
  assert.match(source, /new UnityWebRequest\(IdentityUrl\(\), "PUT"\)/);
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
