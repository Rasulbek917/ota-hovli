// CompanionAI.cs — hamroh: ortingizdan yuradi, jangda yelkama-yelka turadi, siz bilan birga pusadi.
using UnityEngine;
using UnityEngine.AI;

[RequireComponent(typeof(NavMeshAgent))]
public class CompanionAI : MonoBehaviour, IDamageable
{
    public static CompanionAI Instance { get; private set; }

    [SerializeField] private string companionName = "Sherzod";
    [SerializeField, Min(1f)] private float maxHealth = 150f;
    [SerializeField, Min(0f)] private float damage = 14f;
    [SerializeField, Min(0.1f)] private float attackRange = 1.5f;
    [SerializeField, Min(0.1f)] private float attackCooldown = 1.1f;
    [SerializeField] private float guardRadius = 7f;
    [SerializeField] private Vector3 followOffset = new Vector3(1.2f, 0f, -1f);
    [SerializeField] private float walkSpeed = 2.5f;
    [SerializeField] private float runSpeed = 5f;
    [SerializeField] private float crouchSpeed = 1.2f;
    [SerializeField] private Animator animator;

    public string Name => companionName;
    public float Health { get; private set; }
    public bool Alive => Health > 0f;
    public Transform Body => transform;

    private NavMeshAgent agent;
    private float nextAttack;
    private Harakat anim;

    private void Awake()
    {
        if (Instance != null && Instance != this) { Destroy(this); return; }
        Instance = this;
        agent = GetComponent<NavMeshAgent>();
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
        var player = CombatAndLootSystem.Instance;
        if (player == null || agent == null || !agent.isOnNavMesh) return;
        if (!Alive) { agent.isStopped = true; return; }

        var stealth = StealthSystem.Instance;
        bool crouching = stealth != null && stealth.IsCrouching;
        anim.Son("Speed", agent.velocity.magnitude);
        anim.Belgi("Crouch", crouching);

        NPCController enemy = NearestAttacker(player.transform);
        if (enemy != null) { Attack(enemy); return; }

        // juda uzoqda qolsa yoniga ko'chib o'tadi
        Vector3 goal = player.transform.TransformPoint(followOffset);
        if (Vector3.Distance(transform.position, player.transform.position) > 30f &&
            NavMesh.SamplePosition(goal, out NavMeshHit hit, 4f, NavMesh.AllAreas))
        {
            agent.Warp(hit.position);
            return;
        }
        float distance = Vector3.Distance(transform.position, goal);
        agent.speed = crouching ? crouchSpeed : distance > 5f ? runSpeed : walkSpeed;
        agent.isStopped = distance < 0.8f;
        if (!agent.isStopped) agent.SetDestination(goal);
    }

    private NPCController NearestAttacker(Transform player)
    {
        NPCController best = null;
        float bestDistance = float.MaxValue;
        foreach (var npc in NPCController.All)
        {
            if (npc == null || !npc.IsFighting) continue;
            if (Vector3.Distance(npc.transform.position, player.position) > guardRadius) continue;
            float distance = Vector3.Distance(npc.transform.position, transform.position);
            if (distance < bestDistance) { bestDistance = distance; best = npc; }
        }
        return best;
    }

    private void Attack(NPCController enemy)
    {
        agent.speed = runSpeed;
        if (Vector3.Distance(transform.position, enemy.transform.position) > attackRange)
        {
            agent.isStopped = false;
            agent.SetDestination(enemy.transform.position);
            return;
        }
        agent.isStopped = true;
        Vector3 look = enemy.transform.position - transform.position;
        look.y = 0f;
        if (look.sqrMagnitude > 0.01f) transform.rotation = Quaternion.LookRotation(look);
        if (Time.time < nextAttack) return;
        nextAttack = Time.time + attackCooldown;
        anim.Ishga("Attack");
        enemy.TakeDamage(damage, transform);
    }

    public void TakeDamage(float amount, Transform from)
    {
        if (!Alive) return;
        Health = Mathf.Max(0f, Health - Mathf.Max(0f, amount));
        if (!Alive) Invoke(nameof(Recover), 20f);
    }

    private void Recover() => Health = maxHealth * 0.5f;
}
