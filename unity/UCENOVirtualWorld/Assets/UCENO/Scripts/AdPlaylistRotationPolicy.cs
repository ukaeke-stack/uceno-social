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
        var remaining = new List<int>();
        if (entries == null || entries.Count == 0 || maximumSlots < 1) return eligible;

        for (var i = 0; i < entries.Count; i++)
        {
            var item = entries[i];
            if (item is null) continue;
            var cap = Mathf.Max(1, getMaxPlaysPerHour(item));
            var left = Mathf.Max(0, cap - getPlaysLastHour(item));
            if (left <= 0) continue;
            eligible.Add(item);
            remaining.Add(left);
        }
        if (eligible.Count == 0) return eligible;

        T exclusive = default;
        var exclusiveRemaining = 0;
        var hasExclusive = false;
        for (var i = 0; i < eligible.Count; i++)
        {
            if (!isExclusive(eligible[i])) continue;
            if (!hasExclusive || getWeight(eligible[i]) > getWeight(exclusive))
            {
                exclusive = eligible[i];
                exclusiveRemaining = remaining[i];
                hasExclusive = true;
            }
        }
        if (hasExclusive)
        {
            var takeoverCycle = new List<T>(Mathf.Min(maximumSlots, exclusiveRemaining));
            for (var i = 0; i < Mathf.Min(maximumSlots, exclusiveRemaining); i++)
                takeoverCycle.Add(exclusive);
            return takeoverCycle;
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
        while (cycle.Count < maximumSlots)
        {
            var selected = -1;
            for (var i = 0; i < eligible.Count; i++)
            {
                if (remaining[i] <= 0) continue;
                credits[i] += weights[i];
                if (selected < 0 || credits[i] > credits[selected] ||
                    (credits[i] == credits[selected] && i != previous))
                    selected = i;
            }
            if (selected < 0) break;
            credits[selected] -= totalWeight;
            cycle.Add(eligible[selected]);
            remaining[selected]--;
            previous = selected;
        }
        return cycle;
    }
}
