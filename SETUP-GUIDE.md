# Panduan Setup Rumah Kita v2 (~2 Minit)

Panduan langkah demi langkah untuk menyambungkan **Rumah Kita** ke **Google Sheets + Google Drive + Telegram Bot** milik anda sendiri dan menerbitkannya di **GitHub Pages** secara percuma — dengan **sifar data peribadi dalam repo GitHub**.

---

## Ringkasan Seni Bina (Privasi 100% Milik Anda)

- **GitHub Pages:** Hanya memuatkan fail statik PWA (`index.html`, CSS, JS, ikon). Tiada data keluarga, tiada PIN, tiada token Telegram disimpan di GitHub.
- **Google Sheets (11 tab):** Semua jadual kerja, pelan, tugasan, stok rumah, matlamat, kewangan RM, bil, dan kenderaan disimpan dalam fail Google Sheet milik anda.
- **Google Drive:** Lampiran resit gambar & bil PDF (≤10MB) disimpan secara peribadi dalam folder `Rumah Kita / Attachments` milik anda.
- **Google Apps Script:** Jambatan selamat berkunci **PIN Rahsia** + penghantar notifikasi **Telegram Bot**.

---

## Langkah 1 — Sediakan Google Sheet & Apps Script (1 Minit)

1. Buka [sheets.new](https://sheets.new) untuk cipta satu fail Google Sheet baharu dan namakannya **`Rumah Kita`**.
2. Di menu atas, klik **Extensions → Apps Script**.
3. Padam semua kod contoh dalam `Code.gs`, kemudian salin & tampal keseluruhan kandungan fail **`apps-script/Code.gs`** dari folder projek ini.
4. Klik ikon **Save** (💾).

### Tetapkan PIN Rahsia & Telegram Bot (Script Properties)
> **Penting:** Jangan tulis PIN atau Token dalam kod — simpan di **Script Properties** sahaja!

1. Di bar sisi kiri Apps Script, klik **Project Settings** (ikon gear ⚙️).
2. Skrol ke bahagian **Script Properties** → klik **Add script property** dan masukkan:
   - `APP_PIN` → PIN rahsia pilihan anda berdua (contoh: `246810` atau gabungan huruf & nombor).
   - `TELEGRAM_BOT_TOKEN` *(opsyenal, untuk notifikasi Telegram)* → Token bot dari `@BotFather`.
   - `TELEGRAM_CHAT_ID` *(opsyenal, untuk notifikasi Telegram)* → Chat ID group berdua anda.
3. Klik **Save script properties**.

### Inisialisasi 11 Tab Sheet & Folder Google Drive
1. Kembali ke tab **Editor** (`< >`).
2. Pada menu lungsur fungsi di bar atas, pilih **`initRumahKita`** → klik **Run**.
3. Kali pertama dijalankan, Google akan minta kebenaran (*Review permissions → Advanced → Go to ... (unsafe) → Allow*) — ini adalah skrip milik akaun Google anda sendiri.
4. Semak semula Google Sheet anda: kesemua **11 tab** (`Meta`, `Settings`, `Calendar`, `Plans`, `DailyTasks`, `HomeStock`, `Goals`, `Money`, `Bills`, `Vehicles`, `Attachments`) serta folder Drive **`Rumah Kita / Attachments`** telah dicipta secara automatik!

### Deploy sebagai Web App
1. Klik butang biru **Deploy → New deployment** di penjuru kanan atas.
2. Klik ikon gear di sebelah *Select type* → pilih **Web app**.
3. Tetapkan:
   - **Description:** `Rumah Kita v2`
   - **Execute as:** `Me` (akaun Google anda)
   - **Who has access:** `Anyone` *(selamat — semua permintaan data dikunci oleh `APP_PIN`)*
4. Klik **Deploy** → salin **Web app URL** yang berakhir dengan `/exec`.

---

## Langkah 2 — Sediakan Telegram Bot & Peringatan Pagi (1 Minit)

1. Buka Telegram dan cari **`@BotFather`**.
2. Hantar `/newbot`, beri nama (cth: `Rumah Kita Bot`) dan username (cth: `rumah_kita_keluarga_bot`). Salin **Bot Token** yang diberikan.
3. Cipta satu **Group Telegram** antara anda, pasangan, dan bot tersebut (masukkan bot ke dalam group).
4. Hantar satu mesej ringkas dalam group (cth: `hi`), kemudian buka pautan ini di pelayar (ganti `<TOKEN>` dengan token anda):
   ```text
   https://api.telegram.org/bot<TOKEN>/getUpdates
   ```
5. Cari nilai `"chat":{"id":-100xxxxxxxxxx}` (atau nombor negatif `-xxxxxxxxx`) — itulah **`TELEGRAM_CHAT_ID`** anda.
6. Pastikan `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID` sudah disimpan di **Apps Script → Project Settings → Script Properties**.
7. Untuk **peringatan pagi automatik jam 8:00 AM** (bil belum bayar + servis/roadtax kenderaan + pelan hari ini + groceries rendah):
   - Di Apps Script Editor, pilih fungsi **`installDailyReminderTrigger`** → klik **Run** sekali sahaja.
   - Untuk uji segera, pilih **`testTelegramFromEditor`** → klik **Run**, atau tekan butang **Uji Notifikasi Telegram** dalam tab *Settings* app!

---

## Langkah 3 — Host Percuma di GitHub Pages

1. Cipta satu repositori baharu di GitHub (contoh: `rumah-kita`), boleh **Public** atau **Private** (jika pelan GitHub Pro) — kod ini mengandungi **0 data peribadi**.
2. Muat naik atau `git push` keseluruhan isi folder **`rumah-kita-app/`** ke branch `main` (pastikan fail `index.html`, `.nojekyll`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `assets/` berada di root repo).
3. Di GitHub repo: buka **Settings → Pages**.
4. Di bawah *Build and deployment*:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)` → klik **Save**.
5. Tunggu ~1 minit. App anda kini aktif di `https://<username>.github.io/rumah-kita/`.

