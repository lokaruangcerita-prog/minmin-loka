/**
 * Perhitungan Keuangan & Helper Format
 */
import { SERVICE_CATALOG } from './config.js';

export function formatRupiah(val) {
  return 'Rp' + Math.round(Number(val) || 0).toLocaleString('id-ID');
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Hitung pembagian hasil sesi:
 * - Faktor 1.0: Selesai, User No-Show, Kode Merah
 * - Faktor 0.5: Batal <3 Jam
 * - PPh 21 (2,5%): Berlaku untuk layanan Konsultasi
 * - MDR QRIS (0,7%): Berlaku jika metode bayar QRIS
 */
export function calculateSessionSplit(session) {
  const svc = SERVICE_CATALOG[session.serviceKey] || SERVICE_CATALOG.temancerita;
  const status = session.status || '';

  let factor = 0;
  if (
    status === 'Selesai (Logbook OK)' ||
    status === 'User No-Show (Mitra 100%)' ||
    status === 'Kode Merah (Red Flag)'
  ) {
    factor = 1.0;
  } else if (status === 'Batal <3 Jam (Mitra 50%)') {
    factor = 0.5;
  }

  const gmv = svc.price * factor;
  const grossMitra = Math.round(gmv * svc.mitraPct);
  const pph21 = svc.isConsult ? Math.round(grossMitra * 0.025) : 0;
  const netMitra = grossMitra - pph21;
  const grossLoka = gmv - grossMitra;
  const mdrQris = session.payMethod === 'QRIS' ? Math.round(gmv * 0.007) : 0;
  const netLoka = grossLoka - mdrQris;

  return { svc, factor, gmv, grossMitra, pph21, netMitra, grossLoka, mdrQris, netLoka };
}
