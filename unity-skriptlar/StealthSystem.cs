// StealthSystem.cs — pusib yurish (C). Player obyektiga qo'yiladi.
using UnityEngine;

public class StealthSystem : MonoBehaviour
{
    public static StealthSystem Instance { get; private set; }

    [SerializeField] private CharacterController controller;
    [SerializeField] private Animator animator;
    [SerializeField] private float standHeight = 1.8f;
    [SerializeField] private float crouchHeight = 1.0f;
    [Tooltip("Pusganda NPC sizni shuncha qisqaroq masofadan ko'radi.")]
    [SerializeField, Range(0.1f, 1f)] private float crouchVisibility = 0.45f;

    public bool IsCrouching { get; private set; }
    public float VisibilityMultiplier => IsCrouching ? crouchVisibility : 1f;
    public float TargetHeight => (IsCrouching ? crouchHeight : standHeight) * 0.75f;

    private Harakat anim;

    private void Awake()
    {
        if (Instance != null && Instance != this) { Destroy(this); return; }
        Instance = this;
        if (controller == null) controller = GetComponent<CharacterController>();
        if (animator == null) animator = GetComponentInChildren<Animator>();
        anim = new Harakat(animator);
    }

    private void OnDestroy()
    {
        if (Instance == this) Instance = null;
    }

    private void Update()
    {
        if (Tugma.Bosildi(KeyCode.C) && (!IsCrouching || CanStand())) IsCrouching = !IsCrouching;
        anim.Belgi("Crouch", IsCrouching);
        if (controller == null) return;
        float height = Mathf.MoveTowards(controller.height, IsCrouching ? crouchHeight : standHeight, Time.deltaTime * 4f);
        controller.height = height;
        controller.center = new Vector3(controller.center.x, height * 0.5f, controller.center.z);
    }

    /// <summary>Tepada shift bo'lsa turib ketmaydi.</summary>
    private bool CanStand()
    {
        float radius = controller != null ? controller.radius * 0.9f : 0.3f;
        Vector3 from = transform.position + Vector3.up * (crouchHeight - radius);
        return !Physics.SphereCast(from, radius, Vector3.up, out _, standHeight - crouchHeight, ~0, QueryTriggerInteraction.Ignore);
    }
}
