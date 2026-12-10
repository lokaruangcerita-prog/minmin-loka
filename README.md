# LOKA Admin Command Center — PT Antik Jaya Putra

Dashboard operasional admin LOKA berbasis **AdminLTE v4**, siap deploy ke **Vercel**, responsif untuk **Windows Desktop** dan **HP**, serta terhubung otomatis ke **Google Sheet** dan **Google Drive**.

## Struktur Kode
- `public/index.html` — Layout AdminLTE v4 (Sidebar, Navbar, KPI, Tab, Modal)
- `public/css/loka-admin.css` — Tema LOKA yang nyaman di mata (Light & Dark Mode)
- `public/js/config.js` — Katalog layanan & slot waktu
- `public/js/finance.js` — Perhitungan bagi hasil, PPh 21 (2,5%), dan MDR QRIS (0,7%)
- `public/js/storage.js` — Penyimpanan lokal & sinkronisasi cloud
- `public/js/ui.js` — Rendering tabel, matriks jadwal, slip, & WA generator
- `public/js/app.js` — Controller event & modal
- `api/sync.js` — Vercel Serverless Proxy ke Google Apps Script (bebas CORS)
- `google-apps-script/Code.gs` — Script database otomatis ke Google Sheet & Google Drive

## Cara Setup Google Sheet & Google Drive
1. Buka [script.google.com](https://script.google.com) dengan akun Google Anda, buat **Project Baru**.
2. Salin seluruh isi file `google-apps-script/Code.gs` ke editor Apps Script, lalu **Save**.
3. Klik **Deploy → New Deployment → Web App**:
   - **Execute as:** Me
   - **Who has access:** Anyone
4. Salin **Web App URL** yang muncul.
   - Script otomatis membuat folder `LOKA_Admin_Command_Center_PT_Antik_Jaya_Putra` berisi file **Google Sheet** (`LOKA_Admin_Database`) dan backup **JSON** di Google Drive.

## Cara Deploy ke Vercel
1. Upload folder ini ke GitHub (atau langsung jalankan `vercel` CLI).
2. Di dashboard Vercel project Anda, masuk ke **Settings → Environment Variables**.
3. Tambahkan variable:
   - Name: `GAS_WEBHOOK_URL`
   - Value: *(tempel Web App URL dari langkah sebelumnya)*
4. Deploy. Setelah aktif, aplikasi bisa dibuka dari **Windows Desktop** maupun **HP** dengan data yang langsung tersinkronisasi.
