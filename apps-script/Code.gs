/**
 * ============================================================================
 * Rumah Kita v2 — Google Apps Script Production Backend
 * Stack: Google Sheets (11 tabs) + Google Drive Attachments + Smart Sync + Telegram Bot
 * Keselamatan: Sifar rahsia dalam kod. Simpan semua rahsia di Project Settings -> Script Properties:
 *   - APP_PIN             (Wajib: PIN rahsia pasangan, cth: 246810)
 *   - TELEGRAM_BOT_TOKEN  (Opsyenal: Token dari @BotFather untuk notifikasi Telegram)
 *   - TELEGRAM_CHAT_ID    (Opsyenal: Chat ID group pasangan, cth: -1001234567890)
 * ============================================================================
 */

const SCHEMA_VERSION = '2.0.3';
const TIMEZONE = 'Asia/Kuala_Lumpur';
const DEFAULT_AUTO_CLEAN_DAYS = 4;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_INLINE_PREVIEW_BYTES = 5 * 1024 * 1024; // 5 MB untuk preview base64 dalam app

const TABS = {
  Meta: ['key', 'value', 'updatedAt'],
  Settings: ['key', 'value', 'updatedAt'],
  Calendar: ['date', 'wifey', 'husband', 'updatedAt'],
  Plans: ['id', 'date', 'time', 'title', 'who', 'notes', 'updatedAt'],
  DailyTasks: ['id', 'text', 'who', 'done', 'createdAt', 'completedAt', 'updatedAt'],
  HomeStock: ['id', 'name', 'qty', 'min', 'unit', 'updatedAt'],
  Goals: ['id', 'text', 'who', 'done', 'sortOrder', 'completedAt', 'updatedAt'],
  Money: ['id', 'type', 'label', 'amount', 'category', 'who', 'date', 'attachmentId', 'updatedAt'],
  Bills: ['id', 'name', 'amount', 'dueDate', 'dueLabel', 'paid', 'paidAt', 'attachmentId', 'updatedAt'],
  Vehicles: ['id', 'name', 'plate', 'nextServiceDate', 'nextServiceLabel', 'roadtaxExpiry', 'dueSoon', 'attachmentId', 'updatedAt'],
  Attachments: ['id', 'module', 'recordId', 'fileName', 'mimeType', 'sizeBytes', 'driveFileId', 'driveUrl', 'uploadedBy', 'createdAt']
};

/* ============================================================================
 * 1. HTTP ENTRYPOINTS (text/plain JSON POST untuk sifar CORS preflight)
 * ============================================================================ */

function doGet(e) {
  // Tidak pernah mendedahkan data peribadi melalui GET tanpa pengesahan
  return jsonOutput_({
    ok: true,
    service: 'Rumah Kita v2 API',
    schemaVersion: SCHEMA_VERSION,
    status: 'ready',
    hint: 'Gunakan permintaan POST JSON bersama APP_PIN melalui app Rumah Kita.'
  });
}

function doPost(e) {
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const req = JSON.parse(rawBody);
    const action = String(req.action || '').trim();

    // Sahkan PIN rahsia daripada ScriptProperties
    const auth = verifyPin_(req.pin);
    if (!auth.ok) {
      return jsonOutput_(auth);
    }

    ensureSheetsInitialized_();

    switch (action) {
      case 'ping':
        return jsonOutput_(handlePing_());
      case 'version':
        return jsonOutput_(handleVersion_());
      case 'pull':
        return jsonOutput_(handlePull_());
      case 'push':
        return jsonOutput_(handlePush_(req));
      case 'uploadAttachment':
        return jsonOutput_(handleUploadAttachment_(req));
      case 'getAttachment':
        return jsonOutput_(handleGetAttachment_(req));
      case 'deleteAttachment':
        return jsonOutput_(handleDeleteAttachment_(req));
      case 'testTelegram':
        return jsonOutput_(handleTestTelegram_(req));
      case 'runDailyReminders':
        return jsonOutput_(sendDailyReminders(true));
      default:
        return jsonOutput_({ ok: false, error: 'UNKNOWN_ACTION', message: 'Tindakan tidak dikenali: ' + action });
    }
  } catch (err) {
    return jsonOutput_({
      ok: false,
      error: 'SERVER_ERROR',
      message: err && err.message ? err.message : String(err)
    });
  }
}

function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================================
 * 2. PENGESAHAN PIN & SCRIPT PROPERTIES
 * ============================================================================ */

function getProps_() {
  return PropertiesService.getScriptProperties();
}

function verifyPin_(incomingPin) {
  const savedPin = String(getProps_().getProperty('APP_PIN') || '').trim();
  if (!savedPin) {
    return {
      ok: false,
      error: 'PIN_NOT_CONFIGURED',
      message: 'APP_PIN belum ditetapkan di Apps Script (Project Settings -> Script Properties).'
    };
  }
  const supplied = String(incomingPin || '').trim();
  if (!timingSafeEqual_(savedPin, supplied)) {
    return {
      ok: false,
      error: 'INVALID_PIN',
      message: 'PIN tidak sah. Sila semak semula PIN Rumah Kita anda.'
    };
  }
  return { ok: true };
}

function timingSafeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isTelegramConfigured_() {
  const props = getProps_();
  return Boolean(
    String(props.getProperty('TELEGRAM_BOT_TOKEN') || '').trim() &&
    String(props.getProperty('TELEGRAM_CHAT_ID') || '').trim()
  );
}

/* ============================================================================
 * 3. INISIALISASI AUTOMATIK 11 TAB SHEET & FOLDER GOOGLE DRIVE
 * ============================================================================ */

/**
 * Jalankan fungsi ini SEKALI daripada Apps Script Editor selepas tampal kod
 * untuk mencipta semua 11 tab Sheet + folder Drive "Rumah Kita / Attachments".
 */
function initRumahKita() {
  ensureSheetsInitialized_();
  const folder = getOrCreateAttachmentsFolder_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Logger.log('Rumah Kita v2 siap diinisialisasi pada Sheet: ' + ss.getName());
  Logger.log('Folder Google Drive Attachments ID: ' + folder.getId());
  Logger.log('Status APP_PIN: ' + (getProps_().getProperty('APP_PIN') ? 'SUDAH DITETAPKAN' : 'BELUM DITETAPKAN'));
  Logger.log('Status Telegram Bot: ' + (isTelegramConfigured_() ? 'SEDIAGUNA' : 'BELUM DITETAPKAN'));
  return { ok: true, sheetName: ss.getName(), driveFolderId: folder.getId() };
}

function ensureSheetsInitialized_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const now = new Date().toISOString();

  Object.keys(TABS).forEach(function(tabName) {
    let sheet = ss.getSheetByName(tabName);
    const headers = TABS[tabName];
    if (!sheet) {
      sheet = ss.insertSheet(tabName);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#2D2540')
        .setFontColor('#F7F4FC')
        .setFontWeight('bold');
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    } else {
      // Migrasi header selamat tanpa memadam data sedia ada
      const lastCol = Math.max(sheet.getLastColumn(), 1);
      const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(v) {
        return String(v || '').trim();
      });
      if (
        tabName === 'DailyTasks' &&
        currentHeaders.indexOf('completedAt') === -1 &&
        currentHeaders[5] === 'updatedAt'
      ) {
        // Sisip lajur completedAt sebelum updatedAt supaya data sedia ada kekal selari
        sheet.insertColumnBefore(6);
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.getRange(1, 1, 1, headers.length)
          .setBackground('#2D2540')
          .setFontColor('#F7F4FC')
          .setFontWeight('bold');
      } else if (currentHeaders.length < headers.length) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.getRange(1, 1, 1, headers.length)
          .setBackground('#2D2540')
          .setFontColor('#F7F4FC')
          .setFontWeight('bold');
      }
    }
  });

  // Pastikan Meta mempunyai kunci asas
  const metaMap = readKeyValueTab_(ss.getSheetByName('Meta'));
  if (!metaMap.version) {
    writeKeyValueTab_(ss.getSheetByName('Meta'), {
      version: '1',
      updatedAt: now,
      updatedBy: 'system',
      schemaVersion: SCHEMA_VERSION,
      driveFolderId: metaMap.driveFolderId || ''
    });
  }

  // Pastikan Settings mempunyai nilai lalai (termasuk autoCleanDays = 4)
  const settingsMap = readKeyValueTab_(ss.getSheetByName('Settings'));
  if (!settingsMap.wifeyName) {
    writeKeyValueTab_(ss.getSheetByName('Settings'), {
      wifeyName: 'Wifey',
      husbandName: 'Husband',
      theme: 'twilight',
      telegramNotifyEnabled: 'true',
      dailyReminderEnabled: 'true',
      autoCleanDays: String(DEFAULT_AUTO_CLEAN_DAYS)
    });
  } else if (settingsMap.autoCleanDays === undefined || settingsMap.autoCleanDays === '') {
    settingsMap.autoCleanDays = String(DEFAULT_AUTO_CLEAN_DAYS);
    writeKeyValueTab_(ss.getSheetByName('Settings'), settingsMap);
  }
}

function getOrCreateAttachmentsFolder_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const metaSheet = ss.getSheetByName('Meta');
  const meta = readKeyValueTab_(metaSheet);

  if (meta.driveFolderId) {
    try {
      const existing = DriveApp.getFolderById(meta.driveFolderId);
      if (existing && !existing.isTrashed()) {
        return existing;
      }
    } catch (e) {
      // Folder dipadam atau ID tidak sah; cipta semula
    }
  }

  // Cari atau cipta "Rumah Kita" -> "Attachments"
  const rootIter = DriveApp.getFoldersByName('Rumah Kita');
  const rootFolder = rootIter.hasNext() ? rootIter.next() : DriveApp.createFolder('Rumah Kita');

  const subIter = rootFolder.getFoldersByName('Attachments');
  const attFolder = subIter.hasNext() ? subIter.next() : rootFolder.createFolder('Attachments');

  meta.driveFolderId = attFolder.getId();
  writeKeyValueTab_(metaSheet, meta);
  return attFolder;
}

