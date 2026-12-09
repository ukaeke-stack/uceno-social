using System;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.UI;
using UnityEngine.Video;
using UCENO.VirtualWorld;

/// <summary>
/// Fetches the currently servable playlist for one registered city display and
/// plays each item sequentially. Attach to a billboard/glass display controller.
/// Supply a CDN base URL that resolves the opaque asset keys returned by UCENO.
/// </summary>
public sealed class AdDisplayPlaylistClient : MonoBehaviour
{
    [Serializable] private sealed class PlaylistResponse { public PlaylistItem[] items; }
    [Serializable] private sealed class PlaybackEventPayload
    {
        public string bookingId;
        public string campaignId;
        public string creativeId;
        public string displayId;
        public string eventKey;
        public string eventType;
    }
    [Serializable] private sealed class PlaylistItem
    {
        public string bookingId;
        public string assetKey;
        public string mediaType;
        public int slotDurationSeconds;
        public bool hasAudio;
        public int frequencyWeight = 1;
        public int maxPlaysPerHour = 12;
        public bool exclusiveTakeover;
        public string campaignId;
        public string creativeId;
        public string displayId;
    }

    [Header("UCENO API and registered inventory")]
    [SerializeField] private string apiBaseUrl;
    [SerializeField] private string assetBaseUrl;
    [SerializeField] private string displayKey;
    [SerializeField] private string worldId;
    [SerializeField] private string cityId;
    [SerializeField] private WorldSessionClient worldSession;

    [Header("Display components")]
    [SerializeField] private RawImage imageSurface;
    [SerializeField] private VideoPlayer videoPlayer;
    [SerializeField] private RenderTexture videoTexture;
    [SerializeField] private AdDisplayAudioPolicy audioPolicy;

    [Header("Refresh")]
    [SerializeField, Min(15)] private int refreshSeconds = 45;
    [SerializeField, Min(1)] private int imageHoldSeconds = 10;
    [SerializeField, Min(5)] private int prepareTimeoutSeconds = 20;

    private PlaylistItem[] playlist = Array.Empty<PlaylistItem>();
    private bool displayViewed;
    private bool allowAdAudio = true;
    private bool emergencyOverride;
    private string currentHourKey = string.Empty;
    private readonly Dictionary<string, int> playsThisHour = new Dictionary<string, int>();
    private Coroutine playbackLoop;

    private void Awake()
    {
        if (audioPolicy == null) audioPolicy = GetComponent<AdDisplayAudioPolicy>();
        if (videoPlayer != null)
        {
            videoPlayer.playOnAwake = false;
            videoPlayer.isLooping = false;
            videoPlayer.audioOutputMode = VideoAudioOutputMode.AudioSource;
            if (videoTexture != null) videoPlayer.targetTexture = videoTexture;
            if (imageSurface != null && videoTexture != null) imageSurface.texture = videoTexture;
        }
        ApplyAudioPolicy();
    }

    private void OnEnable()
    {
        playbackLoop = StartCoroutine(RefreshAndPlay());
    }

    private void OnDisable()
    {
        if (playbackLoop != null) StopCoroutine(playbackLoop);
        playbackLoop = null;
        StopCurrentMedia();
    }

    /// <summary>Call from the local camera/display visibility controller.</summary>
    public void SetDisplayViewed(bool viewed)
    {
        displayViewed = viewed;
        ApplyAudioPolicy();
    }

    /// <summary>Emergency messages take precedence over every paid advertisement.</summary>
    public void SetEmergencyOverride(bool active)
    {
        emergencyOverride = active;
        if (active)
        {
            StopCurrentMedia();
        }
    }

    /// <summary>Call after loading the account's ad-audio preference.</summary>
    public void SetUserAdAudioPreference(bool allowed)
    {
        allowAdAudio = allowed;
        ApplyAudioPolicy();
    }

    /// <summary>Wire only to an explicit user tap/click on this display's Unmute button.</summary>
    public void UserRequestedUnmute()
    {
        if (displayViewed && allowAdAudio && audioPolicy != null)
            audioPolicy.UserRequestedUnmute();
    }

    public void UserRequestedMute()
    {
        if (audioPolicy != null) audioPolicy.UserRequestedMute();
    }

