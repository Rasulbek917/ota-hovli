# Unity skriptlari: qanday ulanadi

Bu skriptlar **Unity** loyihasi uchun. Hozirgi "Ota Hovli" o'yini brauzerda (Three.js) ishlaydi,
unda shu mexanika alohida yozilgan (`src/vahima.js`), bu fayllar unga ulanmaydi.

## 1. Fayllar

| Fayl | Qayerga qo'yiladi |
|---|---|
| `Umumiy.cs` | hech qayerga (yordamchi turlar) |
| `VillageStateManager.cs` | bo'sh `Qishloq` obyekti |
| `SuspicionSystem.cs` | o'sha `Qishloq` obyekti |
| `GameUI.cs` | o'sha `Qishloq` obyekti |
| `CombatAndLootSystem.cs` | `Player` |
| `StealthSystem.cs` | `Player` (CharacterController bilan) |
| `CompanionAI.cs` | hamroh (NavMeshAgent bilan) |
| `NPCController.cs` | har bir qishloq odami (NavMeshAgent + Collider) |
| `HouseDoorSystem.cs` | har bir uy eshigi |

Hammasini `Assets/Scripts/` ichiga ko'chiring.

## 2. NavMesh

1. Package Manager → **AI Navigation** ni o'rnating.
2. Yer obyektiga `NavMeshSurface` qo'shing → **Bake**.
3. Har bir eshikka `NavMeshObstacle` qo'shing va **Carve** ni yoqing. Eshik o'z-o'zidan bake ichiga
   kirmasligi kerak (eshikni alohida qatlamga qo'yib, NavMeshSurface'dan chiqarib tashlang).

## 3. Eshik

- `Front Point` — eshik **tashqarisidagi** bo'sh nuqta.
- `Interior Points` — uy ichidagi 3–4 ta burchak.
- `Hinge` — eshik tabaqasining oshiq-moshig'i.
- `Door Health` — `Max Door Health` = 100. Oddiy odam 6, qurolchi 12 zarar beradi.

## 4. NPC

- `Npc Name` va `Role` ni har biriga bering. `Qurolchi` avtomatik 2 baravar kuchli va boyroq.
- `Weapon Visual` — qurolchining qo'lidagi bolg'a.
- `Calm Points` — tinch paytda aylanadigan nuqtalar.
- `Obstacles` qatlamidan NPC va Player qatlamini olib tashlang (faqat devor va eshik qolsin).
- Animator (ixtiyoriy): `Speed` (float), `Attack` (trigger), `Down` (bool), `Crouch` (bool).

## 5. Rais

Yerto'laga rais obyektini qo'ying va `VillageStateManager → Rais Hostage` ga ulang.
Qamash paytida koddan chaqiring:

```csharp
VillageStateManager.Instance.ImprisonRais(raisTransform);
```

Yoki sinash uchun Inspector'da `Is Rais Imprisoned` ni belgilang.

## Tugmalar

`E` qulf/eshik · `F` pul olish yoki cho'ntak kesish · `G` yoki chap tugma urish · `C` pusish
