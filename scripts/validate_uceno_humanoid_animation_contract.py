#!/usr/bin/env python3
"""Check Unity's humanoid-animation release-gate source without claiming assets exist."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "unity/UCENOVirtualWorld/Assets/UCENO"
VALIDATOR = ASSETS / "Editor/HumanoidAnimationLibraryValidator.cs"
README = ASSETS / "Animations/Imported/README.md"
LOCOMOTION = ASSETS / "Scripts/AvatarLocomotionDriver.cs"
CROWD_LOD = ASSETS / "Scripts/AvatarCrowdLod.cs"
APPEARANCE = ASSETS / "Scripts/AvatarAppearanceProfile.cs"
WARDROBE_HUD = ASSETS / "Scripts/AvatarWardrobeHud.cs"
WARDROBE_CONTROLLER = ASSETS / "Scripts/AvatarWardrobeController.cs"
WARDROBE_CATALOG = ASSETS / "Scripts/AvatarWardrobeCatalog.cs"
WARDROBE_SYNC = ASSETS / "Scripts/AvatarWardrobeSyncClient.cs"
EXPRESSIONS = ASSETS / "Scripts/AvatarSocialExpressionDriver.cs"
FACIAL = ASSETS / "Scripts/AvatarFacialAnimationDriver.cs"
FACE_SCHEDULER = ASSETS / "Scripts/AvatarTimestampedFaceFrameScheduler.cs"
SPEECH_TIMELINE = ASSETS / "Scripts/AvatarSpeechDspTimeline.cs"
COARTICULATION = ASSETS / "Scripts/AvatarVisemeCoarticulation.cs"
CONVERSATION = ASSETS / "Scripts/AvatarConversationSessionCoordinator.cs"
SPEECH_BRIDGE = ASSETS / "Scripts/AvatarRealtimeSpeechPlaybackBridge.cs"
AUDIO_PUMP = ASSETS / "Scripts/AvatarRealtimeAudioOutputPump.cs"
AUDIO_DRIVER = ASSETS / "Scripts/AvatarRealtimeAudioOutputDriver.cs"
CONVERSATION_TESTS = ROOT / "unity/UCENOVirtualWorld/Tests/AvatarConversationCoordinator/Program.cs"
AUDIO_BUFFER_TESTS = ROOT / "unity/UCENOVirtualWorld/Tests/RealtimeAudioPacketBuffer/Program.cs"
CONVERSATION_PROJECT = ROOT / "unity/UCENOVirtualWorld/Tests/AvatarConversationCoordinator/AvatarConversationCoordinator.Tests.csproj"
ANIMATION_ROOT = ASSETS / "Animations/Imported"
BASE_AVATAR = ASSETS / "Characters/Imported/UCENO_Default_Avatar.fbx"
MANIFEST = ANIMATION_ROOT / "animation-source-manifest.json"

def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit("UCENO humanoid animation source contract failed: " + message)

if not all(path.is_file() for path in (VALIDATOR, README, LOCOMOTION, CROWD_LOD, EXPRESSIONS, FACIAL, FACE_SCHEDULER, SPEECH_TIMELINE, COARTICULATION, CONVERSATION, SPEECH_BRIDGE, AUDIO_PUMP, AUDIO_DRIVER, CONVERSATION_TESTS, CONVERSATION_PROJECT, APPEARANCE, WARDROBE_HUD, WARDROBE_CONTROLLER, WARDROBE_CATALOG, WARDROBE_SYNC)):
    raise SystemExit("UCENO humanoid animation validator, runtime drivers or import instructions are missing.")

source = VALIDATOR.read_text(encoding="utf-8")
guide = README.read_text(encoding="utf-8")
locomotion = LOCOMOTION.read_text(encoding="utf-8")
crowd_lod = CROWD_LOD.read_text(encoding="utf-8")
expressions = EXPRESSIONS.read_text(encoding="utf-8")
facial = FACIAL.read_text(encoding="utf-8")
face_scheduler = FACE_SCHEDULER.read_text(encoding="utf-8")
speech_timeline = SPEECH_TIMELINE.read_text(encoding="utf-8")
coarticulation = COARTICULATION.read_text(encoding="utf-8")
conversation_project = CONVERSATION_PROJECT.read_text(encoding="utf-8")
conversation = CONVERSATION.read_text(encoding="utf-8")
speech_bridge = SPEECH_BRIDGE.read_text(encoding="utf-8")
audio_pump = AUDIO_PUMP.read_text(encoding="utf-8")
audio_driver = AUDIO_DRIVER.read_text(encoding="utf-8")
conversation_tests = CONVERSATION_TESTS.read_text(encoding="utf-8")
audio_buffer_tests = AUDIO_BUFFER_TESTS.read_text(encoding="utf-8")
appearance = APPEARANCE.read_text(encoding="utf-8")
wardrobe_hud = WARDROBE_HUD.read_text(encoding="utf-8")
wardrobe_controller = WARDROBE_CONTROLLER.read_text(encoding="utf-8")
wardrobe_catalog = WARDROBE_CATALOG.read_text(encoding="utf-8")
wardrobe_sync = WARDROBE_SYNC.read_text(encoding="utf-8")
for token in (
    "AnimationType.Human",
    "AvatarSetup.CopyFromOther",
    "importer.sourceAvatar != baseAvatar",
    "AssetDatabase.LoadAllAssetsAtPath(path)",
    "AssetDatabase.LoadAllAssetsAtPath(BaseAvatarPath)",
    "baseAvatarClips",
    "OfType<AnimationClip>()",
    "clip.length <= 0f",
    "!clip.humanMotion",
    "AnimationUtility.GetCurveBindings(clip)",
    "clip.isLooping",
    "animation-source-manifest.json",
    "sourceUrl",
    "license",
    "attribution",
    "Uri.TryCreate(record.sourceUrl, UriKind.Absolute, out Uri sourceUri)",
    "sourceUri.Scheme != Uri.UriSchemeHttps",
    'record.sourceFbx.StartsWith(AnimationRoot + "/", StringComparison.Ordinal)',
    "new HashSet<string>(provenance.Keys, StringComparer.Ordinal).SetEquals(importedPaths)",
    "idle", "walk", "run", "talk", "turn", "wave", "cheer", "dance", "interact", "sit",
):
    require(token in source, "validator is missing requirement: " + token)

for token in (
    "Rig > Animation Type",
    "Copy From Other Avatar",
    "Preview every clip on the UCENO base Avatar",
    "foot sliding",
    "in-motion visual review on Android",
    "animation-source-manifest.json",
    "sourceUrl",
    "license",
    "attribution",
):
    require(token in guide, "import/retarget/visual-review guide is missing: " + token)

for token in (
    'Animator.StringToHash("MoveSpeed")',
    'Animator.StringToHash("IsSeated")',
    'Animator.StringToHash("IsTalking")',
    "motor.AnimationSpeed",
    "networkSprinting = sprinting",
    "networkSprinting ? Mathf.Max(networkSpeed, 0.75f) : Mathf.Min(networkSpeed, 0.7f)",
    "bool validController = true",
    "validController &= RequireParameter",
    "if (!validController)",
    "ApplyRemoteState(float speed, bool seated, bool sprinting, string gesture, int sequence)",
    "SetTalking(bool talking)",
    "TriggerWave()", "TriggerCheer()", "TriggerDance()", "TriggerTurn()", "TriggerInteract()",
    "animator.avatar.isHuman",
    "animator.runtimeAnimatorController == null",
    "Procedural locomotion is disabled",
    "private bool RequireParameter(string parameterName, AnimatorControllerParameterType type)",
    "private bool voiceEventSubscribed",
    "BindVoiceEvents();",
    "UnbindVoiceEvents();",
    "WorldSpatialVoiceClient.LocalTransmitChanged += SetTalking;",
    "WorldSpatialVoiceClient.LocalTransmitChanged -= SetTalking;",
    "if (voiceEventSubscribed || motor == null) return;",
):
    require(token in locomotion, "runtime locomotion/gesture driver is missing: " + token)

for token in (
    "fullDetailDistance", "crowdDetailDistance", "renderDistance",
    "AnimatorCullingMode.AlwaysAnimate",
    "AnimatorCullingMode.CullUpdateTransforms",
    "meshLodGroup.GetLODs().Length < 3",
    "animator.enabled = visible",
    "AvatarFacialAnimationDriver facial;",
    "facial.IsListening || facial.IsSpeaking",
    "facial.enabled = facialDetail || activeConversation",
    "bool facialStateChanged",
    "facial.enabled != (tier == 0 || activeConversation)",
):
    require(token in crowd_lod, "human/AI crowd LOD policy is missing: " + token)

for token in (
    "HumanBodyBones.Head", "SetLookTarget(Transform target)",
    "CacheBlinkChannels()", "UpdateHeadLook()", "UpdateBlink()",
    "animatedLocalRotation", "Quaternion.Euler(pitch, yaw, 0f)",
    "Apply gaze as a damped additive offset",
    "channel.renderer.GetBlendShapeWeight(channel.index)",
    "float animatedWeight = channel.renderer.GetBlendShapeWeight(channel.index)",
    "Mathf.Lerp(animatedWeight, 100f, weight / 100f)",
    "Read the Animator-authored base value each frame",
    "private void OnValidate()",
    "maxYaw = IsFinite(maxYaw) ? Mathf.Clamp(maxYaw, 0f, 90f) : 32f;",
    "maxPitch = IsFinite(maxPitch) ? Mathf.Clamp(maxPitch, 0f, 60f) : 18f;",
    "blinkDuration = IsFinite(blinkDuration)",
    "target.IsChildOf(transform)",
):
    require(token in expressions, "social expression driver is missing: " + token)
require("headBaseRotation" not in expressions,
        "social gaze must not reset imported head animation to the Awake-time bind pose")
require("blinkStartWeight" not in expressions and "RestoreBlinkChannels" not in expressions,
        "blink overlay must not restore stale cached facial values over live Animator output")

for token in (
    "AvatarViseme", "AvatarFaceExpression", "AvatarFaceFrame",
    "ApplyFrame(AvatarFaceFrame frame)", "SetViseme(", "SetExpression(",
    "SetListening(", "SetSpeaking(", "ResetFrame()", "HasVisemeChannels", "HasExpressionChannels", "HasListeningChannels",
    "hasFaceMesh = true;",
    "CacheFaceChannels()", "TryResolveViseme(", "TryResolveExpression(",
    "renderer.SetBlendShapeWeight", "Mathf.Exp(",
    "Enum.IsDefined(typeof(AvatarViseme), viseme)",
    "Enum.IsDefined(typeof(AvatarFaceExpression), expression)",
    "!float.IsNaN(value) && !float.IsInfinity(value)",
    "!IsFinite(weight)",
):
    require(token in facial, "provider-neutral facial animation driver is missing: " + token)
require("Nuplex" not in facial and "MetaHuman" not in facial,
        "facial animation input must remain provider- and character-pipeline-neutral")

for token in (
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
    "latestObservedDspTime = double.NegativeInfinity;",
    "OnAudioConfigurationChanged(bool deviceWasChanged)",
    "frames.Insert(low",
    "frames.RemoveAt(0)",
    "SubmitReset()",
    "driver.ResetFrame()",
    "driver.ApplyFrame(dueFrame)",
):
    require(token in face_scheduler, "timestamped facial frame scheduler is missing: " + token)


for token in (
    "SubmitChunk(",
    "SubmitVisemeChunk(",
    "AvatarSpeechVisemeCue",
    "audioDurationSeconds",
    "scheduledAudioStartDspTime",
    "MaxFramesPerChunk = 256",
    "double.IsNaN(offset)",
    "offset <= previousOffset",
    "scheduler.SubmitFramesAtDspTimes(frames, targetDspTimes, generation)",
    "AudioSource.PlayScheduled",
):
    require(token in speech_timeline, "audio-to-viseme DSP timeline adapter is missing: " + token)
require("AvatarVisemeCoarticulation.cs" in conversation_project,
        "deterministic harness must compile the production viseme coarticulation evaluator")
for token in ("AvatarVisemeKeyframe", "AvatarVisemeBlend", "TryEvaluate(", "transitionSeconds", "dspTime", "dspTime < keyframes[0].DspTime", "previous.Weight * (1f - eased)", "next.Weight * eased", "double.IsNaN", "double.IsInfinity"):
    require(token in coarticulation, "DSP viseme coarticulation evaluator is missing: " + token)
require("VisemeCoarticulationUsesAudioDspTime" in conversation_tests and
        "VisemeCoarticulationRemainsSilentBeforeScheduledStart" in conversation_tests and
        "SchedulerSnapshotsSubmittedVisemeTimeline" in conversation_tests and
        "VisemeCoarticulationRejectsMalformedTimelines" in conversation_tests and
        "SchedulerAppliesCoarticulatedTimelineOnDspClock" in conversation_tests and
        "SchedulerResetInvalidatesCoarticulatedTimeline" in conversation_tests and
        "CoarticulatedTimelineOwnsVisemeSubmissionExclusively" in conversation_tests,
        "deterministic coarticulation integration regression tests are missing")
for token in (
    "SubmitVisemeTimeline(",
    "double endDspTime",
    "visemeTimelineEndDspTime",
    "BufferedVisemeKeyframeCount",
    "coarticulationActive || generation != currentGeneration",
    "AvatarVisemeCoarticulation.TryEvaluate(",
    "driver.SetVisemeBlend(visemeBlend)",
    "visemeTimeline.Clear();",
):
    require(token in face_scheduler, "live DSP coarticulation scheduler integration is missing: " + token)
for token in (
    "SetVisemeBlend(AvatarVisemeBlend blend)",
    "useCoarticulatedVisemes",
    "ApplyCoarticulatedVisemes(blend)",
    "coarticulatedVisemes.FirstWeight",
    "coarticulatedVisemes.SecondWeight",
):
    require(token in facial, "two-channel facial blendshape application is missing: " + token)
require("AvatarSpeechDspTimeline.cs" in conversation_project,
        "deterministic harness must compile the production speech DSP timeline adapter")

for token in (
    "MaterialPropertyBlock",
    "private readonly MaterialPropertyBlock propertyBlock",
    "private readonly List<Renderer> rendererBuffer",
    "private readonly List<Material> materialSlots",
    "GetComponentsInChildren(true, rendererBuffer)",
    "renderer.GetSharedMaterials(materialSlots)",
    "renderer.GetPropertyBlock(propertyBlock, slot)",
    "renderer.SetPropertyBlock(propertyBlock, slot)",
):
    require(token in appearance, "avatar appearance profile is missing allocation-safe tinting: " + token)
apply_body = appearance.split("public void Apply(Palette next)", 1)[1].split("private static bool TryResolveColor", 1)[0]
require("new MaterialPropertyBlock()" not in apply_body and
        "GetComponentsInChildren<Renderer>" not in apply_body and
        "renderer.sharedMaterials" not in apply_body,
        "avatar appearance Apply must reuse its property block rather than allocate per material slot")

for token in (
    "inventoryBySlot",
    "RebuildInventoryIndex()",
    "items.Clear()",
    "inventoryBySlot.TryGetValue(item.slot",
):
    require(token in wardrobe_hud, "wardrobe inventory is missing cached slot indexing: " + token)
for token in (
    "Addressables.LoadAssetAsync<GameObject>(item.addressableKey)",
    "Addressables.Release(handle)",
    "addressableHandles",
    "TryBindWardrobeInstance",
    "renderer.bones = mappedBones",
    "expectedAssetVersion",
    "item.assetVersion != expectedAssetVersion",
    "item.deliveryLabel",
    "delivery.EnsureContent(item.deliveryLabel",
    "while (!deliveryFinished) yield return null;",
    "World content delivery service is unavailable.",
):
    require(token in wardrobe_controller, "wardrobe Addressables loader is missing: " + token)
for token in ("addressableKey", "deliveryLabel", "assetVersion"):
    require(token in wardrobe_catalog, "wardrobe catalogue is missing versioned field: " + token)
require("owned.assetVersion" in wardrobe_sync and
        "controller.EquipAddressable(itemId, owned.prefabKey" in wardrobe_sync and
        "EquipCompleted?.Invoke(itemId, true, null)" in wardrobe_sync and
        "EquipCompleted?.Invoke(itemId, false, message)" in wardrobe_sync and
        "Never substitute a Resources prefab" in wardrobe_sync,
        "account wardrobe sync must validate versioned assets and report definitive asynchronous results")
require("sync.EquipCompleted += OnEquipCompleted" in wardrobe_hud and
        'status = "Loading " + items[index].displayName + "...";' in wardrobe_hud and
        "Equip failed:" in wardrobe_hud,
        "wardrobe HUD must distinguish pending, successful and failed asynchronous equips")
get_items_body = wardrobe_hud.split("private List<WardrobeInventoryItem> GetItems", 1)[1].split("private void EnsureStyles", 1)[0]
require("new List<WardrobeInventoryItem>" not in get_items_body,
        "wardrobe HUD must not allocate a new inventory list on every GUI frame")

fbxs = sorted(p for p in ANIMATION_ROOT.rglob("*.fbx") if p.is_file())
base_exists = BASE_AVATAR.is_file()
manifest_exists = MANIFEST.is_file()
print("UCENO humanoid animation source contract passed.")
print("- Validator checks actual imported AnimationClip sub-assets, Humanoid motion curves and exact base-Avatar retargeting.")
print("- Runtime contract checks imported-Animator locomotion, replicated gestures, authored viseme/expression inputs and three-tier crowd LOD.")
print(f"- UCENO base avatar FBX present: {'yes' if base_exists else 'no'}")
print(f"- Imported animation FBX files currently present: {len(fbxs)}")
print(f"- Animation provenance manifest present: {'yes' if manifest_exists else 'no'}")
if not fbxs:
    print("STATUS: INCOMPLETE — no licensed animation FBXs are present; no animation library or visual acceptance is claimed.")
elif not manifest_exists:
    print("STATUS: INCOMPLETE — animation FBXs exist without a verified source/licence manifest.")
else:
    print("STATUS: ASSETS FOUND — Unity import, retarget validation and in-motion Android review are still required.")


for token in (
    "AvatarConversationState", "AvatarConversationEventType",
    "MaxPendingEvents = 128", "OpenAcceptedSession(",
    "SubmitProviderEvent(", "lock (queueGate)",
    "pendingEvents.Enqueue(conversationEvent)",
    "if (pendingEvents.Count >= MaxPendingEvents)",
    "lastAppliedSequence", "item.Sequence <= lastAppliedSequence",
    "string.Equals(item.SessionId, activeSessionId, StringComparison.Ordinal)",
    "AssistantSpeechStarted", "AssistantSpeechEnded",
    "SubmitFrameAtDspTime(", "item.FaceGeneration",
    "case AvatarConversationEventType.Interrupted:",
    "case AvatarConversationEventType.ProviderError:",
    "case AvatarConversationEventType.SessionEnded:",
    "FailClosed()", "ResetFace()", "CloseSession()",
    "Unity component access is deferred to Update",
    "does not authenticate users",
):
    require(token in conversation, "conversation lifecycle coordinator is missing: " + token)
require("Microphone.Start" not in conversation and "UnityWebRequest" not in conversation,
        "provider/session coordinator must not own microphone capture or provider transport")
print("- Provider-neutral conversation lifecycle source contract is present.")


for token in (
    "SessionLifecycleAndDuplicateSequence",
    "SessionIsolationAndInvalidTransitions",
    "RejectsMalformedEventEnvelope",
    "WorkerThreadIngress",
    "QueueOverflowFailsClosed",
    "InterruptionInvalidatesOldFaceGeneration",
    "FaceFramesRequireActiveUtteranceAndGeneration",
    "ResetsClearSpeakingAndListeningIndicators",
    "ListeningStartedCancelsActiveUtterance",
    "ProviderErrorFailsClosed",
    "TeardownIsIdempotent",
    "SchedulerRejectsInvalidAndExpiredTimestamps",
    "SchedulerAppliesFramesInDspOrder",
    "SchedulerResetDiscardsQueuedFrames",
    "SchedulerResetAcceptsNewDspClockEpoch",
    "SchedulerCapacityIsBounded",
    "SchedulerCapacityPreservesEarlierFrames",
    "SpeechTimelineMapsOffsetsToScheduledAudioClock",
    "SpeechTimelineMapsVisemeCuesToCoarticulationScheduler",
    "SpeechTimelineRejectsMalformedVisemeCuesAtomically",
    "SpeechTimelineRejectsMalformedChunksAtomically",
    "SpeechTimelineCapacityRejectionIsAtomic",
    "SchedulerAppendsContinuousSpeechChunks",
    "SchedulerTimelineCapacityRejectsAppendAtomically",
):
    require(token in conversation_tests, "deterministic conversation lifecycle test case is missing: " + token)
require("OutputCancellationStopsScheduledAudioAndRejectsOldGeneration" in audio_buffer_tests,
        "deterministic audio output cancellation regression test is missing")
print("- Deterministic conversation lifecycle and audio cancellation test cases are present.")

require("IngressGeneration" in audio_driver and
        "SubmitOutputPacket(AvatarRealtimeAudioPacket packet, int expectedGeneration)" in audio_driver and
        "expectedGeneration != Volatile.Read(ref generation)" in audio_driver,
        "audio provider ingress must reject callbacks from a stale utterance generation")

for token in (
    "SubmitAlignedOutputChunk(",
    "lock (gate)",
    "pendingVisemes.Add(key",
    "outputDriver.SubmitOutputPacket(packet, outputGeneration)",
    "AvatarSpeechDspTimeline.SubmitVisemeChunk(",
    "CancelUtterance();",
    "faceScheduler.SubmitReset()",
):
    require(token in speech_bridge, "aligned speech bridge is missing fail-closed synchronization behavior: " + token)
require("outputDriver.CancelUtterance();" not in speech_bridge.split("private void OnAudioConfigurationChanged", 1)[0].split("private void OnChunkScheduled", 1)[1],
        "speech bridge must reset facial state when aligned scheduling fails")
print("- Audio/viseme bridge fail-closed cancellation contract is present.")

for token in ("public event Action PlaybackFailed;", "PlaybackFailed?.Invoke();"):
    require(token in audio_pump, "audio pump must publish playback faults: " + token)
for token in ("pump.PlaybackFailed += ForwardPlaybackFailed;", "PlaybackFailed?.Invoke();"):
    require(token in audio_driver, "audio driver must forward playback faults: " + token)
require("OnAudioConfigurationChanged(bool deviceWasChanged)" in speech_bridge and
        "outputDriver.CancelUtterance();" in speech_bridge.split("private void OnAudioConfigurationChanged", 1)[1].split("private void OnPlaybackFailed", 1)[0] and
        "ClearPendingVisemes();" in speech_bridge.split("private void OnAudioConfigurationChanged", 1)[1].split("private void OnPlaybackFailed", 1)[0],
        "audio-device reconfiguration must cancel queued audio and discard unmatched viseme cues")
require("outputDriver.PlaybackFailed += OnPlaybackFailed;" in speech_bridge and
        "private void OnPlaybackFailed()" in speech_bridge and
        "faceScheduler.SubmitReset();" in speech_bridge.split("private void OnPlaybackFailed()", 1)[1].split("public void CancelUtterance", 1)[0],
        "speech bridge must clear queued visemes after mid-utterance playback failure")
print("- Mid-utterance audio failure resets the facial timeline.")


