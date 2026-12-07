using System;
using System.Collections.Generic;

namespace UnityEngine
{
    [AttributeUsage(AttributeTargets.Class)] public sealed class DisallowMultipleComponent : Attribute { }
    [AttributeUsage(AttributeTargets.Class)] public sealed class DefaultExecutionOrder : Attribute { public DefaultExecutionOrder(int order) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class SerializeField : Attribute { }

    public class Object { }
    public class Component : Object
    {
        public GameObject gameObject { get; internal set; }
        public T GetComponent<T>() where T : Component => gameObject.GetComponent<T>();
        public T GetComponentInChildren<T>(bool includeInactive) where T : Component => gameObject.GetComponent<T>();
    }
    public class MonoBehaviour : Component { }
    public sealed class GameObject : Object
    {
        private readonly List<Component> components = new();
        public T AddComponent<T>() where T : Component, new()
        {
            var component = new T { gameObject = this };
            components.Add(component);
            InvokeLifecycle(component, "Awake");
            return component;
        }
        public T GetComponent<T>() where T : Component => (T)components.Find(x => x is T);
        private static void InvokeLifecycle(object target, string method)
        {
            var info = target.GetType().GetMethod(method, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
            info?.Invoke(target, null);
        }
    }
    public static class AudioSettings { public static double dspTime { get; set; } }
}

namespace UCENO.VirtualWorld
{
    public enum AvatarViseme { Silence, A, E, I, O, U }
    public enum AvatarFaceExpression { Neutral, Happy, Sad, Angry }
    public struct AvatarFaceFrame
    {
        public AvatarViseme Viseme;
        public AvatarFaceExpression Expression;
        public float VisemeWeight;
        public float ExpressionWeight;
    }
    public sealed class AvatarFacialAnimationDriver : UnityEngine.MonoBehaviour
    {
        public bool Listening { get; private set; }
        public bool Speaking { get; private set; }
        public AvatarFaceFrame LastFrame { get; private set; }
        public AvatarVisemeBlend LastBlend { get; private set; }
        public int ResetCount { get; private set; }
        public void SetListening(bool value) => Listening = value;
        public void SetSpeaking(bool value) => Speaking = value;
        public void ApplyFrame(AvatarFaceFrame frame) { LastFrame = frame; LastBlend = default; }
        public void SetVisemeBlend(AvatarVisemeBlend blend) => LastBlend = blend;
        public void ResetFrame() { LastFrame = default; LastBlend = default; ResetCount++; Speaking = false; }
    }
}
