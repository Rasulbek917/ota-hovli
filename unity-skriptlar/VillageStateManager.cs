// VillageStateManager.cs — qishloq holati: Tinch yoki Vahima. Bo'sh GameObject'ga bitta qo'yiladi.
using System;
using System.Collections.Generic;
using UnityEngine;

public class VillageStateManager : MonoBehaviour
{
    public enum VillageState { Tinch, Vahima }

    public static VillageStateManager Instance { get; private set; }

    [Header("Rais")]
    [SerializeField] private bool isRaisImprisoned;
    [Tooltip("Qamalgan raisning obyekti (yerto'ladagi). Uni ko'rgan NPC 'Topdik!' deydi.")]
    [SerializeField] private Transform raisHostage;
    [Tooltip("Qamalgandan keyin necha soniyada bilinadi (0 = darhol).")]
    [SerializeField, Min(0f)] private float discoveryDelay = 60f;

    [Header("Qidiruv va hujum")]
    [Tooltip("Bo'sh qoldirilsa sahnadagi hamma HouseDoorSystem olinadi.")]
    [SerializeField] private List<HouseDoorSystem> houses = new List<HouseDoorSystem>();
    [Tooltip("Hujumga shu radiusdagi NPC'lar qo'shiladi (0 = hamma).")]
    [SerializeField, Min(0f)] private float mobRadius = 40f;
    [Tooltip("Bir vaqtda hujum qiladiganlar soni (tezlik va adolat uchun).")]
    [SerializeField, Min(1)] private int maxAttackers = 14;

    public VillageState State { get; private set; } = VillageState.Tinch;
    public bool IsRaisImprisoned => isRaisImprisoned;
    public Transform RaisHostage => raisHostage;
    public event Action<VillageState> StateChanged;
    public event Action<string> Announced;

    private float timer;

    private void Awake()
    {
        if (Instance != null && Instance != this) { Destroy(this); return; }
        Instance = this;
    }

    private void OnDestroy()
    {
        if (Instance == this) Instance = null;
    }

    private void Update()
    {
        // Inspector'dan belgini yoqsangiz ham ishlaydi
        if (isRaisImprisoned && State == VillageState.Tinch)
        {
            timer += Time.deltaTime;
            if (timer >= discoveryDelay) StartPanic();
        }
        else if (!isRaisImprisoned && State == VillageState.Vahima) EndPanic();
    }

    /// <summary>Rais qamalganda chaqiring.</summary>
    public void ImprisonRais(Transform hostage)
    {
        isRaisImprisoned = true;
        if (hostage != null) raisHostage = hostage;
        timer = 0f;
    }

    /// <summary>Rais qo'yib yuborilganda chaqiring.</summary>
    public void ReleaseRais()
    {
        isRaisImprisoned = false;
        timer = 0f;
        if (State == VillageState.Vahima) EndPanic();
    }

    public void StartPanic()
    {
        if (State == VillageState.Vahima) return;
        State = VillageState.Vahima;
        var route = ValidHouses();
        int index = 0;
        foreach (var npc in NPCController.All)
        {
            if (npc == null || !npc.Alive) continue;
            // har kim boshqa uydan boshlaydi: qishloq bo'ylab tarqaladi
            npc.StartSearch(route, index++);
        }
        Announced?.Invoke("VAHIMA! Rais yo'qoldi! Hamma uy-uyni tekshirsin!");
        StateChanged?.Invoke(State);
    }

    public void EndPanic()
    {
        if (State == VillageState.Tinch) return;
        State = VillageState.Tinch;
        foreach (var npc in NPCController.All)
            if (npc != null && npc.Alive && !npc.IsFighting) npc.CalmDown();
        StateChanged?.Invoke(State);
    }

    /// <summary>Biror NPC raisni ko'rdi.</summary>
    public void RaisFound(NPCController finder)
    {
        if (!isRaisImprisoned) return;
        if (finder != null) finder.Shout("Topdik! Rais shu yerda! Ushlanglar!");
        Transform hostage = raisHostage;
        ReleaseRais();
        var player = CombatAndLootSystem.Instance;
        Transform center = hostage != null ? hostage : player != null ? player.transform : null;
        if (player != null && center != null) AlarmAll(center.position, "Raisni bog'lab qo'ygan shu yigit!");
    }

    /// <summary>Atrofdagi aholini qahramonga qarshi ko'taradi.</summary>
    public void AlarmAll(Vector3 center, string reason)
    {
        var near = new List<NPCController>();
        foreach (var npc in NPCController.All)
            if (npc != null && npc.Alive && (mobRadius <= 0f || Vector3.Distance(npc.transform.position, center) <= mobRadius))
                near.Add(npc);
        // qurolchi doim birinchi bo'lib qo'shiladi, qolganlari yaqinligiga qarab
        near.Sort((a, b) =>
        {
            int smith = (b.Role == NPCRole.Qurolchi).CompareTo(a.Role == NPCRole.Qurolchi);
            return smith != 0 ? smith : (a.transform.position - center).sqrMagnitude.CompareTo((b.transform.position - center).sqrMagnitude);
        });
        for (int i = 0; i < near.Count && i < maxAttackers; i++) near[i].StartFight();
        Announced?.Invoke(reason);
    }

    private List<HouseDoorSystem> ValidHouses()
    {
        var list = new List<HouseDoorSystem>();
        foreach (var house in houses.Count > 0 ? houses : new List<HouseDoorSystem>(HouseDoorSystem.All))
            if (house != null) list.Add(house);
        return list;
    }
}
