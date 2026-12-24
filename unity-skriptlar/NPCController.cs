// NPCController.cs — bitta qishloq odami: sayr, uyma-uy qidiruv, eshik sindirish, jang, yiqilish.
// Har bir NPC'ga qo'yiladi (NavMeshAgent va Collider bilan).
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AI;

[RequireComponent(typeof(NavMeshAgent))]
public class NPCController : MonoBehaviour, IDamageable
{
    public enum NPCState { Tinch, Qidiruv, EshikSindirish, UyIchida, Jang, Yiqilgan }

    public static readonly List<NPCController> All = new List<NPCController>();
    public static event Action<NPCController, string> Shouted;

    [Header("Shaxs")]
    [SerializeField] private string npcName = "Aholi";
    [SerializeField] private NPCRole role = NPCRole.OddiyAholi;

    [Header("Jang")]
    [SerializeField, Min(1f)] private float maxHealth = 40f;
    [SerializeField, Min(0f)] private float damage = 6f;
    [SerializeField, Min(0.1f)] private float attackRange = 1.5f;
    [SerializeField, Min(0.1f)] private float attackCooldown = 1.4f;
    [Tooltip("Bitta nishonga bir vaqtda ko'pi bilan shuncha kishi uradi, qolganlari o'rab turadi.")]
    [SerializeField, Min(1)] private int maxMeleeAttackers = 2;
    [Tooltip("Qurolchi uchun: bolg'a modeli (jangda ko'rinadi).")]
    [SerializeField] private GameObject weaponVisual;
    [Tooltip("Qurolchi yengilsa shu narsa tushib qoladi.")]
    [SerializeField] private GameObject weaponDropPrefab;

    [Header("Pul")]
    [SerializeField, Min(0)] private int moneyAmount = 20000;

    [Header("Harakat")]
    [SerializeField] private float walkSpeed = 1.4f;
    [SerializeField] private float runSpeed = 3.6f;
    [Tooltip("Tinch paytda aylanadigan nuqtalar.")]
    [SerializeField] private Transform[] calmPoints;

    [Header("Ko'rish")]
    [SerializeField] private float viewDistance = 12f;
    [SerializeField, Range(10f, 360f)] private float viewAngle = 130f;
    [SerializeField] private LayerMask obstacles = ~0;

    [Header("Ovoz va animatsiya (ixtiyoriy)")]
    [SerializeField] private AudioSource voice;
    [SerializeField] private AudioClip[] shoutClips;
    [SerializeField] private Animator animator;

    private static readonly string[] DoorCries = { "Rais shu yerdami?!", "Eshikni ochinglar!", "Chiq bu yoqqa!" };

    public string Name => npcName;
    public NPCRole Role => role;
    public NPCState State { get; private set; } = NPCState.Tinch;
    public bool Alive => State != NPCState.Yiqilgan;
    public bool IsFighting => State == NPCState.Jang;
    public bool Looted { get; private set; }
    public Transform Body => transform;

    private NavMeshAgent agent;
    private float health, nextAttack, nextShout, nextThink, stateTime;
    private readonly List<HouseDoorSystem> route = new List<HouseDoorSystem>();
    private int houseIndex, pointIndex, calmIndex;
    private IDamageable target;
    private static int counter;
    private int order; // olomonda o'z joyi
    private Harakat anim;
    private Vector3 lastGoal = Vector3.positiveInfinity;

    private void Awake()
    {
        agent = GetComponent<NavMeshAgent>();
        order = counter++;
        if (animator == null) animator = GetComponentInChildren<Animator>();
        anim = new Harakat(animator);
        health = maxHealth;
        // qurolchi boshqalardan kuchli
        if (role == NPCRole.Qurolchi)
        {
            maxHealth *= 2f;
            health = maxHealth;
            damage *= 2f;
            moneyAmount *= 4;
        }
        if (weaponVisual != null) weaponVisual.SetActive(false);
    }

