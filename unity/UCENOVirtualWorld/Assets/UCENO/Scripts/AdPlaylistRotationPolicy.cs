using System;
using System.Collections.Generic;
using UnityEngine;

/// <summary>Playlist rotation policy for billboards and advertising-enabled glass façades.</summary>
[Serializable]
public sealed class AdRotationEntry
{
    public string bookingId;
    [Range(1, 10)] public int frequencyWeight = 1;
    [Range(1, 120)] public int maxPlaysPerHour = 12;
    public int playsLastHour;
    public bool exclusiveTakeover;
}

public static class AdPlaylistRotationPolicy
{
    /// <summary>
    /// Builds a smooth weighted round-robin cycle. Per-hour exhausted bookings are
    /// excluded. An active exclusive takeover suppresses every shared booking.
    /// The caller must refresh server inventory at least once per minute and keep
    /// playback muted; this method never authorizes a campaign or payment.
    /// </summary>
    public static List<T> BuildCycle<T>(
        IReadOnlyList<T> entries,
        Func<T, int> getWeight,
        Func<T, int> getMaxPlaysPerHour,
        Func<T, int> getPlaysLastHour,
        Func<T, bool> isExclusive,
        int maximumSlots = 120)
    {
        var eligible = new List<T>();
        if (entries == null || entries.Count == 0 || maximumSlots < 1) return eligible;

        for (var i = 0; i < entries.Count; i++)
        {
            var item = entries[i];
            if (item == null) continue;
            var cap = Mathf.Max(1, getMaxPlaysPerHour(item));
            if (getPlaysLastHour(item) < cap) eligible.Add(item);
        }
        if (eligible.Count == 0) return eligible;

        T exclusive = default;
        var hasExclusive = false;
        for (var i = 0; i < eligible.Count; i++)
        {
            if (!isExclusive(eligible[i])) continue;
            if (!hasExclusive || getWeight(eligible[i]) > getWeight(exclusive))
            {
                exclusive = eligible[i];
                hasExclusive = true;
            }
        }
        if (hasExclusive)
        {
            eligible.Clear();
            eligible.Add(exclusive);
            return eligible;
        }

        var weights = new int[eligible.Count];
        var credits = new int[eligible.Count];
        var totalWeight = 0;
        for (var i = 0; i < eligible.Count; i++)
        {
            weights[i] = Mathf.Clamp(getWeight(eligible[i]), 1, 10);
            totalWeight += weights[i];
        }

        var cycle = new List<T>(maximumSlots);
        var previous = -1;
        for (var slot = 0; slot < maximumSlots; slot++)
        {
            var selected = -1;
            for (var i = 0; i < eligible.Count; i++)
            {
                credits[i] += weights[i];
                if (selected < 0 || credits[i] > credits[selected] ||
                    (credits[i] == credits[selected] && i != previous))
                    selected = i;
            }
            if (selected < 0) break;
            credits[selected] -= totalWeight;
            cycle.Add(eligible[selected]);
            previous = selected;
        }
        return cycle;
    }
}
