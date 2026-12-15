/**
 * Rumah Kita v2 — Configuration, Date Utilities, Setup Link & Default States
 * Sifar data peribadi / rahsia dalam repo.
 */
window.RKConfig = (() => {
  const STORAGE_KEYS = {
    STATE: 'rumah_kita_prod_state_v2',
    CONFIG: 'rumah_kita_prod_conn_v2',
    QUEUE: 'rumah_kita_prod_queue_v2',
    LOCAL_ATT: 'rumah_kita_prod_local_att_v2'
  };

  const ASSETS = {
    WIFEY: './assets/avatar-wifey.webp',
    HUSBAND: './assets/avatar-husband.webp',
    BUNNY: './assets/mascot-bunny.webp',
    HERO: './assets/hero-night-house.webp'
  };

  const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  function pad2(n) { return String(n).padStart(2, '0'); }

  function toIsoDate(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseIsoDate(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function todayDate() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function addDays(baseDate, offset) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    d.setDate(d.getDate() + offset);
    return d;
  }

  // Monday-first week containing baseDate
  function getCurrentWeekDays(baseDate) {
    const d = baseDate || todayDate();
    const dow = d.getDay(); // 0 Sun .. 6 Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const monday = addDays(d, mondayOffset);
    const todayIso = toIsoDate(todayDate());
    const out = [];
    for (let i = 0; i < 7; i++) {
      const cur = addDays(monday, i);
      const iso = toIsoDate(cur);
      out.push({
        iso,
        day: cur.getDate(),
        month: cur.getMonth(),
        year: cur.getFullYear(),
        dow: DOW_SHORT[cur.getDay()],
        monthShort: MONTH_SHORT[cur.getMonth()],
        isToday: iso === todayIso
      });
    }
    return out;
  }

  function getMonthMeta(year, month) {
    const first = new Date(year, month, 1);
    const days = new Date(year, month + 1, 0).getDate();
    const rawDow = first.getDay(); // 0=Sun..6=Sat
    const startDow = rawDow === 0 ? 6 : rawDow - 1; // Mon=0..Sun=6
    return {
      year,
      month,
      label: `${MONTH_NAMES[month]} ${year}`,
      shortMonth: MONTH_SHORT[month],
      days,
      startDow
    };
  }

  function formatShortDate(iso) {
    const d = parseIsoDate(iso);
    if (!d) return String(iso || '');
    return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
  }

  function formatHeroEyebrow(d) {
    const dt = d || todayDate();
    return `${DOW_SHORT[dt.getDay()].toUpperCase()} ${dt.getDate()} ${MONTH_SHORT[dt.getMonth()].toUpperCase()} · RUMAH KITA`;
  }

  function dynamicMalayGreeting(theme) {
    if (theme === 'dim') return 'Selamat malam,';
    const hr = new Date().getHours();
    if (hr >= 5 && hr < 12) return 'Selamat pagi,';
    if (hr >= 12 && hr < 15) return 'Selamat tengah hari,';
    if (hr >= 15 && hr < 19) return 'Selamat petang,';
    return 'Selamat malam,';
  }

  function makeDemoState() {
    const today = todayDate();
    const week = getCurrentWeekDays(today);
    const roster = {};
    const patterns = [
      { wifey: 'work', husband: 'work' },
      { wifey: 'work', husband: 'work' },
      { wifey: 'work', husband: 'dayoff' },
      { wifey: 'dayoff', husband: 'work' },
      { wifey: 'work', husband: 'work' },
      { wifey: 'dayoff', husband: 'dayoff' },
      { wifey: 'vacation', husband: 'vacation' }
    ];
    week.forEach((w, i) => {
      roster[w.iso] = Object.assign({}, patterns[i]);
    });
    // Tambah 2 tanda tambahan dalam bulan semasa
    const extra1 = toIsoDate(addDays(today, 7));
    const extra2 = toIsoDate(addDays(today, 10));
    roster[extra1] = { wifey: 'work', husband: 'work' };
    roster[extra2] = { wifey: 'vacation', husband: 'vacation' };

    const plan1Iso = toIsoDate(addDays(today, 1));
    const plan2Iso = toIsoDate(addDays(today, 4));
    const plan3Iso = toIsoDate(addDays(today, 6));
    const billDue1 = toIsoDate(addDays(today, 3));
    const billDue2 = toIsoDate(addDays(today, -2));
    const billDue3 = toIsoDate(addDays(today, -1));
    const billDue4 = toIsoDate(addDays(today, 9));
    const svc1Iso = toIsoDate(addDays(today, 5));
    const rt1Iso = toIsoDate(addDays(today, 24));
    const rt2Iso = toIsoDate(addDays(today, 180));

    return {
      activeTab: 'home',
      orgTab: 'lists',
      theme: 'twilight',
      syncEnabled: true,
      telegramNotifyEnabled: true,
      dailyReminderEnabled: true,
      autoCleanDays: 4,
      signedOut: false,
      activeUser: 'wifey',
      names: { wifey: 'Wifey', husband: 'Husband' },
      selectedHomeDate: toIsoDate(today),
      calYear: today.getFullYear(),
      calMonth: today.getMonth(),
      quickMark: 'off',
      roster,
      plans: [
        { id: 'p1', date: plan1Iso, time: '8:00 pm', title: 'Dinner ulang tahun berdua', who: 'both', notes: '' },
        { id: 'p2', date: plan2Iso, time: '10:30 am', title: 'Servis Perodua Ativa 40k km', who: 'husband', notes: '' },
        { id: 'p3', date: plan3Iso, time: '9:00 am', title: 'Short getaway Cameron Highlands', who: 'both', notes: '' }
      ],
      tasks: [
        { id: 't1', text: 'Basuh baju & sidai sebelum hujan', who: 'wifey', done: false, createdAt: new Date().toISOString(), completedAt: '' },
        { id: 't2', text: 'Bayar bil TNB & semak meter air', who: 'husband', done: false, createdAt: new Date().toISOString(), completedAt: '' },
        { id: 't3', text: 'Kemas rak dapur & susun stok kering', who: 'both', done: false, createdAt: new Date().toISOString(), completedAt: '' }
      ],
      stock: [
        { id: 's1', name: 'Susu segar Farm Fresh', qty: 1, min: 2, unit: 'kotak' },
        { id: 's2', name: 'Beras Jati 10kg', qty: 1, min: 1, unit: 'beg' },
        { id: 's3', name: 'Sabun basuh baju Top', qty: 3, min: 1, unit: 'botol' },
        { id: 's4', name: 'Telur Gred A (30 biji)', qty: 2, min: 1, unit: 'papan' }
      ],
      goals: [
        { id: 'g1', text: 'Save RM 5,000 (Tabung Kecemasan)', who: 'both', done: false, sortOrder: 0, completedAt: '' },
        { id: 'g2', text: 'Beli rak dapur & organizer baru', who: 'wifey', done: false, sortOrder: 1, completedAt: '' },
        { id: 'g3', text: 'Susun bajet raya 2027 awal', who: 'husband', done: false, sortOrder: 2, completedAt: '' }
      ],
      transactions: [
        { id: 'tx1', type: 'in',  label: 'Gaji bulanan (Husband)', amount: 5200, category: 'Gaji', who: 'husband', date: formatShortDate(toIsoDate(addDays(today, -10))), attachmentId: '' },
        { id: 'tx2', type: 'in',  label: 'Gaji bulanan (Wifey)', amount: 3300, category: 'Gaji', who: 'wifey', date: formatShortDate(toIsoDate(addDays(today, -10))), attachmentId: '' },
        { id: 'tx3', type: 'out', label: 'Ansuran rumah & penyelenggaraan', amount: 1450, category: 'Rumah', who: 'both', date: formatShortDate(toIsoDate(addDays(today, -6))), attachmentId: '' },
        { id: 'tx4', type: 'out', label: 'Barang dapur & pasar basah', amount: 420, category: 'Dapur', who: 'wifey', date: formatShortDate(toIsoDate(addDays(today, -3))), attachmentId: '' },
        { id: 'tx5', type: 'out', label: 'Minyak kereta & tol', amount: 270, category: 'Kenderaan', who: 'husband', date: formatShortDate(toIsoDate(addDays(today, -1))), attachmentId: '' }
      ],
      bills: [
        { id: 'bl1', name: 'Bil Elektrik TNB', amount: 185, dueDate: billDue1, due: formatShortDate(billDue1), paid: false, paidAt: '', attachmentId: '' },
        { id: 'bl2', name: 'Unifi Fibre 300Mbps', amount: 129, dueDate: billDue2, due: formatShortDate(billDue2), paid: true, paidAt: new Date().toISOString(), attachmentId: '' },
        { id: 'bl3', name: 'Bil Air Selangor', amount: 32, dueDate: billDue3, due: formatShortDate(billDue3), paid: true, paidAt: new Date().toISOString(), attachmentId: '' },
        { id: 'bl4', name: 'Penapis Air Coway', amount: 95, dueDate: billDue4, due: formatShortDate(billDue4), paid: false, paidAt: '', attachmentId: '' }
      ],
      vehicles: [
        { id: 'v1', name: 'Perodua Ativa (VKM 4821)', plate: 'VKM 4821', nextServiceDate: svc1Iso, nextService: `${formatShortDate(svc1Iso)} · 40,000 km`, roadtax: rt1Iso, dueSoon: true, attachmentId: '' },
        { id: 'v2', name: 'Honda City (WYY 8812)', plate: 'WYY 8812', nextServiceDate: '', nextService: '20 Jan · 65,000 km', roadtax: rt2Iso, dueSoon: false, attachmentId: '' }
      ],
      attachments: []
    };
  }

  function makeEmptyState() {
    const s = makeDemoState();
    s.roster = {};
    s.plans = [];
    s.tasks = [];
    s.stock = [];
    s.goals = [];
    s.transactions = [];
    s.bills = [];
    s.vehicles = [];
    s.attachments = [];
    return s;
  }

  // 1-Tap Setup Link: encode/decode #setup=<base64url> (hash tidak dihantar ke server)
  function buildSetupLink(apiUrl, pin) {
    const payload = JSON.stringify({ u: String(apiUrl || '').trim(), p: String(pin || '').trim() });
    const bytes = new TextEncoder().encode(payload);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    const base = window.location.origin + window.location.pathname;
    return `${base}#setup=${b64}`;
  }

  function parseSetupHash() {
    const h = window.location.hash || '';
    const m = h.match(/^#setup=([A-Za-z0-9_-]+)$/);
    if (!m) return null;
    try {
      let b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (parsed && parsed.u && parsed.p) {
        return { apiUrl: String(parsed.u).trim(), pin: String(parsed.p).trim() };
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function clearUrlHash() {
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (_) {}
  }

  return {
    STORAGE_KEYS,
    ASSETS,
    MONTH_NAMES,
    MONTH_SHORT,
    DOW_SHORT,
    toIsoDate,
    parseIsoDate,
    todayDate,
    addDays,
    getCurrentWeekDays,
    getMonthMeta,
    formatShortDate,
    formatHeroEyebrow,
    dynamicMalayGreeting,
    makeDemoState,
    makeEmptyState,
    buildSetupLink,
    parseSetupHash,
    clearUrlHash
  };
})();
