/**
 * Entry Point & Event Controller — LOKA Admin Command Center
 */
import { ADMIN_WA, SERVICE_CATALOG, STORAGE_KEYS, TAB_TITLES } from './config.js';
import { calculateSessionSplit, escapeHtml, formatRupiah, getTodayIsoDate } from './finance.js';
import {
  checkServerSyncConfig,
  exportBackupJson,
  getCloudUrl,
  getPartners,
  getSessions,
  hasCloudConnection,
  loadLocalState,
  parseRestoreJsonFile,
  saveLocalState,
  setPartners,
  setSessions,
  syncWithCloud,
} from './storage.js';
import {
  getSlipTextCache,
  refreshAllViews,
  setSlipTextCache,
  showToast,
  updateCloudStatusUI,
  updateWaOutputText,
} from './ui.js';

const modals = {};
let currentSlipPartnerId = '';

function getModal(id) {
  if (!modals[id] && window.bootstrap?.Modal) {
    modals[id] = new window.bootstrap.Modal(document.getElementById(id));
  }
  return modals[id];
}

function persistAndSync(silentCloud = true) {
  saveLocalState();
  if (hasCloudConnection()) {
    syncWithCloud('push', updateCloudStatusUI, silentCloud ? null : showToast);
  }
}

// ==================== TAB NAVIGATION ====================
function switchTab(tabKey) {
  ['ops', 'schedule', 'payout', 'wa', 'settings'].forEach((key) => {
    const view = document.getElementById(`tabView-${key}`);
    const navBtn = document.getElementById(`navBtn-${key}`);
    if (view) view.classList.toggle('d-none', key !== tabKey);
    if (navBtn) navBtn.classList.toggle('active', key === tabKey);
  });

  if (tabKey === 'settings') {
    const input = document.getElementById('cloudWebhookInput');
    if (input) input.value = getCloudUrl();
  }

  const titleEl = document.getElementById('topbarPageTitle');
  if (titleEl && TAB_TITLES[tabKey]) titleEl.textContent = TAB_TITLES[tabKey];

  // Tutup sidebar otomatis di HP setelah memilih menu
  if (window.innerWidth < 992 && document.body.classList.contains('sidebar-open')) {
    document.body.classList.remove('sidebar-open');
    document.body.classList.add('sidebar-collapse');
  }
  refreshAllViews();
}

// ==================== THEME TOGGLE (LIGHT / DARK) ====================
function initThemeToggle() {
  const btn = document.getElementById('btnThemeToggle');
  const icon = document.getElementById('themeIcon');
  const applyIcon = (theme) => {
    if (!icon) return;
    icon.className = theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
  };

  const current = document.documentElement.getAttribute('data-bs-theme') || 'light';
  applyIcon(current);

  btn?.addEventListener('click', () => {
    const now = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-bs-theme', now);
    document.documentElement.style.colorScheme = now;
    localStorage.setItem(STORAGE_KEYS.THEME, now);
    applyIcon(now);
  });
}

// ==================== PARTNER MODAL ====================
function openPartnerModal(partnerId = '') {
  const form = document.getElementById('partnerForm');
  form.reset();
  document.getElementById('editPartnerId').value = partnerId;

  if (partnerId) {
    const p = getPartners().find((item) => item.id === partnerId);
    if (p) {
      document.getElementById('partnerModalTitle').textContent = 'Edit Mitra';
      document.getElementById('partnerName').value = p.name;
      document.getElementById('partnerStatus').value = p.status;
      document.getElementById('partnerCategoryKey').value = p.categoryKey;
      document.getElementById('partnerLicense').value = p.license || '';
      document.getElementById('partnerWa').value = p.wa;
      document.getElementById('partnerBank').value = p.bank || 'BCA';
      document.getElementById('partnerAccNumber').value = p.accNumber || p.accountNumber || '';
      document.getElementById('partnerAccName').value = p.accName || p.accountName || '';
      document.querySelectorAll('#partnerTopicsCheckboxes input[type="checkbox"]').forEach((cb) => {
        cb.checked = (p.topics || []).includes(cb.value);
      });
    }
  } else {
    document.getElementById('partnerModalTitle').textContent = 'Tambah Mitra';
  }
  getModal('partnerModal')?.show();
}