    private void OnEnable() { if (!All.Contains(this)) All.Add(this); }
    private void OnDisable() { All.Remove(this); }

    private void Update()
    {
        stateTime += Time.deltaTime;
        SetAnimator();
        if (!Ready()) return;
        switch (State)
        {
            case NPCState.Tinch: Wander(); break;
            case NPCState.Qidiruv: Search(); break;
            case NPCState.EshikSindirish: BreakDoor(); break;
            case NPCState.UyIchida: SearchInside(); break;
            case NPCState.Jang: Fight(); break;
        }
        if (State != NPCState.Jang && State != NPCState.Yiqilgan) LookForRais();
    }

    private bool Ready() => agent != null && agent.enabled && agent.isOnNavMesh;

    private void Change(NPCState next)
    {
        State = next;
        stateTime = 0f;
        lastGoal = Vector3.positiveInfinity;
        pointIndex = next == NPCState.UyIchida ? 0 : pointIndex;
        if (Ready())
        {
            agent.isStopped = false;
            agent.speed = next == NPCState.Tinch ? walkSpeed : runSpeed;
        }
        if (weaponVisual != null) weaponVisual.SetActive(next == NPCState.Jang && role == NPCRole.Qurolchi);
    }

    private void Go(Vector3 point, float stopping = 0.6f)
    {
        if (!Ready()) return;
        agent.isStopped = false;
        agent.stoppingDistance = stopping;
        // o'zimiz so'ragan nuqta bilan solishtiramiz: aks holda yo'l har kadrda qayta hisoblanishi mumkin
        if ((lastGoal - point).sqrMagnitude > 0.25f || !agent.hasPath && !agent.pathPending)
        {
            lastGoal = point;
            agent.SetDestination(point);
        }
    }

    private bool Arrived(Vector3 point, float within)
    {
        if (!Ready()) return false;
        Vector3 gap = point - transform.position;
        gap.y = 0f;
        if (gap.magnitude <= within) return true;
        if (agent.pathPending || !agent.hasPath) return false;
        // yo'l to'liq bo'lmasa (yopiq joy) borgan joyida to'xtaydi: devorga qarab qotib qolmaydi
        return agent.pathStatus != NavMeshPathStatus.PathComplete && agent.remainingDistance <= within;
    }

