# LOKA Admin Command Center — PT Antik Jaya Putra

Dashboard operasional admin LOKA berbasis **AdminLTE v4**, siap deploy ke **Netlify**, responsif untuk **Windows Desktop** dan **HP**, serta terhubung otomatis ke **Google Sheet** dan **Google Drive**.

## Struktur Kode
- `public/index.html` — Layout AdminLTE v4 (Sidebar, Navbar, KPI, Tab, Modal)
- `public/css/loka-admin.css` — Tema LOKA yang nyaman di mata (Light & Dark Mode)
- `public/js/config.js` — Katalog layanan & slot waktu
- `public/js/finance.js` — Perhitungan bagi hasil, PPh 21 (2,5%), dan MDR QRIS (0,7%)
- `public/js/storage.js` — Penyimpanan lokal & sinkronisasi cloud
- `public/js/ui.js` — Rendering tabel, matriks jadwal, slip, & WA generator
- `public/js/app.js` — Controller event & modal
- `netlify/functions/sync.js` — Netlify Function Proxy ke Google Apps Script (`/api/sync`, bebas CORS)
- `netlify.toml` — Konfigurasi publish & redirect API Netlify
- `google-apps-script/Code.gs` — Script database otomatis ke Google Sheet & Google Drive

## Cara Setup Google Sheet & Google Drive
1. Buka [script.google.com](https://script.google.com) dengan akun Google Anda, buat **Project Baru**.
2. Salin seluruh isi file `google-apps-script/Code.gs` ke editor Apps Script, lalu **Save**.
3. Klik **Deploy → New Deployment → Web App**:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Salin **Web App URL** yang muncul.
   - Script otomatis membuat folder `LOKA_Admin_Command_Center_PT_Antik_Jaya_Putra` berisi file **Google Sheet** (`LOKA_Admin_Database`) dan backup **JSON** di Google Drive.

## Cara Deploy ke Netlify
1. Push repository ini ke GitHub, lalu buka [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project**.
2. Pilih repository GitHub Anda (`Publish directory: public`, `Functions directory: netlify/functions` — otomatis terbaca dari `netlify.toml`).
3. Masuk ke **Site configuration → Environment variables → Add a variable**:
   - Key: `GAS_WEBHOOK_URL`
   - Value: *(tempel Web App URL dari Google Apps Script)*
4. Klik **Trigger deploy**. Setelah aktif, aplikasi bisa diakses dari **Windows Desktop** maupun **HP** dengan data langsung tersinkronisasi.