function handlePartnerSubmit(e) {
  e.preventDefault();
  const editId = document.getElementById('editPartnerId').value;
  const topics = Array.from(document.querySelectorAll('#partnerTopicsCheckboxes input:checked')).map((cb) => cb.value);
  const partners = [...getPartners()];

  const partnerObj = {
    id: editId || 'MITRA-' + Date.now().toString(36).toUpperCase(),
    name: document.getElementById('partnerName').value.trim(),
    status: document.getElementById('partnerStatus').value,
    categoryKey: document.getElementById('partnerCategoryKey').value,
    license: document.getElementById('partnerLicense').value.trim(),
    wa: document.getElementById('partnerWa').value.trim(),
    bank: document.getElementById('partnerBank').value,
    accNumber: document.getElementById('partnerAccNumber').value.trim(),
    accName: document.getElementById('partnerAccName').value.trim(),
    topics: topics.length ? topics : ['Kehidupan pribadi'],
  };

  if (editId) {
    const idx = partners.findIndex((p) => p.id === editId);
    if (idx !== -1) partners[idx] = partnerObj;
    showToast('Mitra Diperbarui', partnerObj.name, 'success');
  } else {
    partners.push(partnerObj);
    showToast('Mitra Ditambahkan', partnerObj.name, 'success');
  }

  setPartners(partners);
  persistAndSync(true);
  getModal('partnerModal')?.hide();
  refreshAllViews();
}

// ==================== SESSION MODAL ====================
function updateSessionPartnerDropdown(preselectId) {
  const svcKey = document.getElementById('sessServiceKey').value;
  const select = document.getElementById('sessMitraId');
  const currentVal = typeof preselectId === 'string' ? preselectId : select.value;

  const activePartners = getPartners().filter((p) => p.status === 'Aktif');
  const matching = activePartners.filter((p) => p.categoryKey === svcKey);
  const others = activePartners.filter((p) => p.categoryKey !== svcKey);

  select.innerHTML = '<option value="">-- Masuk Antrean (Belum Ditugaskan) --</option>';

  if (matching.length > 0) {
    const groupMatch = document.createElement('optgroup');
    groupMatch.label = 'Mitra Sesuai Kategori';
    matching.forEach((p) => groupMatch.appendChild(new Option(`${p.name} (${p.wa})`, p.id)));
    select.appendChild(groupMatch);
  }

  if (others.length > 0) {
    const groupOther = document.createElement('optgroup');
    groupOther.label = 'Mitra Aktif Kategori Lain';
    others.forEach((p) => {
      const catName = SERVICE_CATALOG[p.categoryKey]?.shortName || p.categoryKey;
      groupOther.appendChild(new Option(`${p.name} — ${catName}`, p.id));
    });
    select.appendChild(groupOther);
  }

  if (currentVal) select.value = currentVal;

  const selectedSvcName = SERVICE_CATALOG[svcKey]?.shortName || svcKey;
  document.getElementById('sessPartnerHelper').textContent =
    matching.length > 0
      ? `${matching.length} mitra aktif di kategori ${selectedSvcName}.`
      : activePartners.length > 0
        ? `Belum ada mitra di ${selectedSvcName}. Anda tetap bisa memilih mitra dari kategori lain di atas.`
        : 'Belum ada mitra aktif terdaftar.';

  const calc = calculateSessionSplit({
    serviceKey: svcKey,
    status: 'Selesai (Logbook OK)',
    payMethod: document.getElementById('sessPayMethod').value,
  });

  document.getElementById('sessFinancialPreview').innerHTML = `
    <div class="col-6 col-sm-3"><span class="text-body-secondary d-block">Tarif</span><strong class="num-tabular">${formatRupiah(calc.gmv)}</strong></div>
    <div class="col-6 col-sm-3"><span class="text-body-secondary d-block">Hak Kotor</span><strong class="num-tabular">${formatRupiah(calc.grossMitra)}</strong></div>
    <div class="col-6 col-sm-3"><span class="text-body-secondary d-block">PPh 21 (2,5%)</span><strong class="text-danger num-tabular">${formatRupiah(calc.pph21)}</strong></div>
    <div class="col-6 col-sm-3"><span class="text-body-secondary d-block">Net Mitra / LOKA</span><strong class="text-success num-tabular">${formatRupiah(calc.netMitra)}</strong> / <strong class="num-tabular">${formatRupiah(calc.netLoka)}</strong></div>
  `;
  checkFatigueGuard();
}

