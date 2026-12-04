using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Lightweight social presence layer for imported Humanoid avatars.
    /// Supports optional head-look targets and mesh-authored blink blendshapes.
    /// It does not require a particular face rig or allocate materials.
    /// </summary>
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(100)]
    public sealed class AvatarSocialExpressionDriver : MonoBehaviour
    {
        [SerializeField] private float headTurnSpeed = 5f;
        [SerializeField] private float maxYaw = 32f;
        [SerializeField] private float maxPitch = 18f;
        [SerializeField] private float blinkIntervalMin = 2.4f;
        [SerializeField] private float blinkIntervalMax = 5.8f;
        [SerializeField] private float blinkDuration = 0.14f;
        [SerializeField] private float idleHeadYaw = 2.2f;
        [SerializeField] private float idleHeadPitch = 1.1f;

        private Transform head;
        private Transform lookTarget;
        private readonly List<BlendShapeChannel> blinkChannels = new List<BlendShapeChannel>();
        private float nextBlinkAt;
        private float blinkStartedAt = -1f;
        private bool blinking;

        private sealed class BlendShapeChannel
        {
            public SkinnedMeshRenderer renderer;
            public int index;
        }

        public void SetLookTarget(Transform target)
        {
            // A social gaze target must be another avatar or a world object, never
            // one of this avatar's own bones/attachments (which creates unstable neck tracking).
            lookTarget = target == null || target == transform || target.IsChildOf(transform)
                ? null
                : target;
        }

        public void ClearLookTarget()
        {
            lookTarget = null;
        }

        private void OnValidate()
        {
            headTurnSpeed = IsFinite(headTurnSpeed) ? Mathf.Clamp(headTurnSpeed, 0.1f, 20f) : 5f;
            maxYaw = IsFinite(maxYaw) ? Mathf.Clamp(maxYaw, 0f, 90f) : 32f;
            maxPitch = IsFinite(maxPitch) ? Mathf.Clamp(maxPitch, 0f, 60f) : 18f;
            blinkIntervalMin = IsFinite(blinkIntervalMin) ? Mathf.Clamp(blinkIntervalMin, 0.8f, 30f) : 2.4f;
            blinkIntervalMax = IsFinite(blinkIntervalMax)
                ? Mathf.Clamp(blinkIntervalMax, blinkIntervalMin + 0.1f, 60f)
                : Mathf.Max(5.8f, blinkIntervalMin + 0.1f);
            blinkDuration = IsFinite(blinkDuration) ? Mathf.Clamp(blinkDuration, 0.04f, 1f) : 0.14f;
            idleHeadYaw = IsFinite(idleHeadYaw) ? Mathf.Clamp(idleHeadYaw, 0f, 12f) : 2.2f;
            idleHeadPitch = IsFinite(idleHeadPitch) ? Mathf.Clamp(idleHeadPitch, 0f, 8f) : 1.1f;
        }

        private static bool IsFinite(float value)
        {
            return !float.IsNaN(value) && !float.IsInfinity(value);
        }

        private void Awake()
        {
            Animator animator = GetComponent<Animator>();
            if (animator == null) animator = GetComponentInChildren<Animator>();
            if (animator != null && animator.avatar != null && animator.avatar.isHuman)
                head = animator.GetBoneTransform(HumanBodyBones.Head);

            CacheBlinkChannels();
            ScheduleNextBlink();
        }

        private void OnDisable()
        {
            // Animator owns facial channels and will supply the next base pose.
            blinking = false;
            lookTarget = null;
        }

        private void LateUpdate()
        {
            UpdateHeadLook();
            UpdateBlink();
        }

        private void UpdateHeadLook()
        {
            if (head == null) return;

            float yaw = Mathf.Sin(Time.time * 0.43f) * idleHeadYaw;
            float pitch = Mathf.Sin(Time.time * 0.61f + 0.8f) * idleHeadPitch;

            if (lookTarget != null)
            {
                Vector3 direction = lookTarget.position - head.position;
                if (direction.sqrMagnitude > 0.001f)
                {
                    // Head rotation is applied in the head bone's local space.
                    // Resolve the gaze vector in that same parent space so avatars
                    // still look accurately when their torso/root is rotated.
                    Transform headSpace = head.parent != null ? head.parent : transform;
                    Vector3 localDirection = headSpace.InverseTransformDirection(direction.normalized);
                    float targetYaw = Mathf.Atan2(localDirection.x, localDirection.z) * Mathf.Rad2Deg;
                    float targetPitch = -Mathf.Atan2(localDirection.y,
                        new Vector2(localDirection.x, localDirection.z).magnitude) * Mathf.Rad2Deg;
                    yaw = Mathf.Clamp(targetYaw, -maxYaw, maxYaw);
                    pitch = Mathf.Clamp(targetPitch, -maxPitch, maxPitch);
                }
            }

            // Animator has already evaluated this frame's imported facial/head pose.
            // Apply gaze as a damped additive offset so LateUpdate does not reset
            // authored animation back to the Awake-time bind pose.
            Quaternion animatedLocalRotation = head.localRotation;
            Quaternion targetRotation = animatedLocalRotation * Quaternion.Euler(pitch, yaw, 0f);
            head.localRotation = Quaternion.Slerp(
                animatedLocalRotation, targetRotation, 1f - Mathf.Exp(-headTurnSpeed * Time.deltaTime));
        }

        private void CacheBlinkChannels()
        {
            foreach (SkinnedMeshRenderer skin in GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                if (skin.sharedMesh == null) continue;
                Mesh mesh = skin.sharedMesh;
                for (int i = 0; i < mesh.blendShapeCount; i++)
                {
                    string shapeName = mesh.GetBlendShapeName(i).ToLowerInvariant();
                    if (!shapeName.Contains("blink") && !shapeName.Contains("eyeclose") &&
                        !shapeName.Contains("eye_close")) continue;

                    blinkChannels.Add(new BlendShapeChannel
                    {
                        renderer = skin,
                        index = i,
                    });
                }
            }
        }

        private void UpdateBlink()
        {
            if (blinkChannels.Count == 0) return;

            if (!blinking && Time.time >= nextBlinkAt)
            {
                blinking = true;
                blinkStartedAt = Time.time;
}

            if (!blinking) return;

            float progress = Mathf.Clamp01((Time.time - blinkStartedAt) / Mathf.Max(0.04f, blinkDuration));
            float weight = Mathf.Sin(progress * Mathf.PI) * 100f;
            foreach (BlendShapeChannel channel in blinkChannels)
            {
                if (channel.renderer != null)
                {
                    // Read the Animator-authored base value each frame; facial
                    // expressions may continue changing during a blink.
                    float animatedWeight = channel.renderer.GetBlendShapeWeight(channel.index);
                    channel.renderer.SetBlendShapeWeight(channel.index,
                        Mathf.Lerp(animatedWeight, 100f, weight / 100f));
                }
            }

            if (progress >= 1f)
            {
                blinking = false;
                ScheduleNextBlink();
            }
        }

        private void ScheduleNextBlink()
        {
            nextBlinkAt = Time.time + Random.Range(
                Mathf.Max(0.8f, blinkIntervalMin), Mathf.Max(blinkIntervalMin + 0.1f, blinkIntervalMax));
        }
    }
}
