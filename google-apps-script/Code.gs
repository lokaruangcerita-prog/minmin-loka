/**
 * LOKA Admin Command Center — PT Antik Jaya Putra
 * Google Apps Script: Sinkronisasi Otomatis ke Google Drive (JSON) + Google Sheet (Tabel)
 *
 * Cara Pasang:
 * 1. Buka https://script.google.com -> Project Baru
 * 2. Tempel seluruh kode ini -> Simpan
 * 3. Deploy -> New Deployment -> Web App
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Salin URL Web App ke menu "Sheet & Drive" di aplikasi atau ke Netlify Env (GAS_WEBHOOK_URL)
 */

var FOLDER_NAME = "LOKA_Admin_Command_Center_PT_Antik_Jaya_Putra";
var JSON_FILE_NAME = "LOKA_Admin_Command_Center_DB.json";
var LOGBOOK_JSON_FILE_NAME = "LOKA_Logbook_DB.json";
var SHEET_FILE_NAME = "LOKA_Admin_Database";

function doGet(e) {
  var type = e && e.parameter && e.parameter.type ? e.parameter.type : "";
  if (type === "logbook") {
    return readLogbookFromDrive();
  }
  return readDatabaseFromDrive();
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    if (payload.action === "pull") {
      return readDatabaseFromDrive();
    }
    if (payload.action === "pull_logbook") {
      return readLogbookFromDrive();
    }
    if (payload.action === "append_logbook") {
      return appendLogbookEntry(payload);
    }

    var state = payload.state || { partners: [], sessions: [] };
    var folder = getOrCreateFolder(FOLDER_NAME);

    // 1. Simpan snapshot JSON ke Google Drive
    saveJsonToDrive(folder, state);

    // 2. Sinkronkan ke Google Sheet (Tab: Mitra, Sesi, Rekap_Insentif)
    var sheetUrl = syncToGoogleSheet(folder, state);

    return jsonResponse({
      status: "success",
      savedAt: new Date().toISOString(),
      sheetUrl: sheetUrl
    });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.toString() });
  }
}

function readDatabaseFromDrive() {
  try {
    var folders = DriveApp.getFoldersByName(FOLDER_NAME);
    if (!folders.hasNext()) {
      return jsonResponse({ status: "empty" });
    }
    var folder = folders.next();
    var files = folder.getFilesByName(JSON_FILE_NAME);
    if (!files.hasNext()) {
      return jsonResponse({ status: "empty" });
    }
    var content = files.next().getBlob().getDataAsString();
    var sheetFiles = folder.getFilesByName(SHEET_FILE_NAME);
    var sheetUrl = sheetFiles.hasNext() ? sheetFiles.next().getUrl() : "";

    return jsonResponse({
      status: "success",
      state: JSON.parse(content),
      sheetUrl: sheetUrl
    });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.toString() });
  }
}

function getOrCreateFolder(name) {
  var folders = DriveApp.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : DriveApp.createFolder(name);
}

function saveJsonToDrive(folder, state) {
  var files = folder.getFilesByName(JSON_FILE_NAME);
  var jsonString = JSON.stringify(state, null, 2);
  if (files.hasNext()) {
    files.next().setContent(jsonString);
  } else {
    folder.createFile(JSON_FILE_NAME, jsonString, MimeType.PLAIN_TEXT);
  }
}

