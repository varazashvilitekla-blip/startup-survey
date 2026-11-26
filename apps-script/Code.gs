/**
 * Google Apps Script web app that stores survey responses in this spreadsheet.
 * Setup:
 *   1. Project Settings → Script properties → add SHARED_SECRET (same value as in Vercel).
 *   2. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 *
 * Answers go to the "პასუხები" sheet; name and email go to a separate "კონტაქტები" sheet,
 * linked only by a random ID (so analysis can be done without personal data).
 */

const RESPONSES_SHEET = 'პასუხები';
const CONTACTS_SHEET = 'კონტაქტები';

function doPost(e) {
  try {
    const secret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET');
    const data = JSON.parse(e.postData.contents);
    if (!secret || data.secret !== secret) return json_({ ok: false, error: 'unauthorized' });

    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      const id = 'R' + Utilities.getUuid().slice(0, 7); // always starts with a letter so Sheets keeps it as text
      const time = Utilities.formatDate(data.submittedAt ? new Date(data.submittedAt) : new Date(), 'Asia/Tbilisi', 'yyyy-MM-dd HH:mm:ss');

      const answers = Object.assign({ 'ID': id, 'დრო': time }, data.answers || {});
      appendObject_(getSheet_(ss, RESPONSES_SHEET), answers);

      const c = data.contact || {};
      appendObject_(getSheet_(ss, CONTACTS_SHEET), {
        'ID': id,
        'დრო': time,
        'სახელი': c.name || '',
        'გვარი': c.surname || '',
        'მეილი': c.email || '',
        'თანხმობა': c.consent ? 'დიახ' : 'არა'
      });
      return json_({ ok: true, id: id });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doGet() {
  return json_({ ok: true, status: 'running' });
}

function getSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

// Writes one row; adds any new keys as header columns (header order = first-seen order).
function appendObject_(sheet, obj) {
  const lastCol = sheet.getLastColumn();
  const headers = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  let changed = false;
  Object.keys(obj).forEach(function (k) {
    if (headers.indexOf(k) === -1) { headers.push(k); changed = true; }
  });
  if (changed) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  const row = headers.map(function (h) { return safe_(obj[h]); });
  sheet.appendRow(row);
}

// Prevents spreadsheet formula injection from user text.
function safe_(v) {
  if (v === undefined || v === null) return '';
  const s = String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
