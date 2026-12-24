// SuspicionSystem.cs — shubha shkalasi. VillageStateManager turgan obyektga qo'yiladi.
using UnityEngine;

public class SuspicionSystem : MonoBehaviour
{
    public static SuspicionSystem Instance { get; private set; }

    [SerializeField, Min(1f)] private float raisePerSecond = 35f;
    [SerializeField, Min(0f)] private float decayPerSecond = 8f;
    [Tooltip("Rais yashiringan joyga shuncha yaqin yursangiz shubha oshadi.")]
    [SerializeField] private float hostageRadius = 7f;

    public float Suspicion { get; private set; } // 0..100

    private float nextCheck, nextLockCheck, lastAlarm = -99f;
    private NPCController witness;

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
        var village = VillageStateManager.Instance;
        var player = CombatAndLootSystem.Instance;
        if (village == null || player == null) return;

        if (Time.time >= nextCheck)
        {
            nextCheck = Time.time + 0.25f;
            bool risky = village.IsRaisImprisoned && village.RaisHostage != null &&
                         Vector3.Distance(player.transform.position, village.RaisHostage.position) < hostageRadius;
            witness = risky ? Witness() : null;
        }

        float change = witness != null ? raisePerSecond : -decayPerSecond;
        Suspicion = Mathf.Clamp(Suspicion + change * Time.deltaTime, 0f, 100f);
        if (Suspicion >= 100f && witness != null) Alarm(witness, "Ana u! Raisni yashirgan shu yigit!", "Qishloq sizga tashlandi!");
    }

    /// <summary>Qulf buzilayotgan payt chaqiriladi: ko'rgan odam darhol baqiradi.</summary>
    public void ReportLockpicking()
    {
        // har kadrda emas, soniyada to'rt marta tekshiriladi
        if (Time.time < lastAlarm + 3f || Time.time < nextLockCheck) return;
        nextLockCheck = Time.time + 0.25f;
        NPCController seen = Witness();
        if (seen == null) return;
        Suspicion = 100f;
        Alarm(seen, "Hoy, odamlar! Qulfni buzyapti!", "O'g'ri! Hamma shu yoqqa!");
    }

    private void Alarm(NPCController by, string cry, string announce)
    {
        if (Time.time < lastAlarm + 10f || by == null) return;
        lastAlarm = Time.time;
        by.Shout(cry);
        var village = VillageStateManager.Instance;
        if (village != null) village.AlarmAll(by.transform.position, announce);
    }

    private NPCController Witness()
    {
        var player = CombatAndLootSystem.Instance;
        if (player == null || !player.Alive) return null;
        var stealth = StealthSystem.Instance;
        float height = stealth != null ? stealth.TargetHeight : 1.3f;
        float multiplier = stealth != null ? stealth.VisibilityMultiplier : 1f;
        foreach (var npc in NPCController.All)
            if (npc != null && npc.CanSee(player.transform, height, multiplier)) return npc;
        return null;
    }
}
