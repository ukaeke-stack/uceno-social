import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (relative) => readFileSync(new URL(relative, import.meta.url), "utf8");
const server = read("../src/server.ts");
const driver = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarLocomotionDriver.cs");
const builder = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Editor/FreeAssetWorldSceneBuilder.cs");
const importer = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Editor/FreeAssetModelPostprocessor.cs");
const voice = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/WorldSpatialVoiceClient.cs");
const presence = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/WorldPresenceClient.cs");
const validator = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Editor/HumanoidAnimationLibraryValidator.cs");
const wardrobe = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarWardrobeController.cs");
const crowdLod = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarCrowdLod.cs");
const faceScheduler = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarTimestampedFaceFrameScheduler.cs");

test("gateway accepts only the supported imported humanoid gesture states", () => {
  for (const gesture of ["none", "wave", "cheer", "dance", "talk", "turn", "interact"])
    assert.ok(server.includes('"' + gesture + '"'));
});

test("avatar builder requires every imported and retargeted animation clip", () => {
  for (const clip of ["idle", "walk", "run", "talk", "turn", "wave", "cheer", "dance", "interact", "sit"])
    assert.ok(builder.includes('FindClip(clips, "' + clip + '")'), "missing required clip " + clip);
  assert.ok(builder.includes("HumanoidAnimationLibraryValidator.Validate()"));
  assert.ok(builder.includes("AssetDatabase.LoadAllAssetsAtPath(AvatarPath)"));
  assert.ok(builder.includes("CreateHumanoidController"));
  assert.ok(builder.includes("AddGestureState"));
});

test("runtime humanoid locomotion has no procedural gait fallback", () => {
  assert.ok(driver.includes("runtimeAnimatorController == null"));
  assert.ok(driver.includes("SetFloat(MoveSpeedHash"));
  assert.ok(driver.includes("SetTalking(bool talking)"));
  assert.ok(!driver.includes("Mathf.Sin(cycle)"));
  assert.ok(!driver.includes("ApplyDancePose"));
});

test("talk animation follows real local microphone transmit state", () => {
  assert.ok(voice.includes("LocalTransmitChanged"));
  assert.ok(voice.includes("shouldTransmit != lastLocalTransmit"));
  assert.ok(driver.includes("WorldSpatialVoiceClient.LocalTransmitChanged += SetTalking"));
  assert.ok(driver.includes("if (voiceEventSubscribed || motor == null) return"));
  assert.ok(driver.includes("private void BindVoiceEvents()"));
  assert.ok(driver.includes("private void UnbindVoiceEvents()"));
  assert.ok(driver.includes("WorldSpatialVoiceClient.LocalTransmitChanged -= SetTalking"));
  assert.ok(driver.includes("BindVoiceEvents();"));
  assert.ok(presence.includes("ApplyRemoteState(normalizedSpeed"));
});

test("animation FBXs must be Humanoid and retargeted to the UCENO base Avatar", () => {
  assert.ok(importer.includes("ModelImporterAvatarSetup.CopyFromOther"));
  assert.ok(importer.includes("sourceAvatar = sourceAvatar"));
  assert.ok(validator.includes("sourceAvatar != baseAvatar"));
  assert.ok(validator.includes("Assets/UCENO/Animations/Imported"));
});

test("wardrobe binding rejects ambiguous skeletons and malformed bind poses", () => {
  assert.ok(wardrobe.includes("ambiguousAvatarBoneNames"));
  assert.ok(wardrobe.includes("Avatar rig contains duplicate bone names"));
  assert.ok(wardrobe.includes("bindposes.Length != renderer.bones.Length"));
  assert.ok(wardrobe.includes("float.IsNaN(value) || float.IsInfinity(value)"));
  assert.ok(wardrobe.includes("Mathf.Abs(bindpose.determinant)"));
  assert.ok(wardrobe.includes("renderer.bones = mappedBones"));
});

