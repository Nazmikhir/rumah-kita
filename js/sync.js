/**
 * Rumah Kita v2 — Smart Sync Engine & Google Apps Script Client
 * - text/plain JSON POST (elak CORS preflight di GitHub Pages)
 * - Optimistic UI + Local Cache + Offline Retry Queue
 * - Semak versi ringan ~7s bila tab aktif + tarik segera pada visibilitychange / focus / online
 */
window.RKSync = (() => {
  const Storage = window.RKStorage;
  const POLL_INTERVAL_MS = 7000;

  let conn = Storage.loadConnection();
  let syncStatus = conn.mode === 'sheets' ? 'synced' : 'demo'; // 'demo' | 'synced' | 'syncing' | 'offline' | 'error'
  let syncLabel = conn.mode === 'sheets' ? 'Disimpan ✓' : 'Mod Demo';
  let pollTimer = null;
  let pushDebounceTimer = null;
  let pendingChangedKeys = new Set();
  let pendingSummary = '';
  let pendingIcon = '🏡';
  let isSyncingNow = false;
  let listeners = {
    onStatusChange: null,
    onRemoteState: null
  };

  function setListeners(cb) {
    listeners = Object.assign(listeners, cb || {});
  }

  function getConnection() {
    return conn;
  }

  function isConnectedSheets() {
    return conn.mode === 'sheets' && Boolean(conn.apiUrl && conn.pin);
  }

  function updateStatus(status, label) {
    syncStatus = status;
    syncLabel = label;
    if (typeof listeners.onStatusChange === 'function') {
      listeners.onStatusChange(syncStatus, syncLabel, conn);
    }
  }

  function getStatus() {
    return { status: syncStatus, label: syncLabel };
  }

  async function postApi(action, body = {}, overrideConn = null) {
    const cfg = overrideConn || conn;
    const url = String(cfg.apiUrl || '').trim();
    const pin = String(cfg.pin || '').trim();
    if (!url || !pin) {
      throw new Error('URL Apps Script atau PIN belum diisi.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action, pin }, body)),
        signal: controller.signal
      });
      const text = await res.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch (_) {
        throw new Error('Jawapan Apps Script tidak sah (pastikan Web App deploy sebagai "Anyone").');
      }
      if (!data.ok) {
        throw new Error(data.message || data.error || 'Permintaan ditolak oleh pelayan.');
      }
      return data;
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('Sambungan tamat masa (timeout). Cuba sebentar lagi.');
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function testConnection(apiUrl, pin) {
    const res = await postApi('ping', {}, { apiUrl, pin });
    return res;
  }

  async function connectSheets(apiUrl, pin) {
    updateStatus('syncing', 'Menyambung...');
    const pingRes = await testConnection(apiUrl, pin);
    conn = Object.assign({}, conn, {
      mode: 'sheets',
      apiUrl: String(apiUrl).trim(),
      pin: String(pin).trim(),
      sheetName: pingRes.sheetName || 'Rumah Kita',
      telegramConfigured: Boolean(pingRes.telegramConfigured),
      lastVersion: Number(pingRes.version || 0),
      lastSyncAt: new Date().toISOString()
    });
    Storage.saveConnection(conn);
    const pulled = await pullNow(true);
    startSmartSync();
    return { ping: pingRes, pulled };
  }

  function enterDemoMode() {
    stopSmartSync();
    conn = Object.assign({}, conn, { mode: 'demo' });
    Storage.saveConnection(conn);
    updateStatus('demo', 'Mod Demo');
  }

  async function pullNow(force = false) {
    if (!isConnectedSheets()) {
      updateStatus('demo', 'Mod Demo');
      return null;
    }
    if (!navigator.onLine) {
      updateStatus('offline', 'Luar talian · setempat');
      return null;
    }
    if (isSyncingNow && !force) return null;
    isSyncingNow = true;
    updateStatus('syncing', 'Menyegerak...');
    try {
      const res = await postApi('pull');
      conn.lastVersion = Number(res.version || 0);
      conn.lastSyncAt = new Date().toISOString();
      conn.telegramConfigured = Boolean(res.telegramConfigured);
      Storage.saveConnection(conn);
      if (typeof listeners.onRemoteState === 'function' && res.state) {
        listeners.onRemoteState(res.state, res);
      }
      updateStatus('synced', 'Disimpan ✓');
      return res;
    } catch (err) {
      if (!navigator.onLine) {
        updateStatus('offline', 'Luar talian · setempat');
      } else {
        updateStatus('error', 'Ralat segerak');
      }
      throw err;
    } finally {
      isSyncingNow = false;
    }
  }

  function schedulePush(stateSnapshot, changedKeys, actorName, changeSummary = '', changeIcon = '🏡') {
    Storage.saveState(stateSnapshot);
    if (!isConnectedSheets() || !stateSnapshot.syncEnabled) {
      updateStatus(conn.mode === 'sheets' ? 'offline' : 'demo', conn.mode === 'sheets' ? 'Sync dijeda' : 'Mod Demo');
      return;
    }

    (changedKeys || []).forEach((k) => pendingChangedKeys.add(k));
    if (changeSummary) pendingSummary = changeSummary;
    if (changeIcon) pendingIcon = changeIcon;

    if (!navigator.onLine) {
      enqueueOffline(stateSnapshot, Array.from(pendingChangedKeys), actorName, pendingSummary, pendingIcon);
      updateStatus('offline', 'Luar talian · setempat');
      return;
    }

    updateStatus('syncing', 'Menyegerak...');
    clearTimeout(pushDebounceTimer);
    pushDebounceTimer = setTimeout(() => {
      flushPush(stateSnapshot, actorName);
    }, 450);
  }

  async function flushPush(stateSnapshot, actorName) {
    if (!isConnectedSheets()) return;
    const keys = Array.from(pendingChangedKeys);
    const summary = pendingSummary;
    const icon = pendingIcon;
    pendingChangedKeys.clear();
    pendingSummary = '';
    pendingIcon = '🏡';

    if (!navigator.onLine) {
      enqueueOffline(stateSnapshot, keys, actorName, summary, icon);
      updateStatus('offline', 'Luar talian · setempat');
      return;
    }

    isSyncingNow = true;
    try {
      const res = await postApi('push', {
        actor: actorName,
        baseVersion: conn.lastVersion,
        changedKeys: keys,
        changeSummary: summary,
        changeIcon: icon,
        state: extractSyncPayload(stateSnapshot)
      });
      conn.lastVersion = Number(res.version || conn.lastVersion + 1);
      conn.lastSyncAt = new Date().toISOString();
      Storage.saveConnection(conn);
      Storage.saveQueue([]);
      updateStatus('synced', 'Disimpan ✓');
    } catch (_) {
      enqueueOffline(stateSnapshot, keys, actorName, summary, icon);
      updateStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Tertangguh · cuba lagi' : 'Luar talian · setempat');
    } finally {
      isSyncingNow = false;
    }
  }

  function extractSyncPayload(s) {
    const cleanDays = Number(s.autoCleanDays);
    return {
      names: s.names,
      theme: s.theme,
      telegramNotifyEnabled: Boolean(s.telegramNotifyEnabled),
      dailyReminderEnabled: Boolean(s.dailyReminderEnabled),
      autoCleanDays: Number.isFinite(cleanDays) ? Math.max(0, cleanDays) : 4,
      roster: s.roster,
      plans: s.plans,
      tasks: s.tasks,
      stock: s.stock,
      goals: s.goals,
      transactions: s.transactions,
      bills: s.bills,
      vehicles: s.vehicles
    };
  }

  function enqueueOffline(stateSnapshot, keys, actorName, summary, icon) {
    const q = Storage.loadQueue();
    const mergedKeys = Array.from(new Set([...(q[0]?.changedKeys || []), ...(keys || [])]));
    Storage.saveQueue([{
      actor: actorName,
      changedKeys: mergedKeys,
      changeSummary: summary || q[0]?.changeSummary || '',
      changeIcon: icon || q[0]?.changeIcon || '🏡',
      state: extractSyncPayload(stateSnapshot),
      queuedAt: new Date().toISOString()
    }]);
  }

  async function flushOfflineQueue() {
    if (!isConnectedSheets() || !navigator.onLine) return false;
    const q = Storage.loadQueue();
    if (!q.length) return false;
    const item = q[0];
    updateStatus('syncing', 'Hantar baris gilir...');
    try {
      const res = await postApi('push', {
        actor: item.actor,
        baseVersion: conn.lastVersion,
        changedKeys: item.changedKeys,
        changeSummary: item.changeSummary,
        changeIcon: item.changeIcon,
        state: item.state
      });
      conn.lastVersion = Number(res.version || conn.lastVersion + 1);
      conn.lastSyncAt = new Date().toISOString();
      Storage.saveConnection(conn);
      Storage.saveQueue([]);
      updateStatus('synced', 'Disimpan ✓');
      return true;
    } catch (_) {
      updateStatus('offline', 'Luar talian · setempat');
      return false;
    }
  }

  async function checkVersionTick() {
    if (!isConnectedSheets() || document.hidden || !navigator.onLine || isSyncingNow) return;
    // Cuba hantar baris gilir luar talian dahulu jika ada
    const queued = Storage.loadQueue();
    if (queued.length) {
      await flushOfflineQueue();
      return;
    }
    try {
      const res = await postApi('version');
      const remoteVer = Number(res.version || 0);
      if (remoteVer > Number(conn.lastVersion || 0)) {
        await pullNow(true);
      } else if (syncStatus !== 'synced') {
        updateStatus('synced', 'Disimpan ✓');
      }
    } catch (_) {
      if (!navigator.onLine) updateStatus('offline', 'Luar talian · setempat');
    }
  }

  function startSmartSync() {
    stopSmartSync();
    if (!isConnectedSheets()) return;
    pollTimer = setInterval(checkVersionTick, POLL_INTERVAL_MS);
  }

  function stopSmartSync() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function uploadAttachment({ module, recordId, prepared, actor }) {
    if (!isConnectedSheets()) {
      const localId = `loc_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      Storage.saveLocalAttachment(localId, prepared.dataUrl);
      return {
        id: localId,
        module,
        recordId,
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        sizeBytes: prepared.sizeBytes,
        driveFileId: '',
        driveUrl: '',
        uploadedBy: actor,
        createdAt: new Date().toISOString(),
        isLocalOnly: true
      };
    }

    updateStatus('syncing', 'Muat naik fail...');
    try {
      const res = await postApi('uploadAttachment', {
        module,
        recordId,
        fileName: prepared.fileName,
        mimeType: prepared.mimeType,
        base64Data: prepared.base64Data,
        actor
      });
      conn.lastVersion = Number(res.version || conn.lastVersion + 1);
      Storage.saveConnection(conn);
      // Simpan cache lokal supaya preview serta-merta pantas
      if (res.attachment && prepared.dataUrl && prepared.sizeBytes < 2 * 1024 * 1024) {
        Storage.saveLocalAttachment(res.attachment.id, prepared.dataUrl);
      }
      updateStatus('synced', 'Disimpan ✓');
      return res.attachment;
    } catch (err) {
      updateStatus('error', 'Gagal muat naik');
      throw err;
    }
  }

  async function fetchAttachmentPreview(attMeta) {
    const cached = Storage.getLocalAttachment(attMeta.id);
    if (cached) {
      return {
        ok: true,
        dataUrl: cached,
        fileName: attMeta.fileName,
        mimeType: attMeta.mimeType,
        sizeBytes: attMeta.sizeBytes,
        driveUrl: attMeta.driveUrl || ''
      };
    }
    if (!isConnectedSheets() || !attMeta.driveFileId) {
      throw new Error('Fail lampiran tiada dalam cache setempat.');
    }
    const res = await postApi('getAttachment', {
      attachmentId: attMeta.id,
      driveFileId: attMeta.driveFileId
    });
    if (res.dataUrl && (res.sizeBytes || 0) < 2 * 1024 * 1024) {
      Storage.saveLocalAttachment(attMeta.id, res.dataUrl);
    }
    return res;
  }

  async function deleteAttachment(attId, actor) {
    Storage.deleteLocalAttachment(attId);
    if (!isConnectedSheets() || String(attId).startsWith('loc_')) {
      return { ok: true };
    }
    const res = await postApi('deleteAttachment', { attachmentId: attId, actor });
    conn.lastVersion = Number(res.version || conn.lastVersion + 1);
    Storage.saveConnection(conn);
    return res;
  }

  async function testTelegram(actor) {
    if (!isConnectedSheets()) {
      throw new Error('Sambungkan Google Apps Script dahulu untuk uji notifikasi Telegram.');
    }
    return postApi('testTelegram', { actor });
  }

  // Listen to visibilitychange & online/offline events
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isConnectedSheets()) {
      checkVersionTick();
    }
  });
  window.addEventListener('online', () => {
    if (isConnectedSheets()) {
      flushOfflineQueue().then(() => checkVersionTick());
    }
  });
  window.addEventListener('offline', () => {
    if (isConnectedSheets()) {
      updateStatus('offline', 'Luar talian · setempat');
    }
  });

  return {
    setListeners,
    getConnection,
    isConnectedSheets,
    getStatus,
    updateStatus,
    testConnection,
    connectSheets,
    enterDemoMode,
    pullNow,
    schedulePush,
    flushOfflineQueue,
    startSmartSync,
    stopSmartSync,
    uploadAttachment,
    fetchAttachmentPreview,
    deleteAttachment,
    testTelegram
  };
})();
