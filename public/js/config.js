/**
 * Konfigurasi & Katalog Layanan LOKA — PT Antik Jaya Putra
 */

export const ADMIN_WA = '6285742015477';

export const STORAGE_KEYS = {
  PARTNERS: 'loka_admin_partners_v1',
  SESSIONS: 'loka_admin_sessions_v1',
  CLOUD_URL: 'loka_admin_gdrive_webhook_v1',
  SHEET_URL: 'loka_admin_gsheet_url_v1',
  THEME: 'lte-theme',
};

export const TIME_SLOTS = ['13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];

export const SESSION_STATUSES = [
  'Antrean Verifikasi',
  'Terjadwal',
  'Berlangsung',
  'Selesai (Logbook OK)',
  'Batal <3 Jam (Mitra 50%)',
  'User No-Show (Mitra 100%)',
  'Kode Merah (Red Flag)',
];

export const SERVICE_CATALOG = {
  temancerita: {
    key: 'temancerita',
    name: 'LOKA Teman Cerita',
    shortName: 'Teman Cerita',
    price: 39000,
    mitraPct: 0.60,
    lokaPct: 0.40,
    ratioLabel: '60% / 40%',
    isConsult: false,
    badgeClass: 'text-bg-primary',
  },
  temanberbagi: {
    key: 'temanberbagi',
    name: 'LOKA Teman Berbagi',
    shortName: 'Teman Berbagi',
    price: 69000,
    mitraPct: 0.65,
    lokaPct: 0.35,
    ratioLabel: '65% / 35%',
    isConsult: false,
    badgeClass: 'text-bg-warning',
  },
  konsultasi_t1: {
    key: 'konsultasi_t1',
    name: 'Konsultasi Tier 1 (Konselor Muda)',
    shortName: 'Konsultasi T1',
    price: 100000,
    mitraPct: 0.70,
    lokaPct: 0.30,
    ratioLabel: '70% / 30%',
    isConsult: true,
    badgeClass: 'text-bg-info',
  },
  konsultasi_t2: {
    key: 'konsultasi_t2',
    name: 'Konsultasi Tier 2 (Mentor Ahli)',
    shortName: 'Konsultasi T2',
    price: 250000,
    mitraPct: 0.70,
    lokaPct: 0.30,
    ratioLabel: '70% / 30%',
    isConsult: true,
    badgeClass: 'text-bg-secondary',
  },
  konsultasi_t3: {
    key: 'konsultasi_t3',
    name: 'Konsultasi Tier 3 (Psikolog SIPP)',
    shortName: 'Konsultasi T3',
    price: 350000,
    mitraPct: 0.70,
    lokaPct: 0.30,
    ratioLabel: '70% / 30%',
    isConsult: true,
    badgeClass: 'text-bg-success',
  },
};

export const TAB_TITLES = {
  ops: 'Operasional & Antrean',
  schedule: 'Jadwal & Mitra',
  payout: 'Rekap Insentif',
  wa: 'WA & Kode Merah',
  settings: 'Pengaturan',
};
