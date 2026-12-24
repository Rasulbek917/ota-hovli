// Umumiy.cs — hamma skriptlar ishlatadigan kichik turlar va yordamchilar.
using System.Collections.Generic;
using UnityEngine;

/// <summary>Har bir NPC o'zining kimligini shu orqali biladi.</summary>
public enum NPCRole { OddiyAholi, Qurolchi, Ayol, Erkak }

/// <summary>Zarba yeyishi mumkin bo'lgan har qanday narsa: NPC, bosh qahramon, hamroh.</summary>
public interface IDamageable
{
    bool Alive { get; }
    Transform Body { get; }
    void TakeDamage(float amount, Transform from);
}

/// <summary>Tugmalar: eski (Input Manager) va yangi (Input System) sozlamada ham ishlaydi.</summary>
public static class Tugma
{
    public static bool Bosildi(KeyCode key)
    {
#if ENABLE_LEGACY_INPUT_MANAGER
        return Input.GetKeyDown(key);
#elif ENABLE_INPUT_SYSTEM
        var control = Topish(key);
        return control != null && control.wasPressedThisFrame;
#else
        return false;
#endif
    }

#if !ENABLE_LEGACY_INPUT_MANAGER && ENABLE_INPUT_SYSTEM
    static UnityEngine.InputSystem.Controls.ButtonControl Topish(KeyCode key)
    {
        var kb = UnityEngine.InputSystem.Keyboard.current;
        var mouse = UnityEngine.InputSystem.Mouse.current;
        if (key == KeyCode.Mouse0) return mouse?.leftButton;
        if (kb == null) return null;
        switch (key)
        {
            case KeyCode.E: return kb.eKey;
            case KeyCode.F: return kb.fKey;
            case KeyCode.G: return kb.gKey;
            case KeyCode.C: return kb.cKey;
            default: return null;
        }
    }
#endif
}

/// <summary>Animator parametrlari bo'lsa ishlatadi, bo'lmasa jim o'tadi. Ro'yxat bir marta o'qiladi (xotira tejaladi).</summary>
public sealed class Harakat
{
    private readonly Animator animator;
    private HashSet<string> names;

    public Harakat(Animator animator) { this.animator = animator; }

    private bool Has(string name)
    {
        if (animator == null || !animator.isActiveAndEnabled || animator.runtimeAnimatorController == null) return false;
        if (names == null)
        {
            names = new HashSet<string>();
            foreach (var parameter in animator.parameters) names.Add(parameter.name);
        }
        return names.Contains(name);
    }

    public void Son(string name, float value) { if (Has(name)) animator.SetFloat(name, value); }
    public void Belgi(string name, bool value) { if (Has(name)) animator.SetBool(name, value); }
    public void Ishga(string name) { if (Has(name)) animator.SetTrigger(name); }
}

/// <summary>Ko'rish: masofa, burchak va devor tekshiruvi.</summary>
public static class Korish
{
    public static bool Koradi(Transform viewer, Transform target, float distance, float angle, float eyeHeight, float targetHeight, LayerMask obstacles)
    {
        if (viewer == null || target == null) return false;
        Vector3 eye = viewer.position + Vector3.up * eyeHeight;
        Vector3 point = target.position + Vector3.up * targetHeight;
        Vector3 direction = point - eye;
        if (direction.magnitude > distance) return false;
        Vector3 flat = new Vector3(direction.x, 0f, direction.z);
        if (flat.sqrMagnitude > 0.01f && Vector3.Angle(viewer.forward, flat) > angle * 0.5f) return false;
        // devor yoki yopiq eshik to'sib tursa ko'rmaydi
        if (Physics.Linecast(eye, point, out RaycastHit hit, obstacles, QueryTriggerInteraction.Ignore))
            return hit.transform == target || hit.transform.IsChildOf(target);
        return true;
    }
}
