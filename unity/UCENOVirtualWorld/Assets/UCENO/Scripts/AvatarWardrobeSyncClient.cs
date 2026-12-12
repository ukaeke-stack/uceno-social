using System;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;

namespace UCENO.VirtualWorld
{
    [Serializable] public sealed class WardrobeInventoryItem
    {
        public string itemId;
        public string displayName;
        public string slot;
        public string prefabKey;
        public int assetVersion;
    }
    [Serializable] internal sealed class WardrobeEquippedItem
    {
        public string slot;
        public string itemId;
    }
    [Serializable] internal sealed class WardrobeLoadResponse
    {
        public WardrobeInventoryItem[] inventory;
        public WardrobeEquippedItem[] equipped;
        public string error;
    }

    /// <summary>Loads only account-owned wardrobe items and persists server-validated slot selections.</summary>
    [DisallowMultipleComponent]
    public sealed class AvatarWardrobeSyncClient : MonoBehaviour
    {
        private WorldSessionClient session;
        private AvatarWardrobeController controller;
        private bool loading;
        private bool loaded;
        private float retryAt;
        private bool saving;
        private readonly Dictionary<string, string> pendingEquipment = new Dictionary<string, string>();

        public IReadOnlyList<WardrobeInventoryItem> Inventory => inventory;
        private WardrobeInventoryItem[] inventory = Array.Empty<WardrobeInventoryItem>();
        public bool IsLoaded => loaded;
        public event Action<string, bool, string> EquipCompleted;

        public void Initialize(WorldSessionClient worldSession, AvatarWardrobeController wardrobe)
        {
            session = worldSession;
            controller = wardrobe;
        }

        private void Update()
        {
            if (!loaded && !loading && session != null && session.IsAuthenticated &&
                !string.IsNullOrEmpty(session.WorldId) && Time.unscaledTime >= retryAt)
                StartCoroutine(LoadRoutine());
            if (loaded && !saving && pendingEquipment.Count > 0 &&
                session != null && session.IsAuthenticated && Time.unscaledTime >= retryAt)
                StartCoroutine(SavePendingRoutine());
        }

        public bool Equip(string itemId, out string error)
        {
            error = null;
            WardrobeInventoryItem owned = Array.Find(inventory, x => x != null && x.itemId == itemId);
            if (!loaded || owned == null)
            {
                error = "This account does not own that wardrobe item.";
                return false;
            }
            // The server catalogue key is checked against the local versioned
            // Addressables key before the remote wardrobe prefab is accepted.
            controller.EquipAddressable(itemId, owned.prefabKey, owned.assetVersion, (loadedAsset, loadError) =>
            {
                if (loadedAsset)
                {
                    QueueSaveSlot(owned.slot, itemId);
                    EquipCompleted?.Invoke(itemId, true, null);
                    return;
                }

                // Never substitute a Resources prefab after a remote key/version
                // mismatch or download failure: that could equip stale content.
                string message = string.IsNullOrEmpty(loadError) ? "Wardrobe asset could not be loaded." : loadError;
                Debug.LogWarning("UCENO wardrobe equip failed: " + message);
                EquipCompleted?.Invoke(itemId, false, message);
            });
            return true;
        }

        public void Unequip(string slot)
        {
            if (!loaded || !IsValidSlot(slot)) return;
            if (Enum.TryParse(slot, true, out AvatarWardrobeSlot parsed))
                controller.Unequip(parsed);
            QueueSaveSlot(slot, null);
        }

        private IEnumerator LoadRoutine()
        {
            loading = true;
            string url = BuildUrl();
            using (UnityWebRequest request = UnityWebRequest.Get(url))
            {
                request.SetRequestHeader("Authorization", "Bearer " + session.AccessToken);
                request.SetRequestHeader("Accept", "application/json");
                request.timeout = 15;
                yield return request.SendWebRequest();
                if (request.result == UnityWebRequest.Result.Success)
                {
                    WardrobeLoadResponse response = JsonUtility.FromJson<WardrobeLoadResponse>(request.downloadHandler.text);
                    inventory = response != null && response.inventory != null
                        ? response.inventory : Array.Empty<WardrobeInventoryItem>();
                    List<KeyValuePair<AvatarWardrobeSlot, string>> selections =
                        new List<KeyValuePair<AvatarWardrobeSlot, string>>();
                    if (response != null && response.equipped != null)
                    {
                        foreach (WardrobeEquippedItem item in response.equipped)
                            if (item != null && Enum.TryParse(item.slot, true, out AvatarWardrobeSlot slot))
                                selections.Add(new KeyValuePair<AvatarWardrobeSlot, string>(slot, item.itemId));
                    }
                    ApplyServerEquipped(selections);
                    loaded = true;
                }
                else
                {
                    retryAt = Time.unscaledTime + 10f;
                    Debug.LogWarning("UCENO wardrobe load failed: " + request.responseCode);
                }
            }
            loading = false;
        }

