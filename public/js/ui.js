/**
 * Rendering Tampilan UI — LOKA Admin Command Center
 */
import { ADMIN_WA, SERVICE_CATALOG, SESSION_STATUSES, TIME_SLOTS } from './config.js';
import { calculateSessionSplit, escapeHtml, formatRupiah, getTodayIsoDate } from './finance.js';
import { getPartners, getSessions, getSheetUrl } from './storage.js';

let currentSlipTextCache = '';

export function getSlipTextCache() {
  return currentSlipTextCache;
}

export function setSlipTextCache(text) {
  currentSlipTextCache = text;
}

export function showToast(title, message, tone = 'primary') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toneMap = {
    success: 'text-bg-success',
    warning: 'text-bg-warning',
    danger: 'text-bg-danger',
    primary: 'text-bg-dark',
  };
  const bgClass = toneMap[tone] || toneMap.primary;

  const toastEl = document.createElement('div');
  toastEl.className = `toast align-items-center border-0 shadow ${bgClass}`;
  toastEl.setAttribute('role', 'alert');
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">
        <strong class="d-block">${escapeHtml(title)}</strong>
        <span class="small">${escapeHtml(message)}</span>
      </div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Tutup"></button>
    </div>
  `;

  container.appendChild(toastEl);
  if (window.bootstrap?.Toast) {
    const instance = new window.bootstrap.Toast(toastEl, { delay: 3800 });
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
    instance.show();
  } else {
    setTimeout(() => toastEl.remove(), 3800);
  }
}

export function updateCloudStatusUI(status) {
  const badges = [
    document.getElementById('sidebarCloudBadge'),
    document.getElementById('settingsCloudBadge'),
  ].filter(Boolean);
  const pullBtn = document.getElementById('btnPullCloud');
  const pushBtn = document.getElementById('btnPushCloud');
  const openSheetBtn = document.getElementById('btnOpenGoogleSheet');
  const sheetUrl = getSheetUrl();

  if (openSheetBtn) {
    if (sheetUrl) {
      openSheetBtn.href = sheetUrl;
      openSheetBtn.classList.remove('d-none');
    } else {
      openSheetBtn.classList.add('d-none');
    }
  }

  const applyBadge = (cls, text) => {
    badges.forEach((b) => {
      b.className = cls;
      b.textContent = text;
    });
  };

  if (status === 'connected') {
    applyBadge('badge text-bg-success', 'Terhubung');
    pullBtn?.classList.remove('d-none');
    pushBtn?.classList.remove('d-none');
  } else if (status === 'syncing') {
    applyBadge('badge text-bg-info', 'Menyimpan...');
  } else if (status === 'error') {
    applyBadge('badge text-bg-danger', 'Cek Koneksi');
    pullBtn?.classList.remove('d-none');
    pushBtn?.classList.remove('d-none');
  } else {
    applyBadge('badge text-bg-warning', 'Lokal');
    pullBtn?.classList.add('d-none');
    pushBtn?.classList.add('d-none');
  }
}

export function refreshAllViews() {
  const partners = getPartners();
  const sessions = getSessions();
  const pending = sessions.filter((s) => s.status === 'Antrean Verifikasi' || !s.mitraId);

  const badgePending = document.getElementById('badgePendingQueue');
  const badgePartners = document.getElementById('badgePartnersCount');
  const queuePill = document.getElementById('queueCountPill');
  const onboarding = document.getElementById('emptyOnboardingBanner');

  if (badgePending) badgePending.textContent = pending.length;
  if (badgePartners) badgePartners.textContent = partners.length;
  if (queuePill) queuePill.textContent = `${pending.length} Antrean`;
  if (onboarding) onboarding.classList.toggle('d-none', partners.length > 0 || sessions.length > 0);

  renderKpis(sessions);
  renderPendingQueue(pending);
  renderActiveJobs(sessions, partners);
  renderScheduleMatrix(sessions, partners);
  renderPartnerDirectory(partners);
  renderPayoutTable(sessions, partners);
  renderWaGenerator(sessions, partners);
  renderRedFlags(sessions);
}

function renderKpis(sessions) {
  let validCount = 0;
  let scheduledCount = 0;
  let queueCount = 0;
  let totalGmv = 0;
  let totalMitraNet = 0;
  let totalCompanyNet = 0;

  sessions.forEach((s) => {
    const calc = calculateSessionSplit(s);
    if (calc.factor > 0) {
      validCount++;
      totalGmv += calc.gmv;
      totalMitraNet += calc.netMitra;
      totalCompanyNet += calc.netLoka;
    } else if (s.status === 'Terjadwal' || s.status === 'Berlangsung') {
      scheduledCount++;
    } else {
      queueCount++;
    }
  });

  document.getElementById('kpiTotalSessions').textContent = sessions.length;
  document.getElementById('kpiSessionDetails').textContent =
    `${validCount} Selesai • ${scheduledCount} Jadwal • ${queueCount} Antre`;
  document.getElementById('kpiTotalGmv').textContent = formatRupiah(totalGmv);
  document.getElementById('kpiMitraNetPayout').textContent = formatRupiah(totalMitraNet);
  document.getElementById('kpiCompanyNetMargin').textContent = formatRupiah(totalCompanyNet);
}

function renderPendingQueue(pending) {
  const tbody = document.getElementById('pendingQueueBody');
  if (!tbody) return;

  if (pending.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="6" class="text-center text-body-secondary py-4">Tidak ada antrean masuk.</td></tr>';
    return;
  }

  tbody.innerHTML = pending
    .map((s) => {
      const svc = SERVICE_CATALOG[s.serviceKey] || SERVICE_CATALOG.temancerita;
      const payBadge = s.payStatus === 'Lunas' ? 'text-bg-success' : 'text-bg-warning';
      return `
      <tr>
        <td class="fw-bold font-monospace">${escapeHtml(s.code)}</td>
        <td>
          <div class="fw-semibold">${escapeHtml(s.nickname)} <span class="text-body-secondary fw-normal">(${escapeHtml(s.gender)})</span></div>
          <div class="small text-body-secondary">${escapeHtml(s.topic)} &bull; ${escapeHtml(s.city || '-')}</div>
        </td>
        <td>
          <span class="badge ${svc.badgeClass}">${escapeHtml(svc.shortName)}</span>
          <div class="fw-bold num-tabular mt-1">${formatRupiah(svc.price)}</div>
        </td>
        <td><span class="badge ${payBadge}">${escapeHtml(s.payStatus)} (${escapeHtml(s.payMethod)})</span></td>
        <td>
          <div class="fw-semibold num-tabular">${escapeHtml(s.date)} &bull; ${escapeHtml(s.time)}</div>
          <div class="small text-body-secondary">${escapeHtml(s.mode)}</div>
        </td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-loka-amber me-1" data-action="edit-session" data-id="${s.id}">Tugaskan</button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete-session" data-id="${s.id}" aria-label="Hapus">
            <i class="bi bi-trash"></i>
          </button>
        </td>
      </tr>`;
    })
    .join('');
}

function renderActiveJobs(sessions, partners) {
  const tbody = document.getElementById('activeJobsBody');
  if (!tbody) return;

  const q = (document.getElementById('searchActiveJob')?.value || '').trim().toLowerCase();
  const filterSvc = document.getElementById('filterActiveService')?.value || 'ALL';

  const filtered = sessions.filter((s) => {
    const mitra = partners.find((p) => p.id === s.mitraId);
    const mitraName = mitra ? mitra.name.toLowerCase() : '';
    const matchText =
      !q ||
      s.code.toLowerCase().includes(q) ||
      s.fullName.toLowerCase().includes(q) ||
      s.nickname.toLowerCase().includes(q) ||
      mitraName.includes(q);
    const matchSvc = filterSvc === 'ALL' || s.serviceKey === filterSvc;
    return matchText && matchSvc;
  });

  if (filtered.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="7" class="text-center text-body-secondary py-4">Belum ada data sesi. Klik <strong>+ Job Baru</strong> untuk mulai.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map((s) => {
      const calc = calculateSessionSplit(s);
      const mitra = partners.find((p) => p.id === s.mitraId);
      return `
      <tr>
        <td>
          <div class="fw-bold font-monospace">${escapeHtml(s.code)}</div>
          <div class="fw-semibold">${escapeHtml(s.nickname)} <span class="text-body-secondary small">(${escapeHtml(s.userWa)})</span></div>
          <div class="small text-body-secondary">${escapeHtml(s.topic)}</div>
        </td>
        <td>
          <span class="badge ${calc.svc.badgeClass}">${escapeHtml(calc.svc.shortName)}</span>
          <div class="fw-bold num-tabular mt-1">${formatRupiah(calc.svc.price)}</div>
          <div class="small text-success fw-semibold num-tabular">Net: ${formatRupiah(calc.netMitra)}</div>
        </td>
        <td>
          ${
            mitra
              ? `<div class="fw-semibold">${escapeHtml(mitra.name)}</div><div class="small text-body-secondary">${escapeHtml(mitra.wa)}</div>`
              : '<span class="badge text-bg-warning">Belum ditugaskan</span>'
          }
        </td>
        <td>
          <div class="fw-semibold num-tabular">${escapeHtml(s.date)}</div>
          <div class="small text-body-secondary">${escapeHtml(s.time)} WIB &bull; ${escapeHtml(s.mode)}</div>
        </td>
        <td style="min-width: 170px;">
          <input type="url" class="form-control form-control-sm font-monospace" value="${escapeHtml(s.meetLink || '')}"
            placeholder="https://meet.google.com/..." data-action="meet-link" data-id="${s.id}" />
        </td>
        <td style="min-width: 185px;">
          <select class="form-select form-select-sm fw-semibold" data-action="session-status" data-id="${s.id}">
            ${SESSION_STATUSES.map(
              (opt) => `<option value="${escapeHtml(opt)}" ${s.status === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`
            ).join('')}
          </select>
        </td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-primary me-1" data-action="edit-session" data-id="${s.id}">Edit</button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete-session" data-id="${s.id}" aria-label="Hapus">
            <i class="bi bi-trash"></i>
          </button>
        </td>
      </tr>`;
    })
    .join('');
}

function renderScheduleMatrix(sessions, partners) {
  const tbody = document.getElementById('scheduleMatrixBody');
  if (!tbody) return;

  const dateInput = document.getElementById('scheduleMatrixDate');
  if (dateInput && !dateInput.value) dateInput.value = getTodayIsoDate();
  const selectedDate = dateInput ? dateInput.value : getTodayIsoDate();

  if (partners.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="9" class="text-center text-body-secondary py-4">Belum ada mitra terdaftar.</td></tr>';
    return;
  }

  tbody.innerHTML = partners
    .map((p) => {
      const daySessions = sessions.filter((s) => s.mitraId === p.id && s.date === selectedDate);
      const count = daySessions.length;
      const isFull = count >= 4;

      const cells = TIME_SLOTS.map((slot) => {
        const match = daySessions.find((s) => s.time === slot);
        return match
          ? `<td><span class="slot-pill slot-filled">${escapeHtml(match.code)}</span></td>`
          : '<td><span class="slot-pill slot-empty">Kosong</span></td>';
      }).join('');

      return `
      <tr>
        <td>
          <div class="fw-bold">${escapeHtml(p.name)}</div>
          <div class="small ${isFull ? 'text-danger fw-bold' : 'text-body-secondary'}">
            Beban: ${count}/4 ${isFull ? '(Penuh)' : ''} &bull; ${escapeHtml(p.status)}
          </div>
        </td>
        ${cells}
      </tr>`;
    })
    .join('');
}

function renderPartnerDirectory(partners) {
  const grid = document.getElementById('partnerDirectoryGrid');
  if (!grid) return;

  const tierFilter = document.getElementById('filterDirTier')?.value || 'ALL';
  const filtered = partners.filter((p) => tierFilter === 'ALL' || p.categoryKey === tierFilter);

  if (filtered.length === 0) {
    grid.innerHTML =
      '<div class="col-12"><div class="card card-body text-center text-body-secondary py-4">Belum ada mitra di kategori ini.</div></div>';
    return;
  }

  grid.innerHTML = filtered
    .map((p) => {
      const svc = SERVICE_CATALOG[p.categoryKey] || SERVICE_CATALOG.temancerita;
      const statusBadge = p.status === 'Aktif' ? 'text-bg-success' : 'text-bg-warning';
      return `
      <div class="col-12 col-md-6 col-xl-4">
        <div class="card h-100">
          <div class="card-body d-flex flex-column justify-content-between gap-3">
            <div>
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <span class="badge ${svc.badgeClass}">${escapeHtml(svc.shortName)} (${svc.ratioLabel})</span>
                <span class="badge ${statusBadge}">${escapeHtml(p.status)}</span>
              </div>
              <h5 class="card-title fw-bold mb-2">${escapeHtml(p.name)}</h5>
              <div class="small text-body-secondary mb-1">WA: <strong class="text-body font-monospace">${escapeHtml(p.wa)}</strong></div>
              <div class="small text-body-secondary mb-1">Rek: <strong class="text-body">${escapeHtml(p.bank)} ${escapeHtml(p.accNumber || p.accountNumber || '')}</strong> (${escapeHtml(p.accName || p.accountName || '')})</div>
              ${p.license ? `<div class="small text-primary fw-semibold">Lisensi: ${escapeHtml(p.license)}</div>` : ''}
            </div>
            <div class="pt-2 border-top d-flex justify-content-end gap-2">
              <button type="button" class="btn btn-sm btn-outline-primary" data-action="edit-partner" data-id="${p.id}">Edit</button>
              <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete-partner" data-id="${p.id}">Hapus</button>
            </div>
          </div>
        </div>
      </div>`;
    })
    .join('');
}

function renderPayoutTable(sessions, partners) {
  const tbody = document.getElementById('payoutTableBody');
  if (!tbody) return;

  if (partners.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="10" class="text-center text-body-secondary py-4">Belum ada data mitra untuk rekap insentif.</td></tr>';
    return;
  }

  tbody.innerHTML = partners
    .map((p) => {
      const svc = SERVICE_CATALOG[p.categoryKey] || SERVICE_CATALOG.temancerita;
      const valid = sessions.filter((s) => s.mitraId === p.id && calculateSessionSplit(s).factor > 0);
      let gmv = 0;
      let grossMitra = 0;
      let pph = 0;
      let netMitra = 0;
      let netLoka = 0;

      valid.forEach((s) => {
        const c = calculateSessionSplit(s);
        gmv += c.gmv;
        grossMitra += c.grossMitra;
        pph += c.pph21;
        netMitra += c.netMitra;
        netLoka += c.netLoka;
      });

      const allPaid = valid.length > 0 && valid.every((s) => s.paidOut);

      return `
      <tr>
        <td>
          <div class="fw-bold">${escapeHtml(p.name)}</div>
          <div class="small text-body-secondary">${escapeHtml(p.bank)} ${escapeHtml(p.accNumber || p.accountNumber || '')} (${escapeHtml(p.accName || p.accountName || '')})</div>
        </td>
        <td>${escapeHtml(svc.shortName)} (${svc.ratioLabel})</td>
        <td class="text-center fw-bold num-tabular">${valid.length}</td>
        <td class="text-end num-tabular">${formatRupiah(gmv)}</td>
        <td class="text-end num-tabular">${formatRupiah(grossMitra)}</td>
        <td class="text-end text-danger num-tabular">${formatRupiah(pph)}</td>
        <td class="text-end fw-bold text-success num-tabular">${formatRupiah(netMitra)}</td>
        <td class="text-end fw-bold num-tabular">${formatRupiah(netLoka)}</td>
        <td>
          <span class="badge ${allPaid ? 'text-bg-success' : 'text-bg-warning'}">
            ${allPaid ? 'Lunas' : 'Menunggu Jumat'}
          </span>
        </td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-primary me-1" data-action="open-slip" data-id="${p.id}">Slip</button>
          <button type="button" class="btn btn-sm btn-success" data-action="mark-paid" data-id="${p.id}">Lunas</button>
        </td>
      </tr>`;
    })
    .join('');
}

export function renderWaGenerator(sessions = getSessions(), partners = getPartners()) {
  const select = document.getElementById('waGenSessionSelect');
  const output = document.getElementById('waGenOutput');
  const linkEl = document.getElementById('waGenOpenLink');
  if (!select || !output) return;

  const prev = select.value;
  select.innerHTML = '';

  if (sessions.length === 0) {
    select.add(new Option('-- Belum ada sesi --', ''));
    output.value = 'Belum ada sesi. Tambahkan sesi baru terlebih dahulu.';
    if (linkEl) linkEl.href = `https://wa.me/${ADMIN_WA}`;
    return;
  }

  sessions.forEach((s) => {
    select.add(new Option(`${s.code} — ${s.nickname} (${s.date} ${s.time})`, s.id));
  });
  if (prev && sessions.some((s) => s.id === prev)) select.value = prev;

  updateWaOutputText(sessions, partners);
}