test("provider-neutral facial driver maps authored visemes and expressions without inventing a face rig", () => {
  const facial = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarFacialAnimationDriver.cs");
  for (const viseme of ["Silence", "PP", "FF", "TH", "DD", "KK", "CH", "SS", "NN", "RR", "AA", "E", "I", "O", "U"])
    assert.ok(facial.includes(viseme), "missing viseme " + viseme);
  for (const expression of ["Neutral", "Smile", "Frown", "Surprise", "Concern", "Anger", "Sadness"])
    assert.ok(facial.includes(expression), "missing expression " + expression);
  for (const method of ["ApplyFrame(AvatarFaceFrame frame)", "SetViseme(", "SetExpression(", "SetListening(", "SetSpeaking(", "ResetFrame()"])
    assert.ok(facial.includes(method), "missing facial input method " + method);
  assert.ok(facial.includes("GetComponentsInChildren<SkinnedMeshRenderer>(true)"));
  assert.ok(facial.includes("HasVisemeChannels"));
  assert.ok(facial.includes("HasExpressionChannels"));
  assert.ok(facial.includes("HasListeningChannels"));
  assert.ok(facial.includes("private void OnValidate()"));
  assert.ok(facial.includes("blendSpeed = IsFinite(blendSpeed)"));
  assert.ok(facial.includes("listeningAttentionWeight = IsFinite(listeningAttentionWeight)"));
  assert.ok(facial.includes("bool isViseme = TryResolveViseme(shape, out AvatarViseme viseme);"));
  assert.ok(facial.includes("bool isExpression = TryResolveExpression(shape, out AvatarFaceExpression expression);"));
  assert.ok(facial.includes("bool isListening = ContainsAny(Normalize(shape), \"browattention\", \"listeningbrow\");"));
  assert.ok(facial.includes("int owners = (isViseme ? 1 : 0) + (isExpression ? 1 : 0) + (isListening ? 1 : 0);"));
  assert.ok(facial.includes("if (owners > 1)"));
  assert.ok(facial.includes("will be ignored"));
  assert.ok(facial.includes("else if (isExpression)"));
  assert.ok(facial.includes("else if (isListening)"));
  assert.ok(facial.includes("hasFaceMesh = true;"));
  assert.ok(facial.includes("renderer.SetBlendShapeWeight"));
  assert.ok(facial.includes("Enum.IsDefined(typeof(AvatarViseme), viseme)"));
  assert.ok(facial.includes("Enum.IsDefined(typeof(AvatarFaceExpression), expression)"));
  assert.ok(facial.includes("public static bool IsDriverOwnedBlendShapeName(string shapeName)"));
  assert.ok(facial.includes("TryResolveViseme(shapeName, out _)"));
  assert.ok(facial.includes("TryResolveExpression(shapeName, out _)"));
  assert.ok(facial.includes("!float.IsNaN(value) && !float.IsInfinity(value)"));
  assert.ok(validator.includes("FindFacialChannelConflicts(clip, path, errors)"));
  assert.ok(validator.includes("binding.propertyName.StartsWith(\"blendShape.\", StringComparison.Ordinal)"));
  assert.ok(validator.includes("AvatarFacialAnimationDriver.IsDriverOwnedBlendShapeName(shapeName)"));
  assert.ok(validator.includes("runtime facial channels have exclusive ownership"));
  assert.ok(facial.includes("!IsFinite(weight)"));
  assert.ok(!facial.includes("Nuplex"));
  assert.ok(!facial.includes("MetaHuman"));
});

test("active conversations retain facial animation beyond the near crowd tier", () => {
  assert.ok(crowdLod.includes("AvatarFacialAnimationDriver facial;"));
  assert.ok(crowdLod.includes("facial.IsListening || facial.IsSpeaking"));
  assert.ok(crowdLod.includes("facial.enabled = facialDetail || activeConversation"));
  assert.ok(crowdLod.includes("bool facialStateChanged"));
  assert.ok(crowdLod.includes("facial.enabled != (tier == 0 || activeConversation)"));
});

