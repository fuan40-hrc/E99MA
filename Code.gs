const SHEET_NAME = 'saves';
const LOCK_TIMEOUT_MS = 10000;

function doGet(e) {
  return jsonOut({
    ok: true,
    service: 'elemental-9x9-cloud-save',
    time: new Date().toISOString()
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(LOCK_TIMEOUT_MS);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(body.action || '');
    const slotKey = normalizeKey(body.slotKey);
    const pin = String(body.pin || '').trim();

    if (action !== 'ping' && (!slotKey || !/^\d{4,8}$/.test(pin))) {
      if (action === 'ping') {
        return jsonOut({ ok: true, time: new Date().toISOString() });
      }
      return jsonOut({ ok: false, error: '代號或 PIN 格式不正確（PIN 需 4～8 位數字）' });
    }

    const sheet = getOrCreateSheet();
    const data = sheet.getDataRange().getValues();
    const rowIndex = findRowIndex(data, slotKey);

    if (action === 'register') {
      if (rowIndex !== -1) {
        return jsonOut({ ok: false, error: '此代號已存在，請直接登入' });
      }
      const salt = Utilities.getUuid().slice(0, 8);
      const hash = hashPin(salt, pin);
      const now = new Date().toISOString();
      const emptyPayload = body.payload || { v: 1, level: 1, kills: 0, updatedAt: now };
      sheet.appendRow([
        slotKey,
        hash,
        salt,
        Number(emptyPayload.level) || 1,
        Number(emptyPayload.kills) || 0,
        JSON.stringify(emptyPayload),
        now,
      ]);
      return jsonOut({ ok: true, slotKey, payload: emptyPayload, updatedAt: now });
    }

    if (rowIndex === -1) {
      return jsonOut({ ok: false, error: '找不到此代號，請先建立班級存檔' });
    }

    const row = data[rowIndex];
    const storedHash = String(row[1] || '');
    const storedSalt = String(row[2] || '');
    if (hashPin(storedSalt, pin) !== storedHash) {
      return jsonOut({ ok: false, error: 'PIN 錯誤' });
    }

    if (action === 'load') {
      const payload = safeParse(row[5]);
      return jsonOut({ ok: true, slotKey, payload, updatedAt: row[6] || '' });
    }

    if (action === 'save') {
      const payload = body.payload;
      if (!payload || typeof payload !== 'object') {
        return jsonOut({ ok: false, error: '缺少存檔內容' });
      }
      const now = new Date().toISOString();
      const r = rowIndex + 1;
      sheet.getRange(r, 4, 1, 4).setValues([[
        Number(payload.level) || 1,
        Number(payload.kills) || 0,
        JSON.stringify(payload),
        now,
      ]]);
      return jsonOut({ ok: true, slotKey, payload, updatedAt: now });
    }

    return jsonOut({ ok: false, error: '不支援的操作' });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function normalizeKey(v) {
  return String(v || '').trim().toUpperCase().replace(/\s+/g, '');
}

function hashPin(salt, pin) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + ':' + pin,
    Utilities.Charset.UTF_8
  );
  return bytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}

function getOrCreateSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['slot_key', 'pin_hash', 'pin_salt', 'level', 'kills', 'save_json', 'updated_at']);
  }
  return sh;
}

function findRowIndex(data, slotKey) {
  for (let i = 1; i < data.length; i++) {
    if (normalizeKey(data[i][0]) === slotKey) return i;
  }
  return -1;
}

function safeParse(raw) {
  try { return JSON.parse(raw); } catch (_) { return null; }
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
