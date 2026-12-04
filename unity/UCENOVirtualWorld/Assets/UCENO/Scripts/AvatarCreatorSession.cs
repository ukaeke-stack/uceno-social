using System;
using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Transaction boundary for an avatar-creation UI. Preview edits remain
    /// reversible until Confirm; Cancel restores the exact starting palette.
    /// This class deliberately exposes only the appearance channels currently
    /// supported by the inspected source contract.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarCreatorSession : MonoBehaviour
    {
        private AvatarAppearanceProfile profile;
        private AvatarCustomizationHud hud;
        private AvatarAppearanceProfile.Palette startingPalette;
        private readonly List<AvatarAppearanceProfile.Palette> history =
            new List<AvatarAppearanceProfile.Palette>(32);
        private int historyIndex = -1;
        private const int MaxHistoryEntries = 50;

        public bool IsActive { get; private set; }
        public bool CanUndo => IsActive && historyIndex > 0;
        public bool CanRedo => IsActive && historyIndex >= 0 && historyIndex < history.Count - 1;
        public AvatarAppearanceProfile.Palette Current =>
            historyIndex >= 0 && historyIndex < history.Count
                ? history[historyIndex]
                : profile != null ? profile.CurrentPalette : AvatarAppearanceProfile.Palette.Default;

        public event Action<AvatarAppearanceProfile.Palette> PreviewChanged;
        public event Action<bool> SessionEnded;

        /// <summary>Starts an isolated edit session from the avatar's current look.</summary>
        public bool Begin(AvatarAppearanceProfile appearanceProfile, AvatarCustomizationHud customizationHud)
        {
            if (IsActive || appearanceProfile == null) return false;
            profile = appearanceProfile;
            hud = customizationHud;
            startingPalette = profile.CurrentPalette;
            history.Clear();
            history.Add(startingPalette);
            historyIndex = 0;
            IsActive = true;
            return true;
        }

        /// <summary>Applies a preview and records an undo checkpoint.</summary>
        public bool Preview(AvatarAppearanceProfile.Palette palette)
        {
            if (!IsActive || profile == null) return false;
            if (SamePalette(Current, palette)) return true;

            if (historyIndex < history.Count - 1)
                history.RemoveRange(historyIndex + 1, history.Count - historyIndex - 1);
            history.Add(palette);
            if (history.Count > MaxHistoryEntries)
            {
                history.RemoveAt(0);
                historyIndex = Mathf.Max(0, historyIndex - 1);
            }
            historyIndex = history.Count - 1;
            ApplyPreview(palette);
            return true;
        }

        public bool Undo()
        {
            if (!CanUndo) return false;
            historyIndex--;
            ApplyPreview(Current);
            return true;
        }

        public bool Redo()
        {
            if (!CanRedo) return false;
            historyIndex++;
            ApplyPreview(Current);
            return true;
        }

        public bool Reset()
        {
            return Preview(AvatarAppearanceProfile.Palette.Default);
        }

        /// <summary>
        /// Commits the selected palette to device/account persistence through
        /// the existing HUD save path. No save occurs during preview or cancel.
        /// </summary>
        public bool Confirm()
        {
            if (!IsActive || profile == null) return false;
            profile.Apply(Current);
            if (hud != null) hud.CommitPalette(Current);
            End(true);
            return true;
        }

        /// <summary>Restores the exact pre-session palette without persisting preview edits.</summary>
        public bool Cancel()
        {
            if (!IsActive || profile == null) return false;
            profile.Apply(startingPalette);
            if (hud != null) hud.ApplyAccountPalette(startingPalette);
            End(false);
            return true;
        }

        private void ApplyPreview(AvatarAppearanceProfile.Palette palette)
        {
            profile.Apply(palette);
            if (hud != null) hud.ApplyAccountPalette(palette);
            PreviewChanged?.Invoke(palette);
        }

        private void End(bool committed)
        {
            IsActive = false;
            history.Clear();
            historyIndex = -1;
            SessionEnded?.Invoke(committed);
        }

        private static bool SamePalette(AvatarAppearanceProfile.Palette a,
            AvatarAppearanceProfile.Palette b)
        {
            return SameColor(a.skin, b.skin) && SameColor(a.hair, b.hair) &&
                SameColor(a.top, b.top) && SameColor(a.trousers, b.trousers) &&
                SameColor(a.shoes, b.shoes);
        }

        private static bool SameColor(Color a, Color b)
        {
            return Mathf.Abs(a.r - b.r) < 0.0001f &&
                Mathf.Abs(a.g - b.g) < 0.0001f &&
                Mathf.Abs(a.b - b.b) < 0.0001f &&
                Mathf.Abs(a.a - b.a) < 0.0001f;
        }
    }
}
