using System;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace UCENO.VirtualWorld
{
    [Serializable]
    public sealed class AvatarCharacterOption
    {
        public string characterId;
        public string displayName;
        public string assetKey;
        public int assetVersion;
        public string rigProfile;
    }

    [Serializable]
    internal sealed class AvatarIdentityRecord
    {
        public string characterId;
        public string version;
        public string updatedAt;
        public string displayName;
        public string assetKey;
        public int assetVersion;
        public string rigProfile;
        public bool characterAvailable;
    }

    [Serializable]
    internal sealed class AvatarIdentityLoadResponse
    {
        public AvatarIdentityRecord identity;
        public AvatarCharacterOption[] availableCharacters;
        public string error;
    }

    [Serializable]
    internal sealed class AvatarIdentitySaveRequest
    {
        public string characterId;
        public long expectedVersion;
    }

    [Serializable]
    internal sealed class AvatarIdentitySaveResponse
    {
        public bool saved;
        public AvatarIdentityRecord identity;
        public string error;
        public string version;
    }

    /// <summary>
    /// Synchronizes the account-level selected character with UCENO Social.
    /// This class resolves only server-approved catalogue metadata. It does not
    /// load an avatar prefab; spawning is gated on a verified Addressables asset.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarIdentitySyncClient : MonoBehaviour
    {
        private WorldSessionClient session;
        private AvatarCharacterOption[] availableCharacters = Array.Empty<AvatarCharacterOption>();
        private bool loading;
        private bool saving;
        private bool hasLoaded;
        private long identityVersion;
        private int sessionGeneration;
        private string selectedCharacterId = string.Empty;

        public bool IsLoading => loading;
        public bool IsSaving => saving;
        public bool HasLoaded => hasLoaded;
        public bool HasSaveConflict { get; private set; }
        public bool HasUnavailableSelection { get; private set; }
        public string SelectedCharacterId => selectedCharacterId;
        public long IdentityVersion => identityVersion;
        public IReadOnlyList<AvatarCharacterOption> AvailableCharacters => availableCharacters;
        public AvatarCharacterOption SelectedCharacter => FindCharacter(selectedCharacterId);
        public string SaveStatus { get; private set; } = "Avatar identity not loaded.";

        public event Action IdentityChanged;

        public void Initialize(WorldSessionClient worldSession)
        {
            sessionGeneration++;
            loading = false;
            saving = false;
            session = worldSession;

            // A session can be replaced after sign-out/account switching. Never
            // expose the previous account's cached identity or catalogue.
            hasLoaded = false;
            availableCharacters = Array.Empty<AvatarCharacterOption>();
            selectedCharacterId = string.Empty;
            identityVersion = 0;
            HasSaveConflict = false;
            HasUnavailableSelection = false;
            SaveStatus = session != null && session.IsAuthenticated
                ? "Avatar identity ready to load."
                : "Sign in to load the account avatar.";
            IdentityChanged?.Invoke();
        }

        public void Load(Action<bool, string> completed = null)
        {
            if (loading || saving)
            {
                completed?.Invoke(false, "Avatar identity is already being updated.");
                return;
            }
            if (!HasUsableSession())
            {
                hasLoaded = false;
                SaveStatus = "Sign in to load the account avatar.";
                completed?.Invoke(false, "An authenticated world session is required.");
                return;
            }
            hasLoaded = false;
            SaveStatus = "Loading account avatar identity...";
            int generation = sessionGeneration;
            WorldSessionClient requestSession = session;
            StartCoroutine(LoadRoutine(requestSession, generation, completed));
        }

        public void Select(string characterId, Action<bool, string> completed = null)
        {
            if (loading || saving)
            {
                completed?.Invoke(false, "Avatar identity is already being updated.");
                return;
            }
            if (!HasUsableSession())
            {
                completed?.Invoke(false, "An authenticated world session is required.");
                return;
            }
            if (!hasLoaded)
            {
                completed?.Invoke(false, "Load the account avatar identity before selecting a character.");
                return;
            }
            if (HasSaveConflict)
            {
                completed?.Invoke(false, "Reload the account identity before selecting again.");
                return;
            }
            AvatarCharacterOption option = FindCharacter(characterId);
            if (option == null || string.IsNullOrWhiteSpace(option.assetKey) ||
                option.assetVersion <= 0 || string.IsNullOrWhiteSpace(option.rigProfile))
            {
                completed?.Invoke(false, "The character is not in the enabled server catalogue or lacks asset metadata.");
                return;
            }
            if (string.Equals(selectedCharacterId, characterId, StringComparison.Ordinal) &&
                !HasUnavailableSelection)
            {
                completed?.Invoke(true, null);
                return;
            }
            int generation = sessionGeneration;
            WorldSessionClient requestSession = session;
            StartCoroutine(SaveRoutine(requestSession, generation, option, completed));
        }

        public void ReloadAfterConflict(Action<bool, string> completed = null)
        {
            if (saving || loading) return;
            HasSaveConflict = false;
            SaveStatus = "Reloading account avatar identity...";
            Load(completed);
        }

        private IEnumerator LoadRoutine(WorldSessionClient requestSession, int generation,
            Action<bool, string> completed)
        {
            loading = true;
            SaveStatus = "Loading account avatar identity...";
            string url = IdentityUrl(requestSession);
            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                request.SetRequestHeader("Authorization", "Bearer " + requestSession.AccessToken);
                request.SetRequestHeader("Accept", "application/json");
                request.timeout = 15;
                yield return request.SendWebRequest();

                // Ignore responses from a session that was replaced while the request was in flight.
                if (generation != sessionGeneration || requestSession != session)
                {
                    completed?.Invoke(false, "Authenticated session changed during avatar identity load.");
                    yield break;
                }
                if (request.result != UnityWebRequest.Result.Success)
                {
                    SaveStatus = "Avatar identity load failed (" + request.responseCode + ").";
                    loading = false;
                    completed?.Invoke(false, SaveStatus);
                    yield break;
                }

                AvatarIdentityLoadResponse response = null;
                try
                {
                    response = JsonUtility.FromJson<AvatarIdentityLoadResponse>(request.downloadHandler.text);
                }
                catch (Exception)
                {
                    SaveStatus = "Avatar identity service returned an unreadable response.";
                    loading = false;
                    completed?.Invoke(false, SaveStatus);
                    yield break;
                }
                if (response == null || response.availableCharacters == null)
                {
                    SaveStatus = "Avatar identity service returned an invalid catalogue.";
                    loading = false;
                    completed?.Invoke(false, SaveStatus);
                    yield break;
                }

                availableCharacters = response.availableCharacters;
                selectedCharacterId = string.Empty;
                identityVersion = 0;
                HasUnavailableSelection = false;

                if (response.identity != null)
                {
                    if (!long.TryParse(response.identity.version, out identityVersion) || identityVersion < 0)
                    {
                        SaveStatus = "Avatar identity version is invalid.";
                        loading = false;
                        completed?.Invoke(false, SaveStatus);
                        yield break;
                    }
                    selectedCharacterId = response.identity.characterId ?? string.Empty;
                    HasUnavailableSelection = !response.identity.characterAvailable;
                }

                HasSaveConflict = false;
                hasLoaded = true;
                SaveStatus = HasUnavailableSelection
                    ? "The saved character is unavailable. Choose an approved replacement."
                    : string.IsNullOrEmpty(selectedCharacterId)
                        ? "No account character has been selected."
                        : "Account avatar identity loaded.";
                loading = false;
                IdentityChanged?.Invoke();
                completed?.Invoke(true, null);
            }
        }

        private IEnumerator SaveRoutine(WorldSessionClient requestSession, int generation,
            AvatarCharacterOption option, Action<bool, string> completed)
        {
            saving = true;
            SaveStatus = "Saving account avatar selection...";
            string json = JsonUtility.ToJson(new AvatarIdentitySaveRequest
            {
                characterId = option.characterId,
                expectedVersion = identityVersion
            });
            byte[] body = Encoding.UTF8.GetBytes(json);

            using (UnityWebRequest request = new UnityWebRequest(IdentityUrl(requestSession), "PUT"))
            {
                request.uploadHandler = new UploadHandlerRaw(body);
                request.downloadHandler = new DownloadHandlerBuffer();
                request.SetRequestHeader("Authorization", "Bearer " + requestSession.AccessToken);
                request.SetRequestHeader("Content-Type", "application/json");
                request.SetRequestHeader("Accept", "application/json");
                request.timeout = 15;
                yield return request.SendWebRequest();

                // A late save response must never repopulate or mutate another account's identity.
                if (generation != sessionGeneration || requestSession != session)
                {
                    completed?.Invoke(false, "Authenticated session changed during avatar identity save.");
                    yield break;
                }
                if (request.responseCode == 409)
                {
                    HasSaveConflict = true;
                    SaveStatus = "Another session changed the account avatar. Reload before saving.";
                    saving = false;
                    completed?.Invoke(false, SaveStatus);
                    yield break;
                }
                if (request.result != UnityWebRequest.Result.Success)
                {
                    SaveStatus = "Avatar selection was rejected (" + request.responseCode + ").";
                    saving = false;
                    completed?.Invoke(false, SaveStatus);
                    yield break;
                }

                AvatarIdentitySaveResponse response = null;
                try
                {
                    response = JsonUtility.FromJson<AvatarIdentitySaveResponse>(request.downloadHandler.text);
                }
                catch (Exception)
                {
                    SaveStatus = "Avatar identity service returned an unreadable save response.";
                    saving = false;
                    completed?.Invoke(false, SaveStatus);
                    yield break;
                }
                if (response == null || !response.saved || response.identity == null ||
                    !string.Equals(response.identity.characterId, option.characterId, StringComparison.Ordinal) ||
                    !long.TryParse(response.identity.version, out long savedVersion) ||
                    savedVersion <= identityVersion)
                {
                    SaveStatus = "Avatar identity save response was invalid.";
                    saving = false;
                    completed?.Invoke(false, SaveStatus);
                    yield break;
                }

                selectedCharacterId = option.characterId;
                identityVersion = savedVersion;
                HasUnavailableSelection = false;
                SaveStatus = "Account avatar selection saved.";
                saving = false;
                IdentityChanged?.Invoke();
                completed?.Invoke(true, null);
            }
        }

        private bool HasUsableSession()
        {
            return session != null && session.IsAuthenticated &&
                !string.IsNullOrWhiteSpace(session.ApiBaseUrl) &&
                !string.IsNullOrWhiteSpace(session.WorldId);
        }

        private string IdentityUrl(WorldSessionClient requestSession)
        {
            return requestSession.ApiBaseUrl.TrimEnd('/') + "/api/worlds/" +
                UnityWebRequest.EscapeURL(requestSession.WorldId) + "/avatar-identity";
        }

        private AvatarCharacterOption FindCharacter(string characterId)
        {
            if (string.IsNullOrWhiteSpace(characterId)) return null;
            for (int i = 0; i < availableCharacters.Length; i++)
            {
                AvatarCharacterOption option = availableCharacters[i];
                if (option != null && string.Equals(option.characterId, characterId, StringComparison.Ordinal))
                    return option;
            }
            return null;
        }
    }
}