function checkFatigueGuard() {
  const mitraId = document.getElementById('sessMitraId').value;
  const date = document.getElementById('sessDate').value;
  const editId = document.getElementById('editSessionInternalId').value;
  const box = document.getElementById('sessFatigueGuardBox');
  if (!mitraId || !date) {
    box.classList.add('d-none');
    return;
  }
  const sameDayCount = getSessions().filter(
    (s) => s.mitraId === mitraId && s.date === date && s.id !== editId
  ).length;

  if (sameDayCount >= 4) {
    document.getElementById('sessFatigueGuardText').textContent =
      `Batas tercapai: ${sameDayCount}/4 sesi pada ${date}. Pilih mitra lain.`;
    box.classList.remove('d-none');
  } else {
    box.classList.add('d-none');
  }
}

function openSessionModal(sessionId = '') {
  const form = document.getElementById('sessionForm');
  form.reset();
  document.getElementById('editSessionInternalId').value = sessionId;

  const sessions = getSessions();
  if (sessionId) {
    const s = sessions.find((item) => item.id === sessionId);
    if (s) {
      document.getElementById('sessionModalTitle').textContent = `Edit Sesi (${s.code})`;
      document.getElementById('sessCode').value = s.code;
      document.getElementById('sessFullName').value = s.fullName;
      document.getElementById('sessNickname').value = s.nickname;
      document.getElementById('sessGender').value = s.gender;
      document.getElementById('sessUserWa').value = s.userWa;
      document.getElementById('sessCity').value = s.city || '';
      document.getElementById('sessDate').value = s.date;
      document.getElementById('sessTime').value = s.time;
      document.getElementById('sessMode').value = s.mode;
      document.getElementById('sessServiceKey').value = s.serviceKey;
      document.getElementById('sessTopic').value = s.topic;
      document.getElementById('sessUserNote').value = s.userNote || '';
      document.getElementById('sessPayMethod').value = s.payMethod;
      document.getElementById('sessPayStatus').value = s.payStatus;
      document.getElementById('sessStatus').value = s.status;
      document.getElementById('sessMeetLink').value = s.meetLink || '';
      updateSessionPartnerDropdown(s.mitraId || '');
    }
  } else {
    document.getElementById('sessionModalTitle').textContent = 'Job / Sesi Baru';
    document.getElementById('sessCode').value = `LOKA-${String(sessions.length + 1).padStart(3, '0')}`;
    document.getElementById('sessDate').value = getTodayIsoDate();
    updateSessionPartnerDropdown('');
  }
  getModal('sessionModal')?.show();
}