/* ============================================================================
 * 4. HANDLER API: PING, VERSION, PULL, PUSH
 * ============================================================================ */

function handlePing_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const meta = readKeyValueTab_(ss.getSheetByName('Meta'));
  let driveReady = false;
  try {
    getOrCreateAttachmentsFolder_();
    driveReady = true;
  } catch (e) {
    driveReady = false;
  }
  return {
    ok: true,
    version: Number(meta.version || 1),
    updatedAt: meta.updatedAt || new Date().toISOString(),
    updatedBy: meta.updatedBy || 'system',
    sheetName: ss.getName(),
    telegramConfigured: isTelegramConfigured_(),
    driveReady: driveReady
  };
}

function handleVersion_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const meta = readKeyValueTab_(ss.getSheetByName('Meta'));
  return {
    ok: true,
    version: Number(meta.version || 1),
    updatedAt: meta.updatedAt || new Date().toISOString(),
    updatedBy: meta.updatedBy || 'system'
  };
}

function handlePull_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const settings = readKeyValueTab_(ss.getSheetByName('Settings'));
  const autoCleanDays = parseAutoCleanDays_(settings.autoCleanDays);

  // Auto-padam DailyTasks & Goals yang telah selesai melebihi autoCleanDays hari
  pruneCompletedRows_(ss, autoCleanDays);

  const meta = readKeyValueTab_(ss.getSheetByName('Meta'));

  // Calendar -> roster map keyed by "YYYY-MM-DD"
  const calRows = readTableTab_(ss.getSheetByName('Calendar'), TABS.Calendar);
  const roster = {};
  calRows.forEach(function(r) {
    if (!r.date) return;
    const entry = {};
    if (r.wifey) entry.wifey = String(r.wifey);
    if (r.husband) entry.husband = String(r.husband);
    if (entry.wifey || entry.husband) {
      roster[String(r.date)] = entry;
    }
  });

  const plans = readTableTab_(ss.getSheetByName('Plans'), TABS.Plans).map(function(r) {
    return {
      id: String(r.id),
      date: String(r.date),
      time: String(r.time || '8:00 pm'),
      title: String(r.title || ''),
      who: String(r.who || 'both'),
      notes: String(r.notes || '')
    };
  }).filter(function(p) { return p.id && p.title; });

  const tasks = readTableTab_(ss.getSheetByName('DailyTasks'), TABS.DailyTasks).map(function(r) {
    return {
      id: String(r.id),
      text: String(r.text || ''),
      who: String(r.who || 'both'),
      done: toBool_(r.done),
      createdAt: String(r.createdAt || ''),
      completedAt: String(r.completedAt || '')
    };
  }).filter(function(t) { return t.id && t.text; });

  const stock = readTableTab_(ss.getSheetByName('HomeStock'), TABS.HomeStock).map(function(r) {
    return {
      id: String(r.id),
      name: String(r.name || ''),
      qty: Number(r.qty) || 0,
      min: Number(r.min) || 0,
      unit: String(r.unit || 'unit')
    };
  }).filter(function(s) { return s.id && s.name; });

  const goals = readTableTab_(ss.getSheetByName('Goals'), TABS.Goals).map(function(r, idx) {
    return {
      id: String(r.id),
      text: String(r.text || ''),
      who: String(r.who || 'both'),
      done: toBool_(r.done),
      sortOrder: Number(r.sortOrder) || idx,
      completedAt: String(r.completedAt || '')
    };
  }).filter(function(g) { return g.id && g.text; });

  const transactions = readTableTab_(ss.getSheetByName('Money'), TABS.Money).map(function(r) {
    return {
      id: String(r.id),
      type: String(r.type || 'out'),
      label: String(r.label || ''),
      amount: Number(r.amount) || 0,
      category: String(r.category || ''),
      who: String(r.who || 'both'),
      date: String(r.date || ''),
      attachmentId: String(r.attachmentId || '')
    };
  }).filter(function(tx) { return tx.id && tx.label; });

  const bills = readTableTab_(ss.getSheetByName('Bills'), TABS.Bills).map(function(r) {
    return {
      id: String(r.id),
      name: String(r.name || ''),
      amount: Number(r.amount) || 0,
      dueDate: String(r.dueDate || ''),
      due: String(r.dueLabel || r.dueDate || ''),
      paid: toBool_(r.paid),
      paidAt: String(r.paidAt || ''),
      attachmentId: String(r.attachmentId || '')
    };
  }).filter(function(b) { return b.id && b.name; });

  const vehicles = readTableTab_(ss.getSheetByName('Vehicles'), TABS.Vehicles).map(function(r) {
    return {
      id: String(r.id),
      name: String(r.name || ''),
      plate: String(r.plate || ''),
      nextServiceDate: String(r.nextServiceDate || ''),
      nextService: String(r.nextServiceLabel || r.nextServiceDate || ''),
      roadtax: String(r.roadtaxExpiry || ''),
      dueSoon: toBool_(r.dueSoon),
      attachmentId: String(r.attachmentId || '')
    };
  }).filter(function(v) { return v.id && v.name; });

  const attachments = readTableTab_(ss.getSheetByName('Attachments'), TABS.Attachments).map(function(r) {
    return {
      id: String(r.id),
      module: String(r.module || ''),
      recordId: String(r.recordId || ''),
      fileName: String(r.fileName || ''),
      mimeType: String(r.mimeType || ''),
      sizeBytes: Number(r.sizeBytes) || 0,
      driveFileId: String(r.driveFileId || ''),
      driveUrl: String(r.driveUrl || ''),
      uploadedBy: String(r.uploadedBy || ''),
      createdAt: String(r.createdAt || '')
    };
  }).filter(function(a) { return a.id && a.driveFileId; });

  return {
    ok: true,
    version: Number(meta.version || 1),
    updatedAt: meta.updatedAt || new Date().toISOString(),
    updatedBy: meta.updatedBy || 'system',
    telegramConfigured: isTelegramConfigured_(),
    state: {
      names: {
        wifey: settings.wifeyName || 'Wifey',
        husband: settings.husbandName || 'Husband'
      },
      theme: settings.theme || 'twilight',
      telegramNotifyEnabled: settings.telegramNotifyEnabled !== 'false',
      dailyReminderEnabled: settings.dailyReminderEnabled !== 'false',
      autoCleanDays: autoCleanDays,
      roster: roster,
      plans: plans,
      tasks: tasks,
      stock: stock,
      goals: goals,
      transactions: transactions,
      bills: bills,
      vehicles: vehicles,
      attachments: attachments
    }
  };
}