---

## Langkah 4 — Sambung App & Kongsi 1-Tap Setup Link dengan Pasangan

1. Buka pautan GitHub Pages di telefon anda (Chrome Android / Safari iOS).
2. Pada skrin **Selamat Pulang (Lock / Connect Gate)**:
   - Tampal **Web app URL** (`/exec`) dan **PIN Rahsia** anda.
   - Tekan **Sambung & Buka Rumah Kita**.
3. **Pasang ke Home Screen (PWA):**
   - **iOS (Safari):** Tekan ikon **Share** → **Add to Home Screen**.
   - **Android (Chrome):** Tekan menu **⋮** → **Add to Home screen / Install app**.
4. **Untuk pasangan anda (1-Tap Setup Link):**
   - Buka tab **Settings → Google Sheets & Drive** → tekan **🔗 Salin Setup Link 1-Tap (Untuk Pasangan)**.
   - Hantar pautan itu ke WhatsApp/Telegram pasangan.
   - Sebaik pasangan mengetik pautan tersebut, app akan terus menyimpan URL + PIN ke telefon mereka, membersihkan hash `#setup=...` daripada bar alamat secara automatik, dan terus menyegerakkan semua data!
   - Pasangan hanya perlu ketik avatar di penjuru kanan atas dan pilih **I'm Wifey** atau **I'm Husband** pada telefon mereka.

---

## Penyelesaian Masalah Pantas

| Isu | Punca & Cara Selesai |
|---|---|
| *PIN_NOT_CONFIGURED* | Belum tetapkan `APP_PIN` dalam Apps Script → Project Settings → Script Properties. |
| *Jawapan Apps Script tidak sah* | Pastikan Deployment ditetapkan kepada **Who has access: Anyone** dan gunakan URL `/exec` (bukan `/dev`). |
| *Telegram tidak masuk* | Pastikan bot sudah dimasukkan ke dalam group, `TELEGRAM_CHAT_ID` termasuk tanda negatif `-`, dan cuba butang **Uji Notifikasi Telegram** di Settings. |
| *Kemaskini kod Apps Script* | Setiap kali anda sunting `Code.gs`, pergi ke **Deploy → Manage deployments → Edit (ikon pensel) → New version → Deploy** supaya URL `/exec` kekal sama. |
