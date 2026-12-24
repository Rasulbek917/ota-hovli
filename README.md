# Ota Hovli

Qishloqdan boshlanadigan 3D hayot o'yini: otadan qolgan hovli va qarz, dehqonchilik, bozor, odamlar, hamroh va xavf-xatar. Three.js va Jolt Physics asosida, brauzerda va Android telefonda ishlaydi.

## Ishga tushirish

```
npm install
node server.js
```

Keyin brauzerda `http://localhost:5180` oching (Windows'da `OYNASH.bat` ham bo'ladi).

## AI suhbat

Odamlar bilan AI orqali gaplashish uchun o'yin boshida o'z kalitingizni kiritasiz. Kalitlar repoga qo'shilmaydi.

## Boshqa

- `python android/build.py --kalitsiz` — Android APK yig'adi.
- `node web-build.mjs` — internetga joylash uchun `dist/` papkasini tayyorlaydi (Vercel shundan foydalanadi).
- 3D modellar `models/src/` dagi Blender skriptlari bilan yasalgan, teksturalar Poly Haven (CC0), hayvon ovozlari Wikimedia Commons (`sounds/MANBA.txt`).
