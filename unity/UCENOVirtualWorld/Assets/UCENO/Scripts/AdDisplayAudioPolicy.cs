using UnityEngine;
using UnityEngine.Video;

/// <summary>
/// Enforces UCENO's local ad-audio rules for a single 3D billboard or glass display.
/// Attach to the display object and call SetViewed from its visibility/proximity controller.
/// Wire the Unmute UI button to UserRequestedUnmute; never unmute from Awake or autoplay.
/// </summary>
[DisallowMultipleComponent]
[RequireComponent(typeof(AudioSource))]
public sealed class AdDisplayAudioPolicy : MonoBehaviour
{
    private static AdDisplayAudioPolicy activeAudibleDisplay;

    [SerializeField] private VideoPlayer videoPlayer;
    [SerializeField] private AudioSource audioSource;

    private bool isViewed;
    private bool userAllowsAdAudio = true;
    private bool currentAdHasAudio;

    private void Awake()
    {
        if (audioSource == null) audioSource = GetComponent<AudioSource>();
        audioSource.playOnAwake = false;
        audioSource.mute = true;
        if (videoPlayer != null)
        {
            videoPlayer.audioOutputMode = VideoAudioOutputMode.AudioSource;
            videoPlayer.SetTargetAudioSource(0, audioSource);
            videoPlayer.EnableAudioTrack(0, true);
        }
    }

    /// <summary>Call only from an explicit user gesture on this advertisement's Unmute control.</summary>
    public void UserRequestedUnmute()
    {
        if (!isViewed || !userAllowsAdAudio || !currentAdHasAudio || audioSource == null) return;
        if (activeAudibleDisplay != null && activeAudibleDisplay != this)
            activeAudibleDisplay.Mute();
        activeAudibleDisplay = this;
        audioSource.mute = false;
    }

    /// <summary>Call from the advertisement's Mute control.</summary>
    public void UserRequestedMute() => Mute();

    /// <summary>Set from camera visibility/frustum and viewing-distance logic.</summary>
    public void SetViewed(bool viewed)
    {
        isViewed = viewed;
        if (!viewed) Mute();
    }

    /// <summary>Set from the active creative metadata before playback begins.</summary>
    public void SetCurrentAdHasAudio(bool hasAudio)
    {
        currentAdHasAudio = hasAudio;
        if (!hasAudio) Mute();
    }

    /// <summary>Apply the user's account-level permission to hear advertising audio.</summary>
    public void SetUserAdAudioPreference(bool allowed)
    {
        userAllowsAdAudio = allowed;
        if (!allowed) Mute();
    }

    public bool IsMuted => audioSource == null || audioSource.mute;

    private void Mute()
    {
        if (audioSource != null) audioSource.mute = true;
        if (activeAudibleDisplay == this) activeAudibleDisplay = null;
    }

    private void OnDisable() => Mute();
    private void OnDestroy() => Mute();
}