    private void Face(Vector3 point)
    {
        Vector3 direction = point - transform.position;
        direction.y = 0f;
        if (direction.sqrMagnitude > 0.01f)
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(direction), Time.deltaTime * 8f);
    }

    // ------------------------------------------------------------ Tinch
    private void Wander()
    {
        if (calmPoints == null || calmPoints.Length == 0) return;
        Transform point = calmPoints[calmIndex % calmPoints.Length];
        if (point == null) { calmIndex++; return; }
        Go(point.position);
        if (Arrived(point.position, 1f) || stateTime > 25f) { calmIndex++; stateTime = 0f; }
    }

    public void CalmDown()
    {
        if (!Alive) return;
        target = null;
        Change(NPCState.Tinch);
    }

    // ------------------------------------------------------------ Qidiruv
    public void StartSearch(List<HouseDoorSystem> houses, int offset)
    {
        if (!Alive || IsFighting) return;
        route.Clear();
        if (houses != null) route.AddRange(houses);
        houseIndex = route.Count > 0 ? Mathf.Abs(offset) % route.Count : 0;
        Change(NPCState.Qidiruv);
        nextShout = Time.time + UnityEngine.Random.Range(1f, 8f);
    }

    private HouseDoorSystem CurrentHouse()
    {
        if (route.Count == 0) return null;
        return route[houseIndex % route.Count];
    }

    private void NextHouse()
    {
        houseIndex++;
        Change(NPCState.Qidiruv);
    }

    private void Search()
    {
        HouseDoorSystem house = CurrentHouse();
        if (house == null || house.FrontPoint == null)
        {
            if (route.Count > 0) NextHouse();
            return;
        }
        Vector3 front = house.FrontPoint.position + SideOffset();
        Go(front);
        if (Time.time >= nextShout)
        {
            nextShout = Time.time + UnityEngine.Random.Range(8f, 18f);
            Shout("Raisni ko'rganlar bormi?!");
        }
        if (Arrived(front, 1.4f)) Change(house.IsPassable ? NPCState.UyIchida : NPCState.EshikSindirish);
        else if (stateTime > 45f) NextHouse();
    }

    /// <summary>Olomon bir nuqtaga tiqilmasligi uchun har kim sal yonda turadi.</summary>
    private Vector3 SideOffset()
    {
        float angle = (order % 12) * 30f * Mathf.Deg2Rad;
        return new Vector3(Mathf.Sin(angle), 0f, Mathf.Cos(angle)) * 0.8f;
    }

    private void BreakDoor()
    {
        HouseDoorSystem house = CurrentHouse();
        if (house == null) { NextHouse(); return; }
        if (house.IsPassable) { Shout("Eshik ochildi! Ichkariga!"); Change(NPCState.UyIchida); return; }
        Face(house.transform.position);
        if (Time.time < nextAttack) return;
        nextAttack = Time.time + attackCooldown;
        anim.Ishga("Attack");
        house.Hit(damage, this); // NPC qulfni ocha olmaydi: faqat urib sindiradi
        if (UnityEngine.Random.value < 0.3f) Shout(DoorCries[UnityEngine.Random.Range(0, DoorCries.Length)]);
    }

    private void SearchInside()
    {
        HouseDoorSystem house = CurrentHouse();
        if (house == null || house.InteriorPoints == null || pointIndex >= house.InteriorPoints.Length)
        {
            Shout("Bu yerda yo'q! Keyingi uyga!");
            NextHouse();
            return;
        }
        CatchPlayer();
        if (State != NPCState.UyIchida) return;
        Transform point = house.InteriorPoints[pointIndex];
        if (point == null) { pointIndex++; return; }
        Go(point.position, 0.3f);
        if (Arrived(point.position, 0.8f) || stateTime > 8f) { pointIndex++; stateTime = 0f; }
    }

    /// <summary>Uy tekshirayotganda qahramonni ko'rib qolsa — hamma tashlanadi.</summary>
    private void CatchPlayer()
    {
        if (Time.time < nextThink) return;
        var village = VillageStateManager.Instance;
        var player = CombatAndLootSystem.Instance;
        if (village == null || player == null || !player.Alive) return;
        var stealth = StealthSystem.Instance;
        if (!CanSee(player.transform, stealth != null ? stealth.TargetHeight : 1.3f, stealth != null ? stealth.VisibilityMultiplier * 0.6f : 0.6f)) return;
        Shout("Mana u! Qo'lga tushding!");
        village.AlarmAll(transform.position, "O'g'rincha yurgan yigit ushlandi!");
    }

    private void LookForRais()
    {
        if (Time.time < nextThink) return;
        nextThink = Time.time + 0.3f; // har kadrda emas: tezlik uchun
        var village = VillageStateManager.Instance;
        if (village == null || village.State != VillageStateManager.VillageState.Vahima || village.RaisHostage == null) return;
        if (Korish.Koradi(transform, village.RaisHostage, viewDistance * 0.6f, viewAngle, 1.6f, 0.8f, obstacles))
            village.RaisFound(this);
    }

    public bool CanSee(Transform other, float targetHeight, float rangeMultiplier = 1f)
    {
        return Alive && Korish.Koradi(transform, other, viewDistance * rangeMultiplier, viewAngle, 1.6f, targetHeight, obstacles);
    }

    // ------------------------------------------------------------ Jang
    public void StartFight()
    {
        if (!Alive || IsFighting) return;
        Change(NPCState.Jang);
        switch (role)
        {
            case NPCRole.Qurolchi: Shout("Bolg'am qo'limda! Qani, kel bu yoqqa!"); break;
            case NPCRole.Ayol: Shout("Voy dod! Ushlanglar uni!"); break;
            default: Shout("Qochirmanglar!"); break;
        }
    }

    private IDamageable NearestEnemy()
    {
        IDamageable best = null;
        float bestDistance = float.MaxValue;
        var player = CombatAndLootSystem.Instance;
        var companion = CompanionAI.Instance;
        foreach (IDamageable candidate in new IDamageable[] { player, companion })
        {
            // Unity obyektlarida "== null" alohida tekshiriladi
            if (candidate == null || candidate.Equals(null) || !candidate.Alive) continue;
            float distance = (candidate.Body.position - transform.position).sqrMagnitude;
            if (distance < bestDistance) { bestDistance = distance; best = candidate; }
        }
        return best;
    }

    private void Fight()
    {
        if (Time.time >= nextThink)
        {
            nextThink = Time.time + 0.3f;
            target = NearestEnemy();
        }
        if (target == null || target.Equals(null) || !target.Alive)
        {
            if (stateTime > 2f) Resume();
            return;
        }
        float distance = Vector3.Distance(transform.position, target.Body.position);
        if (distance > 35f || stateTime > 60f) { Resume(); return; }
        if (distance > attackRange) { Go(target.Body.position, attackRange * 0.8f); return; }
        agent.isStopped = true;
        Face(target.Body.position);
        if (Time.time < nextAttack || !MyTurn()) return;
        nextAttack = Time.time + attackCooldown;
        anim.Ishga("Attack");
        target.TakeDamage(damage, transform);
    }

    /// <summary>Nishonga eng yaqin turganlargina uradi: aks holda olomon bir zumda yiqitib qo'yadi.</summary>
    private bool MyTurn()
    {
        float mine = (transform.position - target.Body.position).sqrMagnitude;
        int closer = 0;
        foreach (var other in All)
        {
            if (other == null || other == this || !other.IsFighting || other.target != target) continue;
            float theirs = (other.transform.position - target.Body.position).sqrMagnitude;
            if (theirs < mine || theirs == mine && other.order < order) closer++;
        }
        return closer < maxMeleeAttackers;
    }

    private void Resume()
    {
        var village = VillageStateManager.Instance;
        if (village != null && village.State == VillageStateManager.VillageState.Vahima) Change(NPCState.Qidiruv);
        else CalmDown();
    }

    public void TakeDamage(float amount, Transform from)
    {
        if (!Alive) return;
        health -= Mathf.Max(0f, amount);
        if (health <= 0f) { Fall(); return; }
        StartFight();
    }

    private void Fall()
    {
        Change(NPCState.Yiqilgan);
        if (Ready()) agent.isStopped = true;
        if (agent != null) agent.enabled = false; // yotgan odam yo'lni to'smaydi
        if (weaponDropPrefab != null && role == NPCRole.Qurolchi)
            Instantiate(weaponDropPrefab, transform.position + Vector3.up * 0.2f, Quaternion.identity);
        Shout("Voy boshim...");
    }

    /// <summary>Pulni oladi. Ikkinchi marta 0 qaytaradi.</summary>
    public int Loot()
    {
        if (Looted) return 0;
        Looted = true;
        int money = moneyAmount;
        moneyAmount = 0;
        return money;
    }

    // ------------------------------------------------------------ Ovoz va animatsiya
    public void Shout(string text)
    {
        Shouted?.Invoke(this, text);
        if (voice != null && shoutClips != null && shoutClips.Length > 0 && !voice.isPlaying)
        {
            AudioClip clip = shoutClips[UnityEngine.Random.Range(0, shoutClips.Length)];
            if (clip != null) voice.PlayOneShot(clip);
        }
    }

    private void SetAnimator()
    {
        // "Speed" (float), "Down" (bool), "Attack" (trigger) — bo'lmasa e'tiborsiz qoldiriladi
        anim.Son("Speed", Ready() ? agent.velocity.magnitude : 0f);
        anim.Belgi("Down", State == NPCState.Yiqilgan);
    }
}