function handlePush_(req) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const now = new Date().toISOString();
    const incoming = req.state || {};
    const changedKeys = Array.isArray(req.changedKeys) && req.changedKeys.length
      ? req.changedKeys
      : ['settings', 'roster', 'plans', 'tasks', 'stock', 'goals', 'transactions', 'bills', 'vehicles'];
    const actor = String(req.actor || 'Pasangan');

    const shouldWrite = function(key) {
      return changedKeys.indexOf(key) !== -1;
    };

    if (shouldWrite('settings')) {
      const existingSettings = readKeyValueTab_(ss.getSheetByName('Settings'));
      const names = incoming.names || {};
      existingSettings.wifeyName = String(names.wifey || existingSettings.wifeyName || 'Wifey');
      existingSettings.husbandName = String(names.husband || existingSettings.husbandName || 'Husband');
      if (incoming.theme) existingSettings.theme = String(incoming.theme);
      if (typeof incoming.telegramNotifyEnabled === 'boolean') {
        existingSettings.telegramNotifyEnabled = String(incoming.telegramNotifyEnabled);
      }
      if (typeof incoming.dailyReminderEnabled === 'boolean') {
        existingSettings.dailyReminderEnabled = String(incoming.dailyReminderEnabled);
      }
      if (incoming.autoCleanDays !== undefined && incoming.autoCleanDays !== null && !isNaN(Number(incoming.autoCleanDays))) {
        existingSettings.autoCleanDays = String(Math.max(0, Number(incoming.autoCleanDays)));
      }
      writeKeyValueTab_(ss.getSheetByName('Settings'), existingSettings);
    }

    if (shouldWrite('roster') && incoming.roster && typeof incoming.roster === 'object') {
      const rows = [];
      Object.keys(incoming.roster).sort().forEach(function(dateKey) {
        const mk = incoming.roster[dateKey] || {};
        if (mk.wifey || mk.husband) {
          rows.push([dateKey, mk.wifey || '', mk.husband || '', now]);
        }
      });
      writeTableTab_(ss.getSheetByName('Calendar'), TABS.Calendar, rows);
    }

    if (shouldWrite('plans') && Array.isArray(incoming.plans)) {
      const rows = incoming.plans.map(function(p) {
        return [p.id, p.date || '', p.time || '', p.title || '', p.who || 'both', p.notes || '', now];
      });
      writeTableTab_(ss.getSheetByName('Plans'), TABS.Plans, rows);
    }

    if (shouldWrite('tasks') && Array.isArray(incoming.tasks)) {
      const rows = incoming.tasks.map(function(t) {
        return [t.id, t.text || '', t.who || 'both', Boolean(t.done), t.createdAt || now, t.completedAt || '', now];
      });
      writeTableTab_(ss.getSheetByName('DailyTasks'), TABS.DailyTasks, rows);
    }

    if (shouldWrite('stock') && Array.isArray(incoming.stock)) {
      const rows = incoming.stock.map(function(s) {
        return [s.id, s.name || '', Number(s.qty) || 0, Number(s.min) || 0, s.unit || 'unit', now];
      });
      writeTableTab_(ss.getSheetByName('HomeStock'), TABS.HomeStock, rows);
    }

    if (shouldWrite('goals') && Array.isArray(incoming.goals)) {
      const rows = incoming.goals.map(function(g, idx) {
        return [g.id, g.text || '', g.who || 'both', Boolean(g.done), idx, g.completedAt || '', now];
      });
      writeTableTab_(ss.getSheetByName('Goals'), TABS.Goals, rows);
    }

    if (shouldWrite('transactions') && Array.isArray(incoming.transactions)) {
      const rows = incoming.transactions.map(function(tx) {
        return [tx.id, tx.type || 'out', tx.label || '', Number(tx.amount) || 0, tx.category || '', tx.who || 'both', tx.date || '', tx.attachmentId || '', now];
      });
      writeTableTab_(ss.getSheetByName('Money'), TABS.Money, rows);
    }

    if (shouldWrite('bills') && Array.isArray(incoming.bills)) {
      const rows = incoming.bills.map(function(b) {
        return [b.id, b.name || '', Number(b.amount) || 0, b.dueDate || '', b.due || '', Boolean(b.paid), b.paidAt || '', b.attachmentId || '', now];
      });
      writeTableTab_(ss.getSheetByName('Bills'), TABS.Bills, rows);
    }

    if (shouldWrite('vehicles') && Array.isArray(incoming.vehicles)) {
      const rows = incoming.vehicles.map(function(v) {
        return [v.id, v.name || '', v.plate || '', v.nextServiceDate || '', v.nextService || '', v.roadtax || '', Boolean(v.dueSoon), v.attachmentId || '', now];
      });
      writeTableTab_(ss.getSheetByName('Vehicles'), TABS.Vehicles, rows);
    }

    const newVersion = bumpVersion_(ss, actor, now);

    // Hantar notifikasi Telegram jika diaktifkan & ada ringkasan perubahan
    let telegramSent = false;
    const settingsNow = readKeyValueTab_(ss.getSheetByName('Settings'));
    if (
      req.changeSummary &&
      settingsNow.telegramNotifyEnabled !== 'false' &&
      isTelegramConfigured_()
    ) {
      const icon = req.changeIcon || '🏡';
      const msg =
        icon + ' <b>Rumah Kita · Kemas Kini</b>\n' +
        '<b>' + escapeTgHtml_(actor) + '</b>: ' + escapeTgHtml_(String(req.changeSummary));
      const tgRes = sendTelegram_(msg);
      telegramSent = tgRes.ok;
    }

    return {
      ok: true,
      version: newVersion,
      updatedAt: now,
      updatedBy: actor,
      telegramSent: telegramSent
    };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * 5. LAMPIRAN GOOGLE DRIVE (MUAT NAIK, BACA & PADAM <= 10MB)
 * ============================================================================ */

