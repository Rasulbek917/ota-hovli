// CombatAndLootSystem.cs — bosh qahramon: urish (G yoki chap tugma), pul olish / cho'ntak kesish (F), kalitlar.
// Faqat Player obyektiga qo'yiladi.
using System;
using System.Collections.Generic;
using UnityEngine;

public class CombatAndLootSystem : MonoBehaviour, IDamageable
{
    public static CombatAndLootSystem Instance { get; private set; }

    [Header("Sog'liq")]
    [SerializeField, Min(1f)] private float maxHealth = 100f;
    [SerializeField, Min(0f)] private float healPerSecond = 0.5f;

    [Header("Jang")]
    [SerializeField, Min(0f)] private float punchDamage = 14f;
    [SerializeField, Min(0.1f)] private float punchRange = 1.7f;
    [SerializeField, Min(0.1f)] private float punchCooldown = 0.55f;
    [SerializeField] private Animator animator;

    [Header("Pul va kalitlar")]
    [SerializeField, Min(0)] private int money;
    [SerializeField] private List<string> keys = new List<string>();
    [SerializeField, Range(0f, 1f)] private float pickpocketChance = 0.7f;
    [SerializeField, Min(0.1f)] private float lootRange = 1.6f;

    public float Health { get; private set; }
    public float MaxHealth => maxHealth;
    public int Money => money;
    public bool Alive => Health > 0f;
    public Transform Body => transform;
    public event Action<string> Message;
    public event Action Fallen;

    private float nextPunch;
    private Harakat anim;

    private void Awake()
    {
        if (Instance != null && Instance != this) { Destroy(this); return; }
        Instance = this;
        Health = maxHealth;
        if (animator == null) animator = GetComponentInChildren<Animator>();
        anim = new Harakat(animator);
    }

    private void OnDestroy()
    {
        if (Instance == this) Instance = null;
    }

    private void Update()
    {
        if (!Alive) return;
        Health = Mathf.Min(maxHealth, Health + healPerSecond * Time.deltaTime);
        if ((Tugma.Bosildi(KeyCode.G) || Tugma.Bosildi(KeyCode.Mouse0)) && Time.time >= nextPunch) Punch();
        if (Tugma.Bosildi(KeyCode.F)) TryLoot();
    }

    public bool HasKey(string id) => !string.IsNullOrEmpty(id) && keys.Contains(id);

    public void GiveKey(string id)
    {
        if (!string.IsNullOrEmpty(id) && !keys.Contains(id)) keys.Add(id);
    }

    private void Punch()
    {
        nextPunch = Time.time + punchCooldown;
        anim.Ishga("Attack");
        NPCController target = Nearest(punchRange, npc => npc.Alive && InFront(npc.transform, 120f));
        if (target != null) target.TakeDamage(punchDamage, transform);
    }

    /// <summary>F tugmasi ko'rsatadigan nishon (UI ham shundan foydalanadi).</summary>
    public NPCController LootTarget()
    {
        var stealth = StealthSystem.Instance;
        bool crouching = stealth != null && stealth.IsCrouching;
        return Nearest(lootRange, npc => !npc.Looted && (!npc.Alive || (crouching && !npc.IsFighting && Behind(npc.transform))));
    }

    private void TryLoot()
    {
        NPCController npc = LootTarget();
        if (npc == null) return;
        if (npc.Alive && UnityEngine.Random.value > pickpocketChance)
        {
            npc.Shout("Cho'ntagimga qo'l solma, o'g'ri!");
            if (VillageStateManager.Instance != null)
                VillageStateManager.Instance.AlarmAll(transform.position, "O'g'ri ushlandi!");
            return;
        }
        int sum = npc.Loot();
        money += sum;
        Message?.Invoke($"{npc.Name}dan {sum:N0} so'm oldingiz.");
    }

    private NPCController Nearest(float range, Predicate<NPCController> fits)
    {
        NPCController best = null;
        float bestDistance = range;
        foreach (var npc in NPCController.All)
        {
            if (npc == null || !fits(npc)) continue;
            float distance = Vector3.Distance(npc.transform.position, transform.position);
            if (distance <= bestDistance) { bestDistance = distance; best = npc; }
        }
        return best;
    }

    private bool InFront(Transform other, float angle)
    {
        Vector3 direction = other.position - transform.position;
        direction.y = 0f;
        return Vector3.Angle(transform.forward, direction) <= angle * 0.5f;
    }

    private bool Behind(Transform other)
    {
        Vector3 toPlayer = transform.position - other.position;
        toPlayer.y = 0f;
        return Vector3.Angle(other.forward, toPlayer) > 110f;
    }

    public void TakeDamage(float amount, Transform from)
    {
        if (!Alive) return;
        Health = Mathf.Max(0f, Health - Mathf.Max(0f, amount));
        if (Health > 0f) return;
        Message?.Invoke("Hushingizdan ketdingiz...");
        Fallen?.Invoke();
        Invoke(nameof(Recover), 8f);
    }

    private void Recover() => Health = maxHealth * 0.4f;
}
