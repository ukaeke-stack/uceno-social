using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// In-world appearance controls. Palette choices are cached locally and
    /// synchronized to the authenticated account when a world session is active.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarCustomizationHud : MonoBehaviour
    {
        private const string SavePrefix = "UCENO.AvatarPalette.";
        private static readonly Color[] SkinOptions =
        {
            new Color(0.25f, 0.13f, 0.08f), new Color(0.43f, 0.24f, 0.14f),
            new Color(0.58f, 0.34f, 0.21f), new Color(0.72f, 0.48f, 0.32f),
            new Color(0.84f, 0.65f, 0.49f)
        };
        private static readonly Color[] HairOptions =
        {
            new Color(0.035f, 0.025f, 0.02f), new Color(0.12f, 0.065f, 0.035f),
            new Color(0.32f, 0.16f, 0.07f), new Color(0.55f, 0.31f, 0.12f),
            new Color(0.72f, 0.66f, 0.52f)
        };
        private static readonly Color[] ClothingOptions =
        {
            new Color(0.08f, 0.18f, 0.32f), new Color(0.45f, 0.10f, 0.12f),
            new Color(0.10f, 0.32f, 0.20f), new Color(0.48f, 0.34f, 0.12f),
            new Color(0.28f, 0.22f, 0.38f), new Color(0.72f, 0.72f, 0.68f)
        };
        private static readonly Color[] TrousersOptions =
        {
            new Color(0.055f, 0.065f, 0.08f), new Color(0.10f, 0.16f, 0.28f),
            new Color(0.30f, 0.24f, 0.17f), new Color(0.28f, 0.30f, 0.31f)
        };
        private static readonly Color[] ShoeOptions =
        {
            new Color(0.035f, 0.03f, 0.025f), new Color(0.30f, 0.12f, 0.07f),
            new Color(0.68f, 0.66f, 0.60f), new Color(0.12f, 0.15f, 0.18f)
        };

        private AvatarAppearanceProfile profile;
        private AvatarAppearanceSyncClient appearanceSync;
        private AvatarIdentitySyncClient identitySync;
        private AvatarCreatorSession creatorSession;
        private AvatarAppearanceProfile.Palette palette;
        private bool visible;
        private Vector2 characterScroll;
        private GUIStyle titleStyle;
        private GUIStyle buttonStyle;
        private GUIStyle panelStyle;

        private void Awake()
        {
            profile = GetComponentInChildren<AvatarAppearanceProfile>();
            if (profile == null) profile = GetComponent<AvatarAppearanceProfile>();
            if (profile == null) return;

            palette = profile.CurrentPalette;
            LoadColor("skin", ref palette.skin);
            LoadColor("hair", ref palette.hair);
            LoadColor("top", ref palette.top);
            LoadColor("trousers", ref palette.trousers);
            LoadColor("shoes", ref palette.shoes);
            profile.Apply(palette);
            creatorSession = GetComponent<AvatarCreatorSession>();
            if (creatorSession == null) creatorSession = gameObject.AddComponent<AvatarCreatorSession>();
            if (GetComponent<AvatarWardrobeHud>() == null)
                gameObject.AddComponent<AvatarWardrobeHud>();
            WorldSessionClient session = FindObjectOfType<WorldSessionClient>();
            if (session != null)
            {
                appearanceSync = GetComponent<AvatarAppearanceSyncClient>();
                if (appearanceSync == null) appearanceSync = gameObject.AddComponent<AvatarAppearanceSyncClient>();
                appearanceSync.Initialize(session, profile);
                identitySync = GetComponent<AvatarIdentitySyncClient>();
                if (identitySync == null) identitySync = gameObject.AddComponent<AvatarIdentitySyncClient>();
                identitySync.Initialize(session);
                identitySync.Load();
            }
        }

        public void ApplyAccountPalette(AvatarAppearanceProfile.Palette accountPalette)
        {
            palette = accountPalette;
            if (profile != null) profile.Apply(palette);
        }

        private void Update()
        {
            if (Input.GetKeyDown(KeyCode.C)) SetVisible(!visible);
        }

        private void SetVisible(bool show)
        {
            if (show)
            {
                if (identitySync != null && !identitySync.HasLoaded && !identitySync.IsLoading)
                    identitySync.Load();
                if (creatorSession != null && !creatorSession.IsActive)
                    creatorSession.Begin(profile, this);
                if (profile != null) palette = profile.CurrentPalette;
                visible = true;
                return;
            }

            if (creatorSession != null && creatorSession.IsActive) creatorSession.Cancel();
            if (profile != null) palette = profile.CurrentPalette;
            visible = false;
        }

        private void ConfirmCreator()
        {
            if (appearanceSync != null && appearanceSync.HasSaveConflict) return;
            if (creatorSession != null && creatorSession.IsActive)
                creatorSession.Confirm();
            else SavePalette();
            visible = false;
        }

        private void OnGUI()
        {
            if (profile == null) return;
            EnsureStyles();
            float scale = Mathf.Clamp(Screen.width / 520f, 1f, 1.7f);
            Rect toggleRect = new Rect(Screen.width - 132f * scale, 88f * scale, 120f * scale, 42f * scale);
            if (GUI.Button(toggleRect, visible ? "CLOSE LOOK" : "CUSTOMIZE", buttonStyle))
                SetVisible(!visible);
            if (!visible) return;
            float width = Mathf.Min(Screen.width - 24f, 310f * scale);
            float rowHeight = 44f * scale;
            float conflictHeight = appearanceSync != null && appearanceSync.HasSaveConflict ? 72f * scale : 0f;
            float statusHeight = appearanceSync != null && !appearanceSync.HasSaveConflict ? 26f * scale : 0f;
            float identityHeight = identitySync != null ? 38f * scale : 0f;
            int characterCount = identitySync != null && identitySync.HasLoaded
                ? identitySync.AvailableCharacters.Count : 0;
            float characterHeight = identitySync != null && identitySync.HasLoaded
                ? (characterCount > 0 ? 28f + Mathf.Min(characterCount, 4) * 34f : 28f) * scale
                : 0f;
            float height = 66f * scale + rowHeight * 5f + 112f * scale +
                conflictHeight + statusHeight + identityHeight + characterHeight;
            Rect panel = new Rect(12f, Screen.height - height - 18f, width, height);

            Color old = GUI.color;
            GUI.color = new Color(0.025f, 0.035f, 0.05f, 0.94f);
            GUI.Box(panel, GUIContent.none, panelStyle);
            GUI.color = old;
            GUI.Label(new Rect(panel.x + 12f, panel.y + 8f, width - 24f, 30f * scale),
                "AVATAR APPEARANCE", titleStyle);

            float y = panel.y + 42f * scale;
            if (identitySync != null)
            {
                string identityLabel = !identitySync.HasLoaded
                    ? "ACCOUNT AVATAR: " + identitySync.SaveStatus
                    : identitySync.IsLoading
                    ? "ACCOUNT AVATAR: Loading..."
                    : identitySync.HasUnavailableSelection
                        ? "ACCOUNT AVATAR: Saved character unavailable; replacement required."
                        : string.IsNullOrEmpty(identitySync.SelectedCharacterId)
                            ? "ACCOUNT AVATAR: No character selected. Approved assets pending."
                            : "ACCOUNT AVATAR: " + identitySync.SelectedCharacterId;
                GUI.Label(new Rect(panel.x + 12f, y, width - 24f, 30f * scale), identityLabel, buttonStyle);
                y += identityHeight;
                if (identitySync.HasLoaded)
                    DrawCharacterChoices(panel, ref y, scale);
            }
            DrawChoiceRow(panel, ref y, rowHeight, scale, "SKIN", SkinOptions, ref palette.skin, "skin");
            DrawChoiceRow(panel, ref y, rowHeight, scale, "HAIR", HairOptions, ref palette.hair, "hair");
            DrawChoiceRow(panel, ref y, rowHeight, scale, "TOP", ClothingOptions, ref palette.top, "top");
            DrawChoiceRow(panel, ref y, rowHeight, scale, "TROUSERS", TrousersOptions, ref palette.trousers, "trousers");
            DrawChoiceRow(panel, ref y, rowHeight, scale, "SHOES", ShoeOptions, ref palette.shoes, "shoes");

            if (appearanceSync != null && appearanceSync.HasSaveConflict)
            {
                GUI.Label(new Rect(panel.x + 12f, y + 8f * scale, width - 24f, 42f * scale),
                    "This avatar changed on another device. Cancel this preview and reload the account copy.", buttonStyle);
                if (GUI.Button(new Rect(panel.x + 12f, y + 52f * scale, width - 24f, 34f * scale),
                    "CANCEL AND RELOAD ACCOUNT LOOK", buttonStyle))
                {
                    SetVisible(false);
                    appearanceSync.ReloadFromAccount();
                }
            }
            else
            {
                float actionWidth = (width - 36f) / 2f;
                if (GUI.Button(new Rect(panel.x + 12f, y + 2f, actionWidth, 36f * scale),
                    "UNDO", buttonStyle) && creatorSession != null && creatorSession.Undo())
                    palette = creatorSession.Current;
                if (GUI.Button(new Rect(panel.x + 24f + actionWidth, y + 2f, actionWidth, 36f * scale),
                    "REDO", buttonStyle) && creatorSession != null && creatorSession.Redo())
                    palette = creatorSession.Current;

                float actionY = y + 42f * scale;
                if (GUI.Button(new Rect(panel.x + 12f, actionY, actionWidth, 36f * scale),
                    "RESET", buttonStyle) && creatorSession != null && creatorSession.Reset())
                    palette = creatorSession.Current;
                if (GUI.Button(new Rect(panel.x + 24f + actionWidth, actionY, actionWidth, 36f * scale),
                    "CONFIRM LOOK", buttonStyle))
                    ConfirmCreator();
                if (GUI.Button(new Rect(panel.x + 12f, actionY + 40f * scale, width - 24f, 32f * scale),
                    "CANCEL AND RESTORE", buttonStyle))
                    SetVisible(false);

                if (appearanceSync != null && !string.IsNullOrEmpty(appearanceSync.SaveStatus))
                    GUI.Label(new Rect(panel.x + 12f, y + 82f * scale, width - 24f, 24f * scale),
                        appearanceSync.SaveStatus, buttonStyle);
            }
        }


        private void DrawCharacterChoices(Rect panel, ref float y, float scale)
        {
            int count = identitySync.AvailableCharacters.Count;
            if (count == 0)
            {
                GUI.Label(new Rect(panel.x + 12f, y, panel.width - 24f, 26f * scale),
                    "No approved character assets are published yet.", buttonStyle);
                y += 28f * scale;
                return;
            }

            GUI.Label(new Rect(panel.x + 12f, y, panel.width - 24f, 24f * scale),
                "APPROVED CHARACTERS", titleStyle);
            y += 25f * scale;

            int visibleRows = Mathf.Min(count, 4);
            float rowHeight = 32f * scale;
            Rect viewport = new Rect(panel.x + 12f, y, panel.width - 24f, visibleRows * rowHeight);
            Rect content = new Rect(0f, 0f, viewport.width - 18f, count * rowHeight);
            characterScroll = GUI.BeginScrollView(viewport, characterScroll, content);

            // Identity selection is independent of the reversible appearance preview.
            // The creator session starts whenever this panel opens, so coupling
            // selection to its active flag would disable every catalogue choice.
            bool canSelect = !identitySync.IsLoading && !identitySync.IsSaving;
            bool previousEnabled = GUI.enabled;
            GUI.enabled = previousEnabled && canSelect;
            for (int i = 0; i < count; i++)
            {
                AvatarCharacterOption option = identitySync.AvailableCharacters[i];
                if (option == null || string.IsNullOrWhiteSpace(option.characterId)) continue;
                string displayName = string.IsNullOrWhiteSpace(option.displayName)
                    ? option.characterId : option.displayName;
                string label = string.Equals(identitySync.SelectedCharacterId, option.characterId,
                    System.StringComparison.Ordinal)
                    ? "✓ " + displayName + " (SELECTED)"
                    : displayName;
                if (GUI.Button(new Rect(0f, i * rowHeight, content.width, rowHeight - 3f * scale), label, buttonStyle))
                    identitySync.Select(option.characterId);
            }
            GUI.enabled = previousEnabled;
            GUI.EndScrollView();
            y += viewport.height + 4f * scale;
        }

        private void DrawChoiceRow(Rect panel, ref float y, float rowHeight, float scale,
            string label, Color[] options, ref Color selected, string key)
        {
            float labelWidth = 92f * scale;
            GUI.Label(new Rect(panel.x + 12f, y, labelWidth, rowHeight), label, buttonStyle);
            if (appearanceSync != null && appearanceSync.HasSaveConflict)
            {
                y += rowHeight;
                return;
            }
            float swatchWidth = (panel.width - labelWidth - 34f) / options.Length;
            for (int i = 0; i < options.Length; i++)
            {
                Rect swatch = new Rect(panel.x + 12f + labelWidth + i * swatchWidth,
                    y + 5f * scale, swatchWidth - 4f, rowHeight - 10f * scale);
                Color before = GUI.backgroundColor;
                GUI.backgroundColor = options[i];
                bool clicked = GUI.Button(swatch, IsSameColor(selected, options[i]) ? "✓" : "", buttonStyle);
                GUI.backgroundColor = before;
                if (clicked)
                {
                    selected = options[i];
                    if (creatorSession != null && creatorSession.IsActive)
                        creatorSession.Preview(palette);
                    else if (profile != null) profile.Apply(palette);
                }
            }
            y += rowHeight;
        }

        /// <summary>Persists a confirmed creator palette to device and, when signed in, the UCENO account.</summary>
        public void CommitPalette(AvatarAppearanceProfile.Palette committedPalette)
        {
            palette = committedPalette;
            SavePalette();
        }

        private void SavePalette()
        {
            SaveColor("skin", palette.skin);
            SaveColor("hair", palette.hair);
            SaveColor("top", palette.top);
            SaveColor("trousers", palette.trousers);
            SaveColor("shoes", palette.shoes);
            PlayerPrefs.Save();
            if (appearanceSync != null) appearanceSync.Save(palette);
        }

        private static void SaveColor(string key, Color color)
        {
            string prefix = SavePrefix + key + ".";
            PlayerPrefs.SetFloat(prefix + "r", color.r);
            PlayerPrefs.SetFloat(prefix + "g", color.g);
            PlayerPrefs.SetFloat(prefix + "b", color.b);
            PlayerPrefs.SetFloat(prefix + "a", color.a);
        }

        private static void LoadColor(string key, ref Color color)
        {
            string prefix = SavePrefix + key + ".";
            if (!PlayerPrefs.HasKey(prefix + "r")) return;
            color = new Color(
                PlayerPrefs.GetFloat(prefix + "r", color.r),
                PlayerPrefs.GetFloat(prefix + "g", color.g),
                PlayerPrefs.GetFloat(prefix + "b", color.b),
                PlayerPrefs.GetFloat(prefix + "a", color.a));
        }

        private static bool IsSameColor(Color a, Color b)
        {
            return Mathf.Abs(a.r - b.r) < 0.015f &&
                   Mathf.Abs(a.g - b.g) < 0.015f &&
                   Mathf.Abs(a.b - b.b) < 0.015f;
        }

        private void EnsureStyles()
        {
            if (titleStyle != null) return;
            titleStyle = new GUIStyle(GUI.skin.label)
            {
                fontSize = Mathf.Max(14, Screen.width / 42),
                fontStyle = FontStyle.Bold,
                normal = { textColor = Color.white }
            };
            buttonStyle = new GUIStyle(GUI.skin.button)
            {
                fontSize = Mathf.Max(11, Screen.width / 58),
                fontStyle = FontStyle.Bold,
                wordWrap = true
            };
            panelStyle = new GUIStyle(GUI.skin.box);
        }
    }
}
