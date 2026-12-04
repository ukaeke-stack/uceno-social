#if UNITY_EDITOR
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace UCENO.VirtualWorld.Editor
{
    [Serializable]
    public sealed class AvatarRigCapabilityManifest
    {
        public int schemaVersion = 1;
        public string generatedAtUtc;
        public string sourceAssetPath;
        public string sourceAssetGuid;
        public bool hasValidHumanoidAvatar;
        public string avatarName;
        public int totalSkinnedRenderers;
        public int totalTriangles;
        public int totalBlendShapes;
        public string[] humanoidBones = Array.Empty<string>();
        public string[] availableHumanBodyBones = Array.Empty<string>();
        public string[] animationClips = Array.Empty<string>();
        public AvatarRigRendererManifest[] renderers = Array.Empty<AvatarRigRendererManifest>();
        public AvatarRigCapabilitySummary capabilities = new AvatarRigCapabilitySummary();
    }

    [Serializable]
    public sealed class AvatarRigRendererManifest
    {
        public string rendererName;
        public string meshName;
        public int vertexCount;
        public int triangleCount;
        public int blendShapeCount;
        public string[] blendShapeNames = Array.Empty<string>();
        public string[] boneNames = Array.Empty<string>();
        public string rootBoneName;
    }

    [Serializable]
    public sealed class AvatarRigCapabilitySummary
    {
        public bool blink;
        public bool eyeLook;
        public bool smile;
        public bool frown;
        public bool jawOpen;
        public bool mouthShapes;
        public bool speechVisemes;
        public string[] detectedChannels = Array.Empty<string>();
        public string[] detectedSpeechVisemes = Array.Empty<string>();
        public string[] detectedExpressionChannels = Array.Empty<string>();
    }

    /// <summary>
    /// Exports observed capabilities from the imported FBX. This tool never
    /// assumes generator parameters imply that a corresponding rig channel exists.
    /// </summary>
    public static class AvatarRigCapabilityManifestExporter
    {
        private const string SourcePath = "Assets/UCENO/Characters/Imported/UCENO_Default_Avatar.fbx";
        private const string OutputPath = "Assets/UCENO/Characters/Generated/uceno_default_avatar.rig-capabilities.json";

        [MenuItem("UCENO/Avatar/Export Rig Capability Manifest")]
        public static void Export()
        {
            GameObject model = AssetDatabase.LoadAssetAtPath<GameObject>(SourcePath);
            if (model == null)
                throw new InvalidOperationException("Imported avatar FBX is missing: " + SourcePath);

            Avatar avatar = AssetDatabase.LoadAllAssetsAtPath(SourcePath)
                .OfType<Avatar>().FirstOrDefault(x => x != null);
            Animator animator = model.GetComponentInChildren<Animator>(true);
            bool validHumanoid = avatar != null && avatar.isValid && avatar.isHuman &&
                animator != null && animator.avatar != null &&
                animator.avatar.isValid && animator.avatar.isHuman;

            var manifest = new AvatarRigCapabilityManifest
            {
                generatedAtUtc = DateTime.UtcNow.ToString("o"),
                sourceAssetPath = SourcePath,
                sourceAssetGuid = AssetDatabase.AssetPathToGUID(SourcePath),
                hasValidHumanoidAvatar = validHumanoid,
                avatarName = avatar != null ? avatar.name : string.Empty
            };

            if (animator != null && animator.avatar != null && animator.avatar.isHuman)
            {
                var mappedBones = new List<string>();
                foreach (HumanBodyBones bone in Enum.GetValues(typeof(HumanBodyBones)))
                {
                    if (bone == HumanBodyBones.LastBone) continue;
                    if (animator.avatar.GetBoneTransform(bone) != null)
                        mappedBones.Add(bone.ToString());
                }
                manifest.humanoidBones = mappedBones.ToArray();
            }

            // Report only bones actually mapped by this imported avatar. Listing every
            // enum slot here would falsely imply the rig implements missing body bones.
            manifest.availableHumanBodyBones = manifest.humanoidBones;

            var rendererReports = new List<AvatarRigRendererManifest>();
            var detected = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var visemes = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var expressions = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (SkinnedMeshRenderer renderer in model.GetComponentsInChildren<SkinnedMeshRenderer>(true))
            {
                Mesh mesh = renderer.sharedMesh;
                if (mesh == null) continue;
                string[] shapes = Enumerable.Range(0, mesh.blendShapeCount)
                    .Select(mesh.GetBlendShapeName).ToArray();
                string[] bones = renderer.bones == null
                    ? Array.Empty<string>()
                    : renderer.bones.Where(x => x != null).Select(x => x.name).ToArray();

                rendererReports.Add(new AvatarRigRendererManifest
                {
                    rendererName = renderer.name,
                    meshName = mesh.name,
                    vertexCount = mesh.vertexCount,
                    triangleCount = CountTriangles(mesh),
                    blendShapeCount = mesh.blendShapeCount,
                    blendShapeNames = shapes,
                    boneNames = bones,
                    rootBoneName = renderer.rootBone != null ? renderer.rootBone.name : string.Empty
                });

                foreach (string shape in shapes)
                {
                    detected.Add(shape);
                    string normalized = Normalize(shape);
                    if (ContainsAny(normalized, "blink", "eyeclose", "eyelidclose")) expressions.Add(shape);
                    if (ContainsAny(normalized, "smile", "frown", "angry", "sad", "surprise", "happy")) expressions.Add(shape);
                    if (ContainsAny(normalized, "jawopen", "jawdrop")) detected.Add("jawOpen:" + shape);
                    if (ContainsAny(normalized, "mouth", "jaw")) detected.Add("mouth:" + shape);
                    if (IsViseme(normalized)) visemes.Add(shape);
                    if (ContainsAny(normalized, "look", "eyelook", "eyeaim", "gaze")) detected.Add("eyeLook:" + shape);
                }
            }

            manifest.renderers = rendererReports.ToArray();
            manifest.totalSkinnedRenderers = rendererReports.Count;
            manifest.totalTriangles = rendererReports.Sum(x => x.triangleCount);
            manifest.totalBlendShapes = rendererReports.Sum(x => x.blendShapeCount);
            manifest.animationClips = AssetDatabase.LoadAllAssetsAtPath(SourcePath)
                .OfType<AnimationClip>().Where(x => x != null && !x.name.StartsWith("__preview__", StringComparison.OrdinalIgnoreCase))
                .Select(x => x.name).Distinct().OrderBy(x => x).ToArray();

            manifest.capabilities = new AvatarRigCapabilitySummary
            {
                blink = expressions.Any(x => ContainsAny(Normalize(x), "blink", "eyeclose", "eyelidclose")),
                eyeLook = detected.Any(x => x.StartsWith("eyeLook:", StringComparison.OrdinalIgnoreCase)),
                smile = expressions.Any(x => Normalize(x).Contains("smile")),
                frown = expressions.Any(x => Normalize(x).Contains("frown")),
                jawOpen = detected.Any(x => x.StartsWith("jawOpen:", StringComparison.OrdinalIgnoreCase)),
                mouthShapes = detected.Any(x => x.StartsWith("mouth:", StringComparison.OrdinalIgnoreCase)),
                speechVisemes = visemes.Count > 0,
                detectedChannels = detected.OrderBy(x => x).ToArray(),
                detectedSpeechVisemes = visemes.OrderBy(x => x).ToArray(),
                detectedExpressionChannels = expressions.OrderBy(x => x).ToArray()
            };

            string absoluteOutput = Path.GetFullPath(OutputPath);
            Directory.CreateDirectory(Path.GetDirectoryName(absoluteOutput));
            File.WriteAllText(absoluteOutput, JsonUtility.ToJson(manifest, true));
            AssetDatabase.ImportAsset(OutputPath, ImportAssetOptions.ForceUpdate);
            Debug.Log("UCENO avatar rig capability manifest exported: " + OutputPath +
                " | humanoid=" + validHumanoid +
                " | renderers=" + manifest.totalSkinnedRenderers +
                " | triangles=" + manifest.totalTriangles +
                " | blendshapes=" + manifest.totalBlendShapes +
                " | speechVisemes=" + manifest.capabilities.detectedSpeechVisemes.Length);
        }

        private static int CountTriangles(Mesh mesh)
        {
            int total = 0;
            for (int i = 0; i < mesh.subMeshCount; i++)
                if (mesh.GetTopology(i) == MeshTopology.Triangles)
                    total += (int)mesh.GetIndexCount(i) / 3;
            return total;
        }

        private static string Normalize(string value)
        {
            return new string((value ?? string.Empty).Where(char.IsLetterOrDigit)
                .Select(char.ToLowerInvariant).ToArray());
        }

        private static bool ContainsAny(string value, params string[] tokens)
        {
            return tokens.Any(token => value.Contains(token));
        }

        private static bool IsViseme(string value)
        {
            string[] tokens = { "viseme", "sil", "aa", "ih", "ou", "ee", "oh", "fv", "mbp", "th", "dd", "kk", "ch", "ss", "nn", "rr" };
            return tokens.Any(token => value == token || value.EndsWith(token, StringComparison.Ordinal));
        }
    }
}
#endif
