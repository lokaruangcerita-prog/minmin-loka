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
var SHEET_FILE_NAME = "LOKA_Admin_Database";

function doGet(e) {
  return readDatabaseFromDrive();
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    if (payload.action === "pull") {
      return readDatabaseFromDrive();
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
