/**
 * Rumah Kita v2 — Local Storage Cache, Offline Retry Queue & Client-Side Image Compression
 */
window.RKStorage = (() => {
  const { STORAGE_KEYS, makeDemoState } = window.RKConfig;
  const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

  function loadConnection() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CONFIG);
      if (!raw) {
        return {
          mode: 'unconfigured', // 'unconfigured' | 'demo' | 'sheets'
          apiUrl: '',
          pin: '',
          lastVersion: 0,
          lastSyncAt: '',
          sheetName: '',
          telegramConfigured: false
        };
      }
      return Object.assign({
        mode: 'unconfigured',
        apiUrl: '',
        pin: '',
        lastVersion: 0,
        lastSyncAt: '',
        sheetName: '',
        telegramConfigured: false
      }, JSON.parse(raw));
    } catch (_) {
      return { mode: 'unconfigured', apiUrl: '', pin: '', lastVersion: 0, lastSyncAt: '', sheetName: '', telegramConfigured: false };
    }
  }

  function saveConnection(conn) {
    try { localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(conn)); } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.STATE);
      if (!raw) return makeDemoState();
      const parsed = JSON.parse(raw);
      return Object.assign(makeDemoState(), parsed);
    } catch (_) {
      return makeDemoState();
    }
  }

  function saveState(state) {
    try { localStorage.setItem(STORAGE_KEYS.STATE, JSON.stringify(state)); } catch (_) {}
  }

  function loadQueue() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.QUEUE);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveQueue(q) {
    try { localStorage.setItem(STORAGE_KEYS.QUEUE, JSON.stringify(q)); } catch (_) {}
  }

  // Local attachment store (for Demo/Offline previews)
  function loadLocalAttachments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LOCAL_ATT);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveLocalAttachment(id, dataUrl) {
    try {
      const map = loadLocalAttachments();
      map[id] = dataUrl;
      localStorage.setItem(STORAGE_KEYS.LOCAL_ATT, JSON.stringify(map));
    } catch (_) {
      // Quota penuh; kekalkan memori sementara sahaja
    }
  }

  function getLocalAttachment(id) {
    const map = loadLocalAttachments();
    return map[id] || null;
  }

  function deleteLocalAttachment(id) {
    try {
      const map = loadLocalAttachments();
      delete map[id];
      localStorage.setItem(STORAGE_KEYS.LOCAL_ATT, JSON.stringify(map));
    } catch (_) {}
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  /**
   * Proses fail lampiran:
   * - Imej (JPEG/PNG/WebP/HEIC fallback): mampatkan automatik melalui Canvas (max 1600px, quality 0.78)
   * - PDF / Dokumen lain: baca terus selagi <= 10MB
   */
  async function prepareAttachmentFile(file) {
    if (!file) throw new Error('Tiada fail dipilih.');
    if (file.size > MAX_FILE_BYTES) {
      throw new Error('Fail melebihi had 10MB. Sila pilih fail lebih kecil.');
    }

    const mime = file.type || 'application/octet-stream';
    const isImage = mime.startsWith('image/') && !mime.includes('svg');

    if (isImage) {
      try {
        const compressed = await compressImageFile(file, 1600, 0.78);
        return compressed;
      } catch (_) {
        // Fallback baca mentah jika canvas gagal
      }
    }

    const dataUrl = await readFileAsDataUrl(file);
    const base64Data = dataUrl.split(',')[1] || '';
    return {
      fileName: file.name || `dokumen-${Date.now()}`,
      mimeType: mime,
      sizeBytes: file.size,
      dataUrl,
      base64Data,
      isImage
    };
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca fail.'));
      reader.readAsDataURL(file);
    });
  }

  function compressImageFile(file, maxDim, quality) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(file);
      img.onload = () => {
        try {
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);

          // Cuba WebP dahulu, fallback JPEG
          let outMime = 'image/jpeg';
          let dataUrl = canvas.toDataURL('image/webp', quality);
          if (dataUrl.startsWith('data:image/webp')) {
            outMime = 'image/webp';
          } else {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          const base64Data = dataUrl.split(',')[1] || '';
          const approxBytes = Math.round((base64Data.length * 3) / 4);
          const cleanBase = (file.name || 'resit').replace(/\.[^.]+$/, '');
          const ext = outMime === 'image/webp' ? 'webp' : 'jpg';
          URL.revokeObjectURL(objUrl);
          resolve({
            fileName: `${cleanBase}.${ext}`,
            mimeType: outMime,
            sizeBytes: approxBytes,
            dataUrl,
            base64Data,
            isImage: true
          });
        } catch (err) {
          URL.revokeObjectURL(objUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Gagal memuat imej untuk mampatan.'));
      };
      img.src = objUrl;
    });
  }

  return {
    MAX_FILE_BYTES,
    loadConnection,
    saveConnection,
    loadState,
    saveState,
    loadQueue,
    saveQueue,
    saveLocalAttachment,
    getLocalAttachment,
    deleteLocalAttachment,
    formatBytes,
    prepareAttachmentFile
  };
})();