function handleSessionSubmit(e) {
  e.preventDefault();
  const editId = document.getElementById('editSessionInternalId').value;
  const mitraId = document.getElementById('sessMitraId').value;
  let status = document.getElementById('sessStatus').value;
  if (mitraId && status === 'Antrean Verifikasi') status = 'Terjadwal';

  const sessions = [...getSessions()];
  const sessionObj = {
    id: editId || 'SESS-' + Date.now().toString(36).toUpperCase(),
    code: document.getElementById('sessCode').value.trim().toUpperCase(),
    fullName: document.getElementById('sessFullName').value.trim(),
    nickname: document.getElementById('sessNickname').value.trim(),
    gender: document.getElementById('sessGender').value,
    userWa: document.getElementById('sessUserWa').value.trim(),
    city: document.getElementById('sessCity').value.trim(),
    date: document.getElementById('sessDate').value,
    time: document.getElementById('sessTime').value,
    mode: document.getElementById('sessMode').value,
    serviceKey: document.getElementById('sessServiceKey').value,
    topic: document.getElementById('sessTopic').value,
    userNote: document.getElementById('sessUserNote').value.trim(),
    payMethod: document.getElementById('sessPayMethod').value,
    payStatus: document.getElementById('sessPayStatus').value,
    status,
    mitraId,
    meetLink: document.getElementById('sessMeetLink').value.trim(),
    paidOut: false,
  };

  if (editId) {
    const idx = sessions.findIndex((s) => s.id === editId);
    if (idx !== -1) {
      sessionObj.paidOut = Boolean(sessions[idx].paidOut);
      sessions[idx] = sessionObj;
    }
    showToast('Sesi Diperbarui', sessionObj.code, 'success');
  } else {
    sessions.push(sessionObj);
    showToast('Sesi Ditambahkan', sessionObj.code, 'success');
  }

  setSessions(sessions);
  persistAndSync(true);
  getModal('sessionModal')?.hide();
  refreshAllViews();
}

// ==================== SLIP, CONFIRM & EXPORT ====================
function openSlipModal(partnerId) {
  const p = getPartners().find((item) => item.id === partnerId);
  if (!p) return;
  currentSlipPartnerId = partnerId;

  const valid = getSessions().filter((s) => s.mitraId === partnerId && calculateSessionSplit(s).factor > 0);
  let totalNet = 0;
  const lines = valid.map((s) => {
    const c = calculateSessionSplit(s);
    totalNet += c.netMitra;
    return `• ${s.code} (${s.date}) — ${c.svc.shortName}: ${formatRupiah(c.netMitra)}`;
  });

  const text =
    `*SLIP INSENTIF MITRA LOKA*\n` +
    `PT Antik Jaya Putra\n` +
    `Mitra: ${p.name}\n` +
    `Rekening: ${p.bank} ${p.accNumber || p.accountNumber || ''} a.n. ${p.accName || p.accountName || ''}\n` +
    `Sesi Valid: ${valid.length}\n` +
    `${lines.join('\n') || '• Belum ada sesi valid'}\n` +
    `*Total Net: ${formatRupiah(totalNet)}*`;

  setSlipTextCache(text);

  document.getElementById('slipModalBody').innerHTML = `
    <div class="p-3 rounded bg-body-tertiary border mb-3 small">
      <div><strong>Mitra:</strong> ${escapeHtml(p.name)}</div>
      <div><strong>Rekening:</strong> ${escapeHtml(p.bank)} ${escapeHtml(p.accNumber || p.accountNumber || '')} (a.n. ${escapeHtml(p.accName || p.accountName || '')})</div>
      <div><strong>Sesi Valid:</strong> ${valid.length} sesi</div>
    </div>
    <div class="list-group mb-3">
      ${
        valid.length
          ? valid
              .map((s) => {
                const c = calculateSessionSplit(s);
                return `<div class="list-group-item d-flex justify-content-between small"><span>${escapeHtml(s.code)} (${escapeHtml(s.date)}) &bull; ${escapeHtml(c.svc.shortName)}</span><strong class="text-success num-tabular">${formatRupiah(c.netMitra)}</strong></div>`;
              })
              .join('')
          : '<div class="list-group-item text-body-secondary small">Belum ada sesi valid.</div>'
      }
    </div>
    <div class="p-3 rounded text-white d-flex justify-content-between align-items-center" style="background-color: var(--loka-navy);">
      <span class="fw-semibold">Total Siap Transfer</span>
      <strong class="fs-5 text-warning num-tabular">${formatRupiah(totalNet)}</strong>
    </div>
  `;

  const cleanWa = (p.wa || '').replace(/[^0-9]/g, '').replace(/^0/, '62');
  document.getElementById('slipWaSendLink').href = `https://wa.me/${cleanWa || ADMIN_WA}?text=${encodeURIComponent(text)}`;
  getModal('slipModal')?.show();
}

