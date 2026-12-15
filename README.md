# Rumah Kita v2 — Twilight Plum Home Hub (PWA)

Aplikasi web progresif (**PWA**) pengurusan rumah tangga untuk pasangan (*Wifey* & *Husband*) bertema **Twilight Plum** dengan storan peribadi **Google Sheets + Google Drive**, enjin **Smart Sync**, dan notifikasi **Telegram Bot**.

## Ciri Utama

- **100% UI/UX Twilight Plum & 5-Slot Bottom Nav:** `Home`, `Family`, `Center FAB (7 Modul)`, `Organise`, dan `Settings` — lengkap 3 mod malam (`Twilight Plum`, `3AM Ultra-Dim`, `Soft Dusk`).
- **Penukar Identiti Pasangan:** *"Who's using the tracker?"* (`I'm Wifey` Pastel Blue · `I'm Husband` Sage Green) khusus per peranti tanpa mengubah tema latar.
- **Our Calendar + Quick Mark:** Mod `Off / Work / Day off / Vacation` dengan navigasi mana-mana bulan/tahun, ringkasan bulanan, serta 7-Day Couple Roster Strip di skrin Home.
- **Organise 4 Sub-Tab:**
  - **Lists:** Auto-sync `Home Stock → Groceries` apabila `qty ≤ min` (termasuk 1-tap `✓ Beli (+2)`), `Daily tasks`, dan `Goals` dengan *tick-to-bottom*.
  - **Money:** Ringkasan bulanan RM (`Money in`, `Going out`, `Balance`) selari terus dengan Home.
  - **Bills:** Bil berkala dengan status `Paid / Unpaid` (bil belum bayar disuap ke `Next Up`).
  - **Vehicles:** Rekod servis berkala & tarikh luput roadtax/insurans.
- **Lampiran Resit & Dokumen (Google Drive):** Pemampatan imej automatik di pelayar, muat naik gambar/PDF ≤10MB terus ke folder peribadi `Rumah Kita / Attachments`, dan pemerhati *Lightbox* dalam app.
- **Smart Sync & Luar Talian:** *Local cache* + *Optimistic UI* + baris gilir luar talian + semakan versi ringan ~7 saat apabila aktif & tarik segera pada `visibilitychange`.
- **Notifikasi Telegram Bot:** Makluman segera ke group pasangan apabila rekod dikemas kini serta peringatan pagi automatik (`sendDailyReminders`) untuk bil & kenderaan.
- **Privasi Sifar Data dalam Repo:** Tiada data peribadi, PIN, atau token disimpan di GitHub. Semua rahsia di Apps Script `ScriptProperties` dan konfigurasi pengguna di `localStorage` peranti sahaja.

## Struktur Fail

```text
rumah-kita-app/
├── .nojekyll               # Untuk GitHub Pages
├── index.html              # PWA Utama
├── manifest.webmanifest    # Konfigurasi Installable PWA
├── sw.js                   # Service Worker (cache shell + luar talian)
├── css/
│   ├── tokens.css          # Token Twilight Plum + 3 mod + WCAG AA/AAA
│   ├── app.css             # Gaya teras Twilight Plum & responsif mudah alih
│   └── production.css      # Lock/Connect Gate, Sync Pill, Lampiran & Lightbox
├── js/
│   ├── config.js           # Utiliti tarikh, data demo/empty & Setup Link
│   ├── storage.js          # Cache setempat, baris gilir luar talian & mampatan imej
│   ├── sync.js             # Enjin Smart Sync & klien Apps Script (text/plain JSON POST)
│   ├── ui-modals.js        # Gate, Settings sambungan/Telegram & pemerhati Lightbox
│   └── app.js              # Logik aplikasi utama
├── assets/                 # Aset WebP Twilight Plum & ikon PWA (192/512/maskable/apple-touch)
├── apps-script/
│   └── Code.gs             # Backend Google Apps Script (11 tab Sheet + Drive + Telegram Bot)
└── SETUP-GUIDE.md          # Panduan setup lengkap Bahasa Melayu (~2 minit)
```

## Mula Pantas

Rujuk **[SETUP-GUIDE.md](./SETUP-GUIDE.md)** untuk panduan pemasangan Google Sheets, Apps Script, Telegram Bot, GitHub Pages, dan 1-Tap Setup Link (~2 minit).
