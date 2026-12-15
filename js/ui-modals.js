/**
 * Rumah Kita v2 — Production UI Controllers
 * 1) Lock / Connect Gate & 1-Tap Setup Link (#setup=...)
 * 2) Sync Status Pill (Top Bar)
 * 3) Settings: Google Sheets / Drive Connection + Telegram Bot Controls
 * 4) Attachment Picker (with auto-compression) & Lightbox Viewer
 */
window.RKModals = (() => {
  const Config = window.RKConfig;
  const Storage = window.RKStorage;
  const Sync = window.RKSync;

  let ctx = null; // injected from app.js: { getState, setState, persistAndSync, renderAll, openSheet, closeAllSheets, showToast, activeName }

  // Draft attachments keyed by sheet module ('money' | 'bill' | 'vehicle')
  const draftAttachments = { money: null, bill: null, vehicle: null };
  let lightboxCurrent = null; // { attMeta, module, recordId }

  const SVG_EYE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SVG_EYE_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 6.2A9.8 9.8 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18.2 18.2 0 0 1-3.1 3.9M6.6 6.6A17.7 17.7 0 0 0 2 12s3.8 6.5 10 6.5c1.5 0 2.9-.3 4.2-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><line x1="3" y1="3" x2="21" y2="21"/></svg>';

  function escHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function bindSwitchKeyboard(el) {
    if (!el) return;
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.click();
      }
    });
  }

  function init(appCtx) {
    ctx = appCtx;
    bindGateEvents();
    bindSettingsConnectionEvents();
    bindAttachmentPickers();
    bindLightboxEvents();
    bindSyncPillEvents();
  }

  /* ==================== 1. SYNC STATUS PILL ==================== */
  function bindSyncPillEvents() {
    const pill = document.getElementById('syncStatusPill');
    if (!pill) return;
    pill.addEventListener('click', async () => {
      if (Sync.isConnectedSheets()) {
        try {
          await Sync.pullNow(true);
          ctx.showToast('✓ Data terkini disegerakkan dari Google Sheets');
        } catch (err) {
          ctx.showToast(err.message || 'Gagal menyegerak');
        }
      } else {
        ctx.switchTab('settings');
        setTimeout(() => {
          const card = document.getElementById('settingsConnCard');
          if (card && ctx.scrollInScreen) ctx.scrollInScreen(card);
        }, 80);
      }
    });
  }

  function renderSyncStatusUI(status, label, conn) {
    const pill = document.getElementById('syncStatusPill');
    const txt = document.getElementById('syncPillText');
    if (pill && txt) {
      pill.className = `sync-pill state-${status}`;
      txt.textContent = label;
    }

    const badge = document.getElementById('settingsConnBadge');
    const meta = document.getElementById('settingsConnMeta');
    const syncSub = document.getElementById('syncStatusSub');
    const st = ctx ? ctx.getState() : null;

    if (badge) {
      if (conn.mode === 'sheets' && conn.apiUrl) {
        const isOff = status === 'offline' || status === 'error';
        badge.className = `conn-badge ${isOff ? 'offline' : 'connected'}`;
        badge.textContent = isOff ? 'Luar Talian' : `Sheets v${conn.lastVersion || 1}`;
      } else {
        badge.className = 'conn-badge';
        badge.textContent = 'Mod Demo';
      }
    }

    if (meta) {
      if (conn.mode === 'sheets' && conn.apiUrl) {
        const tStr = conn.lastSyncAt
          ? new Date(conn.lastSyncAt).toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
          : '-';
        const tgTxt = conn.telegramConfigured ? 'Telegram aktif' : 'Telegram belum set';
        meta.textContent = `Sheet: ${conn.sheetName || 'Rumah Kita'} · Kemas kini: ${tStr} · ${tgTxt}`;
      } else {
        meta.textContent = 'Data disimpan di peranti ini sahaja. Sambungkan Google Apps Script untuk Smart Sync berdua & Telegram Bot.';
      }
    }

    if (syncSub && st) {
      if (conn.mode === 'sheets' && st.syncEnabled) {
        syncSub.textContent = `Smart Sync aktif (${st.names.wifey} & ${st.names.husband}) · Semak ~7s`;
      } else if (conn.mode === 'sheets') {
        syncSub.textContent = 'Smart Sync dijeda buat sementara';
      } else {
        syncSub.textContent = 'Mod Demo setempat (sambungkan Sheets di atas untuk sync pasangan)';
      }
    }
  }

  /* ==================== 2. LOCK / CONNECT GATE ==================== */
  function openConnectGate(prefillSetup = null) {
    const gate = document.getElementById('connectGate');
    if (!gate) return;
    const conn = Sync.getConnection();
    const urlInput = document.getElementById('gateUrlInput');
    const pinInput = document.getElementById('gatePinInput');
    const banner = document.getElementById('gateSetupBanner');
    const errEl = document.getElementById('gateError');

    if (errEl) { errEl.classList.remove('show'); errEl.textContent = ''; }
    if (prefillSetup) {
      urlInput.value = prefillSetup.apiUrl || '';
      pinInput.value = prefillSetup.pin || '';
      if (banner) banner.classList.add('show');
    } else {
      urlInput.value = conn.apiUrl || '';
      pinInput.value = conn.pin || '';
      if (banner) banner.classList.remove('show');
    }

    gate.removeAttribute('inert');
    gate.setAttribute('aria-hidden', 'false');
    gate.classList.add('open');
  }

  function closeConnectGate() {
    const gate = document.getElementById('connectGate');
    if (!gate) return;
    gate.classList.remove('open');
    gate.setAttribute('aria-hidden', 'true');
    gate.setAttribute('inert', '');
  }

  function bindGateEvents() {
    const btnConnect = document.getElementById('btnGateConnect');
    const btnDemo = document.getElementById('btnGateDemo');
    const togglePin = document.getElementById('btnToggleGatePin');

    if (togglePin) {
      togglePin.addEventListener('click', () => {
        const inp = document.getElementById('gatePinInput');
        inp.type = inp.type === 'password' ? 'text' : 'password';
        togglePin.innerHTML = inp.type === 'password' ? SVG_EYE : SVG_EYE_OFF;
      });
    }

    if (btnConnect) {
      btnConnect.addEventListener('click', async () => {
        const apiUrl = document.getElementById('gateUrlInput').value.trim();
        const pin = document.getElementById('gatePinInput').value.trim();
        const errEl = document.getElementById('gateError');
        errEl.classList.remove('show');

        if (!apiUrl || !pin) {
          errEl.textContent = 'Sila masukkan kedua-dua URL Google Apps Script dan PIN Rahsia.';
          errEl.classList.add('show');
          return;
        }
        if (!/^https:\/\/script\.google(usercontent)?\.com\//i.test(apiUrl)) {
          errEl.textContent = 'URL mesti bermula dengan https://script.google.com/macros/s/.../exec';
          errEl.classList.add('show');
          return;
        }

        const origText = btnConnect.textContent;
        btnConnect.disabled = true;
        btnConnect.textContent = 'Menyambung ke Google Sheets...';
        try {
          await Sync.connectSheets(apiUrl, pin);
          populateSettingsConnFields();
          closeConnectGate();
          ctx.renderAll();
          ctx.showToast('🏡 Bersambung ke Google Sheets & Smart Sync aktif!');
        } catch (err) {
          errEl.textContent = err.message || 'Gagal menyambung. Semak URL Web App & PIN anda.';
          errEl.classList.add('show');
        } finally {
          btnConnect.disabled = false;
          btnConnect.textContent = origText;
        }
      });
    }

    if (btnDemo) {
      btnDemo.addEventListener('click', () => {
        Sync.enterDemoMode();
        populateSettingsConnFields();
        closeConnectGate();
        ctx.renderAll();
        ctx.showToast('🏡 Mod Demo Malaysia dibuka — semua fungsi sedia diuji!');
      });
    }
  }

  /* ==================== 3. SETTINGS CONNECTION & TELEGRAM ==================== */
  function populateSettingsConnFields() {
    const conn = Sync.getConnection();
    const u = document.getElementById('setApiUrlInput');
    const p = document.getElementById('setPinInput');
    if (u) u.value = conn.apiUrl || '';
    if (p) p.value = conn.pin || '';
    const st = ctx ? ctx.getState() : null;
    if (st) {
      const tgToggle = document.getElementById('toggleTelegramNotify');
      const remToggle = document.getElementById('toggleDailyReminder');
      if (tgToggle) {
        tgToggle.classList.toggle('on', Boolean(st.telegramNotifyEnabled));
        tgToggle.setAttribute('aria-checked', String(Boolean(st.telegramNotifyEnabled)));
      }
      if (remToggle) {
        remToggle.classList.toggle('on', Boolean(st.dailyReminderEnabled));
        remToggle.setAttribute('aria-checked', String(Boolean(st.dailyReminderEnabled)));
      }
    }
  }

  function bindSettingsConnectionEvents() {
    const eye = document.getElementById('btnToggleSetPin');
    if (eye) {
      eye.addEventListener('click', () => {
        const inp = document.getElementById('setPinInput');
        inp.type = inp.type === 'password' ? 'text' : 'password';
        eye.innerHTML = inp.type === 'password' ? SVG_EYE : SVG_EYE_OFF;
      });
    }

    const btnSaveConn = document.getElementById('btnSaveConn');
    if (btnSaveConn) {
      btnSaveConn.addEventListener('click', async () => {
        const apiUrl = document.getElementById('setApiUrlInput').value.trim();
        const pin = document.getElementById('setPinInput').value.trim();
        if (!apiUrl || !pin) return ctx.showToast('Isi URL Apps Script & PIN dahulu');
        const orig = btnSaveConn.textContent;
        btnSaveConn.disabled = true;
        btnSaveConn.textContent = 'Menyambung...';
        try {
          await Sync.connectSheets(apiUrl, pin);
          populateSettingsConnFields();
          ctx.renderAll();
          ctx.showToast('✓ Bersambung ke Google Sheets & Smart Sync aktif!');
        } catch (err) {
          ctx.showToast(`Ralat: ${err.message}`);
        } finally {
          btnSaveConn.disabled = false;
          btnSaveConn.textContent = orig;
        }
      });
    }

    const btnTestConn = document.getElementById('btnTestConn');
    if (btnTestConn) {
      btnTestConn.addEventListener('click', async () => {
        const apiUrl = document.getElementById('setApiUrlInput').value.trim();
        const pin = document.getElementById('setPinInput').value.trim();
        if (!apiUrl || !pin) return ctx.showToast('Isi URL & PIN untuk uji sambungan');
        const orig = btnTestConn.textContent;
        btnTestConn.disabled = true;
        btnTestConn.textContent = 'Menguji...';
        try {
          const res = await Sync.testConnection(apiUrl, pin);
          ctx.showToast(`✓ Lulus! Sheet "${res.sheetName}" (v${res.version}) · Drive ${res.driveReady ? 'OK' : '—'}`);
        } catch (err) {
          ctx.showToast(`Gagal: ${err.message}`);
        } finally {
          btnTestConn.disabled = false;
          btnTestConn.textContent = orig;
        }
      });
    }

    const btnCopySetup = document.getElementById('btnCopySetupLink');
    if (btnCopySetup) {
      btnCopySetup.addEventListener('click', async () => {
        const apiUrl = document.getElementById('setApiUrlInput').value.trim() || Sync.getConnection().apiUrl;
        const pin = document.getElementById('setPinInput').value.trim() || Sync.getConnection().pin;
        if (!apiUrl || !pin) {
          return ctx.showToast('Simpan URL Apps Script & PIN dahulu untuk jana Setup Link');
        }
        const link = Config.buildSetupLink(apiUrl, pin);
        try {
          await navigator.clipboard.writeText(link);
          ctx.showToast('🔗 Setup Link 1-tap disalin! Hantar kepada pasangan di WhatsApp/Telegram.');
        } catch (_) {
          window.prompt('Salin Setup Link ini untuk pasangan:', link);
        }
      });
    }

    const btnSyncNow = document.getElementById('btnSyncNow');
    if (btnSyncNow) {
      btnSyncNow.addEventListener('click', async () => {
        if (!Sync.isConnectedSheets()) return ctx.showToast('Sambungkan Google Sheets dahulu');
        try {
          await Sync.flushOfflineQueue();
          await Sync.pullNow(true);
          ctx.showToast('✓ Segerak selesai!');
        } catch (err) {
          ctx.showToast(`Gagal segerak: ${err.message}`);
        }
      });
    }

    const btnOpenGate = document.getElementById('btnOpenConnectGate');
    if (btnOpenGate) {
      btnOpenGate.addEventListener('click', () => openConnectGate());
    }

    // Telegram Toggles & Test Button
    const tgToggle = document.getElementById('toggleTelegramNotify');
    if (tgToggle) {
      bindSwitchKeyboard(tgToggle);
      tgToggle.addEventListener('click', () => {
        const st = ctx.getState();
        st.telegramNotifyEnabled = !st.telegramNotifyEnabled;
        tgToggle.classList.toggle('on', st.telegramNotifyEnabled);
        tgToggle.setAttribute('aria-checked', String(st.telegramNotifyEnabled));
        ctx.persistAndSync(['settings'], '', '');
        ctx.showToast(st.telegramNotifyEnabled ? '📣 Notifikasi Telegram pasangan diaktifkan' : '🔕 Notifikasi Telegram pasangan dimatikan');
      });
    }

    const remToggle = document.getElementById('toggleDailyReminder');
    if (remToggle) {
      bindSwitchKeyboard(remToggle);
      remToggle.addEventListener('click', () => {
        const st = ctx.getState();
        st.dailyReminderEnabled = !st.dailyReminderEnabled;
        remToggle.classList.toggle('on', st.dailyReminderEnabled);
        remToggle.setAttribute('aria-checked', String(st.dailyReminderEnabled));
        ctx.persistAndSync(['settings'], '', '');
        ctx.showToast(st.dailyReminderEnabled ? '⏰ Peringatan pagi bil & kenderaan aktif' : '⏰ Peringatan pagi dijeda');
      });
    }

    const btnTestTg = document.getElementById('btnTestTelegram');
    if (btnTestTg) {
      btnTestTg.addEventListener('click', async () => {
        if (!Sync.isConnectedSheets()) {
          return ctx.showToast('Sambungkan Google Apps Script dahulu untuk uji Telegram Bot');
        }
        const orig = btnTestTg.textContent;
        btnTestTg.disabled = true;
        btnTestTg.textContent = 'Menghantar ujian...';
        try {
          await Sync.testTelegram(ctx.activeName());
          ctx.showToast('✈️ Mesej ujian berjaya dihantar ke group Telegram!');
        } catch (err) {
          ctx.showToast(`Telegram: ${err.message}`);
        } finally {
          btnTestTg.disabled = false;
          btnTestTg.textContent = orig;
        }
      });
    }
  }

  /* ==================== 4. ATTACHMENT PICKER & LIGHTBOX ==================== */
  function bindAttachmentPickers() {
    ['money', 'bill', 'vehicle'].forEach((mod) => {
      const cap = mod.charAt(0).toUpperCase() + mod.slice(1);
      const btn = document.getElementById(`btnPickAtt${cap}`);
      const inp = document.getElementById(`inputAtt${cap}`);
      const clearBtn = document.getElementById(`btnClearAtt${cap}`);

      if (btn && inp) {
        btn.addEventListener('click', () => inp.click());
        inp.addEventListener('change', async () => {
          const file = inp.files && inp.files[0];
          if (!file) return;
          const origLabel = btn.textContent;
          btn.textContent = 'Memproses & mampatkan fail...';
          btn.disabled = true;
          try {
            const prepared = await Storage.prepareAttachmentFile(file);
            draftAttachments[mod] = prepared;
            renderDraftPreview(mod);
          } catch (err) {
            ctx.showToast(err.message || 'Gagal memproses fail');
          } finally {
            btn.textContent = origLabel;
            btn.disabled = false;
            inp.value = '';
          }
        });
      }

      if (clearBtn) {
        clearBtn.addEventListener('click', () => clearDraftAttachment(mod));
      }
    });

    // Quick attach directly onto an existing record
    const quickInp = document.getElementById('quickAttachFileInput');
    if (quickInp) {
      quickInp.addEventListener('change', async () => {
        const file = quickInp.files && quickInp.files[0];
        const mod = quickInp.dataset.module;
        const recId = quickInp.dataset.recordId;
        quickInp.value = '';
        if (!file || !mod || !recId) return;
        try {
          ctx.showToast('📎 Memproses lampiran...');
          const prepared = await Storage.prepareAttachmentFile(file);
          const attMeta = await Sync.uploadAttachment({
            module: mod,
            recordId: recId,
            prepared,
            actor: ctx.activeName()
          });
          ctx.attachToRecord(mod, recId, attMeta);
          ctx.showToast(`✓ Lampiran disimpan: ${attMeta.fileName}`);
        } catch (err) {
          ctx.showToast(`Lampiran gagal: ${err.message}`);
        }
      });
    }
  }

  function triggerQuickAttach(module, recordId) {
    const quickInp = document.getElementById('quickAttachFileInput');
    if (!quickInp) return;
    quickInp.dataset.module = module;
    quickInp.dataset.recordId = recordId;
    quickInp.click();
  }

  function renderDraftPreview(mod) {
    const cap = mod.charAt(0).toUpperCase() + mod.slice(1);
    const bar = document.getElementById(`previewAtt${cap}`);
    const thumb = document.getElementById(`thumbAtt${cap}`);
    const nameEl = document.getElementById(`nameAtt${cap}`);
    const metaEl = document.getElementById(`metaAtt${cap}`);
    const draft = draftAttachments[mod];

    if (!bar) return;
    if (!draft) {
      bar.classList.remove('show');
      return;
    }
    bar.classList.add('show');
    if (draft.isImage && draft.dataUrl) {
      thumb.innerHTML = `<img src="${draft.dataUrl}" alt="Pratonton" style="width:100%;height:100%;object-fit:cover;border-radius:10px;" />`;
    } else {
      thumb.textContent = draft.mimeType.includes('pdf') ? '📄' : '📎';
    }
    nameEl.textContent = draft.fileName;
    metaEl.textContent = `${Storage.formatBytes(draft.sizeBytes)} · ${draft.isImage ? 'Dimampatkan' : 'Dokumen'}`;
  }

  function getDraftAttachment(mod) {
    return draftAttachments[mod] || null;
  }

  function clearDraftAttachment(mod) {
    draftAttachments[mod] = null;
    renderDraftPreview(mod);
  }

  async function openLightbox(attId, module, recordId) {
    const st = ctx.getState();
    const attMeta = (st.attachments || []).find((a) => a.id === attId);
    if (!attMeta) return ctx.showToast('Lampiran tidak dijumpai');

    lightboxCurrent = { attMeta, module, recordId };
    const titleEl = document.getElementById('lightboxTitle');
    const stageEl = document.getElementById('lightboxStage');
    const metaEl = document.getElementById('lightboxMeta');
    const dlBtn = document.getElementById('btnLightboxDownload');
    const driveBtn = document.getElementById('btnLightboxDrive');

    const safeName = escHtml(attMeta.fileName || 'Lampiran');
    const safeUploader = escHtml(attMeta.uploadedBy || 'Pasangan');
    titleEl.textContent = attMeta.fileName || 'Lampiran';
    metaEl.innerHTML = `<span>${escHtml(Storage.formatBytes(attMeta.sizeBytes))}</span><span>Oleh ${safeUploader}</span>`;
    stageEl.innerHTML = `<div class="lightbox-pdf-card">Memuat lampiran...</div>`;
    dlBtn.style.display = 'none';
    driveBtn.style.display = attMeta.driveUrl ? 'inline-flex' : 'none';
    if (attMeta.driveUrl) driveBtn.href = attMeta.driveUrl;

    ctx.openSheet('sheetLightbox');

    try {
      const res = await Sync.fetchAttachmentPreview(attMeta);
      const isImg = (res.mimeType || attMeta.mimeType || '').startsWith('image/');
      if (res.dataUrl && isImg) {
        stageEl.innerHTML = `<img src="${escHtml(res.dataUrl)}" alt="${safeName}" />`;
        dlBtn.href = res.dataUrl;
        dlBtn.download = attMeta.fileName || 'resit.webp';
        dlBtn.style.display = 'inline-flex';
      } else if (res.dataUrl) {
        stageEl.innerHTML = `
          <div class="lightbox-pdf-card">
            <div class="lightbox-pdf-icon">📄</div>
            <div><strong>${safeName}</strong></div>
            <div style="margin-top:4px;font-size:12px;">Fail PDF / Dokumen sedia dimuat turun atau dibuka di Google Drive.</div>
          </div>`;
        dlBtn.href = res.dataUrl;
        dlBtn.download = attMeta.fileName || 'dokumen.pdf';
        dlBtn.style.display = 'inline-flex';
      } else {
        stageEl.innerHTML = `
          <div class="lightbox-pdf-card">
            <div class="lightbox-pdf-icon">☁️</div>
            <div>Fail bersaiz besar — klik <strong>Drive</strong> untuk lihat penuh.</div>
          </div>`;
      }
    } catch (err) {
      stageEl.innerHTML = `
        <div class="lightbox-pdf-card">
          <div class="lightbox-pdf-icon">⚠️</div>
          <div>${escHtml(err.message || 'Gagal memuat pratonton.')}</div>
        </div>`;
    }
  }

  function bindLightboxEvents() {
    const btnDel = document.getElementById('btnLightboxDelete');
    if (btnDel) {
      btnDel.addEventListener('click', async () => {
        if (!lightboxCurrent) return;
        const { attMeta, module, recordId } = lightboxCurrent;
        try {
          await Sync.deleteAttachment(attMeta.id, ctx.activeName());
          ctx.detachFromRecord(module, recordId, attMeta.id);
          ctx.closeAllSheets();
          ctx.showToast('Lampiran dipadam');
        } catch (err) {
          ctx.showToast(`Gagal padam: ${err.message}`);
        }
      });
    }
  }

  return {
    init,
    openConnectGate,
    closeConnectGate,
    populateSettingsConnFields,
    renderSyncStatusUI,
    getDraftAttachment,
    clearDraftAttachment,
    triggerQuickAttach,
    openLightbox
  };
})();
