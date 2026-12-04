using System;
using System.Collections;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace UCENO.VirtualWorld
{
    [Serializable] internal sealed class AvatarAppearancePayload
    {
        public string skin;
        public string hair;
        public string top;
        public string trousers;
        public string shoes;
    }
    [Serializable] internal sealed class AvatarAppearanceResponse
    {
        public AvatarAppearancePayload appearance;
        public bool saved;
        public string error;
        public string version;
    }
    [Serializable] internal sealed class AvatarAppearanceSaveRequest
    {
        public AvatarAppearancePayload appearance;
        public long expectedVersion;
    }

    /// <summary>Loads and saves the signed-in account's appearance; bearer tokens remain in memory.</summary>
    [DisallowMultipleComponent]
    public sealed class AvatarAppearanceSyncClient : MonoBehaviour
    {
        private WorldSessionClient session;
        private AvatarAppearanceProfile profile;
        private bool saving;
        private bool pendingSave;
        private bool loaded;
        private bool loading;
        private float nextLoadAttempt;
        private float nextSaveAttempt;
        private long appearanceVersion;
        public bool HasSaveConflict { get; private set; }
        public string SaveStatus { get; private set; } = "Loading account appearance...";

        public void Initialize(WorldSessionClient worldSession, AvatarAppearanceProfile appearanceProfile)
        {
            session = worldSession;
            profile = appearanceProfile;
            SaveStatus = session != null && session.IsAuthenticated
                ? "Loading account appearance..."
                : "Device-only appearance";
        }

        private void Update()
        {
            if (!loaded && !loading && session != null && session.IsAuthenticated &&
                Time.unscaledTime >= nextLoadAttempt)
                StartCoroutine(LoadRoutine());
            if (loaded && pendingSave && !saving && !HasSaveConflict &&
                session != null && session.IsAuthenticated && Time.unscaledTime >= nextSaveAttempt)
                StartCoroutine(SaveRoutine(profile != null ? profile.CurrentPalette : AvatarAppearanceProfile.Palette.Default));
        }

        public void Save(AvatarAppearanceProfile.Palette palette)
        {
            if (session == null || !session.IsAuthenticated) return;
            if (HasSaveConflict) return;
            pendingSave = true;
            if (!loaded)
            {
                SaveStatus = "Local look retained; waiting for account load...";
                return;
            }
            SaveStatus = "Saving appearance to UCENO account...";
            nextSaveAttempt = 0f;
            if (!saving) StartCoroutine(SaveRoutine(palette));
        }

        private IEnumerator LoadRoutine()
        {
            loading = true;
            if (session == null || profile == null || !session.IsAuthenticated ||
                string.IsNullOrEmpty(session.WorldId)) { loading = false; yield break; }
            string url = session.ApiBaseUrl.TrimEnd('/') + "/api/worlds/" + UnityWebRequest.EscapeURL(session.WorldId) + "/appearance";
            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                request.SetRequestHeader("Authorization", "Bearer " + session.AccessToken);
                request.SetRequestHeader("Accept", "application/json");
                request.timeout = 15;
                yield return request.SendWebRequest();
                if (request.result == UnityWebRequest.Result.Success)
                {
                    AvatarAppearanceResponse response = JsonUtility.FromJson<AvatarAppearanceResponse>(request.downloadHandler.text);
                    appearanceVersion = 0L;
                    if (response != null && long.TryParse(response.version, out long loadedVersion) && loadedVersion >= 0)
                        appearanceVersion = loadedVersion;
                    if (response != null && response.appearance != null && !pendingSave)
                    {
                        AvatarAppearanceProfile.Palette palette = profile.CurrentPalette;
                        if (TryColor(response.appearance.skin, out Color skin)) palette.skin = skin;
                        if (TryColor(response.appearance.hair, out Color hair)) palette.hair = hair;
                        if (TryColor(response.appearance.top, out Color top)) palette.top = top;
                        if (TryColor(response.appearance.trousers, out Color trousers)) palette.trousers = trousers;
                        if (TryColor(response.appearance.shoes, out Color shoes)) palette.shoes = shoes;
                        profile.Apply(palette);
                        AvatarCustomizationHud hud = GetComponent<AvatarCustomizationHud>();
                        if (hud == null) hud = GetComponentInChildren<AvatarCustomizationHud>();
                        if (hud != null) hud.ApplyAccountPalette(palette);
                    }
                    loaded = true;
                    if (pendingSave)
                    {
                        SaveStatus = "Saving local changes to UCENO account...";
                        StartCoroutine(SaveRoutine(profile.CurrentPalette));
                    }
                    else SaveStatus = "Account appearance loaded.";
                }
                else
                {
                    SaveStatus = "Account appearance could not load; retrying...";
                    Debug.LogWarning("UCENO account appearance load failed: " + request.responseCode);
                }
            }
            if (!loaded) nextLoadAttempt = Time.unscaledTime + 10f;
            loading = false;
        }

        private IEnumerator SaveRoutine(AvatarAppearanceProfile.Palette initial)
        {
            saving = true;
            AvatarAppearanceProfile.Palette palette = initial;
            while (pendingSave)
            {
                pendingSave = false;
                SaveStatus = "Saving appearance to UCENO account...";
                AvatarAppearancePayload payload = new AvatarAppearancePayload {
                    skin = Hex(palette.skin), hair = Hex(palette.hair), top = Hex(palette.top),
                    trousers = Hex(palette.trousers), shoes = Hex(palette.shoes)
                };
                string json = JsonUtility.ToJson(new AvatarAppearanceSaveRequest {
                    appearance = payload, expectedVersion = appearanceVersion
                });
                byte[] bytes = Encoding.UTF8.GetBytes(json);
                string url = session.ApiBaseUrl.TrimEnd('/') + "/api/worlds/" + UnityWebRequest.EscapeURL(session.WorldId) + "/appearance";
                using (UnityWebRequest request = new UnityWebRequest(url, "PUT"))
                {
                    request.uploadHandler = new UploadHandlerRaw(bytes);
                    request.downloadHandler = new DownloadHandlerBuffer();
                    request.SetRequestHeader("Authorization", "Bearer " + session.AccessToken);
                    request.SetRequestHeader("Content-Type", "application/json");
                    request.timeout = 15;
                    yield return request.SendWebRequest();
                    if (request.result == UnityWebRequest.Result.Success)
                    {
                        AvatarAppearanceResponse response =
                            JsonUtility.FromJson<AvatarAppearanceResponse>(request.downloadHandler.text);
                        if (response != null && response.saved &&
                            long.TryParse(response.version, out long savedVersion) && savedVersion >= 0)
                        {
                            appearanceVersion = Math.Max(appearanceVersion, savedVersion);
                            SaveStatus = "Appearance saved to UCENO account.";
                        }
                        else
                        {
                            pendingSave = true;
                            nextSaveAttempt = Time.unscaledTime + 10f;
                            SaveStatus = "Save response was invalid; local look retained. Retrying...";
                            break;
                        }
                    }
                    else if (request.responseCode == 409)
                    {
                        HasSaveConflict = true;
                        pendingSave = false;
                        SaveStatus = "Another device changed this appearance. Reload before saving.";
                        Debug.LogWarning("UCENO appearance changed in another session. Reload the account appearance before saving.");
                    }
                    else if (request.responseCode == 0 || request.responseCode == 408 ||
                        request.responseCode == 429 || request.responseCode >= 500)
                    {
                        pendingSave = true;
                        nextSaveAttempt = Time.unscaledTime + 10f;
                        SaveStatus = "Account save failed; local look retained. Retrying...";
                        Debug.LogWarning("UCENO account appearance save failed temporarily: " + request.responseCode);
                        break;
                    }
                    else
                    {
                        pendingSave = false;
                        SaveStatus = "Account rejected the save (" + request.responseCode + "). Local look retained.";
                        Debug.LogWarning("UCENO account appearance save rejected: " + request.responseCode);
                    }
                }
                if (pendingSave && profile != null) palette = profile.CurrentPalette;
            }
            saving = false;
        }

        public void ReloadFromAccount()
        {
            if (saving || loading || session == null || !session.IsAuthenticated) return;
            pendingSave = false;
            HasSaveConflict = false;
            loaded = false;
            nextLoadAttempt = 0f;
            SaveStatus = "Reloading account appearance...";
        }

        private static string Hex(Color color) => "#" +
            Mathf.RoundToInt(color.r * 255f).ToString("X2") +
            Mathf.RoundToInt(color.g * 255f).ToString("X2") +
            Mathf.RoundToInt(color.b * 255f).ToString("X2");

        private static bool TryColor(string value, out Color color)
        {
            color = Color.white;
            return !string.IsNullOrEmpty(value) && ColorUtility.TryParseHtmlString(value, out color);
        }
    }
}