function downloadSlipPdf() {
  const p = getPartners().find((item) => item.id === currentSlipPartnerId);
  if (!p) return;
  const jsPDF = window.jspdf?.jsPDF;
  if (!jsPDF) {
    showToast('Gagal', 'Library PDF belum termuat. Coba refresh halaman.', 'danger');
    return;
  }

  const valid = getSessions().filter((s) => s.mitraId === p.id && calculateSessionSplit(s).factor > 0);
  const svc = SERVICE_CATALOG[p.categoryKey] || SERVICE_CATALOG.temancerita;
  const today = getTodayIsoDate();
  const slipNo = `SLIP/LOKA/${today.replace(/-/g, '')}/${p.id.slice(-4)}`;

  let totalGmv = 0;
  let totalGross = 0;
  let totalPph = 0;
  let totalNet = 0;
  valid.forEach((s) => {
    const c = calculateSessionSplit(s);
    totalGmv += c.gmv;
    totalGross += c.grossMitra;
    totalPph += c.pph21;
    totalNet += c.netMitra;
  });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const margin = 16;
  const contentW = pageW - margin * 2;
  let y = 16;

  // Header Perusahaan (PT Antik Jaya Putra)
  doc.setFillColor(10, 34, 89);
  doc.rect(margin, y, 12, 12, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('L', margin + 4.3, y + 8);

  doc.setTextColor(10, 34, 89);
  doc.setFontSize(15);
  doc.text('PT ANTIK JAYA PUTRA', margin + 16, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('LOKA — Ruang untuk Didengar  |  Divisi Keuangan & Operasional', margin + 16, y + 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(10, 34, 89);
  doc.text('SLIP INSENTIF MITRA', pageW - margin, y + 5.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`No: ${slipNo}`, pageW - margin, y + 10.5, { align: 'right' });

  y += 16;
  doc.setDrawColor(10, 34, 89);
  doc.setLineWidth(0.8);
  doc.line(margin, y, pageW - margin, y);
  doc.setDrawColor(246, 157, 38);
  doc.setLineWidth(0.5);
  doc.line(margin, y + 1.4, pageW - margin, y + 1.4);

  // Kotak Info Mitra & Rekening
  y += 7;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(220, 227, 236);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 26, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Nama Mitra', margin + 4, y + 6.5);
  doc.text('Kategori', margin + 4, y + 13);
  doc.text('Tanggal Cetak', margin + 4, y + 19.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(`: ${p.name}`, margin + 30, y + 6.5);
  doc.text(`: ${svc.name} (${svc.ratioLabel})`, margin + 30, y + 13);
  doc.text(`: ${today}`, margin + 30, y + 19.5);

  const rightColX = margin + 98;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('Bank', rightColX, y + 6.5);
  doc.text('No. Rekening', rightColX, y + 13);
  doc.text('Atas Nama', rightColX, y + 19.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(`: ${p.bank || '-'}`, rightColX + 24, y + 6.5);
  doc.text(`: ${p.accNumber || p.accountNumber || '-'}`, rightColX + 24, y + 13);
  doc.text(`: ${p.accName || p.accountName || '-'}`, rightColX + 24, y + 19.5);

  // Tabel Rincian Sesi
  y += 33;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(10, 34, 89);
  doc.text(`RINCIAN SESI VALID (${valid.length} Sesi)`, margin, y);

  y += 3.5;
  doc.setFillColor(10, 34, 89);
  doc.rect(margin, y, contentW, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.text('No', margin + 3, y + 5.3);
  doc.text('Kode', margin + 12, y + 5.3);
  doc.text('Tanggal', margin + 36, y + 5.3);
  doc.text('Layanan', margin + 60, y + 5.3);
  doc.text('Hak Kotor', margin + 115, y + 5.3, { align: 'right' });
  doc.text('PPh 21', margin + 143, y + 5.3, { align: 'right' });
  doc.text('Net Mitra', pageW - margin - 3, y + 5.3, { align: 'right' });

  y += 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  if (valid.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada sesi berstatus valid pada periode ini.', margin + 4, y + 6);
    y += 10;
  } else {
    valid.forEach((s, idx) => {
      if (y > 245) {
        doc.addPage();
        y = 20;
      }
      const c = calculateSessionSplit(s);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentW, 7, 'F');
      }
      doc.setTextColor(30, 41, 59);
      doc.text(String(idx + 1), margin + 3, y + 4.8);
      doc.text(String(s.code || '-'), margin + 12, y + 4.8);
      doc.text(String(s.date || '-'), margin + 36, y + 4.8);
      doc.text(String(c.svc.shortName || '-'), margin + 60, y + 4.8);
      doc.text(formatRupiah(c.grossMitra), margin + 115, y + 4.8, { align: 'right' });
      doc.text(formatRupiah(c.pph21), margin + 143, y + 4.8, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.text(formatRupiah(c.netMitra), pageW - margin - 3, y + 4.8, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      y += 7;
    });
  }

  // Ringkasan Penerimaan & Potongan
  y += 6;
  doc.setDrawColor(220, 227, 236);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  const sumX = margin + 95;
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text('Total Omzet Sesi (GMV)', sumX, y);
  doc.text(formatRupiah(totalGmv), pageW - margin, y, { align: 'right' });

  y += 6;
  doc.text('Total Hak Kotor Mitra', sumX, y);
  doc.text(formatRupiah(totalGross), pageW - margin, y, { align: 'right' });

  y += 6;
  doc.text('Potongan PPh 21 (2,5%)', sumX, y);
  doc.setTextColor(185, 28, 28);
  doc.text(`- ${formatRupiah(totalPph)}`, pageW - margin, y, { align: 'right' });

  y += 5;
  doc.setFillColor(10, 34, 89);
  doc.roundedRect(sumX - 4, y, pageW - margin - sumX + 4, 11, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('TOTAL DITERIMA (NET)', sumX, y + 7.2);
  doc.setTextColor(246, 157, 38);
  doc.text(formatRupiah(totalNet), pageW - margin - 3, y + 7.2, { align: 'right' });

  // Tanda Tangan & Catatan
  y += 24;
  if (y > 260) {
    doc.addPage();
    y = 25;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Penerima,', margin + 15, y);
  doc.text('Disetujui oleh,', pageW - margin - 35, y);

  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(p.name, margin + 4, y);
  doc.text('Finance — PT Antik Jaya Putra', pageW - margin - 48, y);

  y += 10;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Dokumen ini diterbitkan secara elektronik oleh sistem LOKA Admin Command Center (pencairan rutin setiap hari Jumat).',
    margin,
    y
  );

  const safeName = (p.name || 'Mitra').replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`Slip_Insentif_LOKA_${safeName}_${today}.pdf`);
  showToast('PDF Diunduh', `Slip resmi ${p.name} berhasil disimpan.`, 'success');
}

function openConfirmDialog(title, message, onConfirm) {
  document.getElementById('confirmDialogTitle').textContent = title;
  document.getElementById('confirmDialogMessage').textContent = message;
  const btn = document.getElementById('confirmDialogActionBtn');
  btn.onclick = () => {
    getModal('confirmModal')?.hide();
    onConfirm();
  };
  getModal('confirmModal')?.show();
}

function exportPayoutCsv() {
  const partners = getPartners();
  const sessions = getSessions();
  const rows = [['Mitra', 'Bank', 'No Rekening', 'Atas Nama', 'Sesi Valid', 'Hak Bersih Net']];

  partners.forEach((p) => {
    const valid = sessions.filter((s) => s.mitraId === p.id && calculateSessionSplit(s).factor > 0);
    const net = valid.reduce((sum, s) => sum + calculateSessionSplit(s).netMitra, 0);
    rows.push([`"${p.name}"`, `"${p.bank}"`, `"${p.accNumber || p.accountNumber || ''}"`, `"${p.accName || p.accountName || ''}"`, valid.length, net]);
  });

  const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Rekap_Insentif_LOKA_${getTodayIsoDate()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('CSV Diunduh', 'Rekap pencairan berhasil diunduh.', 'success');
}

// ==================== EVENT WIRING ====================
function bindEvents() {
  // Navigasi tab sidebar
  ['ops', 'schedule', 'payout', 'wa', 'settings'].forEach((key) => {
    document.getElementById(`navBtn-${key}`)?.addEventListener('click', (e) => {
      e.preventDefault();
      switchTab(key);
    });
  });

  // Tombol tambah
  document.getElementById('btnTopAddPartner')?.addEventListener('click', () => openPartnerModal(''));
  document.getElementById('btnDirAddPartner')?.addEventListener('click', () => openPartnerModal(''));
  document.getElementById('btnTopAddSession')?.addEventListener('click', () => openSessionModal(''));

  // Form submit
  document.getElementById('partnerForm')?.addEventListener('submit', handlePartnerSubmit);
  document.getElementById('sessionForm')?.addEventListener('submit', handleSessionSubmit);

  // Form parameter perubahan
  document.getElementById('sessServiceKey')?.addEventListener('change', () => updateSessionPartnerDropdown());
  document.getElementById('sessPayMethod')?.addEventListener('change', () => updateSessionPartnerDropdown());
  document.getElementById('sessMitraId')?.addEventListener('change', checkFatigueGuard);
  document.getElementById('sessDate')?.addEventListener('change', checkFatigueGuard);

  // Filter & Search
  document.getElementById('searchActiveJob')?.addEventListener('input', refreshAllViews);
  document.getElementById('filterActiveService')?.addEventListener('change', refreshAllViews);
  document.getElementById('scheduleMatrixDate')?.addEventListener('change', refreshAllViews);
  document.getElementById('filterDirTier')?.addEventListener('change', refreshAllViews);

  // WA Generator
  document.getElementById('waGenSessionSelect')?.addEventListener('change', () => updateWaOutputText());
  document.getElementById('waGenTemplateSelect')?.addEventListener('change', () => updateWaOutputText());
  document.getElementById('btnCopyWa')?.addEventListener('click', () => {
    const out = document.getElementById('waGenOutput');
    navigator.clipboard?.writeText(out.value);
    showToast('Disalin', 'Teks pesan WA siap ditempel.', 'success');
  });

  // Slip & CSV
  document.getElementById('btnDownloadSlipPdf')?.addEventListener('click', downloadSlipPdf);
  document.getElementById('btnCopySlip')?.addEventListener('click', () => {
    navigator.clipboard?.writeText(getSlipTextCache());
    showToast('Disalin', 'Slip insentif disalin ke clipboard.', 'success');
  });
  document.getElementById('btnExportCsv')?.addEventListener('click', exportPayoutCsv);

  // Cloud Sync (Google Sheet & Drive) di Tab Pengaturan
  document.getElementById('btnBannerCloud')?.addEventListener('click', () => switchTab('settings'));

  document.getElementById('btnSaveCloudUrl')?.addEventListener('click', async () => {
    const url = document.getElementById('cloudWebhookInput').value.trim();
    if (!url) {
      showToast('URL Kosong', 'Masukkan URL Web App Apps Script.', 'warning');
      return;
    }
    localStorage.setItem(STORAGE_KEYS.CLOUD_URL, url);
    await syncWithCloud('push', updateCloudStatusUI, showToast);
  });

  document.getElementById('btnPushCloud')?.addEventListener('click', () => {
    syncWithCloud('push', updateCloudStatusUI, showToast).then((res) => {
      if (res?.ok) refreshAllViews();
    });
  });

  document.getElementById('btnPullCloud')?.addEventListener('click', () => {
    syncWithCloud('pull', updateCloudStatusUI, showToast).then((res) => {
      if (res?.pulled) refreshAllViews();
    });
  });

  document.getElementById('btnDisconnectCloud')?.addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEYS.CLOUD_URL);
    localStorage.removeItem(STORAGE_KEYS.SHEET_URL);
    document.getElementById('cloudWebhookInput').value = '';
    updateCloudStatusUI('local');
    showToast('Koneksi Diputus', 'Data tetap tersimpan lokal.', 'warning');
  });

  // Backup & Restore JSON
  document.getElementById('btnExportJson')?.addEventListener('click', () => {
    exportBackupJson();
    showToast('Backup JSON', 'File cadangan berhasil diunduh.', 'success');
  });
  document.getElementById('btnRestoreJson')?.addEventListener('click', () => {
    document.getElementById('restoreJsonInput').click();
  });
  document.getElementById('restoreJsonInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseRestoreJsonFile(file);
      setPartners(parsed.partners);
      setSessions(parsed.sessions);
      persistAndSync(true);
      refreshAllViews();
      showToast('Restore Berhasil', `${parsed.partners.length} mitra & ${parsed.sessions.length} sesi dimuat.`, 'success');
    } catch (err) {
      showToast('Gagal Restore', err.message, 'danger');
    }
    e.target.value = '';
  });

  // Event Delegation untuk aksi di tabel & kartu
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === 'edit-session') openSessionModal(id);
    if (action === 'edit-partner') openPartnerModal(id);
    if (action === 'open-slip') openSlipModal(id);

    if (action === 'delete-session') {
      const target = getSessions().find((s) => s.id === id);
      if (!target) return;
      openConfirmDialog('Hapus Sesi?', `Sesi ${target.code} (${target.nickname}) akan dihapus.`, () => {
        setSessions(getSessions().filter((s) => s.id !== id));
        persistAndSync(true);
        refreshAllViews();
        showToast('Sesi Dihapus', target.code, 'warning');
      });
    }

    if (action === 'delete-partner') {
      const target = getPartners().find((p) => p.id === id);
      if (!target) return;
      openConfirmDialog('Hapus Mitra?', `Mitra ${target.name} akan dihapus dari direktori.`, () => {
        setPartners(getPartners().filter((p) => p.id !== id));
        persistAndSync(true);
        refreshAllViews();
        showToast('Mitra Dihapus', target.name, 'warning');
      });
    }

    if (action === 'mark-paid') {
      const updated = getSessions().map((s) =>
        s.mitraId === id && calculateSessionSplit(s).factor > 0 ? { ...s, paidOut: true } : s
      );
      setSessions(updated);
      persistAndSync(true);
      refreshAllViews();
      showToast('Ditandai Lunas', 'Status pencairan mitra diperbarui.', 'success');
    }
  });

  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    const id = el.dataset.id;

    if (action === 'session-status') {
      const sessions = getSessions().map((s) => (s.id === id ? { ...s, status: el.value } : s));
      setSessions(sessions);
      persistAndSync(true);
      refreshAllViews();
      showToast('Status Diperbarui', el.value, 'primary');
    }

    if (action === 'meet-link') {
      const sessions = getSessions().map((s) => (s.id === id ? { ...s, meetLink: el.value.trim() } : s));
      setSessions(sessions);
      persistAndSync(true);
      showToast('Link Disimpan', 'Tautan Google Meet diperbarui.', 'success');
    }
  });
}

// ==================== BOOTSTRAP ====================
window.addEventListener('DOMContentLoaded', async () => {
  initThemeToggle();
  loadLocalState();

  const matrixDate = document.getElementById('scheduleMatrixDate');
  if (matrixDate) matrixDate.value = getTodayIsoDate();

  bindEvents();
  refreshAllViews();

  await checkServerSyncConfig();
  if (hasCloudConnection()) {
    updateCloudStatusUI('connected');
    const res = await syncWithCloud('pull', updateCloudStatusUI, null);
    if (res?.pulled) refreshAllViews();
  } else {
    updateCloudStatusUI('local');
  }
});
