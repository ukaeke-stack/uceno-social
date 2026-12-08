using System;
using System.Collections.Generic;

namespace UCENO.VirtualWorld
{
    /// <summary>A viseme target placed on the scheduled audio DSP timeline.</summary>
    public struct AvatarVisemeKeyframe
    {
        public double DspTime;
        public AvatarViseme Viseme;
        public float Weight;

        public AvatarVisemeKeyframe(double dspTime, AvatarViseme viseme, float weight)
        {
            DspTime = dspTime;
            Viseme = viseme;
            Weight = weight;
        }
    }

    /// <summary>
    /// At most two simultaneous viseme contributions evaluated against audio DSP
    /// time. The caller applies both weights to distinct authored blendshape channels.
    /// </summary>
    public struct AvatarVisemeBlend
    {
        public AvatarViseme FirstViseme;
        public float FirstWeight;
        public AvatarViseme SecondViseme;
        public float SecondWeight;
    }

    /// <summary>
    /// Provider-neutral, bounded-input coarticulation evaluator. It crossfades
    /// neighbouring visemes around the next phoneme boundary using smoothstep.
    /// It does not read wall-clock time, allocate, or call Unity APIs.
    /// </summary>
    public static class AvatarVisemeCoarticulation
    {
        public const int MaxKeyframes = 256;

        public static bool TryEvaluate(
            IReadOnlyList<AvatarVisemeKeyframe> keyframes,
            double dspTime,
            double transitionSeconds,
            out AvatarVisemeBlend blend)
        {
            blend = default;
            if (keyframes == null || keyframes.Count == 0 || keyframes.Count > MaxKeyframes ||
                !IsFinite(dspTime) || !IsFinite(transitionSeconds) || transitionSeconds < 0d)
                return false;

            double previousTime = double.NegativeInfinity;
            for (int i = 0; i < keyframes.Count; i++)
            {
                AvatarVisemeKeyframe key = keyframes[i];
                if (!IsFinite(key.DspTime) || key.DspTime <= previousTime ||
                    !Enum.IsDefined(typeof(AvatarViseme), key.Viseme) ||
                    !IsFinite(key.Weight) || key.Weight < 0f || key.Weight > 1f)
                    return false;
                previousTime = key.DspTime;
            }

            if (dspTime < keyframes[0].DspTime)
            {
                // A scheduled utterance must remain silent before its first
                // phoneme; starting early causes visible mouth motion before audio.
                blend = new AvatarVisemeBlend
                {
                    FirstViseme = AvatarViseme.Silence,
                    FirstWeight = 0f,
                    SecondViseme = AvatarViseme.Silence,
                    SecondWeight = 0f
                };
                return true;
            }

            if (dspTime == keyframes[0].DspTime)
            {
                SetSingle(keyframes[0], out blend);
                return true;
            }

            int nextIndex = 1;
            while (nextIndex < keyframes.Count && keyframes[nextIndex].DspTime < dspTime)
                nextIndex++;

            if (nextIndex >= keyframes.Count)
            {
                SetSingle(keyframes[keyframes.Count - 1], out blend);
                return true;
            }

            AvatarVisemeKeyframe previous = keyframes[nextIndex - 1];
            AvatarVisemeKeyframe next = keyframes[nextIndex];
            if (transitionSeconds == 0d)
            {
                // With an instantaneous transition, the boundary belongs to the
                // incoming phoneme rather than leaving the previous one active
                // for an extra DSP tick.
                SetSingle(dspTime >= next.DspTime ? next : previous, out blend);
                return true;
            }

            // Never let adjacent transition windows overlap: a very short phoneme
            // must still complete its own two-channel blend before the next begins.
            double interval = next.DspTime - previous.DspTime;
            double halfWindow = Math.Min(transitionSeconds, interval * 0.5d);
            double start = next.DspTime - halfWindow;
            double end = next.DspTime + halfWindow;
            if (dspTime <= start)
            {
                SetSingle(previous, out blend);
                return true;
            }

            double t = dspTime >= end ? 1d : (dspTime - start) / (end - start);
            float eased = (float)(t * t * (3d - 2d * t));
            if (previous.Viseme == next.Viseme)
            {
                blend.FirstViseme = previous.Viseme;
                blend.FirstWeight = previous.Weight + (next.Weight - previous.Weight) * eased;
                return true;
            }

            blend.FirstViseme = previous.Viseme;
            blend.FirstWeight = previous.Weight * (1f - eased);
            blend.SecondViseme = next.Viseme;
            blend.SecondWeight = next.Weight * eased;
            return true;
        }

        private static void SetSingle(AvatarVisemeKeyframe key, out AvatarVisemeBlend blend)
        {
            blend = new AvatarVisemeBlend
            {
                FirstViseme = key.Viseme,
                FirstWeight = key.Weight,
                SecondViseme = AvatarViseme.Silence,
                SecondWeight = 0f
            };
        }

        private static bool IsFinite(double value) =>
            !double.IsNaN(value) && !double.IsInfinity(value);

        private static bool IsFinite(float value) =>
            !float.IsNaN(value) && !float.IsInfinity(value);
    }
}