function handleUploadAttachment_(req) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const base64Data = String(req.base64Data || '');
    const fileName = sanitizeFileName_(req.fileName || ('lampiran-' + Date.now()));
    const mimeType = String(req.mimeType || 'application/octet-stream');
    const moduleName = String(req.module || 'general');
    const recordId = String(req.recordId || '');
    const actor = String(req.actor || 'Pasangan');

    if (!base64Data) {
      return { ok: false, error: 'EMPTY_FILE', message: 'Tiada data fail untuk dimuat naik.' };
    }

    const bytes = Utilities.base64Decode(base64Data);
    if (bytes.length > MAX_UPLOAD_BYTES) {
      return { ok: false, error: 'FILE_TOO_LARGE', message: 'Fail melebihi had maksimum 10MB.' };
    }

    const folder = getOrCreateAttachmentsFolder_();
    const blob = Utilities.newBlob(bytes, mimeType, fileName);
    const file = folder.createFile(blob);
    const driveFileId = file.getId();
    const driveUrl = 'https://drive.google.com/file/d/' + driveFileId + '/view';
    const attId = 'att_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    const now = new Date().toISOString();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName('Attachments');
    sheet.appendRow([
      attId, moduleName, recordId, fileName, mimeType,
      bytes.length, driveFileId, driveUrl, actor, now
    ]);

    const newVersion = bumpVersion_(ss, actor, now);

    return {
      ok: true,
      version: newVersion,
      attachment: {
        id: attId,
        module: moduleName,
        recordId: recordId,
        fileName: fileName,
        mimeType: mimeType,
        sizeBytes: bytes.length,
        driveFileId: driveFileId,
        driveUrl: driveUrl,
        uploadedBy: actor,
        createdAt: now
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function handleGetAttachment_(req) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rows = readTableTab_(ss.getSheetByName('Attachments'), TABS.Attachments);
  const attId = String(req.attachmentId || '');
  const driveIdParam = String(req.driveFileId || '');
  const meta = rows.find(function(r) {
    return (attId && String(r.id) === attId) || (driveIdParam && String(r.driveFileId) === driveIdParam);
  });

  const driveFileId = meta ? String(meta.driveFileId) : driveIdParam;
  if (!driveFileId) {
    return { ok: false, error: 'NOT_FOUND', message: 'Lampiran tidak dijumpai.' };
  }

  try {
    const file = DriveApp.getFileById(driveFileId);
    const blob = file.getBlob();
    const size = file.getSize();
    const mimeType = blob.getContentType() || (meta ? meta.mimeType : 'application/octet-stream');
    const driveUrl = 'https://drive.google.com/file/d/' + driveFileId + '/view';

    if (size > MAX_INLINE_PREVIEW_BYTES) {
      return {
        ok: true,
        inlineTooLarge: true,
        fileName: file.getName(),
        mimeType: mimeType,
        sizeBytes: size,
        driveUrl: driveUrl
      };
    }

    const b64 = Utilities.base64Encode(blob.getBytes());
    return {
      ok: true,
      fileName: file.getName(),
      mimeType: mimeType,
      sizeBytes: size,
      driveUrl: driveUrl,
      dataUrl: 'data:' + mimeType + ';base64,' + b64
    };
  } catch (err) {
    return { ok: false, error: 'DRIVE_READ_ERROR', message: 'Gagal membaca fail dari Google Drive: ' + err.message };
  }
}

function handleDeleteAttachment_(req) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName('Attachments');
    const rows = readTableTab_(sheet, TABS.Attachments);
    const targetId = String(req.attachmentId || '');
    const remaining = [];
    let removedDriveId = '';

    rows.forEach(function(r) {
      if (String(r.id) === targetId) {
        removedDriveId = String(r.driveFileId || '');
      } else {
        remaining.push([
          r.id, r.module, r.recordId, r.fileName, r.mimeType,
          Number(r.sizeBytes) || 0, r.driveFileId, r.driveUrl, r.uploadedBy, r.createdAt
        ]);
      }
    });

    if (removedDriveId) {
      try {
        DriveApp.getFileById(removedDriveId).setTrashed(true);
      } catch (e) {
        // Fail mungkin sudah dipadam secara manual di Drive
      }
    }

    writeTableTab_(sheet, TABS.Attachments, remaining);
    const newVersion = bumpVersion_(ss, String(req.actor || 'Pasangan'), new Date().toISOString());
    return { ok: true, version: newVersion };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 * 6. INTEGRASI TELEGRAM BOT & PERINGATAN HARIAN (sendDailyReminders)
 * ============================================================================ */

function sendTelegram_(htmlMessage) {
  const props = getProps_();
  const token = String(props.getProperty('TELEGRAM_BOT_TOKEN') || '').trim();
  const chatId = String(props.getProperty('TELEGRAM_CHAT_ID') || '').trim();

  if (!token || !chatId) {
    return {
      ok: false,
      error: 'TELEGRAM_NOT_CONFIGURED',
      message: 'Tetapkan TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di Apps Script -> Project Settings -> Script Properties.'
    };
  }

  const url = 'https://api.telegram.org/bot' + token + '/sendMessage';
  const payload = {
    chat_id: chatId,
    text: htmlMessage,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };

  try {
    const response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const code = response.getResponseCode();
    const body = JSON.parse(response.getContentText() || '{}');
    if (code >= 200 && code < 300 && body.ok) {
      return { ok: true, messageId: body.result && body.result.message_id };
    }
    return {
      ok: false,
      error: 'TELEGRAM_API_ERROR',
      message: body.description || ('HTTP ' + code)
    };
  } catch (err) {
    return { ok: false, error: 'TELEGRAM_FETCH_ERROR', message: err.message };
  }
}

function handleTestTelegram_(req) {
  const actor = String(req.actor || 'Rumah Kita');
  const nowStr = Utilities.formatDate(new Date(), TIMEZONE, 'dd MMM yyyy, hh:mm a');
  const msg =
    '🏡 <b>Rumah Kita · Ujian Notifikasi Berjaya!</b>\n' +
    'Dihantar oleh: <b>' + escapeTgHtml_(actor) + '</b>\n' +
    'Masa: ' + nowStr + ' (MYT)\n\n' +
    'Semua kemas kini pasangan & peringatan pagi bil/kenderaan sudah bersambung ke group ini ✨';
  return sendTelegram_(msg);
}

/**
 * Boleh dijalankan manual daripada Apps Script Editor untuk uji Telegram.
 */
function testTelegramFromEditor() {
  const res = handleTestTelegram_({ actor: 'Apps Script Editor' });
  Logger.log(JSON.stringify(res));
  return res;
}

/**
 * Fungsi Scheduled Trigger Harian (cadangan: 8:00 AM setiap hari).
 * Menyemak bil belum bayar, servis/roadtax kenderaan hampir tamat tempoh,
 * pelan hari ini, dan senarai groceries stok rendah.
 */
function sendDailyReminders(forceSend) {
  ensureSheetsInitialized_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const settings = readKeyValueTab_(ss.getSheetByName('Settings'));

  // Jalankan auto-padam harian untuk DailyTasks & Goals selesai melebihi tempoh
  pruneCompletedRows_(ss, parseAutoCleanDays_(settings.autoCleanDays));

  if (!forceSend && settings.dailyReminderEnabled === 'false') {
    return { ok: true, skipped: true, reason: 'dailyReminderEnabled=false' };
  }
  if (!isTelegramConfigured_()) {
    return { ok: false, error: 'TELEGRAM_NOT_CONFIGURED', message: 'Telegram belum dikonfigurasi.' };
  }

  const today = new Date();
  const todayIso = Utilities.formatDate(today, TIMEZONE, 'yyyy-MM-dd');
  const todayPretty = Utilities.formatDate(today, TIMEZONE, 'EEE, dd MMM yyyy');

  const bills = readTableTab_(ss.getSheetByName('Bills'), TABS.Bills);
  const unpaidBills = bills.filter(function(b) { return !toBool_(b.paid) && b.name; });

  const vehicles = readTableTab_(ss.getSheetByName('Vehicles'), TABS.Vehicles);
  const dueVehicles = vehicles.filter(function(v) {
    if (!v.name) return false;
    if (toBool_(v.dueSoon)) return true;
    const daysToRt = daysUntilIso_(v.roadtaxExpiry, todayIso);
    const daysToSvc = daysUntilIso_(v.nextServiceDate, todayIso);
    return (daysToRt !== null && daysToRt <= 30) || (daysToSvc !== null && daysToSvc <= 14);
  });

  const plans = readTableTab_(ss.getSheetByName('Plans'), TABS.Plans);
  const todayPlans = plans.filter(function(p) { return String(p.date) === todayIso && p.title; });

  const stock = readTableTab_(ss.getSheetByName('HomeStock'), TABS.HomeStock);
  const lowStock = stock.filter(function(s) { return s.name && (Number(s.qty) || 0) <= (Number(s.min) || 0); });

  if (!forceSend && !unpaidBills.length && !dueVehicles.length && !todayPlans.length && !lowStock.length) {
    return { ok: true, skipped: true, reason: 'Tiada peringatan aktif hari ini.' };
  }

  const lines = [
    '🌙 <b>Peringatan Pagi · Rumah Kita</b>',
    '<i>' + todayPretty + '</i>',
    ''
  ];

  if (unpaidBills.length) {
    lines.push('🧾 <b>Bil Belum Bayar (' + unpaidBills.length + '):</b>');
    unpaidBills.slice(0, 8).forEach(function(b) {
      const dueTxt = b.dueLabel || b.dueDate || '-';
      lines.push('• ' + escapeTgHtml_(b.name) + ' — <b>RM ' + Number(b.amount || 0).toLocaleString('en-MY') + '</b> (akhir: ' + escapeTgHtml_(dueTxt) + ')');
    });
    lines.push('');
  }

  if (dueVehicles.length) {
    lines.push('🚗 <b>Peringatan Kenderaan (' + dueVehicles.length + '):</b>');
    dueVehicles.slice(0, 5).forEach(function(v) {
      const svc = v.nextServiceLabel || v.nextServiceDate || '-';
      const rt = v.roadtaxExpiry || '-';
      lines.push('• ' + escapeTgHtml_(v.name) + ' — Servis: ' + escapeTgHtml_(svc) + ' · Roadtax: ' + escapeTgHtml_(rt));
    });
    lines.push('');
  }

  if (todayPlans.length) {
    lines.push('📅 <b>Pelan Hari Ini:</b>');
    todayPlans.forEach(function(p) {
      lines.push('• ' + escapeTgHtml_(p.title) + ' (' + escapeTgHtml_(p.time || 'Sepanjang hari') + ')');
    });
    lines.push('');
  }

  if (lowStock.length) {
    const names = lowStock.slice(0, 5).map(function(s) { return escapeTgHtml_(s.name); }).join(', ');
    lines.push('🛒 <b>Groceries perlu beli (' + lowStock.length + '):</b> ' + names + (lowStock.length > 5 ? ' ...' : ''));
  }

  if (!unpaidBills.length && !dueVehicles.length && !todayPlans.length && !lowStock.length) {
    lines.push('✨ Semua beres hari ini — tiada bil tertunggak atau peringatan kenderaan!');
  }

  return sendTelegram_(lines.join('\n').trim());
}

/**
 * Jalankan fungsi ini SEKALI daripada Apps Script Editor untuk memasang
 * trigger peringatan harian setiap pagi jam 8:00 AM (MYT).
 */
function installDailyReminderTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'sendDailyReminders') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('sendDailyReminders')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .create();
  Logger.log('Trigger harian sendDailyReminders (8:00 AM) berjaya dipasang!');
  return { ok: true };
}