function syncToGoogleSheet(folder, state) {
  var ss = getOrCreateSpreadsheet(folder, SHEET_FILE_NAME);
  var partners = state.partners || [];
  var sessions = state.sessions || [];

  // Map nama mitra untuk lookup cepat
  var partnerMap = {};
  for (var i = 0; i < partners.length; i++) {
    partnerMap[partners[i].id] = partners[i];
  }

  // Tab 1: Mitra
  var mitraRows = [["ID", "Nama", "Status", "Kategori", "Lisensi", "WhatsApp", "Bank", "No Rekening", "Atas Nama", "Topik"]];
  for (var p = 0; p < partners.length; p++) {
    var m = partners[p];
    mitraRows.push([
      m.id || "",
      m.name || "",
      m.status || "",
      m.categoryKey || "",
      m.license || "",
      "'" + (m.wa || ""),
      m.bank || "",
      "'" + (m.accNumber || m.accountNumber || ""),
      m.accName || m.accountName || "",
      (m.topics || []).join(", ")
    ]);
  }
  writeSheetTab(ss, "Mitra", mitraRows);

  // Tab 2: Sesi
  var sesiRows = [["ID", "Kode", "Panggilan", "Nama", "Gender", "WA Klien", "Kota", "Tanggal", "Jam", "Mode", "Layanan", "Topik", "Metode Bayar", "Status Bayar", "Status Sesi", "Mitra", "Link Meet", "Lunas"]];
  for (var s = 0; s < sessions.length; s++) {
    var item = sessions[s];
    var mitraName = partnerMap[item.mitraId] ? partnerMap[item.mitraId].name : "-";
    sesiRows.push([
      item.id || "",
      item.code || "",
      item.nickname || "",
      item.fullName || "",
      item.gender || "",
      "'" + (item.userWa || ""),
      item.city || "",
      item.date || "",
      item.time || "",
      item.mode || "",
      item.serviceKey || "",
      item.topic || "",
      item.payMethod || "",
      item.payStatus || "",
      item.status || "",
      mitraName,
      item.meetLink || "",
      item.paidOut ? "Lunas" : "Belum"
    ]);
  }
  writeSheetTab(ss, "Sesi", sesiRows);

  // Tab 3: Rekap_Insentif
  var rekapRows = [["Mitra", "Bank", "No Rekening", "Atas Nama", "Sesi Valid", "Status"]];
  for (var r = 0; r < partners.length; r++) {
    var pr = partners[r];
    var validCount = 0;
    var allPaid = true;
    for (var k = 0; k < sessions.length; k++) {
      var sk = sessions[k];
      if (sk.mitraId === pr.id && isSessionValid(sk.status)) {
        validCount++;
        if (!sk.paidOut) allPaid = false;
      }
    }
    rekapRows.push([
      pr.name || "",
      pr.bank || "",
      "'" + (pr.accNumber || pr.accountNumber || ""),
      pr.accName || pr.accountName || "",
      validCount,
      validCount > 0 && allPaid ? "Lunas" : "Menunggu Jumat"
    ]);
  }
  writeSheetTab(ss, "Rekap_Insentif", rekapRows);

  return ss.getUrl();
}

function isSessionValid(status) {
  return status === "Selesai (Logbook OK)" ||
    status === "User No-Show (Mitra 100%)" ||
    status === "Kode Merah (Red Flag)" ||
    status === "Batal <3 Jam (Mitra 50%)";
}

function getOrCreateSpreadsheet(folder, name) {
  var files = folder.getFilesByName(name);
  if (files.hasNext()) {
    return SpreadsheetApp.openById(files.next().getId());
  }
  var ss = SpreadsheetApp.create(name);
  var file = DriveApp.getFileById(ss.getId());
  folder.addFile(file);
  DriveApp.getRootFolder().removeFile(file);
  return ss;
}