export function updateWaOutputText(sessions = getSessions(), partners = getPartners()) {
  const output = document.getElementById('waGenOutput');
  const linkEl = document.getElementById('waGenOpenLink');
  const sessId = document.getElementById('waGenSessionSelect')?.value;
  const tpl = document.getElementById('waGenTemplateSelect')?.value || 'konfirmasi';
  const s = sessions.find((item) => item.id === sessId);
  if (!output || !s) return;

  const svc = SERVICE_CATALOG[s.serviceKey] || SERVICE_CATALOG.temancerita;
  const mitra = partners.find((p) => p.id === s.mitraId);
  const mitraName = mitra ? mitra.name : '[Menunggu Mitra]';

  const templates = {
    konfirmasi: `Halo ${s.nickname},\nPendaftaran sesi di *LOKA — Ruang untuk Didengar* (PT Antik Jaya Putra) berhasil.\n\n• Kode: *${s.code}*\n• Layanan: *${svc.name}*\n• Pendamping: *${mitraName}*\n• Jadwal: *${s.date} pukul ${s.time} WIB* (60 Menit)\n• Mode: *${s.mode}*\n\nLink Google Meet dikirim H-30 menit sebelum sesi. Terima kasih.`,
    reminder: `Halo ${s.nickname},\nPengingat sesi *${svc.shortName}* (${s.code}) hari ini pukul *${s.time} WIB* bersama *${mitraName}*.\n\nPastikan internet stabil dan gunakan earphone agar lebih nyaman.`,
    linkmeet: `Halo ${s.nickname},\nBerikut link Google Meet sesi *${s.code}* (${s.time} WIB):\n${s.meetLink || 'https://meet.google.com/xxx-xxxx-xxx'}\n\nSesi ini privat & tidak direkam. Silakan masuk 5 menit sebelum mulai.`,
    upsell: `Halo ${s.nickname},\nJika butuh pendampingan lanjutan bersama Konselor atau Psikolog Klinis di *LOKA Konsultasi*, balas pesan ini atau jadwalkan di www.lokacarita.com.`,
  };

  const msg = templates[tpl] || templates.konfirmasi;
  output.value = msg;

  const cleanWa = (s.userWa || '').replace(/[^0-9]/g, '').replace(/^0/, '62');
  if (linkEl) {
    linkEl.href = `https://wa.me/${cleanWa || ADMIN_WA}?text=${encodeURIComponent(msg)}`;
  }
}

function renderRedFlags(sessions) {
  const container = document.getElementById('redFlagListContainer');
  if (!container) return;

  const redSessions = sessions.filter((s) => s.status === 'Kode Merah (Red Flag)');
  if (redSessions.length === 0) {
    container.innerHTML = '<p class="small text-body-secondary mb-0">Tidak ada sesi Kode Merah saat ini.</p>';
    return;
  }

  container.innerHTML = redSessions
    .map(
      (s) => `
      <div class="alert alert-danger py-2 px-3 mb-2">
        <div class="fw-bold">${escapeHtml(s.code)} — ${escapeHtml(s.nickname)} (${escapeHtml(s.userWa)})</div>
        <div class="small">${escapeHtml(s.date)} ${escapeHtml(s.time)} WIB &bull; ${escapeHtml(s.topic)}</div>
      </div>`
    )
    .join('');
}