/* ============================================================================
 * 7. UTILITI BACA / TULIS SHEET & HELPER
 * ============================================================================ */

function readKeyValueTab_(sheet) {
  const map = {};
  if (!sheet || sheet.getLastRow() < 2) return map;
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  values.forEach(function(row) {
    const k = String(row[0] || '').trim();
    if (k) map[k] = String(row[1] === null || row[1] === undefined ? '' : row[1]);
  });
  return map;
}

function writeKeyValueTab_(sheet, map) {
  const now = new Date().toISOString();
  const keys = Object.keys(map);
  const rows = keys.map(function(k) { return [k, String(map[k]), now]; });
  writeTableTab_(sheet, ['key', 'value', 'updatedAt'], rows);
}

function readTableTab_(sheet, headers) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, headers.length).getValues();
  return data.map(function(row) {
    const obj = {};
    headers.forEach(function(h, idx) {
      let val = row[idx];
      if (val instanceof Date) {
        if (h === 'createdAt' || h === 'completedAt' || h === 'paidAt' || h === 'updatedAt') {
          val = val.toISOString();
        } else {
          val = Utilities.formatDate(val, TIMEZONE, 'yyyy-MM-dd');
        }
      }
      obj[h] = val === null || val === undefined ? '' : val;
    });
    return obj;
  });
}

