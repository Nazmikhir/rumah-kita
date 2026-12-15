/**
 * Rumah Kita v2 — Main Application Engine
 * 100% Twilight Plum UI/UX & 5-Slot Navigation + Smart Sync + Google Drive Attachments + PWA
 */
(() => {
  const Config = window.RKConfig;
  const Storage = window.RKStorage;
  const Sync = window.RKSync;
  const Modals = window.RKModals;

  let state = Storage.loadState();

  function getState() { return state; }
  function setState(next) { state = next; }

  function persistLocalOnly() {
    Storage.saveState(state);
  }

  function persistAndSync(changedKeys, changeSummary = '', changeIcon = '🏡') {
    Storage.saveState(state);
    Sync.schedulePush(state, changedKeys, activeName(), changeSummary, changeIcon);
  }

  // Utilities
  const SVG_TRASH = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
  const DAY_MS = 24 * 60 * 60 * 1000;

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }
  function fmtRM(n) {
    const num = Number(n) || 0;
    return 'RM ' + num.toLocaleString('en-MY', { maximumFractionDigits: 2 });
  }
  function ownerLabel(who) {
    if (who === 'wifey') return state.names.wifey;
    if (who === 'husband') return state.names.husband;
    return 'Both';
  }
  function activeName() {
    return state.names[state.activeUser] || 'Wifey';
  }
  function getAutoCleanDays() {
    const v = Number(state.autoCleanDays);
    return Number.isFinite(v) ? Math.max(0, v) : 4;
  }
  function formatAutoCleanLabel(completedAt) {
    const days = getAutoCleanDays();
    if (days <= 0) return '';
    const parsed = completedAt ? Date.parse(completedAt) : NaN;
    const baseMs = Number.isNaN(parsed) ? Date.now() : parsed;
    const msLeft = (baseMs + days * DAY_MS) - Date.now();
    if (msLeft <= 0) return 'Auto-buang hari ini';
    const daysLeft = Math.ceil(msLeft / DAY_MS);
    if (daysLeft <= 1) return 'Auto-buang hari ini';
    return `Auto-buang dalam ${daysLeft} hari`;
  }
  function renderRemoveBtn(kind, id, label) {
    return `<button type="button" class="icon-remove-btn" data-remove-kind="${kind}" data-remove-id="${escapeHtml(id)}" aria-label="Buang ${escapeHtml(label)}" title="Buang">${SVG_TRASH}</button>`;
  }

  function pruneCompletedItems(shouldSync = false) {
    const days = getAutoCleanDays();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const cutoffMs = days * DAY_MS;

    let tasksChanged = false;
    let goalsChanged = false;
    let removedCount = 0;

    if (Array.isArray(state.tasks)) {
      const nextTasks = [];
      state.tasks.forEach((t) => {
        if (t && t.done) {
          let doneMs = t.completedAt ? Date.parse(t.completedAt) : NaN;
          if (Number.isNaN(doneMs)) {
            t.completedAt = nowIso;
            doneMs = nowMs;
            tasksChanged = true;
          }
          if (days > 0 && (nowMs - doneMs) >= cutoffMs) {
            tasksChanged = true;
            removedCount += 1;
            return;
          }
        }
        nextTasks.push(t);
      });
      state.tasks = nextTasks;
    }

    if (Array.isArray(state.goals)) {
      const nextGoals = [];
      state.goals.forEach((g) => {
        if (g && g.done) {
          let doneMs = g.completedAt ? Date.parse(g.completedAt) : NaN;
          if (Number.isNaN(doneMs)) {
            g.completedAt = nowIso;
            doneMs = nowMs;
            goalsChanged = true;
          }
          if (days > 0 && (nowMs - doneMs) >= cutoffMs) {
            goalsChanged = true;
            removedCount += 1;
            return;
          }
        }
        nextGoals.push(g);
      });
      state.goals = nextGoals;
    }

    const changedKeys = [];
    if (tasksChanged) changedKeys.push('tasks');
    if (goalsChanged) changedKeys.push('goals');

    if (changedKeys.length) {
      if (shouldSync) {
        persistAndSync(changedKeys, '', '');
      } else {
        persistLocalOnly();
      }
    }
    return removedCount;
  }

  // Toast
  let toastTimer = null;
  let undoFn = null;
  function showToast(msg, onUndo = null) {
    const el = document.getElementById('toast');
    const txt = document.getElementById('toastText');
    const btn = document.getElementById('toastUndoBtn');
    txt.textContent = msg;
    undoFn = onUndo;
    btn.style.display = onUndo ? 'inline-block' : 'none';
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), onUndo ? 4500 : 3200);
  }
  document.getElementById('toastUndoBtn').addEventListener('click', () => {
    if (undoFn) undoFn();
    document.getElementById('toast').classList.remove('show');
  });

  // Accessible Sheet Helpers
  function openSheet(id) {
    closeAllSheets();
    const el = document.getElementById(id);
    if (el) {
      el.removeAttribute('inert');
      el.setAttribute('aria-hidden', 'false');
      el.classList.add('open');
    }
    if (id === 'sheetFab') document.getElementById('btnCenterFab').classList.add('open');
  }
  function closeAllSheets() {
    document.querySelectorAll('.sheet-backdrop').forEach((s) => {
      s.classList.remove('open');
      s.setAttribute('aria-hidden', 'true');
      s.setAttribute('inert', '');
    });
    document.getElementById('btnCenterFab').classList.remove('open');
  }
  document.querySelectorAll('.sheet-backdrop').forEach((b) => {
    b.addEventListener('click', (e) => { if (e.target === b) closeAllSheets(); });
  });
  document.querySelectorAll('[data-close-sheet]').forEach((b) => b.addEventListener('click', closeAllSheets));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAllSheets(); });

  function scrollInScreen(el, offset = 16) {
    const scroller = document.getElementById('screenScroll');
    const shell = document.querySelector('.phone-shell');
    if (shell && shell.scrollTop !== 0) shell.scrollTop = 0;
    if (!scroller || !el) return;
    const top = Math.max(
      0,
      el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - offset
    );
    scroller.scrollTo({ top, behavior: 'smooth' });
  }

  // Tab Switching (5-Slot Floating Bottom Nav KEPT 100%)
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll('.tab-view').forEach((v) => v.classList.remove('active'));
    const t = document.getElementById(`tab-${tabName}`);
    if (t) t.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.nav === tabName));
    const shell = document.querySelector('.phone-shell');
    if (shell) shell.scrollTop = 0;
    document.getElementById('screenScroll').scrollTo({ top: 0, behavior: 'instant' });
    persistLocalOnly();
  }
  function switchOrgTab(subName) {
    state.orgTab = subName;
    document.querySelectorAll('#orgSubTabs .seg-btn').forEach((b) => {
      const active = b.dataset.orgTab === subName;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.org-pane').forEach((p) => {
      p.classList.toggle('active', p.id === `org-pane-${subName}`);
    });
    persistLocalOnly();
  }

  document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.nav)));
  document.querySelectorAll('[data-switch-tab]').forEach((el) => el.addEventListener('click', () => switchTab(el.dataset.switchTab)));
  document.querySelectorAll('#orgSubTabs .seg-btn').forEach((b) => b.addEventListener('click', () => switchOrgTab(b.dataset.orgTab)));
  document.querySelectorAll('[data-org-jump]').forEach((el) => {
    el.addEventListener('click', () => {
      switchOrgTab(el.dataset.orgJump);
      switchTab('organise');
      const focus = el.dataset.focusBlock;
      if (focus) {
        setTimeout(() => {
          const map = { groceries: 'blockGroceries', tasks: 'blockTasks', goals: 'blockGoals' };
          const target = document.getElementById(map[focus]);
          if (target) scrollInScreen(target);
        }, 80);
      }
    });
  });

  function syncOwnerSelects() {
    const w = escapeHtml(state.names.wifey);
    const h = escapeHtml(state.names.husband);
    const opts3 = `<option value="wifey">${w}</option><option value="husband">${h}</option><option value="both">Both / Either</option>`;
    const opts2 = `<option value="wifey">${w}</option><option value="husband">${h}</option><option value="both">Shared</option>`;
    ['goalOwnerSelect', 'taskWhoSelect', 'planOwnerSelect'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) { el.innerHTML = opts3; el.value = state.activeUser; }
    });
    const mSel = document.getElementById('moneyWhoSelect');
    if (mSel) { mSel.innerHTML = opts2; mSel.value = state.activeUser; }
  }

  function applyIdentityAndTheme() {
    document.body.classList.toggle('partner-husband', state.activeUser === 'husband');
    document.body.classList.remove('mode-dim', 'mode-dusk');
    if (state.theme === 'dim') document.body.classList.add('mode-dim');
    if (state.theme === 'dusk') document.body.classList.add('mode-dusk');

    // Update theme-color meta tag & root background dynamically
    const themeBg = state.theme === 'dim' ? '#100C17' : (state.theme === 'dusk' ? '#211932' : '#181322');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', themeBg);
    }
    document.documentElement.style.backgroundColor = themeBg;

    document.getElementById('heroEyebrowText').textContent = Config.formatHeroEyebrow();
    document.getElementById('greetingTime').textContent = Config.dynamicMalayGreeting(state.theme);
    document.getElementById('greetingUserName').textContent = activeName();
    document.getElementById('topAvatarImg').src = state.activeUser === 'wifey' ? Config.ASSETS.WIFEY : Config.ASSETS.HUSBAND;

    const nextPill = document.getElementById('btnNextUpPartnerPill');
    nextPill.textContent = activeName();
    nextPill.className = `partner-pill ${state.activeUser}`;

    document.getElementById('famWifeyName').textContent = state.names.wifey;
    document.getElementById('famHusbandName').textContent = state.names.husband;
    document.getElementById('soWifeyName').textContent = state.names.wifey;
    document.getElementById('soHusbandName').textContent = state.names.husband;
    document.getElementById('famCardWifey').classList.toggle('active-user', state.activeUser === 'wifey');
    document.getElementById('famCardHusband').classList.toggle('active-user', state.activeUser === 'husband');

    document.getElementById('legWifey').textContent = `${state.names.wifey} working`;
    document.getElementById('legHusband').textContent = `${state.names.husband} working`;

    const sw = document.getElementById('setBtnWifey');
    const sh = document.getElementById('setBtnHusband');
    sw.textContent = `I'm ${state.names.wifey}`;
    sh.textContent = `I'm ${state.names.husband}`;
    sw.className = `choice-chip ${state.activeUser === 'wifey' ? 'wifey-active' : ''}`;
    sh.className = `choice-chip ${state.activeUser === 'husband' ? 'husband-active' : ''}`;

    document.querySelectorAll('#themeChips .choice-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.theme === state.theme);
    });

    const curClean = getAutoCleanDays();
    document.querySelectorAll('#autoCleanChips .choice-chip').forEach((c) => {
      const isAct = Number(c.dataset.autoclean) === curClean;
      c.classList.toggle('active', isAct);
      c.setAttribute('aria-checked', String(isAct));
    });

    const so = document.getElementById('signedOutCover');
    so.classList.toggle('open', !!state.signedOut);
    so.setAttribute('aria-hidden', String(!state.signedOut));
    if (state.signedOut) so.removeAttribute('inert');
    else so.setAttribute('inert', '');

    syncOwnerSelects();
    Modals.populateSettingsConnFields();
    const st = Sync.getStatus();
    Modals.renderSyncStatusUI(st.status, st.label, Sync.getConnection());
  }

  function computeNextUp() {
    const todayIso = Config.toIsoDate(Config.todayDate());
    const upcomingPlans = state.plans
      .filter((p) => p.date && p.date >= todayIso)
      .sort((a, b) => a.date.localeCompare(b.date));
    if (upcomingPlans.length) {
      const p = upcomingPlans[0];
      return {
        title: p.title,
        sub: `${Config.formatShortDate(p.date)} · ${p.time} · ${ownerLabel(p.who)}`
      };
    }
    const unpaidBills = state.bills.filter((b) => !b.paid);
    if (unpaidBills.length) {
      const b = unpaidBills[0];
      return {
        title: `${b.name} (${fmtRM(b.amount)})`,
        sub: `Bil belum bayar · Tarikh akhir ${b.due || Config.formatShortDate(b.dueDate)}`
      };
    }
    const dueVeh = state.vehicles.find((v) => v.dueSoon);
    if (dueVeh) {
      return {
        title: `Servis ${dueVeh.name}`,
        sub: `${dueVeh.nextService} · Roadtax ${dueVeh.roadtax}`
      };
    }
    const openTasks = state.tasks.filter((t) => !t.done);
    if (openTasks.length) {
      return {
        title: openTasks[0].text,
        sub: `Daily task · ${ownerLabel(openTasks[0].who)}`
      };
    }
    return {
      title: 'All clear',
      sub: 'Nothing coming up. Add a plan in Calendar or a task in Lists.'
    };
  }

  function computeMoneyTotals() {
    let moneyIn = 0;
    let moneyOut = 0;
    state.transactions.forEach((tx) => {
      if (tx.type === 'in') moneyIn += Number(tx.amount) || 0;
      else moneyOut += Number(tx.amount) || 0;
    });
    return { moneyIn, moneyOut, balance: moneyIn - moneyOut };
  }

  function getGroceryItems() {
    return state.stock.filter((s) => Number(s.qty) <= Number(s.min));
  }

  // Render Home (5 Cards Twilight Plum 1:1)
  function renderHome() {
    const nu = computeNextUp();
    document.getElementById('homeNextUpTitle').textContent = nu.title;
    document.getElementById('homeNextUpSub').textContent = nu.sub;

    const m = computeMoneyTotals();
    document.getElementById('homeThisMonthSummary').innerHTML =
      `<span style="white-space:nowrap;">In <strong>${fmtRM(m.moneyIn)}</strong></span> · <span style="white-space:nowrap;">Out <strong>${fmtRM(m.moneyOut)}</strong></span> · <span style="white-space:nowrap;">Bal <strong>${fmtRM(m.balance)}</strong></span>`;

    // Card 2: 7-Day Couple Roster Strip (Dynamic Current Week)
    const weekDays = Config.getCurrentWeekDays();
    if (!weekDays.some((w) => w.iso === state.selectedHomeDate)) {
      state.selectedHomeDate = (weekDays.find((w) => w.isToday) || weekDays[0]).iso;
    }

    const strip = document.getElementById('weekStrip');
    strip.innerHTML = weekDays.map((d) => {
      const isActive = d.iso === state.selectedHomeDate;
      const marks = state.roster[d.iso] || {};
      const hasPlan = state.plans.some((p) => p.date === d.iso);
      const hasVac = marks.wifey === 'vacation' || marks.husband === 'vacation';
      return `
        <button class="day-cell ${isActive ? 'active' : ''}" data-hdate="${d.iso}" role="tab" aria-selected="${isActive}">
          <span class="day-dow">${d.dow}</span>
          <span class="day-num">${d.day}</span>
          <span class="day-markers">
            ${marks.wifey === 'work' ? '<span class="wk-bar w"></span>' : ''}
            ${marks.husband === 'work' ? '<span class="wk-bar h"></span>' : ''}
            ${hasVac ? '<span class="wk-plane">✈️</span>' : ''}
            ${hasPlan ? '<span class="wk-plan-dot"></span>' : ''}
          </span>
        </button>
      `;
    }).join('');

    strip.querySelectorAll('.day-cell').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedHomeDate = btn.dataset.hdate;
        persistLocalOnly();
        renderHome();
      });
    });

    const selDay = weekDays.find((d) => d.iso === state.selectedHomeDate) || weekDays[0];
    const dayPlans = state.plans.filter((p) => p.date === selDay.iso);
    const selMarks = state.roster[selDay.iso] || {};
    let compactRoster = '';
    if (selMarks.wifey && selMarks.wifey === selMarks.husband) {
      const sameMap = { work: 'Both working', dayoff: 'Both day off', vacation: 'Both on vacation ✈️' };
      compactRoster = sameMap[selMarks.wifey] || '';
    } else {
      const bits = [];
      if (selMarks.wifey) bits.push(`${state.names.wifey} ${selMarks.wifey === 'dayoff' ? 'off' : selMarks.wifey}`);
      if (selMarks.husband) bits.push(`${state.names.husband} ${selMarks.husband === 'dayoff' ? 'off' : selMarks.husband}`);
      compactRoster = bits.join(' · ');
    }

    document.getElementById('calDateLabel').textContent = `Coming Up · ${selDay.dow}, ${selDay.day} ${selDay.monthShort}`;
    if (dayPlans.length) {
      document.getElementById('calEventTitle').textContent = dayPlans[0].title;
      document.getElementById('calEventTime').textContent = `${dayPlans[0].time}${compactRoster ? ' · ' + compactRoster : ''}`;
    } else if (compactRoster) {
      document.getElementById('calEventTitle').textContent = compactRoster;
      document.getElementById('calEventTime').textContent = 'Tiada pelan khusus · Tap Calendar ›';
    } else {
      document.getElementById('calEventTitle').textContent = 'Nothing else coming up.';
      document.getElementById('calEventTime').textContent = 'Add a plan or mark shifts';
    }

    // Card 3: 3-Column Lists Counters
    const groceries = getGroceryItems();
    const openTasks = state.tasks.filter((t) => !t.done);
    const openGoals = state.goals.filter((g) => !g.done);

    document.getElementById('countGroceries').textContent = groceries.length;
    document.getElementById('countTasks').textContent = openTasks.length;
    document.getElementById('countGoals').textContent = openGoals.length;

    // Card 4: Our family bubble
    let matchedWork = 0;
    weekDays.forEach((d) => {
      const mk = state.roster[d.iso] || {};
      if (mk.wifey === 'work' && mk.husband === 'work') matchedWork++;
    });
    const famEl = document.getElementById('homeFamilyStatus');
    if (openGoals.length) {
      famEl.textContent = `${state.names.wifey} & ${state.names.husband} · Goal: ${openGoals[0].text}`;
    } else if (matchedWork > 0) {
      famEl.textContent = `${state.names.wifey} & ${state.names.husband} · ${matchedWork} hari kerja sama minggu ini`;
    } else {
      famEl.textContent = `All clear · Tambah pelan atau goal pertama untuk ${state.names.wifey} & ${state.names.husband}!`;
    }

    // Card 5: Daily Tasks & Goals preview
    const previewEl = document.getElementById('homeTasksPreview');
    const previewItems = [
      ...openTasks.slice(0, 2).map((t) => ({ kind: 'task', id: t.id, text: t.text, who: t.who, done: t.done })),
      ...openGoals.slice(0, 1).map((g) => ({ kind: 'goal', id: g.id, text: `🎯 ${g.text}`, who: g.who, done: g.done }))
    ];
    if (!previewItems.length) {
      previewEl.innerHTML = `<div class="empty-soft" style="padding:12px 4px;">All done — tiada tugasan atau goal tertangguh.</div>`;
    } else {
      previewEl.innerHTML = previewItems.map((it) => `
        <div class="todo-item ${it.done ? 'done' : ''}" data-prev-kind="${it.kind}" data-prev-id="${it.id}">
          <button type="button" class="todo-check-pill ${it.done ? 'checked' : ''}" aria-label="Tanda siap">${it.done ? '✓' : ''}</button>
          <span class="todo-label">${escapeHtml(it.text)}</span>
          <span class="owner-dot ${it.who}" title="${escapeHtml(ownerLabel(it.who))}"></span>
        </div>
      `).join('');
      previewEl.querySelectorAll('.todo-item').forEach((row) => {
        row.addEventListener('click', () => {
          if (row.dataset.prevKind === 'task') toggleTask(row.dataset.prevId);
          else toggleGoal(row.dataset.prevId);
        });
      });
    }
  }

  // Render Family & Full Our Calendar (Dynamic Year & Month!)
  function renderOurCalendar() {
    const today = Config.todayDate();
    if (typeof state.calYear !== 'number') state.calYear = today.getFullYear();
    if (typeof state.calMonth !== 'number') state.calMonth = today.getMonth();

    const mInfo = Config.getMonthMeta(state.calYear, state.calMonth);
    const todayIso = Config.toIsoDate(today);
    document.getElementById('calMonthTitle').textContent = mInfo.label;

    const hintEl = document.getElementById('quickMarkHint');
    const actColor = state.activeUser === 'wifey' ? 'var(--partner-wifey)' : 'var(--partner-husband)';
    hintEl.innerHTML = `Tap a day to add a plan. Pick a quick mark, then tap days to mark them for <strong style="color:${actColor};">${escapeHtml(activeName())}</strong>.`;

    document.querySelectorAll('#quickMarkBar .qm-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.qm === state.quickMark);
    });

    const grid = document.getElementById('monthGrid');
    let cellsHtml = '';
    for (let i = 0; i < mInfo.startDow; i++) {
      cellsHtml += `<div class="m-cell empty"></div>`;
    }

    const counts = {
      wifey: { work: 0, dayoff: 0, vacation: 0 },
      husband: { work: 0, dayoff: 0, vacation: 0 }
    };

    const monthPrefix = `${mInfo.year}-${String(mInfo.month + 1).padStart(2, '0')}-`;

    for (let day = 1; day <= mInfo.days; day++) {
      const iso = `${monthPrefix}${String(day).padStart(2, '0')}`;
      const mk = state.roster[iso] || {};
      if (mk.wifey && counts.wifey[mk.wifey] !== undefined) counts.wifey[mk.wifey]++;
      if (mk.husband && counts.husband[mk.husband] !== undefined) counts.husband[mk.husband]++;

      const dayPlans = state.plans.filter((p) => p.date === iso);
      const isToday = iso === todayIso;
      const hasDayOff = mk.wifey === 'dayoff' || mk.husband === 'dayoff';
      const hasVac = mk.wifey === 'vacation' || mk.husband === 'vacation';

      cellsHtml += `
        <button class="m-cell ${isToday ? 'today' : ''}" data-ciso="${iso}">
          <span class="m-cell-num">${day}</span>
          <span class="m-bars">
            ${mk.wifey === 'work' ? '<span class="m-bar w"></span>' : ''}
            ${mk.husband === 'work' ? '<span class="m-bar h"></span>' : ''}
          </span>
          <span class="m-chips">
            ${hasDayOff ? '<span class="m-off-chip">off</span>' : ''}
            ${hasVac ? '<span>✈️</span>' : ''}
            ${dayPlans.length ? '<span class="wk-plan-dot"></span>' : ''}
          </span>
        </button>
      `;
    }
    grid.innerHTML = cellsHtml;

    grid.querySelectorAll('.m-cell[data-ciso]').forEach((cell) => {
      cell.addEventListener('click', () => {
        const iso = cell.dataset.ciso;
        if (state.quickMark === 'off') {
          openPlanSheetForDate(iso);
        } else {
          if (!state.roster[iso]) state.roster[iso] = {};
          const cur = state.roster[iso][state.activeUser];
          const nextMark = (cur === state.quickMark) ? null : state.quickMark;
          state.roster[iso][state.activeUser] = nextMark;
          const lblMap = { work: 'Work', dayoff: 'Day off', vacation: 'Vacation ✈️' };
          const dLabel = Config.formatShortDate(iso);
          const summary = nextMark
            ? `Tanda jadual ${dLabel}: ${lblMap[state.quickMark]}`
            : `Padam tanda jadual ${dLabel}`;
          persistAndSync(['roster'], summary, '📅');
          renderAll();
          showToast(nextMark ? `${activeName()} · ${dLabel}: ${lblMap[state.quickMark]}` : `Tanda dipadam (${dLabel})`);
        }
      });
    });

    document.getElementById('calMonthlySummary').innerHTML = `
      <div class="cal-summary-row">
        <span class="partner-pill wifey">${escapeHtml(state.names.wifey)}</span>
        <span style="color:var(--text-secondary);">${counts.wifey.work} work · ${counts.wifey.dayoff} off · ${counts.wifey.vacation} vacation</span>
      </div>
      <div class="cal-summary-row">
        <span class="partner-pill husband">${escapeHtml(state.names.husband)}</span>
        <span style="color:var(--text-secondary);">${counts.husband.work} work · ${counts.husband.dayoff} off · ${counts.husband.vacation} vacation</span>
      </div>
    `;

    const monthPlans = state.plans
      .filter((p) => (p.date || '').startsWith(monthPrefix))
      .sort((a, b) => a.date.localeCompare(b.date));
    const plansEl = document.getElementById('familyPlansList');
    if (!monthPlans.length) {
      plansEl.innerHTML = `<div class="empty-soft">Tiada pelan untuk ${mInfo.label}. Tap mana-mana tarikh (mod Off) untuk tambah pelan.</div>`;
    } else {
      plansEl.innerHTML = monthPlans.map((p) => `
        <div class="timeline-item">
          <div class="tl-badge">📅</div>
          <div class="tl-main">
            <div class="tl-title">${escapeHtml(p.title)}</div>
            <div class="tl-meta">${Config.formatShortDate(p.date)} · ${escapeHtml(p.time)} · ${escapeHtml(ownerLabel(p.who))}</div>
          </div>
          <button class="status-chip-btn" data-del-plan="${p.id}">Buang</button>
        </div>
      `).join('');
      plansEl.querySelectorAll('[data-del-plan]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const removed = state.plans.find((x) => x.id === btn.dataset.delPlan);
          state.plans = state.plans.filter((x) => x.id !== btn.dataset.delPlan);
          persistAndSync(['plans'], removed ? `Buang pelan "${removed.title}"` : '', '📅');
          renderAll();
          showToast('Pelan dipadam');
        });
      });
    }
  }

  // Helper to render attachment chip on Money / Bills / Vehicles
  function renderAttachmentChip(module, recordId, attachmentId) {
    if (attachmentId) {
      const att = (state.attachments || []).find((a) => a.id === attachmentId);
      const isPdf = att && (att.mimeType || '').includes('pdf');
      const lbl = att ? (isPdf ? '📄 Dokumen' : '📎 Resit') : '📎 Lampiran';
      return `<button type="button" class="att-chip-btn" data-view-att="${escapeHtml(attachmentId)}" data-att-mod="${module}" data-att-rec="${escapeHtml(recordId)}">${lbl}</button>`;
    }
    return `<button type="button" class="att-chip-btn add-ghost" data-add-att-mod="${module}" data-add-att-rec="${escapeHtml(recordId)}">+ Lampir</button>`;
  }

  // Render Organise Tab (Lists / Money / Bills / Vehicles)
  function renderOrganise() {
    // 1. Auto-Synced Groceries
    const groceries = getGroceryItems();
    document.getElementById('groceriesCountBadge').textContent = `${groceries.length} items`;
    const gEl = document.getElementById('groceriesListEl');
    if (!groceries.length) {
      gEl.innerHTML = `<div class="empty-soft" style="padding:10px 4px;">Nothing to buy — semua stok rumah melebihi paras minimum.</div>`;
    } else {
      gEl.innerHTML = groceries.map((item) => `
        <div class="list-row">
          <div style="flex:1;min-width:0;">
            <div class="tl-title">${escapeHtml(item.name)}</div>
            <div class="tl-meta">Stok: ${item.qty} / min ${item.min} ${escapeHtml(item.unit)}</div>
          </div>
          <div class="row-actions">
            <button type="button" class="status-chip-btn paid" data-restock-id="${item.id}">✓ Beli (+2)</button>
            ${renderRemoveBtn('stock', item.id, item.name)}
          </div>
        </div>
      `).join('');
      gEl.querySelectorAll('[data-restock-id]').forEach((b) => {
        b.addEventListener('click', () => {
          const st = state.stock.find((s) => s.id === b.dataset.restockId);
          if (st) {
            const prevQty = st.qty;
            st.qty = Number(st.min) + 2;
            persistAndSync(['stock'], `Restock ${st.name} (${st.qty} ${st.unit})`, '🛒');
            renderAll();
            showToast(`🛒 ${st.name} direstock (${st.qty} ${st.unit})`, () => {
              st.qty = prevQty;
              persistAndSync(['stock']);
              renderAll();
            });
          }
        });
      });
    }

    // 2. Daily Tasks
    const tEl = document.getElementById('dailyTasksListEl');
    if (!state.tasks.length) {
      tEl.innerHTML = `<div class="empty-soft" style="padding:10px 4px;">Nothing here yet. Tap + Add to start.</div>`;
    } else {
      const orderedTasks = [...state.tasks].sort((a, b) => Number(a.done) - Number(b.done));
      tEl.innerHTML = orderedTasks.map((t) => {
        const cleanMeta = t.done ? formatAutoCleanLabel(t.completedAt) : '';
        return `
        <div class="list-row ${t.done ? 'done' : ''}">
          <button type="button" class="todo-check-pill ${t.done ? 'checked' : ''}" data-toggle-task="${t.id}" aria-label="Tanda siap">${t.done ? '✓' : ''}</button>
          <div style="flex:1;min-width:0;">
            <div class="todo-label" style="${t.done ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${escapeHtml(t.text)}</div>
            ${cleanMeta ? `<div class="auto-clean-meta">${escapeHtml(cleanMeta)}</div>` : ''}
          </div>
          <div class="row-actions">
            <span class="partner-pill ${t.who}">${escapeHtml(ownerLabel(t.who))}</span>
            ${renderRemoveBtn('task', t.id, t.text)}
          </div>
        </div>
      `;
      }).join('');
      tEl.querySelectorAll('[data-toggle-task]').forEach((b) => {
        b.addEventListener('click', () => toggleTask(b.dataset.toggleTask));
      });
    }

    // 3. Home Stock
    const sEl = document.getElementById('homeStockListEl');
    if (!state.stock.length) {
      sEl.innerHTML = `<div class="empty-soft" style="padding:10px 4px;">Nothing here yet. Tap + Add to start.</div>`;
    } else {
      sEl.innerHTML = state.stock.map((s) => {
        const isLow = Number(s.qty) <= Number(s.min);
        return `
          <div class="list-row">
            <div style="flex:1;min-width:0;">
              <div class="tl-title">${escapeHtml(s.name)} ${isLow ? '<span class="low-badge">LOW</span>' : ''}</div>
              <div class="tl-meta">Min: ${s.min} ${escapeHtml(s.unit)}</div>
            </div>
            <div class="row-actions">
              <div class="stepper">
                <button type="button" class="step-btn" data-stock-dec="${s.id}" aria-label="Kurangkan stok">−</button>
                <span class="step-val">${s.qty}</span>
                <button type="button" class="step-btn" data-stock-inc="${s.id}" aria-label="Tambahkan stok">+</button>
              </div>
              ${renderRemoveBtn('stock', s.id, s.name)}
            </div>
          </div>
        `;
      }).join('');
      sEl.querySelectorAll('[data-stock-dec]').forEach((b) => b.addEventListener('click', () => adjustStock(b.dataset.stockDec, -1)));
      sEl.querySelectorAll('[data-stock-inc]').forEach((b) => b.addEventListener('click', () => adjustStock(b.dataset.stockInc, +1)));
    }

    // 4. Goals (tick-to-bottom)
    const glEl = document.getElementById('goalsListEl');
    if (!state.goals.length) {
      glEl.innerHTML = `<div class="empty-soft" style="padding:10px 4px;">Nothing here yet. Add a goal above.</div>`;
    } else {
      const sortedGoals = [...state.goals].sort((a, b) => Number(a.done) - Number(b.done));
      glEl.innerHTML = sortedGoals.map((g) => {
        const cleanMeta = g.done ? formatAutoCleanLabel(g.completedAt) : '';
        return `
        <div class="list-row">
          <button type="button" class="todo-check-pill ${g.done ? 'checked' : ''}" data-toggle-goal="${g.id}" aria-label="Tanda goal selesai">${g.done ? '✓' : ''}</button>
          <div style="flex:1;min-width:0;">
            <div class="todo-label" style="${g.done ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${escapeHtml(g.text)}</div>
            ${cleanMeta ? `<div class="auto-clean-meta">${escapeHtml(cleanMeta)}</div>` : ''}
          </div>
          <div class="row-actions">
            <span class="partner-pill ${g.who}">${escapeHtml(ownerLabel(g.who))}</span>
            ${renderRemoveBtn('goal', g.id, g.text)}
          </div>
        </div>
      `;
      }).join('');
      glEl.querySelectorAll('[data-toggle-goal]').forEach((b) => {
        b.addEventListener('click', () => toggleGoal(b.dataset.toggleGoal));
      });
    }

    // 5. Money Tab (with Google Drive Receipts!)
    const m = computeMoneyTotals();
    document.getElementById('moneyInVal').textContent = fmtRM(m.moneyIn);
    document.getElementById('moneyOutVal').textContent = fmtRM(m.moneyOut);
    document.getElementById('moneyBalVal').textContent = fmtRM(m.balance);

    const ledgerEl = document.getElementById('moneyLedgerEl');
    if (!state.transactions.length) {
      ledgerEl.innerHTML = `<div class="empty-soft">Tiada transaksi bulan ini (RM 0).</div>`;
    } else {
      ledgerEl.innerHTML = state.transactions.map((tx) => `
        <div class="timeline-item">
          <div class="tl-badge">${tx.type === 'in' ? '↓' : '↑'}</div>
          <div class="tl-main">
            <div class="tl-title">${escapeHtml(tx.label)}</div>
            <div class="tl-meta">${escapeHtml(tx.date)} · ${escapeHtml(ownerLabel(tx.who))}</div>
            <div>${renderAttachmentChip('money', tx.id, tx.attachmentId)}</div>
          </div>
          <div class="money-row-right">
            <div class="money-amount-val" style="color:${tx.type === 'in' ? 'var(--partner-husband)' : 'var(--accent-warm)'};">
              ${tx.type === 'in' ? '+' : '-'}${fmtRM(tx.amount)}
            </div>
            ${renderRemoveBtn('money', tx.id, tx.label)}
          </div>
        </div>
      `).join('');
    }

    // 6. Bills Tab (with Google Drive Receipts!)
    const unpaidTotal = state.bills.filter((b) => !b.paid).reduce((acc, b) => acc + Number(b.amount || 0), 0);
    document.getElementById('billsSummarySub').textContent = unpaidTotal > 0
      ? `Baki belum bayar: ${fmtRM(unpaidTotal)} (muncul di Next Up)`
      : 'Semua bil selesai dibayar!';
    const bEl = document.getElementById('billsListEl');
    if (!state.bills.length) {
      bEl.innerHTML = `<div class="empty-soft">Tiada bil direkodkan.</div>`;
    } else {
      bEl.innerHTML = state.bills.map((b) => `
        <div class="list-row">
          <div style="flex:1;min-width:0;">
            <div class="tl-title">${escapeHtml(b.name)}</div>
            <div class="tl-meta">${fmtRM(b.amount)} · Akhir ${escapeHtml(b.due || Config.formatShortDate(b.dueDate))}</div>
            <div>${renderAttachmentChip('bills', b.id, b.attachmentId)}</div>
          </div>
          <div class="row-actions">
            <button type="button" class="status-chip-btn ${b.paid ? 'paid' : 'unpaid'}" data-toggle-bill="${b.id}">
              ${b.paid ? '✓ Paid' : 'Unpaid'}
            </button>
            ${renderRemoveBtn('bill', b.id, b.name)}
          </div>
        </div>
      `).join('');
      bEl.querySelectorAll('[data-toggle-bill]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const bill = state.bills.find((x) => x.id === btn.dataset.toggleBill);
          if (bill) {
            bill.paid = !bill.paid;
            bill.paidAt = bill.paid ? new Date().toISOString() : '';
            persistAndSync(['bills'], `${bill.paid ? 'Bayar bil' : 'Tanda belum bayar'}: ${bill.name} (${fmtRM(bill.amount)})`, '🧾');
            renderAll();
            showToast(bill.paid ? `✓ ${bill.name} ditanda selesai` : `${bill.name} ditanda belum bayar`);
          }
        });
      });
    }

    // 7. Vehicles Tab (with Google Drive Docs!)
    const vEl = document.getElementById('vehiclesListEl');
    if (!state.vehicles.length) {
      vEl.innerHTML = `<div class="empty-soft">Tiada kenderaan direkodkan.</div>`;
    } else {
      vEl.innerHTML = state.vehicles.map((v) => `
        <div class="list-row">
          <div class="tl-badge">🚗</div>
          <div style="flex:1;min-width:0;">
            <div class="tl-title">${escapeHtml(v.name)}</div>
            <div class="tl-meta">Servis: ${escapeHtml(v.nextService)}</div>
            <div class="tl-meta">Roadtax: ${escapeHtml(v.roadtax)}</div>
            <div>${renderAttachmentChip('vehicles', v.id, v.attachmentId)}</div>
          </div>
          <div class="row-actions">
            <button type="button" class="status-chip-btn ${v.dueSoon ? 'unpaid' : 'paid'}" data-toggle-veh="${v.id}">
              ${v.dueSoon ? 'Due soon' : 'OK'}
            </button>
            ${renderRemoveBtn('vehicle', v.id, v.name)}
          </div>
        </div>
      `).join('');
      vEl.querySelectorAll('[data-toggle-veh]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const veh = state.vehicles.find((x) => x.id === btn.dataset.toggleVeh);
          if (veh) {
            veh.dueSoon = !veh.dueSoon;
            persistAndSync(['vehicles'], `Status servis ${veh.name}: ${veh.dueSoon ? 'Due soon' : 'Selesai'}`, '🚗');
            renderAll();
            showToast(veh.dueSoon ? `🚗 Peringatan servis ${veh.name} diaktifkan` : `✓ Servis ${veh.name} selesai`);
          }
        });
      });
    }

    // Bind Remove buttons across all 7 Organise record lists
    document.querySelectorAll('#tab-organise [data-remove-kind]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeOrganiseRecord(btn.dataset.removeKind, btn.dataset.removeId);
      });
    });

    // Bind attachment view / quick-add buttons inside Organise
    document.querySelectorAll('[data-view-att]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        Modals.openLightbox(btn.dataset.viewAtt, btn.dataset.attMod, btn.dataset.attRec);
      });
    });
    document.querySelectorAll('[data-add-att-mod]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        Modals.triggerQuickAttach(btn.dataset.addAttMod, btn.dataset.addAttRec);
      });
    });
  }

  // Core Reactive Actions
  function removeOrganiseRecord(kind, id) {
    const map = {
      stock:   { key: 'stock',        syncKey: 'stock',        icon: '📦', nameOf: (x) => x.name,  prefix: 'stok' },
      task:    { key: 'tasks',        syncKey: 'tasks',        icon: '✨', nameOf: (x) => x.text,  prefix: 'tugasan' },
      goal:    { key: 'goals',        syncKey: 'goals',        icon: '🎯', nameOf: (x) => x.text,  prefix: 'goal' },
      money:   { key: 'transactions', syncKey: 'transactions', icon: '💰', nameOf: (x) => x.label, prefix: 'transaksi' },
      bill:    { key: 'bills',        syncKey: 'bills',        icon: '🧾', nameOf: (x) => x.name,  prefix: 'bil' },
      vehicle: { key: 'vehicles',     syncKey: 'vehicles',     icon: '🚗', nameOf: (x) => x.name,  prefix: 'kenderaan' }
    };
    const meta = map[kind];
    if (!meta || !Array.isArray(state[meta.key])) return;
    const list = state[meta.key];
    const idx = list.findIndex((x) => x.id === id);
    if (idx === -1) return;

    const removed = Object.assign({}, list[idx]);
    const label = meta.nameOf(removed) || meta.prefix;
    list.splice(idx, 1);
    persistAndSync([meta.syncKey], `Buang ${meta.prefix} "${label}"`, meta.icon);
    renderAll();

    showToast(`Dibuang: ${label}`, () => {
      const targetList = state[meta.key];
      if (!Array.isArray(targetList)) return;
      if (!targetList.some((x) => x.id === removed.id)) {
        targetList.splice(Math.min(idx, targetList.length), 0, removed);
        persistAndSync([meta.syncKey], `Pulihkan ${meta.prefix} "${label}"`, meta.icon);
        renderAll();
      }
    });
  }

  function toggleTask(id) {
    const t = state.tasks.find((x) => x.id === id);
    if (!t) return;
    t.done = !t.done;
    t.completedAt = t.done ? new Date().toISOString() : '';
    persistAndSync(['tasks'], `${t.done ? 'Selesai tugasan' : 'Buka semula tugasan'}: ${t.text}`, '✨');
    renderAll();
    if (t.done) {
      showToast(`Selesai: ${t.text}`, () => {
        t.done = false;
        t.completedAt = '';
        persistAndSync(['tasks']);
        renderAll();
      });
    }
  }

  function toggleGoal(id) {
    const g = state.goals.find((x) => x.id === id);
    if (!g) return;
    g.done = !g.done;
    g.completedAt = g.done ? new Date().toISOString() : '';
    state.goals.sort((a, b) => Number(a.done) - Number(b.done));
    persistAndSync(['goals'], `${g.done ? 'Capai goal' : 'Buka semula goal'}: ${g.text}`, '🎯');
    renderAll();
    showToast(g.done ? '🎯 Goal selesai — dipindah ke bawah!' : 'Goal dibuka semula');
  }

  function adjustStock(id, delta) {
    const s = state.stock.find((x) => x.id === id);
    if (!s) return;
    const wasLow = Number(s.qty) <= Number(s.min);
    s.qty = Math.max(0, Number(s.qty) + delta);
    const nowLow = Number(s.qty) <= Number(s.min);
    const msg = (!wasLow && nowLow)
      ? `Stok rendah (${s.name}: ${s.qty} ${s.unit}) — masuk senarai Groceries`
      : `Kemas kini stok ${s.name}: ${s.qty} ${s.unit}`;
    persistAndSync(['stock'], msg, nowLow ? '🛒' : '📦');
    renderAll();
    if (!wasLow && nowLow) {
      showToast(`🛒 ${s.name} (≤ min) automatik masuk Groceries!`);
    } else if (wasLow && !nowLow) {
      showToast(`✓ ${s.name} cukup stok — keluar dari Groceries`);
    }
  }

  // Attachment helpers for Modals
  function attachToRecord(module, recordId, attMeta) {
    if (!Array.isArray(state.attachments)) state.attachments = [];
    state.attachments.unshift(attMeta);
    const map = { money: 'transactions', bills: 'bills', vehicles: 'vehicles' };
    const listKey = map[module];
    const rec = (state[listKey] || []).find((r) => r.id === recordId);
    if (rec) rec.attachmentId = attMeta.id;
    persistAndSync([listKey], `Lampirkan ${attMeta.fileName}`, '📎');
    renderAll();
  }

  function detachFromRecord(module, recordId, attId) {
    state.attachments = (state.attachments || []).filter((a) => a.id !== attId);
    const map = { money: 'transactions', bills: 'bills', vehicles: 'vehicles' };
    const listKey = map[module];
    const rec = (state[listKey] || []).find((r) => r.id === recordId);
    if (rec && rec.attachmentId === attId) rec.attachmentId = '';
    persistAndSync([listKey]);
    renderAll();
  }

  // ================= WHO'S USING THE TRACKER MODAL =================
  let modalDraftUser = state.activeUser;
  function openWhoModal() {
    modalDraftUser = state.activeUser;
    document.getElementById('inputWifeyName').value = state.names.wifey;
    document.getElementById('inputHusbandName').value = state.names.husband;
    refreshWhoModalButtons();
    openSheet('sheetWho');
  }
  function refreshWhoModalButtons() {
    const wBtn = document.getElementById('modalPickWifey');
    const hBtn = document.getElementById('modalPickHusband');
    const wName = document.getElementById('inputWifeyName').value.trim() || 'Wifey';
    const hName = document.getElementById('inputHusbandName').value.trim() || 'Husband';
    wBtn.textContent = `I'm ${wName}`;
    hBtn.textContent = `I'm ${hName}`;
    wBtn.className = `choice-chip ${modalDraftUser === 'wifey' ? 'wifey-active' : ''}`;
    hBtn.className = `choice-chip ${modalDraftUser === 'husband' ? 'husband-active' : ''}`;
  }
  document.getElementById('modalPickWifey').addEventListener('click', () => { modalDraftUser = 'wifey'; refreshWhoModalButtons(); });
  document.getElementById('modalPickHusband').addEventListener('click', () => { modalDraftUser = 'husband'; refreshWhoModalButtons(); });
  document.getElementById('inputWifeyName').addEventListener('input', refreshWhoModalButtons);
  document.getElementById('inputHusbandName').addEventListener('input', refreshWhoModalButtons);

  document.getElementById('btnSaveNames').addEventListener('click', () => {
    state.activeUser = modalDraftUser;
    state.names.wifey = document.getElementById('inputWifeyName').value.trim() || 'Wifey';
    state.names.husband = document.getElementById('inputHusbandName').value.trim() || 'Husband';
    persistAndSync(['settings']);
    renderAll();
    closeAllSheets();
    showToast(`👋 ${Config.dynamicMalayGreeting(state.theme).replace(',', '')}, ${activeName()}!`);
  });

  document.getElementById('btnModalSignOut').addEventListener('click', () => {
    closeAllSheets();
    state.signedOut = true;
    persistLocalOnly();
    applyIdentityAndTheme();
  });
  document.getElementById('btnSignInWifey').addEventListener('click', () => {
    state.activeUser = 'wifey';
    state.signedOut = false;
    persistLocalOnly();
    renderAll();
    showToast(`👋 Masuk sebagai ${state.names.wifey}`);
  });
  document.getElementById('btnSignInHusband').addEventListener('click', () => {
    state.activeUser = 'husband';
    state.signedOut = false;
    persistLocalOnly();
    renderAll();
    showToast(`👋 Masuk sebagai ${state.names.husband}`);
  });

  ['btnSwitchUserTop', 'btnNextUpPartnerPill', 'btnSwitchUserFamily', 'btnOpenWhoModalFromSettings', 'btnFamAvatarWifey', 'btnFamAvatarHusband'].forEach((id) => {
    document.getElementById(id).addEventListener('click', openWhoModal);
  });

  document.querySelectorAll('[data-pick-partner]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeUser = btn.dataset.pickPartner;
      persistLocalOnly();
      renderAll();
      showToast(`Ditukar kepada ${activeName()}`);
    });
  });
  document.querySelectorAll('[data-quick-who]').forEach((card) => {
    card.addEventListener('click', () => {
      state.activeUser = card.dataset.quickWho;
      persistLocalOnly();
      renderAll();
      showToast(`Pengguna aktif: ${activeName()}`);
    });
  });

  // ================= PLAN SHEET =================
  function openPlanSheetForDate(isoDate) {
    const iso = isoDate || Config.toIsoDate(Config.todayDate());
    document.getElementById('planDateInput').value = iso;
    document.getElementById('planSheetHeading').textContent = `Pelan · ${Config.formatShortDate(iso)}`;
    const existing = state.plans.filter((p) => p.date === iso);
    const box = document.getElementById('planDayExisting');
    box.innerHTML = existing.length
      ? existing.map((p) => `<div class="timeline-item"><div class="tl-badge">📅</div><div class="tl-main"><div class="tl-title">${escapeHtml(p.title)}</div><div class="tl-meta">${escapeHtml(p.time)} · ${escapeHtml(ownerLabel(p.who))}</div></div></div>`).join('')
      : '';
    openSheet('sheetPlan');
  }
  document.getElementById('btnQuickPlan').addEventListener('click', () => openPlanSheetForDate(state.selectedHomeDate));
  document.getElementById('btnAddPlanFromCal').addEventListener('click', () => openPlanSheetForDate(Config.toIsoDate(Config.todayDate())));
  document.getElementById('btnSavePlan').addEventListener('click', () => {
    const title = document.getElementById('planTitleInput').value.trim();
    const date = document.getElementById('planDateInput').value || Config.toIsoDate(Config.todayDate());
    const time = document.getElementById('planTimeInput').value.trim() || '8:00 pm';
    const who = document.getElementById('planOwnerSelect').value;
    if (!title) return showToast('Sila isi tajuk pelan dahulu');
    state.plans.push({ id: 'p' + Date.now(), date, time, title, who, notes: '' });
    document.getElementById('planTitleInput').value = '';
    persistAndSync(['plans'], `Tambah pelan "${title}" (${Config.formatShortDate(date)} · ${time})`, '📅');
    renderAll();
    closeAllSheets();
    showToast(`📅 Pelan ditambah: ${title}`);
  });

  // ================= MONEY SHEET (with Attachment) =================
  let draftMoneyType = 'out';
  document.querySelectorAll('#moneyTypeChips .choice-chip').forEach((c) => {
    c.addEventListener('click', () => {
      draftMoneyType = c.dataset.mtype;
      document.querySelectorAll('#moneyTypeChips .choice-chip').forEach((x) => x.classList.toggle('active', x === c));
    });
  });
  document.getElementById('btnQuickMoney').addEventListener('click', () => { Modals.clearDraftAttachment('money'); openSheet('sheetMoney'); });
  document.getElementById('btnOpenMoneySheetOrg').addEventListener('click', () => { Modals.clearDraftAttachment('money'); openSheet('sheetMoney'); });
  document.getElementById('btnJumpMoney').addEventListener('click', () => { switchOrgTab('money'); switchTab('organise'); });

  document.getElementById('btnSaveMoney').addEventListener('click', async () => {
    const label = document.getElementById('moneyLabelInput').value.trim();
    const amount = Number(document.getElementById('moneyAmountInput').value);
    const who = document.getElementById('moneyWhoSelect').value;
    if (!label || !(amount > 0)) return showToast('Sila isi keterangan & jumlah RM');

    const txId = 'tx' + Date.now();
    const btn = document.getElementById('btnSaveMoney');
    btn.disabled = true;
    let attachmentId = '';
    try {
      const draft = Modals.getDraftAttachment('money');
      if (draft) {
        const attMeta = await Sync.uploadAttachment({
          module: 'money', recordId: txId, prepared: draft, actor: activeName()
        });
        if (!Array.isArray(state.attachments)) state.attachments = [];
        state.attachments.unshift(attMeta);
        attachmentId = attMeta.id;
      }
      const todayLbl = Config.formatShortDate(Config.toIsoDate(Config.todayDate()));
      state.transactions.unshift({
        id: txId, type: draftMoneyType, label, amount, category: '', who, date: todayLbl, attachmentId
      });
      document.getElementById('moneyLabelInput').value = '';
      document.getElementById('moneyAmountInput').value = '';
      Modals.clearDraftAttachment('money');
      persistAndSync(['transactions'], `${draftMoneyType === 'in' ? 'Duit masuk' : 'Belanja'} ${fmtRM(amount)} — ${label}`, '💰');
      renderAll();
      closeAllSheets();
      showToast(`💰 Direkod: ${draftMoneyType === 'in' ? '+' : '-'}${fmtRM(amount)}`);
    } catch (err) {
      showToast(`Gagal simpan: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  // ================= TASK, STOCK, GOAL, BILL, VEHICLE FORMS =================
  document.getElementById('btnAddDailyTask').addEventListener('click', () => openSheet('sheetTask'));
  document.getElementById('btnSaveTask').addEventListener('click', () => {
    const text = document.getElementById('taskTitleInput').value.trim();
    const who = document.getElementById('taskWhoSelect').value;
    if (!text) return showToast('Sila isi tugasan');
    state.tasks.unshift({ id: 't' + Date.now(), text, who, done: false, createdAt: new Date().toISOString(), completedAt: '' });
    document.getElementById('taskTitleInput').value = '';
    persistAndSync(['tasks'], `Tambah tugasan "${text}" (${ownerLabel(who)})`, '✨');
    renderAll();
    closeAllSheets();
    showToast('✨ Tugasan ditambah');
  });

  document.getElementById('btnAddHomeStock').addEventListener('click', () => openSheet('sheetStock'));
  document.getElementById('btnSaveStock').addEventListener('click', () => {
    const name = document.getElementById('stockNameInput').value.trim();
    const qty = Math.max(0, Number(document.getElementById('stockQtyInput').value) || 0);
    const min = Math.max(0, Number(document.getElementById('stockMinInput').value) || 0);
    const unit = document.getElementById('stockUnitInput').value.trim() || 'unit';
    if (!name) return showToast('Sila isi nama barang stok');
    state.stock.unshift({ id: 's' + Date.now(), name, qty, min, unit });
    document.getElementById('stockNameInput').value = '';
    persistAndSync(['stock'], qty <= min ? `Tambah stok rendah "${name}" -> Groceries` : `Tambah stok "${name}" (${qty} ${unit})`, qty <= min ? '🛒' : '📦');
    renderAll();
    closeAllSheets();
    showToast(qty <= min ? `🛒 ${name} ditambah & masuk Groceries!` : `📦 ${name} disimpan`);
  });

  document.getElementById('inlineGoalForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('goalTitleInput');
    const text = input.value.trim();
    const who = document.getElementById('goalOwnerSelect').value;
    if (!text) return;
    state.goals.unshift({ id: 'g' + Date.now(), text, who, done: false, sortOrder: 0, completedAt: '' });
    input.value = '';
    persistAndSync(['goals'], `Tambah goal "${text}"`, '🎯');
    renderAll();
    showToast(`🎯 Goal ditambah: ${text}`);
  });

  document.getElementById('btnOpenBillSheet').addEventListener('click', () => { Modals.clearDraftAttachment('bill'); openSheet('sheetBill'); });
  document.getElementById('btnSaveBill').addEventListener('click', async () => {
    const name = document.getElementById('billNameInput').value.trim();
    const amount = Number(document.getElementById('billAmountInput').value);
    const dueDate = document.getElementById('billDueInput').value.trim();
    if (!name || !(amount > 0)) return showToast('Sila isi nama & jumlah bil');

    const billId = 'bl' + Date.now();
    const btn = document.getElementById('btnSaveBill');
    btn.disabled = true;
    let attachmentId = '';
    try {
      const draft = Modals.getDraftAttachment('bill');
      if (draft) {
        const attMeta = await Sync.uploadAttachment({
          module: 'bills', recordId: billId, prepared: draft, actor: activeName()
        });
        if (!Array.isArray(state.attachments)) state.attachments = [];
        state.attachments.unshift(attMeta);
        attachmentId = attMeta.id;
      }
      const dueLbl = dueDate ? Config.formatShortDate(dueDate) : 'Bulan ini';
      state.bills.unshift({ id: billId, name, amount, dueDate, due: dueLbl, paid: false, paidAt: '', attachmentId });
      document.getElementById('billNameInput').value = '';
      document.getElementById('billAmountInput').value = '';
      Modals.clearDraftAttachment('bill');
      persistAndSync(['bills'], `Tambah bil "${name}" (${fmtRM(amount)} · akhir ${dueLbl})`, '🧾');
      renderAll();
      closeAllSheets();
      showToast(`🧾 Bil ditambah: ${name}`);
    } catch (err) {
      showToast(`Gagal simpan bil: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('btnOpenVehicleSheet').addEventListener('click', () => { Modals.clearDraftAttachment('vehicle'); openSheet('sheetVehicle'); });
  document.getElementById('btnSaveVehicle').addEventListener('click', async () => {
    const name = document.getElementById('vehNameInput').value.trim();
    const nextService = document.getElementById('vehServiceInput').value.trim() || 'Akan datang';
    const roadtax = document.getElementById('vehRoadtaxInput').value.trim() || '2027';
    if (!name) return showToast('Sila isi nama kenderaan');

    const vehId = 'v' + Date.now();
    const btn = document.getElementById('btnSaveVehicle');
    btn.disabled = true;
    let attachmentId = '';
    try {
      const draft = Modals.getDraftAttachment('vehicle');
      if (draft) {
        const attMeta = await Sync.uploadAttachment({
          module: 'vehicles', recordId: vehId, prepared: draft, actor: activeName()
        });
        if (!Array.isArray(state.attachments)) state.attachments = [];
        state.attachments.unshift(attMeta);
        attachmentId = attMeta.id;
      }
      state.vehicles.unshift({
        id: vehId, name, plate: '', nextServiceDate: '', nextService, roadtax, dueSoon: true, attachmentId
      });
      document.getElementById('vehNameInput').value = '';
      Modals.clearDraftAttachment('vehicle');
      persistAndSync(['vehicles'], `Tambah kenderaan "${name}" (Roadtax: ${roadtax})`, '🚗');
      renderAll();
      closeAllSheets();
      showToast('🚗 Kenderaan ditambah');
    } catch (err) {
      showToast(`Gagal simpan kenderaan: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  // ================= CALENDAR NAVIGATION & QUICK MARK =================
  document.getElementById('btnOpenOurCalendar').addEventListener('click', () => switchTab('family'));
  document.getElementById('btnPrevMonth').addEventListener('click', () => {
    if (state.calMonth === 0) { state.calMonth = 11; state.calYear -= 1; }
    else { state.calMonth -= 1; }
    persistLocalOnly();
    renderOurCalendar();
  });
  document.getElementById('btnNextMonth').addEventListener('click', () => {
    if (state.calMonth === 11) { state.calMonth = 0; state.calYear += 1; }
    else { state.calMonth += 1; }
    persistLocalOnly();
    renderOurCalendar();
  });
  document.querySelectorAll('#quickMarkBar .qm-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.quickMark = btn.dataset.qm;
      persistLocalOnly();
      renderOurCalendar();
    });
  });

  // ================= CENTER FAB (7 MODULES) =================
  document.getElementById('btnCenterFab').addEventListener('click', () => openSheet('sheetFab'));
  document.querySelectorAll('[data-fab-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const a = btn.dataset.fabAction;
      if (a === 'task') openSheet('sheetTask');
      else if (a === 'stock') openSheet('sheetStock');
      else if (a === 'plan') openPlanSheetForDate(state.selectedHomeDate);
      else if (a === 'money') { Modals.clearDraftAttachment('money'); openSheet('sheetMoney'); }
      else if (a === 'bill') { Modals.clearDraftAttachment('bill'); openSheet('sheetBill'); }
      else if (a === 'vehicle') { Modals.clearDraftAttachment('vehicle'); openSheet('sheetVehicle'); }
      else if (a === 'goal') {
        closeAllSheets();
        switchOrgTab('lists');
        switchTab('organise');
        setTimeout(() => {
          scrollInScreen(document.getElementById('blockGoals'));
          const goalInput = document.getElementById('goalTitleInput');
          if (goalInput) goalInput.focus({ preventScroll: true });
        }, 160);
      }
    });
  });

  // ================= GLOBAL SEARCH =================
  document.getElementById('btnOpenSearch').addEventListener('click', () => {
    openSheet('sheetSearch');
    renderSearch('');
    setTimeout(() => {
      const searchInput = document.getElementById('globalSearchInput');
      if (searchInput) searchInput.focus({ preventScroll: true });
    }, 200);
  });
  document.getElementById('globalSearchInput').addEventListener('input', (e) => renderSearch(e.target.value));
  function renderSearch(q) {
    const query = q.trim().toLowerCase();
    const pool = [
      ...state.plans.map((p) => ({ icon: '📅', title: p.title, sub: `Pelan · ${Config.formatShortDate(p.date)} · ${p.time}`, tab: 'family' })),
      ...state.tasks.map((t) => ({ icon: '✨', title: t.text, sub: `Daily task · ${ownerLabel(t.who)}`, tab: 'organise', subTab: 'lists' })),
      ...state.stock.map((s) => ({ icon: Number(s.qty) <= Number(s.min) ? '🛒' : '📦', title: s.name, sub: `Stok ${s.qty}/${s.min} ${s.unit}`, tab: 'organise', subTab: 'lists' })),
      ...state.goals.map((g) => ({ icon: '🎯', title: g.text, sub: `Goal · ${ownerLabel(g.who)}`, tab: 'organise', subTab: 'lists' })),
      ...state.bills.map((b) => ({ icon: '🧾', title: b.name, sub: `${fmtRM(b.amount)} · ${b.paid ? 'Paid' : 'Unpaid'}`, tab: 'organise', subTab: 'bills' })),
      ...state.vehicles.map((v) => ({ icon: '🚗', title: v.name, sub: `Servis ${v.nextService}`, tab: 'organise', subTab: 'vehicles' })),
      ...state.transactions.map((tx) => ({ icon: '💰', title: tx.label, sub: `${tx.type === 'in' ? '+' : '-'}${fmtRM(tx.amount)}`, tab: 'organise', subTab: 'money' }))
    ];
    const hits = query ? pool.filter((i) => (i.title + ' ' + i.sub).toLowerCase().includes(query)) : pool.slice(0, 6);
    const box = document.getElementById('searchResults');
    if (!hits.length) {
      box.innerHTML = `<div class="empty-soft">Tiada hasil untuk "${escapeHtml(q)}"</div>`;
      return;
    }
    box.innerHTML = hits.slice(0, 8).map((m, idx) => `
      <div class="timeline-item" style="cursor:pointer;" data-sidx="${idx}">
        <div class="tl-badge">${m.icon}</div>
        <div class="tl-main">
          <div class="tl-title">${escapeHtml(m.title)}</div>
          <div class="tl-meta">${escapeHtml(m.sub)}</div>
        </div>
      </div>
    `).join('');
    box.querySelectorAll('[data-sidx]').forEach((row) => {
      row.addEventListener('click', () => {
        const item = hits[Number(row.dataset.sidx)];
        closeAllSheets();
        if (item.subTab) switchOrgTab(item.subTab);
        switchTab(item.tab);
      });
    });
  }

  // ================= ATMOSPHERE, BUNNY & DEMO CONTROLS =================
  document.getElementById('btnAtmosphere').addEventListener('click', () => {
    const order = ['twilight', 'dim', 'dusk'];
    const labels = { twilight: 'Twilight Plum (1:1)', dim: '3AM Ultra-Dim', dusk: 'Soft Dusk' };
    state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
    persistAndSync(['settings']);
    applyIdentityAndTheme();
    showToast(`🌙 Suasana: ${labels[state.theme]}`);
  });

  document.getElementById('bunnyMascot').addEventListener('click', (e) => {
    e.stopPropagation();
    const b = e.currentTarget;
    b.classList.add('hop');
    setTimeout(() => b.classList.remove('hop'), 360);
    showToast(`🐰 Rumah Kita sentiasa teratur, ${activeName()}!`);
  });

  document.querySelectorAll('#themeChips .choice-chip').forEach((c) => {
    c.addEventListener('click', () => {
      state.theme = c.dataset.theme;
      persistAndSync(['settings']);
      applyIdentityAndTheme();
    });
  });

  document.querySelectorAll('#autoCleanChips .choice-chip').forEach((c) => {
    c.addEventListener('click', () => {
      const days = Math.max(0, Number(c.dataset.autoclean) || 0);
      state.autoCleanDays = days;
      const pruned = pruneCompletedItems(false);
      const keys = pruned > 0 ? ['settings', 'tasks', 'goals'] : ['settings'];
      persistAndSync(keys);
      renderAll();
      if (days === 0) {
        showToast('🧹 Auto-padam selesai dimatikan');
      } else {
        showToast(
          pruned > 0
            ? `🧹 Auto-padam: ${days} hari (${pruned} item lama dibuang)`
            : `🧹 Auto-padam selesai ditetapkan kepada ${days} hari`
        );
      }
    });
  });

  const toggleSyncEl = document.getElementById('toggleSync');
  toggleSyncEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSyncEl.click(); }
  });
  toggleSyncEl.addEventListener('click', (e) => {
    state.syncEnabled = !state.syncEnabled;
    e.currentTarget.classList.toggle('on', state.syncEnabled);
    e.currentTarget.setAttribute('aria-checked', String(state.syncEnabled));
    persistLocalOnly();
    if (state.syncEnabled && Sync.isConnectedSheets()) {
      Sync.startSmartSync();
      Sync.pullNow(true).catch(() => {});
    } else {
      Sync.stopSmartSync();
    }
    applyIdentityAndTheme();
  });

  document.getElementById('btnClearAllData').addEventListener('click', () => {
    const keepNames = state.names;
    const keepUser = state.activeUser;
    const keepTheme = state.theme;
    const keepAutoClean = getAutoCleanDays();
    state = Config.makeEmptyState();
    state.names = keepNames;
    state.activeUser = keepUser;
    state.theme = keepTheme;
    state.autoCleanDays = keepAutoClean;
    persistAndSync(['roster', 'plans', 'tasks', 'stock', 'goals', 'transactions', 'bills', 'vehicles'], 'Kosongkan semua data (All clear)', '✨');
    renderAll();
    switchTab('home');
    showToast('✨ Semua data dikosongkan — paparan "All clear"');
  });

  document.getElementById('btnLoadDemoData').addEventListener('click', () => {
    const keepUser = state.activeUser;
    state = Config.makeDemoState();
    state.activeUser = keepUser;
    persistAndSync(['settings', 'roster', 'plans', 'tasks', 'stock', 'goals', 'transactions', 'bills', 'vehicles'], 'Muat semula data demo Malaysia', '🏡');
    renderAll();
    switchTab('home');
    showToast('🏡 Data demo Malaysia dimuatkan semula!');
  });

  function renderAll() {
    applyIdentityAndTheme();
    renderHome();
    renderOurCalendar();
    renderOrganise();
    const tgSync = document.getElementById('toggleSync');
    if (tgSync) {
      tgSync.classList.toggle('on', state.syncEnabled);
      tgSync.setAttribute('aria-checked', String(state.syncEnabled));
    }
  }

  // Merge remote pulled state while preserving device-local preferences (activeUser, activeTab, orgTab, quickMark)
  function applyRemoteState(remote) {
    if (!remote) return;
    if (remote.names) state.names = Object.assign({}, state.names, remote.names);
    if (remote.theme) state.theme = remote.theme;
    if (typeof remote.telegramNotifyEnabled === 'boolean') state.telegramNotifyEnabled = remote.telegramNotifyEnabled;
    if (typeof remote.dailyReminderEnabled === 'boolean') state.dailyReminderEnabled = remote.dailyReminderEnabled;
    if (remote.autoCleanDays !== undefined && remote.autoCleanDays !== null && !Number.isNaN(Number(remote.autoCleanDays))) {
      state.autoCleanDays = Math.max(0, Number(remote.autoCleanDays));
    }
    if (remote.roster) state.roster = remote.roster;
    if (Array.isArray(remote.plans)) state.plans = remote.plans;
    if (Array.isArray(remote.tasks)) state.tasks = remote.tasks;
    if (Array.isArray(remote.stock)) state.stock = remote.stock;
    if (Array.isArray(remote.goals)) state.goals = remote.goals;
    if (Array.isArray(remote.transactions)) state.transactions = remote.transactions;
    if (Array.isArray(remote.bills)) state.bills = remote.bills;
    if (Array.isArray(remote.vehicles)) state.vehicles = remote.vehicles;
    if (Array.isArray(remote.attachments)) state.attachments = remote.attachments;
    pruneCompletedItems(false);
    persistLocalOnly();
    renderAll();
  }

  // Wire Sync Engine & Modals
  Sync.setListeners({
    onStatusChange: (status, label, conn) => Modals.renderSyncStatusUI(status, label, conn),
    onRemoteState: (remote) => applyRemoteState(remote)
  });

  Modals.init({
    getState,
    setState,
    persistAndSync,
    renderAll,
    openSheet,
    closeAllSheets,
    showToast,
    activeName,
    switchTab,
    scrollInScreen,
    attachToRecord,
    detachFromRecord
  });

  // Live Hero Clock (12h tabular-nums + auto refresh eyebrow & greeting)
  let lastClockMinuteKey = '';
  function updateLiveClock() {
    const now = new Date();
    const rawH = now.getHours();
    const h12 = rawH % 12 || 12;
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    const ampm = rawH >= 12 ? 'PM' : 'AM';

    const hmEl = document.getElementById('heroTimeHM');
    const secEl = document.getElementById('heroTimeSec');
    const ampmEl = document.getElementById('heroTimeAmPm');
    if (hmEl) hmEl.textContent = `${h12}:${mm}`;
    if (secEl) secEl.textContent = `:${ss}`;
    if (ampmEl) ampmEl.textContent = ampm;

    const minKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${rawH}-${now.getMinutes()}`;
    if (minKey !== lastClockMinuteKey) {
      lastClockMinuteKey = minKey;
      const eyeEl = document.getElementById('heroEyebrowText');
      const greetEl = document.getElementById('greetingTime');
      if (eyeEl) eyeEl.textContent = Config.formatHeroEyebrow(now);
      if (greetEl) greetEl.textContent = Config.dynamicMalayGreeting(state.theme);
    }
  }

  // Boot Sequence (Handle #setup=..., ?demo=1, connected Sheets, or Lock/Connect Gate)
  async function boot() {
    pruneCompletedItems(true);
    renderAll();
    updateLiveClock();
    setInterval(updateLiveClock, 1000);
    switchOrgTab(state.orgTab || 'lists');
    if (state.activeTab && state.activeTab !== 'home') switchTab(state.activeTab);

    // 1. Check 1-tap Setup Link in URL hash (#setup=...)
    const setupHash = Config.parseSetupHash();
    if (setupHash) {
      Config.clearUrlHash();
      Modals.openConnectGate(setupHash);
      try {
        await Sync.connectSheets(setupHash.apiUrl, setupHash.pin);
        Modals.populateSettingsConnFields();
        Modals.closeConnectGate();
        renderAll();
        showToast('🔗 Setup Link diterima! Bersambung terus ke Rumah Kita.');
      } catch (err) {
        const errEl = document.getElementById('gateError');
        if (errEl) {
          errEl.textContent = `Setup Link gagal bersambung: ${err.message}`;
          errEl.classList.add('show');
        }
      }
      return;
    }

    // 2. Check ?demo=1 query param
    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      Sync.enterDemoMode();
      Modals.closeConnectGate();
      renderAll();
      return;
    }

    // 3. Existing Connection Check
    const conn = Sync.getConnection();
    if (conn.mode === 'sheets' && conn.apiUrl && conn.pin) {
      Modals.closeConnectGate();
      if (state.syncEnabled) {
        Sync.startSmartSync();
        Sync.flushOfflineQueue()
          .then(() => Sync.pullNow(true))
          .catch(() => {});
      }
    } else if (conn.mode === 'demo') {
      Sync.enterDemoMode();
      Modals.closeConnectGate();
    } else {
      // Unconfigured first launch -> show Twilight Plum Lock / Connect Gate
      Modals.openConnectGate();
    }
  }

  // Register PWA Service Worker (safe on GitHub Pages HTTPS & localhost; skip sandboxed mausbot.page preview host)
  if (
    'serviceWorker' in navigator &&
    !location.hostname.endsWith('.mausbot.page') &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ) {
    const hadController = !!navigator.serviceWorker.controller;
    let swRefreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || swRefreshing) return;
      swRefreshing = true;
      window.location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateLiveClock();
      const pruned = pruneCompletedItems(true);
      if (pruned > 0) renderAll();
    }
  });

  window.RKApp = {
    pruneCompletedItems: () => {
      const n = pruneCompletedItems(true);
      renderAll();
      return n;
    },
    getAutoCleanDays
  };

  boot();
})();
