// HouseDoorSystem.cs — uy eshigi: qulf, mustahkamlik (Door HP), sinish, uy ichidagi nuqtalar.
// Har bir eshik obyektiga qo'yiladi. Faqat bosh qahramon qulfni "E" bilan ocha oladi.
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.AI;

public class HouseDoorSystem : MonoBehaviour
{
    public static readonly List<HouseDoorSystem> All = new List<HouseDoorSystem>();

    [Header("Uy")]
    [SerializeField] private string houseName = "Uy";
    [Tooltip("Eshik tashqarisida olomon to'planadigan nuqta (NavMesh ustida).")]
    [SerializeField] private Transform frontPoint;
    [Tooltip("Uy ichidagi burchaklar: NPC'lar shularni birma-bir tekshiradi.")]
    [SerializeField] private Transform[] interiorPoints;

    [Header("Qulf va mustahkamlik")]
    [SerializeField] private bool isLocked = true;
    [SerializeField, Min(1f)] private float maxDoorHealth = 100f;
    [Tooltip("Kalit nomi. Qahramonda shu kalit bo'lsa darhol ochiladi.")]
    [SerializeField] private string keyId = "";
    [Tooltip("Kalitsiz (mahorat bilan) ochish vaqti, soniya.")]
    [SerializeField, Min(0f)] private float lockpickSeconds = 2.5f;
    [SerializeField, Range(0f, 1f)] private float lockpickChance = 0.75f;

    [Header("Ko'rinish")]
    [SerializeField] private Transform hinge;
    [SerializeField] private float openAngle = 100f;
    [Tooltip("Yopiq eshik NavMesh'ni to'sadi (Carve yoqilgan bo'lsin).")]
    [SerializeField] private NavMeshObstacle obstacle;
    [SerializeField] private Collider doorCollider;
    [SerializeField] private AudioSource audioSource;
    [SerializeField] private AudioClip hitClip, breakClip, unlockClip;
    [SerializeField] private float interactRange = 2f;

    public float DoorHealth { get; private set; }
    public float MaxDoorHealth => maxDoorHealth;
    public bool IsLocked => isLocked;
    public bool IsBroken { get; private set; }
    public bool IsOpen { get; private set; }
    public bool IsPassable => IsOpen || IsBroken;
    public bool IsBeingPicked => picking > 0f;
    public float PickProgress => lockpickSeconds <= 0f ? 1f : Mathf.Clamp01(picking / lockpickSeconds);
    public float LastHitTime { get; private set; } = -99f;
    public string HouseName => houseName;
    public Transform FrontPoint => frontPoint;
    public Transform[] InteriorPoints => interiorPoints;
    public event Action<HouseDoorSystem> Broken;

    private float picking;
    private Quaternion closedRotation;

    private void Awake()
    {
        DoorHealth = maxDoorHealth;
        if (hinge == null) hinge = transform;
        closedRotation = hinge.localRotation;
        if (obstacle == null) obstacle = GetComponentInChildren<NavMeshObstacle>();
        if (doorCollider == null) doorCollider = GetComponentInChildren<Collider>();
        Apply();
    }

    private void OnEnable() { if (!All.Contains(this)) All.Add(this); }
    private void OnDisable() { All.Remove(this); }

    private void Update()
    {
        var target = closedRotation * Quaternion.Euler(0f, IsPassable ? openAngle : 0f, 0f);
        hinge.localRotation = Quaternion.Slerp(hinge.localRotation, target, Time.deltaTime * 6f);
        HandlePlayer();
    }

    public bool PlayerInRange()
    {
        var player = CombatAndLootSystem.Instance;
        return player != null && player.Alive && Vector3.Distance(player.transform.position, transform.position) <= interactRange;
    }

    private void HandlePlayer()
    {
        var player = CombatAndLootSystem.Instance;
        if (player == null) return;
        if (!PlayerInRange()) { picking = 0f; return; }

        if (picking > 0f)
        {
            picking += Time.deltaTime;
            // buzayotganingizni kimdir ko'rsa — darhol trevoga
            if (SuspicionSystem.Instance != null) SuspicionSystem.Instance.ReportLockpicking();
            if (picking < lockpickSeconds) return;
            picking = 0f;
            if (UnityEngine.Random.value <= lockpickChance) Unlock();
            return;
        }

        if (!Tugma.Bosildi(KeyCode.E) || IsBroken) return;
        if (!isLocked) { IsOpen = !IsOpen; Apply(); }
        else if (player.HasKey(keyId)) Unlock();
        else picking = 0.001f;
    }

    private void Unlock()
    {
        isLocked = false;
        IsOpen = true;
        Play(unlockClip);
        Apply();
    }

    /// <summary>NPC zarbasi. Qulfni ochmaydi, faqat joni kamayadi.</summary>
    public void Hit(float damage, NPCController by)
    {
        if (IsPassable) return;
        if (!isLocked) { IsOpen = true; Apply(); return; } // qulflanmagan eshikni shunchaki ochadi
        DoorHealth = Mathf.Max(0f, DoorHealth - Mathf.Max(0f, damage));
        LastHitTime = Time.time;
        Play(hitClip);
        if (DoorHealth > 0f) return;
        IsBroken = true;
        isLocked = false;
        Play(breakClip);
        Apply();
        if (by != null) by.Shout("Eshik sindi! Kiringlar!");
        Broken?.Invoke(this);
    }

    private void Apply()
    {
        if (obstacle != null) obstacle.enabled = !IsPassable;
        if (doorCollider != null) doorCollider.enabled = !IsPassable;
    }

    private void Play(AudioClip clip)
    {
        if (audioSource != null && clip != null) audioSource.PlayOneShot(clip);
    }
}