function writeTableTab_(sheet, headers, rows) {
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, headers.length).clearContent();
  }
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
  }
}

function bumpVersion_(ss, actor, nowIso) {
  const metaSheet = ss.getSheetByName('Meta');
  const meta = readKeyValueTab_(metaSheet);
  const nextVer = (Number(meta.version) || 0) + 1;
  meta.version = String(nextVer);
  meta.updatedAt = nowIso;
  meta.updatedBy = actor || 'Pasangan';
  meta.schemaVersion = SCHEMA_VERSION;
  writeKeyValueTab_(metaSheet, meta);
  return nextVer;
}

function toBool_(v) {
  if (v === true) return true;
  if (typeof v === 'string') return v.toLowerCase() === 'true';
  return false;
}

function sanitizeFileName_(name) {
  return String(name || 'lampiran').replace(/[^\w.\-() ]+/g, '_').slice(0, 120);
}

function escapeTgHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function daysUntilIso_(isoStr, todayIso) {
  const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const parts = todayIso.split('-');
  const base = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return Math.round((target.getTime() - base.getTime()) / (24 * 60 * 60 * 1000));
}

function parseAutoCleanDays_(val) {
  if (val === undefined || val === null || String(val).trim() === '') {
    return DEFAULT_AUTO_CLEAN_DAYS;
  }
  const n = Number(val);
  return isNaN(n) ? DEFAULT_AUTO_CLEAN_DAYS : Math.max(0, n);
}