test("timestamped facial frames are scheduled on the audio DSP clock with bounded thread-safe buffering", () => {
  for (const token of [
    "SubmitFrameAtDspTime(AvatarFaceFrame frame, double targetDspTime, int generation)",
    "CurrentGeneration",
    "generation != currentGeneration",
    "currentGeneration = currentGeneration == int.MaxValue ? 1 : currentGeneration + 1",
    "AudioSettings.dspTime",
    "MaxBufferedFrames = 256",
    "lock (gate)",
    "double.IsNaN(targetDspTime)",
    "double.IsInfinity(targetDspTime)",
    "targetDspTime <= lastAppliedDspTime || targetDspTime <= latestObservedDspTime",
    "latestObservedDspTime = System.Math.Max(latestObservedDspTime, now)",
    "frames.Insert(low",
    "frames.RemoveAt(0)",
    "SubmitReset()",
    "driver.ResetFrame()",
    "driver.ApplyFrame(dueFrame)",
  ]) assert.ok(faceScheduler.includes(token), "missing timestamp scheduler contract: " + token);
  assert.ok(!faceScheduler.includes("UnityEngine.Object.FindObjectOfType"));
});


test("humanoid social gaze and blink tuning is bounded and rejects self-targets", () => {
  const social = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarSocialExpressionDriver.cs");
  for (const token of [
    "private void OnValidate()",
    "headTurnSpeed = IsFinite(headTurnSpeed) ? Mathf.Clamp(headTurnSpeed, 0.1f, 20f) : 5f;",
    "maxYaw = IsFinite(maxYaw) ? Mathf.Clamp(maxYaw, 0f, 90f) : 32f;",
    "maxPitch = IsFinite(maxPitch) ? Mathf.Clamp(maxPitch, 0f, 60f) : 18f;",
    "blinkIntervalMin = IsFinite(blinkIntervalMin)",
    "blinkIntervalMax = IsFinite(blinkIntervalMax)",
    "blinkDuration = IsFinite(blinkDuration)",
    "idleHeadYaw = IsFinite(idleHeadYaw)",
    "idleHeadPitch = IsFinite(idleHeadPitch)",
    "target.IsChildOf(transform)",
    "HumanBodyBones.Head",
    "UpdateHeadLook();",
    "UpdateBlink();",
    "Mathf.Clamp(targetYaw, -maxYaw, maxYaw)",
    "Mathf.Clamp(targetPitch, -maxPitch, maxPitch)",
    "ScheduleNextBlink();"
  ]) assert.ok(social.includes(token), "missing safe gaze/blink behaviour: " + token);
  assert.ok(social.includes("head.localRotation = Quaternion.Slerp("));
  assert.ok(social.includes("float animatedWeight = channel.renderer.GetBlendShapeWeight(channel.index)"));
  assert.ok(!social.includes("headBaseRotation"));
});


