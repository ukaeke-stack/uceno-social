using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Player-private treasure clues, reward receipts, inventory and hunt history.
    /// All discovery and reward authority remains on the world gateway.
    /// </summary>
    public sealed class TreasureHuntHud : MonoBehaviour
    {
        [SerializeField] private WorldGatewayClient gateway;
        private readonly List<ClueEntry> clues = new List<ClueEntry>();
        private GatewayTreasureInventoryItem[] inventory = new GatewayTreasureInventoryItem[0];
        private GatewayTreasureHistoryItem[] history = new GatewayTreasureHistoryItem[0];
        private GatewayTreasureTeamRewardReceipt[] teamRewards = new GatewayTreasureTeamRewardReceipt[0];
        private bool visible;
        private bool showInventory;
        private bool showHistory;
        private GatewayTreasureTeamHunt[] teamHunts = new GatewayTreasureTeamHunt[0];
        private string teamIdInput = "";
        private string activeTeamId = "";
        private string teamStatus = "No active team.";
        private string status = "Treasure hunts are waiting for the world gateway.";
        private Vector2 scroll;

        private sealed class ClueEntry
        {
            public string huntId;
            public string teamId;
            public bool isTeam;
            public string title;
            public int sequence;
            public GatewayTreasureClue clue;
        }

        private void Awake()
        {
            if (gateway == null) gateway = FindObjectOfType<WorldGatewayClient>();
            if (gateway == null) return;
            gateway.TreasureClueReceived += HandleClue;
            gateway.TeamTreasureClueReceived += HandleTeamClue;
            gateway.TreasureTeamHuntsReceived += HandleTeamHunts;
            gateway.TreasureTeamStateReceived += HandleTeamState;
            gateway.TreasureTeamRewardReceived += HandleTeamReward;
            gateway.TreasureDiscoveryReceived += HandleDiscovery;
            gateway.TreasureInventoryReceived += HandleInventory;
            gateway.TreasureHistoryReceived += HandleHistory;
            gateway.TreasureTeamRewardHistoryReceived += HandleTeamRewardHistory;
            gateway.TreasureRejected += HandleRejected;
        }

        private void OnDestroy()
        {
            if (gateway == null) return;
            gateway.TreasureClueReceived -= HandleClue;
            gateway.TeamTreasureClueReceived -= HandleTeamClue;
            gateway.TreasureTeamHuntsReceived -= HandleTeamHunts;
            gateway.TreasureTeamStateReceived -= HandleTeamState;
            gateway.TreasureTeamRewardReceived -= HandleTeamReward;
            gateway.TreasureDiscoveryReceived -= HandleDiscovery;
            gateway.TreasureInventoryReceived -= HandleInventory;
            gateway.TreasureHistoryReceived -= HandleHistory;
            gateway.TreasureTeamRewardHistoryReceived -= HandleTeamRewardHistory;
            gateway.TreasureRejected -= HandleRejected;
        }

        private void Update()
        {
            if (Input.GetKeyDown(KeyCode.T)) TogglePanel();
        }

        private void TogglePanel()
        {
            visible = !visible;
            if (!visible || gateway == null) return;
            gateway.RequestTreasureInventory();
            gateway.RequestTreasureHistory();
            gateway.RequestTreasureTeamHunts();
        }

        private void HandleClue(string huntId, string title, int sequence, GatewayTreasureClue clue)
        {
            if (string.IsNullOrWhiteSpace(huntId) || clue == null) return;
            int index = clues.FindIndex(item => item.huntId == huntId && !item.isTeam);
            ClueEntry entry = new ClueEntry {
                huntId = huntId, title = title ?? "Treasure hunt",
                sequence = sequence, clue = clue
            };
            if (index >= 0) clues[index] = entry;
            else clues.Add(entry);
            status = "A private clue is ready. Other players do not receive this route.";
        }

        private void HandleTeamClue(string teamId, string huntId, int sequence, GatewayTreasureClue clue)
        {
            if (string.IsNullOrWhiteSpace(teamId) || string.IsNullOrWhiteSpace(huntId) || clue == null) return;
            int index = clues.FindIndex(item => item.isTeam && item.teamId == teamId);
            ClueEntry entry = new ClueEntry { teamId = teamId, isTeam = true, huntId = huntId,
                title = "Team treasure hunt", sequence = sequence, clue = clue };
            if (index >= 0) clues[index] = entry; else clues.Add(entry);
            teamStatus = "Shared team clue updated. Team: " + teamId;
        }

        private void HandleTeamHunts(GatewayTreasureTeamHunt[] hunts)
        {
            teamHunts = hunts ?? new GatewayTreasureTeamHunt[0];
        }

        private void HandleTeamState(bool ok, string teamId, string state, int members, int maxMembers, string code)
        {
            if (!string.IsNullOrEmpty(teamId)) activeTeamId = teamId;
            teamStatus = ok ? "Team " + (state ?? "forming") + " (" + members + "/" + maxMembers + "). ID: " + teamId
                : "Team request rejected: " + (string.IsNullOrEmpty(code) ? "unknown_error" : code);
            gateway?.RequestTreasureTeamHunts();
        }

        private void HandleTeamReward(string huntId, string teamId, string reward)
        {
            teamStatus = "Team hunt completed. Your Earned Credits share: " + (reward ?? "0");
            clues.RemoveAll(item => item.isTeam && item.teamId == teamId);
            gateway?.RequestTreasureInventory();
            gateway?.RequestTreasureHistory();
        }

        private void HandleDiscovery(string huntId, string objectId, bool completed, string reward,
            GatewayTreasureCollectible[] collectibles)
        {
            string message = completed
                ? "Hunt completed. Earned Credits: " + (reward ?? "0")
                : "Clue discovered. Earned Credits: " + (reward ?? "0");
            if (collectibles != null)
            {
                for (int i = 0; i < collectibles.Length; i++)
                {
                    GatewayTreasureCollectible item = collectibles[i];
                    if (item == null) continue;
                    message += " | " + item.displayName + " (" + item.rarity + ")";
                }
            }
            status = message;
            if (completed) clues.RemoveAll(item => item.huntId == huntId && !item.isTeam);
            if (completed) gateway?.RequestTreasureHistory();
            gateway?.RequestTreasureInventory();
        }

        private void HandleInventory(GatewayTreasureInventoryItem[] items)
        {
            inventory = items ?? new GatewayTreasureInventoryItem[0];
        }

        private void HandleHistory(GatewayTreasureHistoryItem[] hunts)
        {
            history = hunts ?? new GatewayTreasureHistoryItem[0];
        }

        private void HandleTeamRewardHistory(GatewayTreasureTeamRewardReceipt[] receipts)
        {
            teamRewards = receipts ?? new GatewayTreasureTeamRewardReceipt[0];
        }

        private void HandleRejected(string code)
        {
            if (!string.IsNullOrWhiteSpace(code))
                status = "Treasure request: " + code;
        }

        private void OnGUI()
        {
            float scale = Mathf.Clamp(Screen.width / 700f, 0.85f, 1.35f);
            float buttonWidth = 116f * scale;
            if (!visible)
            {
                if (GUI.Button(new Rect(Screen.width - buttonWidth - 14f, 14f, buttonWidth, 42f * scale), "TREASURE"))
                    TogglePanel();
                return;
            }

            float width = Mathf.Min(Screen.width - 24f, 480f * scale);
            float height = Mathf.Min(Screen.height - 36f, 620f * scale);
            Rect panel = new Rect(12f, 100f * scale, width, height);
            GUILayout.BeginArea(panel, GUI.skin.box);
            GUILayout.Label("UCENO TREASURE HUNTS");
            GUILayout.Label(status, GUI.skin.label);
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("CLUES")) { showInventory = false; showHistory = false; }
            if (GUILayout.Button("INVENTORY")) { showInventory = true; showHistory = false; gateway?.RequestTreasureInventory(); }
            if (GUILayout.Button("HISTORY")) { showInventory = false; showHistory = true; gateway?.RequestTreasureHistory(); }
            if (GUILayout.Button("CLOSE")) visible = false;
            GUILayout.EndHorizontal();

            scroll = GUILayout.BeginScrollView(scroll);
            if (showInventory)
            {
                GUILayout.Label("COLLECTIBLES");
                if (inventory.Length == 0) GUILayout.Label("No collectible rewards recorded yet.");
                foreach (GatewayTreasureInventoryItem item in inventory)
                {
                    if (item == null) continue;
                    GUILayout.BeginVertical(GUI.skin.box);
                    GUILayout.Label(item.displayName + "  •  " + item.rarity.ToUpperInvariant());
                    GUILayout.Label(item.category + "  |  quantity " + item.quantity);
                    GUILayout.EndVertical();
                }
            }
            else if (showHistory)
            {
                GUILayout.Label("DISCOVERY HISTORY");
                if (history.Length == 0) GUILayout.Label("No treasure hunts recorded yet.");
                foreach (GatewayTreasureHistoryItem item in history)
                {
                    if (item == null) continue;
                    GUILayout.BeginVertical(GUI.skin.box);
                    GUILayout.Label(item.title + "  |  " + item.distributionMode);
                    GUILayout.Label(item.discoveredClues + "/" + item.totalClues +
                        " clues  |  Earned Credits: " + item.rewardEarnedCredits);
                    if (!string.IsNullOrEmpty(item.completedAt)) GUILayout.Label("Completed: " + item.completedAt);
                    GUILayout.EndVertical();
                }
                GUILayout.Space(10f);
                GUILayout.Label("TEAM REWARD HISTORY");
                if (teamRewards.Length == 0) GUILayout.Label("No team rewards recorded yet.");
                foreach (GatewayTreasureTeamRewardReceipt receipt in teamRewards)
                {
                    if (receipt == null) continue;
                    GUILayout.BeginVertical(GUI.skin.box);
                    GUILayout.Label(receipt.title + "  |  TEAM REWARD");
                    GUILayout.Label("Your Earned Credits share: " + receipt.rewardEarnedCredits);
                    GUILayout.Label("Contribution points: " + receipt.contributionPoints);
                    if (!string.IsNullOrEmpty(receipt.awardedAt)) GUILayout.Label("Awarded: " + receipt.awardedAt);
                    GUILayout.EndVertical();
                }
            }
            else
            {
                GUILayout.Label("TEAM HUNTS");
                GUILayout.Label(teamStatus, GUI.skin.label);
                if (teamHunts.Length == 0) GUILayout.Label("No currently eligible authored team hunts.");
                foreach (GatewayTreasureTeamHunt hunt in teamHunts)
                {
                    if (hunt == null) continue;
                    GUILayout.BeginHorizontal(GUI.skin.box);
                    GUILayout.Label(hunt.title + "  |  " + hunt.clueCount + " clues");
                    if (GUILayout.Button("CREATE TEAM", GUILayout.Width(110f * scale)))
                        gateway?.RequestCreateTreasureTeam(hunt.huntId, 5);
                    GUILayout.EndHorizontal();
                }
                GUILayout.BeginHorizontal();
                teamIdInput = GUILayout.TextField(teamIdInput, GUILayout.MinWidth(160f * scale));
                if (GUILayout.Button("JOIN TEAM", GUILayout.Width(100f * scale)))
                    gateway?.RequestJoinTreasureTeam(teamIdInput.Trim());
                GUILayout.EndHorizontal();
                if (GUILayout.Button("REFRESH TEAM HUNTS")) gateway?.RequestTreasureTeamHunts();
                if (!string.IsNullOrEmpty(activeTeamId))
                {
                    GUILayout.Label("Share this team ID with players you want to invite: " + activeTeamId);
                    if (GUILayout.Button("COPY TEAM INVITE ID"))
                    {
                        GUIUtility.systemCopyBuffer = activeTeamId;
                        teamStatus = "Team invite ID copied. Send it to the players joining your hunt.";
                    }
                }
                GUILayout.Space(8f);
                GUILayout.Label("ACTIVE CLUES");
                if (clues.Count == 0) GUILayout.Label("No active personal or team clues.");
                foreach (ClueEntry entry in clues)
                {
                    if (entry == null || entry.clue == null) continue;
                    GUILayout.BeginVertical(GUI.skin.box);
                    GUILayout.Label((entry.isTeam ? "TEAM " + entry.teamId : "PERSONAL") + "  |  clue " + (entry.sequence + 1));
                    if (!string.IsNullOrEmpty(entry.clue.title)) GUILayout.Label(entry.clue.title);
                    if (!string.IsNullOrEmpty(entry.clue.hint)) GUILayout.Label(entry.clue.hint);
                    if (!string.IsNullOrEmpty(entry.clue.description)) GUILayout.Label(entry.clue.description);
                    GUILayout.Label("Difficulty: " + Mathf.Clamp(entry.clue.difficulty, 1, 5) + "/5");
                    GUILayout.EndVertical();
                }
            }
            GUILayout.EndScrollView();
            GUILayout.EndArea();
        }
    }
}