        /// <summary>
        /// Rebuilds the visible outfit only from account-equipped items whose
        /// server catalogue metadata is present in this account's owned inventory.
        /// This deliberately avoids the controller's legacy Resources fallback.
        /// </summary>
        private void ApplyServerEquipped(
            IEnumerable<KeyValuePair<AvatarWardrobeSlot, string>> selections)
        {
            Dictionary<AvatarWardrobeSlot, string> requested =
                new Dictionary<AvatarWardrobeSlot, string>();
            foreach (KeyValuePair<AvatarWardrobeSlot, string> selection in selections)
                requested[selection.Key] = selection.Value;

            // Clear previous local presentation first; never retain an item that
            // the authenticated account response no longer says is equipped.
            foreach (AvatarWardrobeSlot slot in Enum.GetValues(typeof(AvatarWardrobeSlot)))
                controller.Unequip(slot);

            foreach (KeyValuePair<AvatarWardrobeSlot, string> selection in requested)
            {
                WardrobeInventoryItem owned = Array.Find(inventory,
                    item => item != null && item.itemId == selection.Value &&
                        string.Equals(item.slot, selection.Key.ToString(), StringComparison.OrdinalIgnoreCase));
                if (owned == null || string.IsNullOrWhiteSpace(owned.prefabKey) || owned.assetVersion <= 0)
                {
                    Debug.LogWarning("UCENO wardrobe selection has no valid owned asset metadata: " + selection.Value);
                    continue;
                }

                controller.EquipAddressable(owned.itemId, owned.prefabKey, owned.assetVersion,
                    (ok, error) =>
                    {
                        if (!ok)
                            Debug.LogWarning("UCENO account wardrobe item could not be applied (" +
                                owned.itemId + "): " + error);
                    });
            }
        }

        private void QueueSaveSlot(string slot, string itemId)
        {
            pendingEquipment[slot] = itemId;
            if (!saving) StartCoroutine(SavePendingRoutine());
        }

        private IEnumerator SavePendingRoutine()
        {
            saving = true;
            while (pendingEquipment.Count > 0)
            {
                Dictionary<string, string> batch = new Dictionary<string, string>(pendingEquipment);
                pendingEquipment.Clear();
                StringBuilder json = new StringBuilder("{\"equipped\":{");
                bool first = true;
                foreach (KeyValuePair<string, string> item in batch)
                {
                    if (!first) json.Append(",");
                    first = false;
                    json.Append("\"").Append(item.Key).Append("\":");
                    if (item.Value == null) json.Append("null");
                    else json.Append("\"").Append(item.Value).Append("\"");
                }
                json.Append("}}");
                byte[] body = Encoding.UTF8.GetBytes(json.ToString());
                bool saved = false;
                long responseCode = 0;
                using (UnityWebRequest request = new UnityWebRequest(BuildUrl(), "PUT"))
                {
                    request.uploadHandler = new UploadHandlerRaw(body);
                    request.downloadHandler = new DownloadHandlerBuffer();
                    request.SetRequestHeader("Authorization", "Bearer " + session.AccessToken);
                    request.SetRequestHeader("Content-Type", "application/json");
                    request.timeout = 15;
                    yield return request.SendWebRequest();
                    saved = request.result == UnityWebRequest.Result.Success;
                    responseCode = request.responseCode;
                    if (!saved) Debug.LogWarning("UCENO wardrobe save failed: " + responseCode);
                }
                if (saved)
                {
                    WorldGatewayClient gateway = FindObjectOfType<WorldGatewayClient>();
                    if (gateway != null) gateway.RequestWardrobeRefresh();
                }
                else if (responseCode == 0 || responseCode >= 500)
                {
                    foreach (KeyValuePair<string, string> item in batch)
                        if (!pendingEquipment.ContainsKey(item.Key))
                            pendingEquipment[item.Key] = item.Value;
                    retryAt = Time.unscaledTime + 10f;
                    break;
                }
                else
                {
                    // A permanent validation/auth failure must not retry forever.
                    // Reload the server selection to roll back the local preview.
                    loaded = false;
                    retryAt = Time.unscaledTime + 1f;
                    break;
                }
            }
            saving = false;
        }

        private string BuildUrl() => session.ApiBaseUrl.TrimEnd('/') + "/api/worlds/" +
            UnityWebRequest.EscapeURL(session.WorldId) + "/wardrobe";

        private static bool IsValidSlot(string slot) =>
            slot == "hair" || slot == "top" || slot == "outerwear" ||
            slot == "bottom" || slot == "shoes" || slot == "accessory";
    }
}
