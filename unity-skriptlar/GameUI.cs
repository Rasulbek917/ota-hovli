// GameUI.cs — o'zbekcha ekran yozuvlari. Canvas sozlash shart emas: istalgan bitta obyektga qo'ying.
using System.Collections.Generic;
using UnityEngine;

public class GameUI : MonoBehaviour
{
    [SerializeField] private int fontSize = 18;
    [SerializeField] private float subtitleSeconds = 3.5f;

    private readonly List<(string text, float until)> lines = new List<(string, float)>();
    private VillageStateManager village;
    private CombatAndLootSystem player;
    private GUIStyle box, small;

    private void OnEnable()
    {
        NPCController.Shouted += OnShout;
    }

    private void Start()
    {
        village = VillageStateManager.Instance;
        player = CombatAndLootSystem.Instance;
        if (village != null) village.Announced += Add;
        if (player != null) player.Message += Add;
    }

    private void OnDisable()
    {
        NPCController.Shouted -= OnShout;
        if (village != null) village.Announced -= Add;
        if (player != null) player.Message -= Add;
    }

    private void OnShout(NPCController npc, string text)
    {
        if (npc == null || player == null) return;
        // uzoqdagi baqiriqlar ekranni to'ldirmaydi
        if (Vector3.Distance(npc.transform.position, player.transform.position) < 30f) Add($"{npc.Name} ({npc.Role}): {text}");
    }

    private void Add(string text)
    {
        lines.Add((text, Time.time + subtitleSeconds));
        if (lines.Count > 4) lines.RemoveAt(0);
    }

    private void OnGUI()
    {
        if (box == null)
        {
            box = new GUIStyle(GUI.skin.box) { fontSize = fontSize, alignment = TextAnchor.MiddleCenter, wordWrap = true };
            small = new GUIStyle(box) { fontSize = Mathf.Max(12, fontSize - 4) };
        }
        float w = Screen.width, h = Screen.height;

        if (village != null && village.State == VillageStateManager.VillageState.Vahima)
            GUI.Box(new Rect(w / 2 - 210, 12, 420, 34), "VAHIMA — qishloq raisni qidiryapti!", box);

        if (player != null)
            GUI.Box(new Rect(12, h - 52, 320, 40), $"Sog'liq: {player.Health:0}   Pul: {player.Money:N0} so'm", box);

        var suspicion = SuspicionSystem.Instance;
        if (suspicion != null && suspicion.Suspicion > 1f)
            GUI.Box(new Rect(w / 2 - 110, 52, 220, 28), $"Shubha: {suspicion.Suspicion:0}%", small);

        foreach (var door in HouseDoorSystem.All)
        {
            if (door == null || player == null) continue;
            bool near = Vector3.Distance(door.transform.position, player.transform.position) < 20f;
            if (near && !door.IsPassable && Time.time - door.LastHitTime < 3f)
            {
                GUI.Box(new Rect(w / 2 - 150, 86, 300, 28), $"Eshik mustahkamligi: {door.DoorHealth:0}/{door.MaxDoorHealth:0}", small);
                break;
            }
        }

        string prompt = Prompt();
        if (prompt != null) GUI.Box(new Rect(w / 2 - 170, h - 100, 340, 34), prompt, box);

        lines.RemoveAll(line => line.until < Time.time);
        for (int i = 0; i < lines.Count; i++)
            GUI.Box(new Rect(w / 2 - 280, h - 140 - (lines.Count - i) * 34, 560, 30), lines[i].text, small);
    }

    private string Prompt()
    {
        if (player == null || !player.Alive) return null;
        foreach (var door in HouseDoorSystem.All)
        {
            if (door == null || door.IsBroken || !door.PlayerInRange()) continue;
            if (door.IsBeingPicked) return $"Qulf ochilyapti... {door.PickProgress * 100f:0}%";
            if (door.IsLocked) return "E — qulfni ochish";
            return door.IsOpen ? "E — eshikni yopish" : "E — eshikni ochish";
        }
        NPCController target = player.LootTarget();
        if (target == null) return null;
        return target.Alive ? $"F — {target.Name} cho'ntagini kesish" : $"F — {target.Name}ning pulini olish";
    }
}