function writeSheetTab(ss, tabName, rows) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
  }
  sheet.clearContents();
  if (rows.length > 0) {
    sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    sheet.getRange(1, 1, 1, rows[0].length).setFontWeight("bold");
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==================== LOGBOOK PENDAMPING (PORTAL MITRA) ====================
function readLogbookFromDrive() {
  try {
    var folders = DriveApp.getFoldersByName(FOLDER_NAME);
    if (!folders.hasNext()) {
      return jsonResponse({ status: "empty", logbooks: {} });
    }
    var folder = folders.next();
    var files = folder.getFilesByName(LOGBOOK_JSON_FILE_NAME);
    if (!files.hasNext()) {
      return jsonResponse({ status: "empty", logbooks: {} });
    }
    var content = files.next().getBlob().getDataAsString();
    var sheetFiles = folder.getFilesByName(SHEET_FILE_NAME);
    var sheetUrl = sheetFiles.hasNext() ? sheetFiles.next().getUrl() : "";

    return jsonResponse({
      status: "success",
      logbooks: JSON.parse(content),
      sheetUrl: sheetUrl
    });
  } catch (err) {
    return jsonResponse({ status: "error", message: err.toString() });
  }
}

function appendLogbookEntry(payload) {
  var folder = getOrCreateFolder(FOLDER_NAME);
  var files = folder.getFilesByName(LOGBOOK_JSON_FILE_NAME);
  var store = {};
  if (files.hasNext()) {
    try {
      store = JSON.parse(files.next().getBlob().getDataAsString()) || {};
    } catch (e) {
      store = {};
    }
  }

  var code = String(payload.kode_logbook || "").toUpperCase().trim();
  if (!code) {
    return jsonResponse({ status: "error", message: "Kode logbook kosong." });
  }

  var nowIso = new Date().toISOString();
  if (!store[code]) {
    store[code] = {
      code: code,
      clientInitial: payload.inisial_user || "",
      createdAt: nowIso,
      updatedAt: nowIso,
      sessions: []
    };
  }

  var group = store[code];
  group.clientInitial = payload.inisial_user || group.clientInitial;
  group.updatedAt = nowIso;

  var entry = {
    entryId: payload.entryId || ("LOG-" + new Date().getTime()),
    sessionNumber: payload.sesi_ke || (group.sessions.length + 1),
    partnerName: payload.nama_mitra || "",
    serviceTier: payload.lini_layanan || "",
    clientInitial: group.clientInitial,
    date: payload.tanggal_sesi || "",
    slot: payload.slot_jam || "",
    mode: payload.mode_sesi || "",
    topic: payload.kategori_topik || "",
    duration: payload.durasi || "",
    safetyStatus: payload.status_keamanan || "",
    notes: payload.ringkasan_sesi || "",
    recordedAt: nowIso,
    gdriveSynced: true
  };
  group.sessions.push(entry);

  // Simpan JSON Logbook ke Google Drive
  var jsonStr = JSON.stringify(store, null, 2);
  var existingJson = folder.getFilesByName(LOGBOOK_JSON_FILE_NAME);
  if (existingJson.hasNext()) {
    existingJson.next().setContent(jsonStr);
  } else {
    folder.createFile(LOGBOOK_JSON_FILE_NAME, jsonStr, MimeType.PLAIN_TEXT);
  }

  // Sinkronkan ke tab "Logbook" di Google Sheet LOKA_Admin_Database
  var ss = getOrCreateSpreadsheet(folder, SHEET_FILE_NAME);
  var logRows = [["Kode", "Sesi Ke", "Inisial", "Mitra", "Layanan", "Tanggal", "Slot Jam", "Mode", "Topik", "Durasi", "Keamanan", "Ringkasan"]];
  var codes = Object.keys(store);
  for (var i = 0; i < codes.length; i++) {
    var g = store[codes[i]];
    var sessList = g.sessions || [];
    for (var j = 0; j < sessList.length; j++) {
      var s = sessList[j];
      logRows.push([
        g.code || "",
        s.sessionNumber || (j + 1),
        g.clientInitial || s.clientInitial || "",
        s.partnerName || "",
        s.serviceTier || "",
        s.date || "",
        s.slot || "",
        s.mode || "",
        s.topic || "",
        s.duration || "",
        s.safetyStatus || "",
        s.notes || ""
      ]);
    }
  }
  writeSheetTab(ss, "Logbook", logRows);

  return jsonResponse({
    status: "success",
    savedAt: nowIso,
    sheetUrl: ss.getUrl(),
    logbooks: store
  });
}
