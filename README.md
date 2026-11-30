# DREA Control — local website for DirectionalRecoveryEA

Ye website **sirf tumhare Mac pe** (`http://127.0.0.1:3000`) chalti hai. Isse tum MT5 mein chal rahe
DirectionalRecoveryEA ko live dekh aur control kar sakte ho:

- Account: balance, equity, floating, DD %, aaj ka realized profit, margin level
- Har pair (XAUUSD, EURJPY, …): signal, basket, basket TP, BE price, agla recovery / pyramid level
- Mode per pair: **RUN** / **FINISH** (current basket poora hoga, naya SEED nahi) / **HALT** (koi naya order nahi)
- Settings live badalna: lots, favour distance, recovery distances, multiplier, trailing, max recovery, min profit, DD Guard
- Positions close karna: ek position, ek pair ki basket (+HALT), ya emergency "sab close" (+HALT)

## Kaise kaam karta hai

```
Website (Next.js, Mac)  <-- files -->  MQL5/Files/drea/  <-->  DREA_Bridge (MT5 service)  <-->  EA v2.04 (charts)
```

- `DREA_Bridge` har 0.5 s `drea/state.json` likhta hai, aur `drea/cmd/*.req` commands chalata hai.
- EA v2.04 website wali settings terminal **Global Variables** (`DREA_CTL_<SYMBOL>_<KEY>`) se padhta hai.
  Ye EA inputs ke upar lagti hain. "↺" ya "Sab EA inputs pe wapas" dabane se override hat jaata hai.

## Setup (ek baar)

1. **MT5 mein compile karo** (MetaEditor, F7):
   - `Experts/DirectionalRecoveryEA_v2_03.mq5` (andar version 2.04 hai)
   - `Services/DREA_Bridge.mq5`
2. **Bridge chalu karo:** MT5 Navigator → Services → `DREA_Bridge` pe right-click → Add Service → OK.
   (Ek hi baar add karna; do instance mat chalana.)
3. **Node.js** chahiye (v20+). Terminal mein `node -v` se check karo. Nahi hai toh https://nodejs.org se LTS install karo.
4. Is folder mein terminal kholo:
   ```bash
   npm install
   cp .env.local.example .env.local
   ```
5. **MT5 Files folder ka path** `.env.local` mein daalo (agar app khud na dhundh paaye):
   - MT5 → **File → Open Data Folder** → `MQL5` → `Files`
   - Finder mein `Files` folder pe right-click karte waqt **Option** dabaye rakho → **Copy "Files" as Pathname**
   - `.env.local` mein: `MT5_FILES_DIR=/Users/<tum>/Library/Application Support/.../MQL5/Files`
6. Chalao:
   ```bash
   npm run dev
   ```
   Browser mein kholo: **http://127.0.0.1:3000**

Roz use ke liye `npm run build` ek baar, phir `npm start` (tez chalta hai).

## Safety (EA v2.04)

- **🔒 locked**: preset mein `CFG_LockSymbol` hai, toh EA sirf usi symbol pe chalega. Chart ka symbol badla toh EA band ho jayega.
- **HALT se shuru**: NAS100 preset `CFG_StartMode=2` ke saath aata hai, toh jab tak website pe RUN nahi dabaoge, koi trade nahi hoga. RUN dabane pe confirm poocha jayega.
- **SAFETY STOP**: recovery distance spread ke 10 guna se kam ho, ya favour/trailing distance spread se kam ho, toh EA naye order nahi lega.

## Dhyan rakhne wali baatein

- Ye **real account** pe asli trades band karta hai. Close buttons do baar click maangte hain.
- "Basket close" aur "Emergency" us pair ko **HALT** kar dete hain, taaki EA turant naya SEED na khole.
  Dobara chalana ho toh mode **RUN** dabao.
- Header mein "Bridge ruka" dikhe → MT5 band hai ya DREA_Bridge service ruki hai.
- Website sirf `127.0.0.1` pe sunti hai, aur dusri websites se aane wali requests block karti hai.
- Settings badalne pe validation bridge karta hai (jaise multiplier 1.0–3.0, max recovery 1–20).
