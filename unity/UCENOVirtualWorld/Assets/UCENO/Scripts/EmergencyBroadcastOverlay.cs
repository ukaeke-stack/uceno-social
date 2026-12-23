using System;
using System.Collections;
using TMPro;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.Networking;
using UnityEngine.UI;

[Serializable]
public sealed class EmergencyBroadcastNotice
{
    public string id;
    public string title;
    public string message;
    public string targetScope;
    public string streamProvider;
    public string streamRoom;
    public string startsAt;
    public string viewerToken;
    public string liveKitUrl;
}

[Serializable]
internal sealed class EmergencyBroadcastFeed
{
    public string cityId;
    public EmergencyBroadcastNotice[] broadcasts;
}

/// <summary>
/// Polls the authenticated current-city emergency feed using the short-lived
/// world access token. Emergency state overrides ad playback on this display.
/// A LiveKit Unity subscriber adapter should subscribe to BroadcastActivated
/// and provide the decoded video texture through SetEmergencyVideoTexture.
/// </summary>
public sealed class EmergencyBroadcastOverlay : MonoBehaviour
{
    [Serializable] public sealed class BroadcastUnityEvent : UnityEvent<string, string> { }

    [SerializeField] private UCENO.VirtualWorld.WorldSessionClient worldSession;
    [SerializeField] private AdDisplayPlaylistClient adPlaylist;
    [SerializeField] private GameObject overlayRoot;
    [SerializeField] private TMP_Text titleLabel;
    [SerializeField] private TMP_Text messageLabel;
    [SerializeField] private RawImage liveVideoSurface;
    [SerializeField, Min(2)] private int pollIntervalSeconds = 5;

    public event Action<EmergencyBroadcastNotice> BroadcastActivated;
    public event Action BroadcastCleared;
    public BroadcastUnityEvent OnEmergencyTitleChanged = new BroadcastUnityEvent();

    public string ActiveBroadcastId { get; private set; }
    private Coroutine pollRoutine;

    private void OnEnable()
    {
        pollRoutine = StartCoroutine(PollLoop());
    }

    private void OnDisable()
    {
        if (pollRoutine != null) StopCoroutine(pollRoutine);
        pollRoutine = null;
        ClearOverlay();
    }

    public void SetEmergencyVideoTexture(Texture decodedFrame)
    {
        if (liveVideoSurface == null) return;
        liveVideoSurface.texture = decodedFrame;
        liveVideoSurface.gameObject.SetActive(decodedFrame != null);
    }

    private IEnumerator PollLoop()
    {
        while (enabled)
        {
            if (worldSession != null && worldSession.IsAuthenticated)
                yield return FetchCurrentBroadcast();
            yield return new WaitForSeconds(pollIntervalSeconds);
        }
    }

    private IEnumerator FetchCurrentBroadcast()
    {
        var url = worldSession.ApiBaseUrl.TrimEnd('/') + "/api/emergency-broadcasts";
        using (var request = UnityWebRequest.Get(url))
        {
            request.SetRequestHeader("Authorization", "Bearer " + worldSession.AccessToken);
            request.SetRequestHeader("Accept", "application/json");
            request.timeout = 12;
            yield return request.SendWebRequest();
            if (request.result != UnityWebRequest.Result.Success)
            {
                // Keep an already-visible emergency overlay during temporary network loss.
                yield break;
            }

            EmergencyBroadcastFeed feed;
            try { feed = JsonUtility.FromJson<EmergencyBroadcastFeed>(request.downloadHandler.text); }
            catch (Exception exception)
            {
                Debug.LogWarning("UCENO emergency feed JSON invalid: " + exception.Message);
                yield break;
            }

            var next = feed != null && feed.broadcasts != null && feed.broadcasts.Length > 0
                ? feed.broadcasts[0] : null;
            if (next == null)
            {
                if (!string.IsNullOrEmpty(ActiveBroadcastId)) ClearOverlay();
                yield break;
            }
            if (next.id == ActiveBroadcastId) yield break;

            ActiveBroadcastId = next.id;
            if (titleLabel != null) titleLabel.text = "EMERGENCY BROADCAST — " + next.title;
            if (messageLabel != null) messageLabel.text = next.message;
            if (overlayRoot != null) overlayRoot.SetActive(true);
            if (liveVideoSurface != null) liveVideoSurface.gameObject.SetActive(false);
            if (adPlaylist != null) adPlaylist.SetEmergencyOverride(true);
            OnEmergencyTitleChanged.Invoke(next.title, next.message);
            BroadcastActivated?.Invoke(next);
        }
    }

    private void ClearOverlay()
    {
        if (string.IsNullOrEmpty(ActiveBroadcastId)) return;
        ActiveBroadcastId = null;
        if (overlayRoot != null) overlayRoot.SetActive(false);
        if (liveVideoSurface != null) liveVideoSurface.gameObject.SetActive(false);
        if (adPlaylist != null) adPlaylist.SetEmergencyOverride(false);
        BroadcastCleared?.Invoke();
    }
}
