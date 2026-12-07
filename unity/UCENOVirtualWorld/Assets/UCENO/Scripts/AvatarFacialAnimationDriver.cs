using System;
using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Provider-neutral facial animation input. Streaming AI providers, local speech
    /// engines and recorded voice can all drive the same viseme/expression contract.
    /// The component only animates blendshapes authored on the imported face mesh;
    /// it never fabricates a face rig when the asset does not contain one.
    /// </summary>
    public enum AvatarViseme
    {
        Silence, PP, FF, TH, DD, KK, CH, SS, NN, RR, AA, E, I, O, U
    }

    public enum AvatarFaceExpression
    {
        Neutral, Smile, Frown, Surprise, Concern, Anger, Sadness
    }

    [Serializable]
    public struct AvatarFaceFrame
    {
        public AvatarViseme viseme;
        [Range(0f, 1f)] public float visemeWeight;
        public AvatarFaceExpression expression;
        [Range(0f, 1f)] public float expressionWeight;
        public bool listening;
        public bool speaking;
    }

    [DisallowMultipleComponent]
    [DefaultExecutionOrder(150)]
    public sealed class AvatarFacialAnimationDriver : MonoBehaviour
    {
        [SerializeField, Min(0.01f)] private float blendSpeed = 18f;
        [SerializeField, Range(0f, 1f)] private float listeningAttentionWeight = 0.12f;

        private sealed class BlendShapeBinding
        {
            public SkinnedMeshRenderer renderer;
            public int index;
        }

        private readonly List<BlendShapeBinding>[] visemeChannels =
            CreateChannels(Enum.GetValues(typeof(AvatarViseme)).Length);
        private readonly List<BlendShapeBinding>[] expressionChannels =
            CreateChannels(Enum.GetValues(typeof(AvatarFaceExpression)).Length);
        private readonly List<BlendShapeBinding> listeningChannels = new List<BlendShapeBinding>(4);

        private AvatarViseme activeViseme;
        private float visemeWeight;
        private AvatarFaceExpression activeExpression;
        private float expressionWeight;
        private bool listening;
        private bool speaking;
        private bool hasFaceMesh;
        private bool useCoarticulatedVisemes;
        private AvatarVisemeBlend coarticulatedVisemes;

        public bool HasFaceMesh => hasFaceMesh;
        public bool HasVisemeChannels { get; private set; }
        public bool HasExpressionChannels { get; private set; }
        public bool HasListeningChannels { get; private set; }
        public bool IsListening => listening;
        public bool IsSpeaking => speaking;

        private static List<BlendShapeBinding>[] CreateChannels(int count)
        {
            var channels = new List<BlendShapeBinding>[count];
            for (int i = 0; i < count; i++) channels[i] = new List<BlendShapeBinding>(2);
            return channels;
        }

        private void OnValidate()
        {
            blendSpeed = IsFinite(blendSpeed) ? Mathf.Clamp(blendSpeed, 0.01f, 60f) : 18f;
            listeningAttentionWeight = IsFinite(listeningAttentionWeight)
                ? Mathf.Clamp01(listeningAttentionWeight) : 0.12f;
        }

        private void Awake()
        {
            CacheFaceChannels();
        }

        /// <summary>Accept one provider-neutral animation frame from the conversation adapter.</summary>
        public void ApplyFrame(AvatarFaceFrame frame)
        {
            SetViseme(frame.viseme, frame.visemeWeight);
            SetExpression(frame.expression, frame.expressionWeight);
            SetListening(frame.listening);
            SetSpeaking(frame.speaking);
        }

        public void SetViseme(AvatarViseme viseme, float weight)
        {
            if (!Enum.IsDefined(typeof(AvatarViseme), viseme))
            {
                useCoarticulatedVisemes = false;
                activeViseme = AvatarViseme.Silence;
                visemeWeight = 0f;
                return;
            }

            useCoarticulatedVisemes = false;
            activeViseme = viseme;
            visemeWeight = viseme == AvatarViseme.Silence || !IsFinite(weight)
                ? 0f : Mathf.Clamp01(weight);
        }

        public void SetExpression(AvatarFaceExpression expression, float weight)
        {
            if (!Enum.IsDefined(typeof(AvatarFaceExpression), expression))
            {
                activeExpression = AvatarFaceExpression.Neutral;
                expressionWeight = 0f;
                return;
            }

            activeExpression = expression;
            expressionWeight = expression == AvatarFaceExpression.Neutral || !IsFinite(weight)
                ? 0f : Mathf.Clamp01(weight);
        }

        /// <summary>Set two simultaneous DSP-evaluated phoneme contributions.</summary>
        public void SetVisemeBlend(AvatarVisemeBlend blend)
        {
            if (!Enum.IsDefined(typeof(AvatarViseme), blend.FirstViseme) ||
                !Enum.IsDefined(typeof(AvatarViseme), blend.SecondViseme) ||
                !IsFinite(blend.FirstWeight) || !IsFinite(blend.SecondWeight))
            {
                useCoarticulatedVisemes = false;
                activeViseme = AvatarViseme.Silence;
                visemeWeight = 0f;
                return;
            }

            coarticulatedVisemes = new AvatarVisemeBlend
            {
                FirstViseme = blend.FirstViseme,
                FirstWeight = blend.FirstViseme == AvatarViseme.Silence ? 0f : Mathf.Clamp01(blend.FirstWeight),
                SecondViseme = blend.SecondViseme,
                SecondWeight = blend.SecondViseme == AvatarViseme.Silence ? 0f : Mathf.Clamp01(blend.SecondWeight)
            };
            useCoarticulatedVisemes = true;
        }

        private static bool IsFinite(float value)
        {
            return !float.IsNaN(value) && !float.IsInfinity(value);
        }

        /// <summary>
        /// True when an imported blendshape name belongs to a channel written by
        /// this driver. The Editor animation-library gate uses the same mapping
        /// to reject clips that would compete with runtime facial ownership.
        /// </summary>
        public static bool IsDriverOwnedBlendShapeName(string shapeName)
        {
            return TryResolveViseme(shapeName, out _) ||
                TryResolveExpression(shapeName, out _) ||
                ContainsAny(Normalize(shapeName), "browattention", "listeningbrow");
        }

        public void SetListening(bool value) { listening = value; }
        public void SetSpeaking(bool value) { speaking = value; }

        /// <summary>Clear facial state after interruption, cancellation or session teardown.</summary>
        public void ResetFrame()
        {
            useCoarticulatedVisemes = false;
            coarticulatedVisemes = default;
            activeViseme = AvatarViseme.Silence;
            visemeWeight = 0f;
            activeExpression = AvatarFaceExpression.Neutral;
            expressionWeight = 0f;
            listening = false;
            speaking = false;
        }

        private void LateUpdate()
        {
            float blend = 1f - Mathf.Exp(-Mathf.Max(0.01f, blendSpeed) * Time.deltaTime);
            if (useCoarticulatedVisemes) ApplyCoarticulatedVisemes(blend);
            else ApplyChannels(visemeChannels, (int)activeViseme, visemeWeight, blend);
            ApplyChannels(expressionChannels, (int)activeExpression, expressionWeight, blend);
            ApplyListening(blend);
        }

        private void CacheFaceChannels()
        {
            foreach (SkinnedMeshRenderer renderer in GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                if (renderer == null || renderer.sharedMesh == null) continue;
                Mesh mesh = renderer.sharedMesh;
                for (int i = 0; i < mesh.blendShapeCount; i++)
                {
                    string shape = mesh.GetBlendShapeName(i);
                    bool isViseme = TryResolveViseme(shape, out AvatarViseme viseme);
                    bool isExpression = TryResolveExpression(shape, out AvatarFaceExpression expression);
                    bool isListening = ContainsAny(Normalize(shape), "browattention", "listeningbrow");

                    // A single blendshape cannot be safely owned by multiple live
                    // facial systems. Reject ambiguous aliases instead of allowing
                    // speech, expression and listening updates to overwrite each other.
                    int owners = (isViseme ? 1 : 0) + (isExpression ? 1 : 0) + (isListening ? 1 : 0);
                    if (owners > 1)
                    {
                        Debug.LogWarning("UCENO facial channel is ambiguously mapped and will be ignored: " +
                            renderer.name + "/" + shape, renderer);
                        continue;
                    }

                    if (isViseme)
                    {
                        hasFaceMesh = true;
                        visemeChannels[(int)viseme].Add(new BlendShapeBinding { renderer = renderer, index = i });
                    }
                    else if (isExpression)
                    {
                        hasFaceMesh = true;
                        expressionChannels[(int)expression].Add(new BlendShapeBinding { renderer = renderer, index = i });
                    }
                    else if (isListening)
                    {
                        hasFaceMesh = true;
                        HasListeningChannels = true;
                        listeningChannels.Add(new BlendShapeBinding { renderer = renderer, index = i });
                    }
                }
            }

            for (int i = 1; i < visemeChannels.Length; i++)
                HasVisemeChannels |= visemeChannels[i].Count > 0;
            for (int i = 1; i < expressionChannels.Length; i++)
                HasExpressionChannels |= expressionChannels[i].Count > 0;
        }

        private static bool TryResolveViseme(string source, out AvatarViseme viseme)
        {
            string name = Normalize(source);
            if (ContainsAny(name, "visemepp", "visemep", "visemeb", "visemem", "mouthclose", "phonemepp"))
                viseme = AvatarViseme.PP;
            else if (ContainsAny(name, "visemeff", "visemef", "visemev", "phonemeff"))
                viseme = AvatarViseme.FF;
            else if (ContainsAny(name, "visemeth", "phonemeth"))
                viseme = AvatarViseme.TH;
            else if (ContainsAny(name, "visemedd", "visemed", "visemet", "phonemedd"))
                viseme = AvatarViseme.DD;
            else if (ContainsAny(name, "visemekk", "visemek", "visemeg", "phonemekk"))
                viseme = AvatarViseme.KK;
            else if (ContainsAny(name, "visemech", "visemej", "visemesh", "phonemech"))
                viseme = AvatarViseme.CH;
            else if (ContainsAny(name, "visemess", "visemes", "visemez", "phonemess"))
                viseme = AvatarViseme.SS;
            else if (ContainsAny(name, "visemenn", "visemen", "visemel", "phonemenn"))
                viseme = AvatarViseme.NN;
            else if (ContainsAny(name, "visemerr", "visemer", "phonemerr"))
                viseme = AvatarViseme.RR;
            else if (ContainsAny(name, "visemeaa", "phonemeaa", "mouthopen", "jawopen"))
                viseme = AvatarViseme.AA;
            else if (ContainsAny(name, "visemee", "phonemee", "mouthwide"))
                viseme = AvatarViseme.E;
            else if (ContainsAny(name, "visemei", "phonemei"))
                viseme = AvatarViseme.I;
            else if (ContainsAny(name, "visemeo", "phonemeo", "mouthfunnel"))
                viseme = AvatarViseme.O;
            else if (ContainsAny(name, "visemeu", "phonemeu", "mouthpucker"))
                viseme = AvatarViseme.U;
            else
            {
                viseme = AvatarViseme.Silence;
                return false;
            }
            return true;
        }

        private static bool TryResolveExpression(string source, out AvatarFaceExpression expression)
        {
            string name = Normalize(source);
            if (ContainsAny(name, "smile", "cheeksquint"))
                expression = AvatarFaceExpression.Smile;
            else if (ContainsAny(name, "frown", "mouthsad"))
                expression = AvatarFaceExpression.Frown;
            else if (ContainsAny(name, "eyewide", "browouterup", "mouthstretch"))
                expression = AvatarFaceExpression.Surprise;
            else if (ContainsAny(name, "browdown", "brow_down", "nosewrinkle"))
                expression = AvatarFaceExpression.Anger;
            else if (ContainsAny(name, "browconcern", "browinnerup", "browinner"))
                expression = AvatarFaceExpression.Concern;
            else if (ContainsAny(name, "sad", "mouthdown"))
                expression = AvatarFaceExpression.Sadness;
            else
            {
                expression = AvatarFaceExpression.Neutral;
                return false;
            }
            return true;
        }

        private static string Normalize(string value)
        {
            return (value ?? string.Empty).Replace("_", string.Empty)
                .Replace("-", string.Empty).Replace(" ", string.Empty).ToLowerInvariant();
        }

        private static bool ContainsAny(string value, params string[] tokens)
        {
            for (int i = 0; i < tokens.Length; i++)
                if (value.IndexOf(tokens[i], StringComparison.OrdinalIgnoreCase) >= 0) return true;
            return false;
        }

        private static void ApplyChannels(List<BlendShapeBinding>[] channels, int activeIndex,
            float activeWeight, float blend)
        {
            for (int channelIndex = 1; channelIndex < channels.Length; channelIndex++)
            {
                float target = channelIndex == activeIndex ? activeWeight * 100f : 0f;
                List<BlendShapeBinding> bindings = channels[channelIndex];
                for (int i = 0; i < bindings.Count; i++)
                {
                    BlendShapeBinding binding = bindings[i];
                    if (binding.renderer == null) continue;
                    float current = binding.renderer.GetBlendShapeWeight(binding.index);
                    binding.renderer.SetBlendShapeWeight(binding.index, Mathf.Lerp(current, target, blend));
                }
            }
        }

        private void ApplyCoarticulatedVisemes(float blend)
        {
            for (int channelIndex = 1; channelIndex < visemeChannels.Length; channelIndex++)
            {
                float target = 0f;
                if (channelIndex == (int)coarticulatedVisemes.FirstViseme)
                    target += coarticulatedVisemes.FirstWeight * 100f;
                if (channelIndex == (int)coarticulatedVisemes.SecondViseme)
                    target += coarticulatedVisemes.SecondWeight * 100f;
                target = Mathf.Clamp(target, 0f, 100f);
                List<BlendShapeBinding> bindings = visemeChannels[channelIndex];
                for (int i = 0; i < bindings.Count; i++)
                {
                    BlendShapeBinding binding = bindings[i];
                    if (binding.renderer == null) continue;
                    float current = binding.renderer.GetBlendShapeWeight(binding.index);
                    binding.renderer.SetBlendShapeWeight(binding.index, Mathf.Lerp(current, target, blend));
                }
            }
        }

        private void ApplyListening(float blend)
        {
            float target = listening ? listeningAttentionWeight * 100f : 0f;
            for (int i = 0; i < listeningChannels.Count; i++)
            {
                BlendShapeBinding binding = listeningChannels[i];
                if (binding.renderer == null) continue;
                float current = binding.renderer.GetBlendShapeWeight(binding.index);
                binding.renderer.SetBlendShapeWeight(binding.index, Mathf.Lerp(current, target, blend));
            }
        }
    }
}
