/**
 * Manajemen Data Lokal + Sinkronisasi Google Sheet & Google Drive
 */
import { STORAGE_KEYS } from './config.js';
import { getTodayIsoDate } from './finance.js';

let partners = [];
let sessions = [];
let serverConfigured = false;

export function getPartners() {
  return partners;
}

export function getSessions() {
  return sessions;
}

export function setPartners(list) {
  partners = Array.isArray(list) ? list : [];
}

export function setSessions(list) {
  sessions = Array.isArray(list) ? list : [];
}

export function isServerConfigured() {
  return serverConfigured;
}

export function getCloudUrl() {
  return localStorage.getItem(STORAGE_KEYS.CLOUD_URL) || '';
}

export function getSheetUrl() {
  return localStorage.getItem(STORAGE_KEYS.SHEET_URL) || '';
}

export function hasCloudConnection() {
  return serverConfigured || Boolean(getCloudUrl());
}

export function loadLocalState() {
  try {
    const rawP = localStorage.getItem(STORAGE_KEYS.PARTNERS);
    const rawS = localStorage.getItem(STORAGE_KEYS.SESSIONS);
    partners = rawP ? JSON.parse(rawP) : [];
    sessions = rawS ? JSON.parse(rawS) : [];
    if (!Array.isArray(partners)) partners = [];
    if (!Array.isArray(sessions)) sessions = [];
  } catch {
    partners = [];
    sessions = [];
  }
}

export function saveLocalState() {
  localStorage.setItem(STORAGE_KEYS.PARTNERS, JSON.stringify(partners));
  localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
}

export async function checkServerSyncConfig() {
  try {
    const res = await fetch('/api/sync?check=1');
    if (res.ok) {
      const data = await res.json();
      serverConfigured = Boolean(data.configuredOnServer);
    }
  } catch {
    serverConfigured = false;
  }
  return serverConfigured;
}

export async function syncWithCloud(mode = 'push', onStatusChange, onToast) {
  const localUrl = getCloudUrl();
  if (!serverConfigured && !localUrl) return { ok: false, reason: 'unconfigured' };

  onStatusChange?.('syncing');

  const headers = { 'Content-Type': 'application/json' };
  if (localUrl) headers['x-gas-url'] = localUrl;

  try {
    if (mode === 'pull') {
      const res = await fetch('/api/sync', { method: 'GET', headers });
      const data = await res.json();

      if (data.status === 'success' && data.state) {
        setPartners(data.state.partners);
        setSessions(data.state.sessions);
        saveLocalState();
        if (data.sheetUrl) localStorage.setItem(STORAGE_KEYS.SHEET_URL, data.sheetUrl);
        onStatusChange?.('connected');
        onToast?.('Data Dimuat', 'Data terbaru dari Google Sheet & Drive berhasil disinkronkan.', 'success');
        return { ok: true, pulled: true };
      }

      if (data.status === 'empty') {
        onStatusChange?.('connected');
        return await syncWithCloud('push', onStatusChange, onToast);
      }

      throw new Error(data.message || 'Gagal membaca data cloud.');
    }

    // Mode push (pastikan accNumber & accName selalu terisi agar terbaca di Google Sheet)
    const normalizedPartners = partners.map((p) => ({
      ...p,
      accNumber: p.accNumber || p.accountNumber || '',
      accName: p.accName || p.accountName || '',
    }));

    const payload = {
      action: 'push',
      state: {
        partners: normalizedPartners,
        sessions,
        lastUpdated: new Date().toISOString(),
      },
    };

    const res = await fetch('/api/sync', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (data.status === 'success') {
      if (data.sheetUrl) localStorage.setItem(STORAGE_KEYS.SHEET_URL, data.sheetUrl);
      onStatusChange?.('connected');
      onToast?.('Tersimpan di Cloud', 'Data otomatis tersimpan ke Google Sheet & Drive.', 'success');
      return { ok: true };
    }

    throw new Error(data.message || 'Gagal menyimpan ke cloud.');
  } catch (err) {
    onStatusChange?.('error');
    onToast?.('Sinkronisasi Gagal', err.message || 'Periksa koneksi atau URL Apps Script.', 'warning');
    return { ok: false, error: err };
  }
}

export function exportBackupJson() {
  const payload = {
    company: 'PT Antik Jaya Putra — LOKA',
    exportedAt: new Date().toISOString(),
    partners,
    sessions,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Backup_LOKA_${getTodayIsoDate()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseRestoreJsonFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (Array.isArray(parsed.partners) && Array.isArray(parsed.sessions)) {
          resolve(parsed);
        } else {
          reject(new Error('Struktur JSON tidak valid.'));
        }
      } catch {
        reject(new Error('File bukan JSON yang valid.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file.'));
    reader.readAsText(file);
  });
}