    private void ApplyAudioPolicy()
    {
        if (audioPolicy == null) return;
        audioPolicy.SetUserAdAudioPreference(allowAdAudio);
        audioPolicy.SetViewed(displayViewed);
    }

    private IEnumerator RefreshAndPlay()
    {
        while (enabled)
        {
            if (emergencyOverride)
            {
                StopCurrentMedia();
                yield return new WaitForSeconds(1f);
                continue;
            }

            yield return FetchPlaylist();
            if (playlist.Length == 0)
            {
                StopCurrentMedia();
                yield return new WaitForSeconds(refreshSeconds);
                continue;
            }

            var hourKey = DateTime.UtcNow.ToString("yyyyMMddHH");
            if (currentHourKey != hourKey)
            {
                currentHourKey = hourKey;
                playsThisHour.Clear();
            }
            var cycle = AdPlaylistRotationPolicy.BuildCycle(
                playlist,
                item => item.frequencyWeight,
                item => item.maxPlaysPerHour,
                item => playsThisHour.TryGetValue(item.bookingId, out var count) ? count : 0,
                item => item.exclusiveTakeover,
                Mathf.Clamp(playlist.Length * 12, 1, 120));
            if (cycle.Count == 0)
            {
                yield return new WaitForSeconds(refreshSeconds);
                continue;
            }
            for (var i = 0; i < cycle.Count; i++)
            {
                if (emergencyOverride) break;
                yield return PlayItem(cycle[i]);
                if (!string.IsNullOrEmpty(cycle[i].bookingId))
                {
                    playsThisHour.TryGetValue(cycle[i].bookingId, out var count);
                    playsThisHour[cycle[i].bookingId] = count + 1;
                }
                if (!enabled) yield break;
            }
            yield return new WaitForSeconds(1f);
        }
    }

    private IEnumerator FetchPlaylist()
    {
        if (string.IsNullOrWhiteSpace(apiBaseUrl) || string.IsNullOrWhiteSpace(displayKey) ||
            string.IsNullOrWhiteSpace(worldId) || string.IsNullOrWhiteSpace(cityId) ||
            worldSession == null || !worldSession.IsAuthenticated || worldSession.WorldId != worldId)
        {
            playlist = Array.Empty<PlaylistItem>();
            yield break;
        }

        var url = apiBaseUrl.TrimEnd('/') + "/api/ad-displays/" +
            UnityWebRequest.EscapeURL(displayKey) + "/playlist?worldId=" +
            UnityWebRequest.EscapeURL(worldId) + "&city=" + UnityWebRequest.EscapeURL(cityId);
        using (var request = UnityWebRequest.Get(url))
        {
            request.SetRequestHeader("Authorization", "Bearer " + worldSession.AccessToken);
            request.timeout = 15;
            yield return request.SendWebRequest();
            if (request.result != UnityWebRequest.Result.Success)
            {
                Debug.LogWarning("UCENO billboard playlist fetch failed: " + request.error);
                yield break;
            }
            try
            {
                var parsed = JsonUtility.FromJson<PlaylistResponse>(request.downloadHandler.text);
                playlist = parsed != null && parsed.items != null ? parsed.items : Array.Empty<PlaylistItem>();
            }
            catch (Exception exception)
            {
                Debug.LogWarning("UCENO billboard playlist JSON was invalid: " + exception.Message);
                playlist = Array.Empty<PlaylistItem>();
            }
        }
    }

