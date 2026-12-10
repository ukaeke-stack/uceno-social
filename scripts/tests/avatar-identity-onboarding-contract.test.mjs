import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const hud = await readFile(
  new URL("../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarCustomizationHud.cs", import.meta.url),
  "utf8"
);
const identityClient = await readFile(
  new URL("../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarIdentitySyncClient.cs", import.meta.url),
  "utf8"
);

test("creator onboarding initializes and loads the account-scoped identity", () => {
  assert.match(hud, /GetComponent<AvatarIdentitySyncClient>\(\)/);
  assert.match(hud, /identitySync\.Initialize\(session\)/);
  assert.match(hud, /identitySync\.Load\(\)/);
});

test("creator onboarding exposes explicit first-selection and unavailable-asset states", () => {
  assert.match(hud, /No character selected\. Approved assets pending\./);
  assert.match(hud, /Saved character unavailable; replacement required\./);
  assert.match(identityClient, /HasUnavailableSelection = !response\.identity\.characterAvailable/);
});

test("onboarding does not fabricate selectable characters or local prefab fallbacks", () => {
  assert.match(identityClient, /availableCharacters = response\.availableCharacters/);
  assert.match(identityClient, /option\.assetVersion <= 0/);
  assert.doesNotMatch(identityClient, /Resources\.Load/);
});

test("creator retries identity loading when the panel opens after session authentication", () => {
  assert.match(hud, /!identitySync\.HasLoaded && !identitySync\.IsLoading/);
  assert.match(hud, /identitySync\.Load\(\)/);
  assert.match(identityClient, /public bool HasLoaded => hasLoaded/);
  assert.match(identityClient, /hasLoaded = true/);
});

test("identity reload clears the previous loaded flag until the new response is validated", () => {
  assert.match(identityClient, /hasLoaded = false;[\s\S]*?SaveStatus = "Loading account avatar identity\.\.\.";[\s\S]*?StartCoroutine\(LoadRoutine\(requestSession, generation, completed\)\)/);
});

test("malformed identity API JSON cannot leave the Unity client stuck loading or saving", () => {
  assert.match(identityClient, /AvatarIdentityLoadResponse response = null;\s*try\s*\{\s*response = JsonUtility\.FromJson<AvatarIdentityLoadResponse>/);
  assert.match(identityClient, /Avatar identity service returned an unreadable response\.";\s*loading = false/);
  assert.match(identityClient, /AvatarIdentitySaveResponse response = null;\s*try\s*\{\s*response = JsonUtility\.FromJson<AvatarIdentitySaveResponse>/);
  assert.match(identityClient, /Avatar identity service returned an unreadable save response\.";\s*saving = false/);
});


test("customization HUD exposes only server-approved avatar catalogue selections", () => {
  assert.match(hud, /identitySync\.AvailableCharacters/);
  assert.match(hud, /identitySync\.Select\(option\.characterId\)/);
  assert.match(hud, /No approved character assets are published yet\./);
  assert.match(hud, /identitySync\.IsSaving/);
  const selectionGuard = hud.match(/bool canSelect = ([^;]+);/);
  assert.ok(selectionGuard, "catalogue selection must have an explicit interaction guard");
  assert.match(selectionGuard[1], /!identitySync\.IsLoading && !identitySync\.IsSaving/);
  assert.doesNotMatch(selectionGuard[1], /creatorSession/);
});