/**
 * Buang baris DailyTasks & Goals yang telah ditanda selesai (done=true)
 * melebihi autoCleanDays hari berdasarkan completedAt.
 */
function pruneCompletedRows_(ss, autoCleanDays) {
  const days = parseAutoCleanDays_(autoCleanDays);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cutoffMs = days * 24 * 60 * 60 * 1000;

  let removedTasks = 0;
  let removedGoals = 0;
  let touchedTasks = false;
  let touchedGoals = false;

  const taskSheet = ss.getSheetByName('DailyTasks');
  const taskRows = readTableTab_(taskSheet, TABS.DailyTasks);
  const keptTasks = [];
  taskRows.forEach(function(r) {
    if (!r.id || !r.text) return;
    const isDone = toBool_(r.done);
    let completedAt = String(r.completedAt || '');
    if (isDone) {
      let doneMs = completedAt ? Date.parse(completedAt) : NaN;
      if (isNaN(doneMs)) {
        completedAt = nowIso;
        doneMs = nowMs;
        touchedTasks = true;
      }
      if (days > 0 && (nowMs - doneMs) >= cutoffMs) {
        removedTasks += 1;
        touchedTasks = true;
        return;
      }
    }
    keptTasks.push([r.id, r.text, r.who || 'both', isDone, r.createdAt || nowIso, completedAt, r.updatedAt || nowIso]);
  });

  const goalSheet = ss.getSheetByName('Goals');
  const goalRows = readTableTab_(goalSheet, TABS.Goals);
  const keptGoals = [];
  goalRows.forEach(function(r, idx) {
    if (!r.id || !r.text) return;
    const isDone = toBool_(r.done);
    let completedAt = String(r.completedAt || '');
    if (isDone) {
      let doneMs = completedAt ? Date.parse(completedAt) : NaN;
      if (isNaN(doneMs)) {
        completedAt = nowIso;
        doneMs = nowMs;
        touchedGoals = true;
      }
      if (days > 0 && (nowMs - doneMs) >= cutoffMs) {
        removedGoals += 1;
        touchedGoals = true;
        return;
      }
    }
    keptGoals.push([r.id, r.text, r.who || 'both', isDone, Number(r.sortOrder) || idx, completedAt, r.updatedAt || nowIso]);
  });

  if (touchedTasks || touchedGoals) {
    const lock = LockService.getScriptLock();
    if (lock.tryLock(8000)) {
      try {
        if (touchedTasks) {
          writeTableTab_(taskSheet, TABS.DailyTasks, keptTasks);
        }
        if (touchedGoals) {
          writeTableTab_(goalSheet, TABS.Goals, keptGoals);
        }
        bumpVersion_(ss, 'system-autoclean', nowIso);
      } finally {
        lock.releaseLock();
      }
    }
  }

  return {
    removedTasks: removedTasks,
    removedGoals: removedGoals,
    totalRemoved: removedTasks + removedGoals
  };
}