test("facial scheduler invalidates interrupted utterances before accepting new frames", () => {
  const block = (source, signature) => {
    const start = source.indexOf(signature);
    assert.notEqual(start, -1, "missing method " + signature);
    const open = source.indexOf("{", start);
    let depth = 0;
    for (let i = open; i < source.length; i++) {
      if (source[i] === "{") depth++;
      if (source[i] === "}" && --depth === 0) return source.slice(open + 1, i);
    }
    assert.fail("unclosed method " + signature);
  };
  const submit = block(faceScheduler, "public bool SubmitFrameAtDspTime(");
  const reset = block(faceScheduler, "public void SubmitReset()");
  const update = block(faceScheduler, "private void LateUpdate()");
  assert.ok(submit.indexOf("generation != currentGeneration") >= 0);
  assert.ok(submit.indexOf("generation != currentGeneration") < submit.indexOf("frames.Insert("),
    "reject stale generations before queue insertion");
  assert.ok(reset.indexOf("frames.Clear()") < reset.indexOf("currentGeneration ="),
    "clear interrupted frames before advancing the utterance generation");
  assert.ok(reset.indexOf("currentGeneration =") < reset.indexOf("resetPending = true"),
    "publish the new generation before scheduling the main-thread reset");
  assert.ok(update.indexOf("if (resetPending)") < update.indexOf("while (frames.Count > 0"),
    "process reset before considering queued frames");
  assert.ok(update.indexOf("if (applyReset) driver.ResetFrame()") < update.indexOf("else if (hasDueFrame)"),
    "reset takes precedence over a due frame in the same update");
  assert.ok(submit.includes("frames.Count >= MaxBufferedFrames"),
    "retain the bounded queue under bursty provider callbacks");
});


test("conversation provider adapter contract defines timing, lifecycle, privacy and verification gates", () => {
  const contract = read("../../../docs/virtual-world/conversation-provider-adapter-contract.md");
  for (const token of [
    "No provider SDK, credentials, live speech stream, or production adapter is connected",
    "sessionId",
    "utteranceId",
    "sequence",
    "receivedMonotonicTime",
    "audioChunkStartDspTime + visemeOffsetSeconds",
    "CurrentGeneration",
    "SubmitReset()",
    "User barge-in",
    "Provider disconnect/error",
    "End the session idempotently",
    "Nigeria/regional availability",
    "A fake deterministic provider only for automated contract tests",
    "No Unity API calls from worker threads",
    "No audio or facial activity after session end",
    "Android device profiling"
  ]) assert.ok(contract.includes(token), "missing provider adapter requirement: " + token);
});


test("facial mailbox rejects stale utterance frames after invalidation", () => {
  const mailbox = read("../../../unity/UCENOVirtualWorld/Assets/UCENO/Scripts/AvatarFaceFrameMailbox.cs");
  const block = (source, signature) => {
    const start = source.indexOf(signature);
    assert.notEqual(start, -1, "missing method " + signature);
    const open = source.indexOf("{", start);
    let depth = 0;
    for (let i = open; i < source.length; i++) {
      if (source[i] === "{") depth++;
      if (source[i] === "}" && --depth === 0) return source.slice(open + 1, i);
    }
    assert.fail("unclosed method " + signature);
  };
  const submit = block(mailbox, "public bool SubmitFrame(AvatarFaceFrame frame, int frameGeneration)");
  const invalidate = block(mailbox, "public int InvalidateUtterance()");
  const reset = block(mailbox, "public void SubmitReset()");
  const update = block(mailbox, "private void LateUpdate()");
  assert.ok(mailbox.includes("public int CurrentGeneration"));
  assert.ok(!mailbox.includes("public void SubmitFrame(AvatarFaceFrame frame)"),
    "do not expose an unversioned submission path that can revive stale provider frames");
  assert.ok(submit.indexOf("frameGeneration != generation") >= 0);
  assert.ok(submit.indexOf("frameGeneration != generation") < submit.indexOf("pendingFrame = frame"));
  assert.ok(submit.includes("resetPending"));
  assert.ok(invalidate.indexOf("hasPendingFrame = false") < invalidate.indexOf("generation ="));
  assert.ok(invalidate.indexOf("generation =") < invalidate.indexOf("resetPending = true"));
  assert.ok(invalidate.includes("generation == int.MaxValue ? 1 : generation + 1"));
  assert.ok(reset.includes("InvalidateUtterance()"));
  assert.ok(update.indexOf("applyReset = resetPending") < update.indexOf("applyFrame = hasPendingFrame && !applyReset"));
  assert.ok(update.indexOf("if (applyReset) driver.ResetFrame()") < update.indexOf("else if (applyFrame)"));
});