    private IEnumerator PlayItem(PlaylistItem item)
    {
        if (item == null || string.IsNullOrWhiteSpace(item.assetKey)) yield break;
        StopCurrentMedia();
        if (audioPolicy != null)
        {
            audioPolicy.SetViewed(displayViewed);
            audioPolicy.SetCurrentAdHasAudio(item.hasAudio);
        }

        var mediaUrl = ResolveAssetUrl(item.assetKey);
        if (string.IsNullOrEmpty(mediaUrl)) yield break;

        if (item.mediaType == "video")
        {
            if (videoPlayer == null) yield break;
            videoPlayer.url = mediaUrl;
            videoPlayer.Prepare();
            var timeout = Time.time + prepareTimeoutSeconds;
            while (!videoPlayer.isPrepared && !videoPlayer.errorReceived && Time.time < timeout)
                yield return null;
            if (!videoPlayer.isPrepared)
            {
                Debug.LogWarning("UCENO billboard video could not be prepared.");
                yield break;
            }
            // Video audio is always muted on start; the only unmute path is a user gesture.
            if (audioPolicy != null) audioPolicy.UserRequestedMute();
            videoPlayer.Play();
            yield return RecordPlaybackEvent(item, "play_started");
            while (videoPlayer.isPlaying && !emergencyOverride) yield return null;
            videoPlayer.Stop();
            if (!emergencyOverride) yield return RecordPlaybackEvent(item, "play_completed");
            if (audioPolicy != null) audioPolicy.UserRequestedMute();
        }
        else if (item.mediaType == "image")
        {
            if (imageSurface == null) yield break;
            using (var request = UnityWebRequestTexture.GetTexture(mediaUrl))
            {
                request.timeout = 20;
                yield return request.SendWebRequest();
                if (request.result != UnityWebRequest.Result.Success)
                {
                    Debug.LogWarning("UCENO billboard image fetch failed: " + request.error);
                    yield break;
                }
                imageSurface.texture = DownloadHandlerTexture.GetContent(request);
            }
            yield return RecordPlaybackEvent(item, "play_started");
            var imageEnd = Time.time + Mathf.Clamp(item.slotDurationSeconds, imageHoldSeconds, 180);
            while (Time.time < imageEnd && !emergencyOverride) yield return null;
            if (!emergencyOverride) yield return RecordPlaybackEvent(item, "play_completed");
        }
        else if (item.mediaType == "animation")
        {
            // GIF animation is not assumed to decode natively on every Unity target.
            // Keep this creative out of playback until an approved decoder is wired.
            yield return new WaitForSeconds(Mathf.Clamp(item.slotDurationSeconds, imageHoldSeconds, 180));
        }
    }

    private IEnumerator RecordPlaybackEvent(PlaylistItem item, string eventType)
    {
        if (item == null || string.IsNullOrWhiteSpace(apiBaseUrl) ||
            string.IsNullOrWhiteSpace(displayKey) || string.IsNullOrWhiteSpace(item.bookingId) ||
            worldSession == null || !worldSession.IsAuthenticated)
            yield break;

        var payload = new PlaybackEventPayload
        {
            bookingId = item.bookingId,
            campaignId = item.campaignId,
            creativeId = item.creativeId,
            displayId = item.displayId,
            eventKey = Guid.NewGuid().ToString("N"),
            eventType = eventType
        };
        var json = JsonUtility.ToJson(payload);
        var bytes = Encoding.UTF8.GetBytes(json);
        var url = apiBaseUrl.TrimEnd('/') + "/api/ad-displays/" + UnityWebRequest.EscapeURL(displayKey) + "/events";
        using (var request = new UnityWebRequest(url, "POST"))
        {
            request.uploadHandler = new UploadHandlerRaw(bytes);
            request.downloadHandler = new DownloadHandlerBuffer();
            request.SetRequestHeader("Content-Type", "application/json");
            request.SetRequestHeader("Authorization", "Bearer " + worldSession.AccessToken);
            request.timeout = 10;
            yield return request.SendWebRequest();
            if (request.result != UnityWebRequest.Result.Success)
                Debug.LogWarning("UCENO ad playback event was not accepted: " + request.responseCode + " " + request.error);
        }
    }

    private string ResolveAssetUrl(string assetKey)
    {
        if (string.IsNullOrWhiteSpace(assetBaseUrl)) return null;
        var parts = assetKey.Split('/');
        for (var i = 0; i < parts.Length; i++) parts[i] = UnityWebRequest.EscapeURL(parts[i]);
        return assetBaseUrl.TrimEnd('/') + "/" + string.Join("/", parts);
    }

    private void StopCurrentMedia()
    {
        if (videoPlayer != null && videoPlayer.isPlaying) videoPlayer.Stop();
        if (audioPolicy != null)
        {
            audioPolicy.UserRequestedMute();
            audioPolicy.SetCurrentAdHasAudio(false);
        }
    }
}
