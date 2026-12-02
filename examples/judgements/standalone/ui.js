/* City Gate — optimised UI layer (standalone test build).
 * Perf rules of thumb used here:
 *  - Render is granular: picking an ruling only re-styles the option list and
 *    the submit row; it never re-renders metrics, sidebar or the whole bench.
 *  - Every DOM write goes through setHtml(), which skips writes when the
 *    generated markup is identical to last time.
 *  - Event handling is delegated: one click listener per root instead of
 *    re-attaching handlers inside freshly built markup every render.
 * Contains no game rules. */
(function (g) {
  'use strict';
  const CG = (g.CityGate = g.CityGate || {});
  const TIER = ['', 'Routine', 'Contested', 'Complex'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const sign = (n) => (n > 0 ? '+' + n : String(n));

  /* Inline SVG icons (no emoji in game UI). One small path each so they stay cheap. */
  const I = (paths, vb) => '<svg viewBox="' + (vb || '0 0 24 24') + '" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-2px">' + paths + '</svg>';
  const ICONS = {
    bench: I('<path d="M12 3v4M5 7h14M7 7l-2 6h6l-2-6M17 7l-2 6h6l-2-6M12 7v9M6 21h12M12 20c-3 0-5 1-6 1M12 20c3 0 5 1 6 1"/>'),
    codex: I('<path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2zM8 7h7M8 11h7"/>'),
    record: I('<path d="M4 21V7l8-4 8 4v14M4 21h16M9 21v-6h6v6"/>'),
    scroll: I('<path d="M6 4h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M9 9h7M9 13h7M9 17h4"/>'),
    witness: I('<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.6"/>'),
    appeal: I('<path d="M12 2v20M3 7h6M3 7l3-3 3 3M21 7h-6M21 7l-2 5-2-5"/>'),
    time: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>')
  };
  const icon = (k) => ICONS[k];

  function mount(root, engine, options) {
    options = options || {};
    const cfg = engine.cfg, data = engine.data;
    const $ = (n) => root.querySelector('[data-cg="' + n + '"]');
    const $$ = (n) => Array.prototype.slice.call(root.querySelectorAll('[data-cg="' + n + '"]'));
    const ui = { view: 'bench', selected: null, wager: 'cautious', summary: null, codexFocus: null, caseKey: null, timer: null, resetArmed: false, renderedCaseKey: null, alt: null };

    /* ---------- helpers ---------- */
    function codexLocked() {
      const u = engine.cur();
      return !!(u && !u.done && u.deadline && engine.difficulty().codexLockedWhenTimed);
    }
    function setHidden(el, hide) { if (el) el.classList.toggle('is-hidden', !!hide); }
    function fmtTime(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
    /* write-through cache: skip DOM writes whose markup has not changed */
    function setHtml(el, html) { if (el && el.__cg !== html) { el.innerHTML = html; el.__cg = html; return true; } return false; }

    /* ---------- views ---------- */
    function switchView(v) {
      if (v === 'codex' && codexLocked()) return;
      ui.view = v;
      $$('view').forEach((el) => setHidden(el, el.getAttribute('data-view') !== v));
      $$('tab').forEach((el) => el.setAttribute('aria-selected', el.getAttribute('data-view') === v ? 'true' : 'false'));
      if (v === 'codex') renderCodex();
      if (v === 'record') renderRecord();
    }

    /* ---------- metrics & sidebar ---------- */
    function renderMetrics() {
      const st = engine.state, s = st.session, band = engine.getBand();
      const cal = s ? s.calendar : engine.calendar(st.round + 1);
      $('m-day').textContent = 'Year ' + cal.year + ' · M' + cal.month;
      $('m-day-cap').textContent = 'Round ' + cal.round + ' of ' + cfg.calendar.roundsPerYear * cfg.calendar.years;
      $('m-standing').textContent = st.standing;
      const cap = $('m-standing-cap'); cap.textContent = band.label;
      cap.className = 'arch-caption' + (band.tone === 'warning' ? ' is-warning' : band.tone === 'error' ? ' is-error' : '');
      $('m-streak').textContent = st.streak;
      const nextAt = cfg.scoring.streakBonus.filter((b) => b.at > st.streak)[0];
      let bonus = 0; cfg.scoring.streakBonus.forEach((b) => { if (st.streak >= b.at) bonus = b.bonus; });
      $('m-streak-cap').textContent = (bonus ? '+' + Math.round(bonus * 100) + '% bonus' : 'No bonus yet') + (nextAt ? ' · next at ' + nextAt.at : '');
      const rank = engine.getRank(), nr = engine.nextRank();
      $('m-rank').textContent = rank.title;
      $('m-rank-cap').textContent = 'Renown ' + st.renown.toLocaleString('en-GB') + (nr ? ' · next: ' + nr.title + ' at ' + engine.rankMin(nr).toLocaleString('en-GB') : '');
      $('nav-progress').textContent = s ? s.results.length + '/' + s.cases.length : 'Idle';
      $('nav-codex').textContent = data.codex.length;
      const sel = $('difficulty'); if (sel.value !== st.difficulty) sel.value = st.difficulty;
      $('difficulty-note').textContent = engine.difficulty().blurb;
    }

    function renderSidebar() {
      const st = engine.state, s = st.session, band = engine.getBand();
      const dock = $('docket');
      if (s) {
        setHtml(dock, s.cases.map((c, i) => {
          const r = s.results[i];
          const cls = r ? (r.accurate ? 'is-blessed' : 'is-penalised') : (i === s.index ? 'is-current' : '');
          return '<span class="docket-dot ' + cls + '" title="' + esc(c.category) + '">' + (i + 1) + '</span>';
        }).join(''));
      } else setHtml(dock, '<span class="communal-outcome">No hearing in progress.</span>');

      setHtml($('powers'), Object.keys(cfg.powerups).map((k) => {
        const p = cfg.powerups[k], n = st.inventory[k];
        return '<div class="cg-power' + (n ? '' : ' is-empty') + '" title="' + esc(p.blurb) + '"><span class="cg-power-icon">' + icon(k) + '</span><span>' + esc(p.label) +
          '<small>' + esc(p.blurb) + '</small></span><span class="cg-power-count">' + n + '/' + p.max + '</span></div>';
      }).join(''));

      const fill = $('standing-fill');
      fill.style.width = st.standing + '%';
      fill.className = 'meter-fill' + (band.tone === 'warning' ? ' is-strained' : band.tone === 'error' ? ' is-imperilled' : '');
      $('band-label').textContent = band.label;
      $('band-text').textContent = band.narrative;

      const items = st.log.slice(-6).reverse();
      setHtml($('chronicle'), items.length ? items.map((e) =>
        '<li class="chronicle-item' + (e.accurate ? '' : ' is-penalty') + '"><span class="chronicle-title">Round ' + e.round + ': ' + esc(e.title) +
        '</span><span class="chronicle-desc">' + (e.accurate ? 'Righteous' : 'Flawed') + ' · Standing ' + sign(e.delta) + '</span></li>').join('')
        : '<li class="chronicle-item"><span class="chronicle-desc">Your first ruling will be recorded here.</span></li>');
    }

    /* ---------- bench ---------- */
    function renderBench() {
      const st = engine.state, s = st.session;
      const start = $('start-screen'), stage = $('case-stage'), sum = $('summary');
      stopTimer();
      if (ui.summary) { setHidden(start, true); setHidden(stage, true); setHidden(sum, false); renderSummary(); return; }
      setHidden(sum, true);
      if (!s) { setHidden(stage, true); setHidden(start, false); renderStart(); return; }
      setHidden(start, true); setHidden(stage, false);

      const key = s.round + ':' + s.index;
      const isNewCase = ui.renderedCaseKey !== key;
      if (ui.caseKey !== key) { ui.caseKey = key; ui.selected = null; ui.wager = 'cautious'; }
      const c = engine.currentCase(), u = engine.cur();

      if (isNewCase) {
        ui.renderedCaseKey = key;
        /* big writes only when the petition itself changes */
        $('case-cat').textContent = c.category;
        $('case-tier').textContent = 'Tier ' + c.tier + ' · ' + TIER[c.tier] + (c.review ? ' · Review' : '');
        $('case-title').textContent = c.title;
        $('case-witness').textContent = c.witness;
        $('case-petition').textContent = c.petition;
        $('case-evidence').textContent = c.evidence ? 'Evidence note: ' + c.evidence : '';
        const pr = $('pressure');
        if (c.pressure) { setHtml(pr, '<strong>A whisper at your ear.</strong> ' + esc(c.pressure.text)); setHidden(pr, false); } else setHidden(pr, true);
        renderWager();
        renderOptions(c, u);
      } else {
        updateSelection();
      }
      updateTools(c, u);
      updateBins(u);
      updateFeedback(c, u);

      startTimer(u);
      renderMetrics(); renderSidebar();
    }

    function updateSelection() {
      const list = $('options'), c = engine.currentCase(), u = engine.cur();
      const buttons = list.querySelectorAll('[data-opt]');
      for (let i = 0; i < buttons.length; i++) {
        const b = buttons[i], id = b.getAttribute('data-opt'), o = c.options[i];
        const removed = u.removed.indexOf(id) !== -1;
        b.disabled = u.done || removed || !!u.pendingWrong;
        b.setAttribute('aria-checked', ui.selected === id ? 'true' : 'false');
        b.classList.toggle('is-selected', ui.selected === id);
        if (o) {
          /* the bribe tag only matters before a verdict is in */
          const tag = b.querySelector('.cg-bribe-tag');
          if (o.id === (c.pressure && c.pressure.optionId)) { if (!tag && !u.done) setHtml(b.querySelector('.option-title').parentElement, '<span class="option-title">' + esc(o.label) + '</span><span class="option-desc">' + esc(o.summary) + '</span><div class="cg-bribe-tag">' + esc(c.pressure.tag) + '</div>'); }
          else if (tag) { setHtml(b.querySelector('.cg-bribe-tag').parentElement, '<span class="option-title">' + esc(o.label) + '</span><span class="option-desc">' + esc(o.summary) + '</span>'); }
        }
      }
      $('submit').disabled = !ui.selected || u.done;
      $('submit-status').textContent = ui.selected ? '' : 'Choose a ruling to continue.';
    }

    function updateBins(u) {
      setHidden($('appeal'), !u.pendingWrong);
      setHidden($('submit-row'), u.done || !!u.pendingWrong);
      const submit = $('submit'); submit.disabled = !ui.selected || u.done;
      $('submit-status').textContent = ui.selected ? '' : 'Choose a ruling to continue.';
    }

    function updateFeedback(c, u) {
      const fb = $('feedback'), nextRow = $('next-row');
      if (u.done) {
        setHtml(fb, feedbackHtml(c, u.verdict)); fb.className = 'feedback-panel ' + (u.verdict.accurate ? 'is-blessing' : 'is-penalty'); setHidden(fb, false);
        setHidden(nextRow, false);
        const s = engine.state.session;
        $('next').textContent = s && s.index < s.cases.length - 1 ? 'Next Petition' : 'Close the Session';
      } else { setHidden(fb, true); setHidden(nextRow, true); if (fb.__cg) { fb.innerHTML = ''; fb.__cg = null; } }
    }

    function renderStart() {
      const st = engine.state, cal = engine.calendar(st.round + 1), n = cfg.session.casesPerSession;
      $('start-text').textContent = 'Court is in session for Year ' + cal.year + ', Month ' + cal.month + '. ' + n + ' petition' + (n > 1 ? 's' : '') +
        ' await your judgement. Your Standing is ' + st.standing + ' (' + engine.getBand().label + ').';
      const b = $('begin'); b.textContent = "Hear Today's Petitions"; b.onclick = () => { ui.summary = null; ui.renderedCaseKey = null; engine.startSession({ round: st.round + 1 }); ui.view = 'bench'; switchView('bench'); renderAll(); };
      const ls = st.lastSession;
      setHtml($('last-session'), ls ? '<h3 class="section-subhead cg-spaced">Last Session</h3><p class="rationale-text">Round ' + ls.round + ': ' + ls.correctCount + ' of ' + ls.total +
        ' righteous. Standing ' + sign(ls.standingDelta) + ', Renown +' + ls.renownGained + '.</p>' : '');
    }

    function updateTools(c, u) {
      const hint = engine.canUseHint(), btnHint = $('btn-hint');
      const inv = engine.state.inventory;
      const toolsHidden = u.done || u.pendingWrong;
      $$('tools').forEach((t) => setHidden(t, toolsHidden));
      setHidden($('hint-panel'), !(toolsHidden ? (u.hintStage > 0 || u.freeHint) : (u.hintStage >= 1 || u.freeHint)));
      if (hint) {
        btnHint.innerHTML = esc(hint.label) + ' (' + hint.cost + ' Standing) · ×' + hint.winMult + ' reward'; btnHint.disabled = false;
      } else { btnHint.textContent = (u.hintStage > 0 || u.freeHint) ? 'All counsel received' : 'No counsel available on this difficulty'; btnHint.disabled = true; }

      const bs = $('btn-scroll');
      setHidden(bs, inv.scroll < 1 || u.freeHint || toolsHidden);
      bs.innerHTML = icon('scroll') + ' Scroll of the Elders (' + inv.scroll + ')';

      const bw = $('btn-witness');
      setHidden(bw, inv.witness < 1 || u.removed.length > (u.appealed ? 1 : 0) || toolsHidden);
      bw.innerHTML = icon('witness') + ' Second Witness (' + inv.witness + ')';

      const bc = $('btn-codex'), locked = codexLocked();
      bc.disabled = locked; bc.textContent = locked ? 'Codex closed during timed hearing' : 'Open the Codex';

      const hp = $('hint-panel');
      if (u.hintStage >= 1 || u.freeHint) {
        let html = '<strong>Torah principle:</strong> ' + esc(c.hint);
        if (u.hintStage >= 2) html += '<br><strong>Elders point you to:</strong> ' + c.citations.map(esc).join('; ');
        setHtml(hp, html); setHidden(hp, false);
      } else if (!toolsHidden) setHidden(hp, true);
      /* buttons with a stable onclick are wired once in init() */
    }

    function renderWager() {
      const c = engine.currentCase(), u = engine.cur();
      setHidden($('wager-box'), u.done || u.appealed || !!u.pendingWrong);
      const html = Object.keys(cfg.scoring.wagers).map((k) => {
        const w = cfg.scoring.wagers[k];
        return '<button type="button" class="cg-wager-btn' + (ui.wager === k ? ' is-selected' : '') + '" data-wager="' + k + '" role="radio" aria-checked="' + (ui.wager === k) + '"><strong>' + esc(w.label) + '</strong><span>' + esc(w.note) + '</span></button>';
      }).join('');
      setHtml($('wager-row'), html);
    }
    /* picking a wager only re-styles the three buttons — no re-render */
    function pickWager(k) {
      ui.wager = k;
      const row = $('wager-row');
      Array.prototype.forEach.call(row.querySelectorAll('[data-wager]'), (b) => {
        const on = b.getAttribute('data-wager') === k;
        b.classList.toggle('is-selected', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }
    /* picking an option only re-styles the option list — no re-render */
    function pickOption(id) {
      ui.selected = id;
      updateSelection();
    }

    function renderOptions(c, u) {
      const list = $('options'); const v = u.verdict;
      setHtml(list, c.options.map((o, i) => {
        const removed = u.removed.indexOf(o.id) !== -1;
        let cls = 'option-btn';
        if (u.done) {
          if (o.id === c.correctId) cls += ' is-correct'; else if (v && o.id === v.chosenId) cls += ' is-wrong';
          else if (removed) cls += ' is-removed';
        } else {
          if (removed) cls += ' is-removed';
          if (ui.selected === o.id) cls += ' is-selected';
        }
        const disabled = u.done || removed || !!u.pendingWrong;
        const tag = c.pressure && c.pressure.optionId === o.id && !u.done ? '<div class="cg-bribe-tag">' + esc(c.pressure.tag) + '</div>' : '';
        return '<button type="button" class="' + cls + '" data-opt="' + esc(o.id) + '" role="radio" aria-checked="' + (ui.selected === o.id) + '"' + (disabled ? ' disabled' : '') + '>' +
          '<span class="option-letter">' + String.fromCharCode(65 + i) + '</span><span><span class="option-title">' + esc(o.label) + '</span><span class="option-desc">' + esc(o.summary) + '</span>' + tag + '</span></button>';
      }).join(''));
    }

    function feedbackHtml(c, v) {
      let head, outcome;
      if (v.timedOut) { head = 'The Hour Has Passed'; outcome = { title: 'Justice Delayed', effect: 'The elders could wait no longer and the petitioners left without a ruling; delay itself becomes a grievance at the gate.' }; }
      else if (v.accurate) { head = 'Righteous Ruling'; outcome = c.blessing; }
      else if (v.appealed && v.rawCorrect) { head = 'Appeal Granted'; outcome = c.blessing; }
      else { head = 'Flawed Ruling'; outcome = c.penalties[v.chosenId]; }
      const pos = v.standingDelta >= 0;
      let h = '<h3 class="feedback-heading">' + head + '</h3>' +
        '<p><span class="cg-delta ' + (pos ? 'is-pos' : 'is-neg') + '">Standing ' + sign(v.standingDelta) + '</span> · <span class="cg-delta is-pos">Renown +' + v.renown + '</span> · Standing now ' + v.standing + '</p>' +
        '<ul class="cg-breakdown">' + v.breakdown.map((l) => '<li>' + esc(l) + '</li>').join('') + '</ul>' +
        '<p class="communal-outcome"><span class="outcome-label">National effect · ' + esc(outcome.title) + '.</span> ' + esc(outcome.effect) + '</p>';
      if (!v.rawCorrect || v.timedOut) h += '<p><strong>The correct ruling:</strong> ' + esc(v.correctLabel) + '</p>';
      if (v.trap) h += '<p class="cg-trap-note">' + esc(cfg.defaults.trapNotes[v.trap] || '') + '</p>';
      if (v.bribed) h += '<p class="cg-trap-note"><strong>Bribe taken.</strong> Word of the silver spreads through the town.</p>';
      h += '<p class="rationale-text"><strong>Why the Torah rules this way.</strong> ' + esc(c.rationale) + '</p>' +
        '<div class="citation-row">' + c.citations.map((x) => '<span class="citation-chip">' + esc(x) + '</span>').join('') + '</div>';
      const chips = [];
      v.earned.forEach((k) => chips.push('<span class="badge-emerald">' + icon(k) + ' Earned: ' + esc(cfg.powerups[k].label) + '</span>'));
      v.newBadges.forEach((b) => chips.push('<span class="badge-brass">' + icon('record') + ' ' + esc(b.label) + ' of ' + esc(b.category) + '</span>'));
      if (chips.length) h += '<div class="cg-earned">' + chips.join('') + '</div>';
      return h;
    }

    function renderSummary() {
      const r = ui.summary, el = $('summary'), tone = r.standingDelta >= 0;
      setHtml(el, '<h2 class="case-title">Court Adjourned</h2>' +
        '<p class="petition-text">Year ' + r.calendar.year + ', Month ' + r.calendar.month + ' (round ' + r.round + '): ' + r.correctCount + ' of ' + r.total + ' rulings upheld the Torah' + (r.flawless ? ' <span class="badge-brass">Flawless session</span>' : '') + '.</p>' +
        '<div class="cg-summary-grid">' +
          '<div class="cg-stat"><b class="cg-delta ' + (tone ? 'is-pos' : 'is-neg') + '">' + sign(r.standingDelta) + '</b><span>Standing (' + r.standingBefore + ' → ' + r.standingAfter + ')</span></div>' +
          '<div class="cg-stat"><b>+' + r.renownGained + '</b><span>Renown earned</span></div>' +
          '<div class="cg-stat"><b>' + r.streak + '</b><span>Righteous run</span></div>' +
          '<div class="cg-stat"><b>' + esc(r.rank.title) + '</b><span>Current rank</span></div>' +
        '</div>' +
        (r.drift ? '<p class="rationale-text">Between court days the nation drifts toward its ordinary state: ' + sign(r.drift) + ' Standing.</p>' : '') +
        r.cases.map((c) => '<div class="cg-case-row"><span>' + esc(c.title) + ' <small>(' + esc(c.category) + ')</small></span><span class="' + (c.correct ? 'cg-log-ok' : 'cg-log-bad') + '">' + (c.timedOut ? 'Timed out' : c.correct ? 'Righteous' : 'Flawed') + ' · ' + sign(c.standingDelta) + '</span></div>').join('') +
        '<p class="communal-outcome"><strong>' + esc(r.band.label) + '.</strong> ' + esc(engine.getBand().narrative) + '</p>' +
        ((r.newBadges.length || r.powerupsEarned.length) ? '<div class="cg-earned">' + r.newBadges.map((b) => '<span class="badge-brass">' + icon('record') + ' ' + esc(b.label) + ' of ' + esc(b.category) + '</span>').join('') +
          r.powerupsEarned.map((k) => '<span class="badge-emerald">' + icon(k) + ' ' + esc(cfg.powerups[k].label) + '</span>').join('') + '</div>' : '') +
        '<div class="action-row"><button type="button" class="btn-primary" data-cg="continue">Return to the Chronicle</button></div>');
      el.querySelector('[data-cg="continue"]').onclick = () => { ui.summary = null; ui.renderedCaseKey = null; if (options.onContinue) options.onContinue(r); renderAll(); };
      renderMetrics(); renderSidebar();
    }

    /* ---------- timer ---------- */
    function stopTimer() { if (ui.timer) { clearInterval(ui.timer); ui.timer = null; } setHidden($('timer-chip'), true); setHidden($('timer-bar'), true); }
    function startTimer(u) {
      if (!u.deadline || u.done) return;
      const chip = $('timer-chip'), bar = $('timer-bar'), fill = $('timer-fill');
      setHidden(chip, false); setHidden(bar, false);
      const total = u.seconds * 1000;
      const tick = () => {
        const left = u.deadline - Date.now();
        chip.textContent = fmtTime(left);
        const urgent = left < 10000; chip.classList.toggle('is-urgent', urgent); fill.classList.toggle('is-urgent', urgent);
        fill.style.width = Math.max(0, Math.min(100, (left / total) * 100)) + '%';
        if (left <= 0) { stopTimer(); engine.timeout(); ui.renderedCaseKey = null; renderAll(); }
      };
      tick(); if (!u.done) ui.timer = setInterval(tick, 250);
    }

    /* ---------- codex ---------- */
    function populateCodexFilters() {
      const cat = $('codex-category'), jur = $('codex-jurisdiction');
      cat.innerHTML = '<option value="all">All domains</option>' + cfg.categories.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.label) + '</option>').join('');
      const jurs = []; data.codex.forEach((x) => { if (jurs.indexOf(x.jurisdiction) === -1) jurs.push(x.jurisdiction); });
      jur.innerHTML = '<option value="all">All jurisdictions</option>' + jurs.map((j) => '<option value="' + esc(j) + '">' + esc(j) + '</option>').join('');
      setHtml($('ane-body'), data.ane.map((r) => '<tr><td><strong>' + esc(r.dimension) + '</strong></td><td style="color:var(--on-surface-variant)">' + esc(r.ane) + '</td><td>' + esc(r.mosaic) + '</td></tr>').join(''));
    }
    function renderCodex() {
      if (ui.view !== 'codex') return;
      const q = $('codex-search').value.trim().toLowerCase(), cat = $('codex-category').value, jur = $('codex-jurisdiction').value;
      const focus = ui.codexFocus;
      const list = data.codex.filter((x) => {
        if (focus && focus.length && focus.indexOf(x.id) === -1) return false;
        if (cat !== 'all' && x.category !== cat) return false;
        if (jur !== 'all' && x.jurisdiction !== jur) return false;
        if (q && (x.offence + ' ' + x.penalty + ' ' + x.rationale + ' ' + x.citations.join(' ')).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
      $('codex-focus-note').textContent = focus && focus.length ? 'Showing the entries related to the petition you were hearing.' : '';
      setHidden($('codex-clear'), !(focus && focus.length));
      setHtml($('codex-grid'), list.length ? list.map((x) =>
        '<article class="codex-card"><div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px;align-items:center;"><span class="' + (x.jurisdiction.indexOf('Karet') !== -1 ? 'badge-brass' : 'badge-emerald') + '">' + esc(x.jurisdiction) +
        '</span><span class="input-label" style="margin:0;">' + esc(x.category) + '</span></div><h3 class="codex-card-title">' + esc(x.offence) + '</h3><p style="margin:0;font-weight:600;color:var(--on-primary-container);">' + esc(x.penalty) +
        '</p><p style="margin:0;font-size:.9rem;color:var(--on-surface-variant);">' + esc(x.rationale) + '</p><div class="citation-row" style="margin:auto 0 0;padding-top:6px;">' + x.citations.map((c) => '<span class="citation-chip">' + esc(c) + '</span>').join('') + '</div></article>').join('')
        : '<div class="codex-card" style="grid-column:1/-1;text-align:center;"><p style="margin:0;">No entries match your filter.</p></div>');
    }

    /* ---------- record ---------- */
    function renderRecord() {
      if (ui.view !== 'record') return;
      const st = engine.state, acc = engine.lifetimeAccuracy(), roll = engine.rollingAccuracy();
      const pct = (v) => (v === null ? '—' : Math.round(v * 100) + '%');
      setHtml($('rec-stats'), '<dl class="cg-kv">' +
        [['Court days completed', st.stats.sessions], ['Petitions judged', st.stats.judged], ['Lifetime accuracy', pct(acc)], ['Recent accuracy (last ' + cfg.rolling.window + ')', pct(roll)],
         ['Renown', st.renown.toLocaleString('en-GB')], ['Standing', st.standing], ['Rank', engine.getRank().title], ['Petitions with counsel', st.stats.hinted], ['Difficulty', engine.difficulty().label]]
        .map((r) => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('') + '</dl>');
      setHtml($('rec-domains'), cfg.categories.map((c) => {
        const d = st.stats.byDomain[c.id] || { j: 0, c: 0 }, p = d.j ? Math.round((d.c / d.j) * 100) : 0, b = st.badges[c.id];
        const bl = b ? cfg.domainBadges.filter((x) => x.id === b)[0].label : null;
        return '<div class="cg-bar-row"><span>' + esc(c.short) + (bl ? '<span class="cg-badge-chip is-' + b + '">' + esc(bl) + '</span>' : '') + '</span><div class="cg-bar"><div style="width:' + p + '%"></div></div><span>' + (d.j ? p + '% (' + d.j + ')' : '—') + '</span></div>';
      }).join('') + '<p class="rationale-text">Badges: ' + cfg.domainBadges.map((b) => b.label + ' (' + b.minJudged + '+ rulings at ' + Math.round(b.minAccuracy * 100) + '%)').join(', ') + '. Master also earns an Appeal.</p>');
      const rc = st.records;
      setHtml($('rec-records'), '<dl class="cg-kv">' + [['Best righteous run', rc.bestStreak], ['Best single court day (renown)', rc.bestSessionRenown], ['Flawless court days', st.stats.perfectSessions],
        ['Best term: renown', rc.bestTermRenown], ['Best term: accuracy', rc.bestTermAccuracy ? rc.bestTermAccuracy + '%' : '—']].map((r) => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('') + '</dl>' +
        (st.pastTerms.length ? '<p class="rationale-text"><strong>Past terms:</strong> ' + st.pastTerms.slice(-5).map((t) => esc(t.rank) + ' (' + t.rounds + ' rounds, ' + t.accuracy + '%)').join(' · ') + '</p>' : ''));
      const ep = engine.getEpilogue();
      setHtml($('rec-epilogue'), '<h4 class="feedback-heading">' + esc(ep.title) + '</h4><p class="rationale-text">' + esc(ep.text) + '</p>' +
        (ep.best.length ? '<p class="rationale-text"><strong>Rulings the elders remember with pride:</strong> ' + ep.best.map((x) => esc(x.title) + ' (round ' + x.round + ')').join('; ') + '.</p>' : '') +
        (ep.worst.length ? '<p class="rationale-text"><strong>Rulings the elders wish had gone differently:</strong> ' + ep.worst.map((x) => esc(x.title) + ' (round ' + x.round + ')').join('; ') + '.</p>' : ''));
      const rows = st.log.slice(-40).reverse();
      setHtml($('rec-log'), rows.length ? '<table><thead><tr><th>Rd</th><th>Petition</th><th>Domain</th><th>Result</th><th class="num-cell">Standing</th><th class="num-cell">Renown</th><th>Notes</th></tr></thead><tbody>' +
        rows.map((e) => '<tr><td>' + e.round + '</td><td>' + esc(e.title) + '</td><td>' + esc(e.category) + '</td><td class="' + (e.accurate ? 'cg-log-ok' : 'cg-log-bad') + '">' + (e.accurate ? 'Righteous' : 'Flawed') +
          '</td><td class="num-cell">' + sign(e.delta) + '</td><td class="num-cell">' + e.renown + '</td><td>' + esc([e.wager, e.hint ? 'counsel' : '', e.appealed ? 'appealed' : '', e.bribed ? 'bribed' : ''].filter(Boolean).join(', ')) + '</td></tr>').join('') + '</tbody></table>'
        : '<p class="rationale-text">No rulings yet.</p>');
      const v = engine.variantStats();
      $('variant-footer').textContent = v.templates + ' case templates · ' + v.totalVariants + ' distinct fact patterns · ' + v.seenVariants + ' met so far this term. Names, places and sums vary every time.';
      const rb = $('reset'); rb.textContent = ui.resetArmed ? 'Click again to confirm: archives this term' : 'Begin a New Term'; rb.className = ui.resetArmed ? 'btn-danger-armed' : 'btn-secondary';
    }

    function exportCsv() {
      const rows = [['round', 'petition', 'domain', 'tier', 'result', 'standing_delta', 'renown', 'your_ruling', 'correct_ruling', 'wager', 'counsel', 'appealed', 'bribed']]
        .concat(engine.state.log.map((e) => [e.round, e.title, e.category, e.tier, e.accurate ? 'righteous' : 'flawed', e.delta, e.renown, e.chosen, e.correct, e.wager, e.hint || '', e.appealed, e.bribed]));
      const csv = rows.map((r) => r.map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')).join('\n');
      try {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'city-gate-rulings.csv';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      } catch (e) { /* unavailable in this environment */ }
    }

    /* ---------- wiring ---------- */
    function renderAll() { renderMetrics(); renderSidebar(); renderBench(); if (ui.view === 'codex') renderCodex(); if (ui.view === 'record') renderRecord(); }

    function init() {
      const sel = $('difficulty');
      sel.innerHTML = Object.keys(cfg.difficulties).map((k) => '<option value="' + k + '">' + esc(cfg.difficulties[k].label) + '</option>').join('');
      sel.onchange = () => { engine.setDifficulty(sel.value); renderMetrics(); };
      populateCodexFilters();
      $$('tab').forEach((t) => { t.onclick = () => switchView(t.getAttribute('data-view')); });

      /* static controls — wired once */
      ['codex-search', 'codex-category', 'codex-jurisdiction'].forEach((n) => { $(n).oninput = renderCodex; $(n).onchange = renderCodex; });
      $('codex-clear').onclick = () => { ui.codexFocus = null; renderCodex(); };
      $('submit').onclick = () => {
        const res = engine.submit(ui.selected, ui.wager); if (!res) return;
        if (res.status === 'appealOffer') ui.selected = null;
        ui.renderedCaseKey = null; renderAll();
      };
      $('appeal-yes').onclick = () => { engine.useAppeal(); ui.selected = null; ui.renderedCaseKey = null; renderAll(); };
      $('appeal-no').onclick = () => { engine.declineAppeal(); ui.renderedCaseKey = null; renderAll(); };
      $('next').onclick = () => { const r = engine.next(); if (r && r.status === 'complete') ui.summary = r.result; ui.selected = null; ui.renderedCaseKey = null; renderAll(); };
      $('inspect').onclick = () => { const c = engine.currentCase(); ui.codexFocus = c ? c.codex.slice() : null; ui.view = 'codex'; switchView('codex'); };
      $('export').onclick = exportCsv;
      $('reset').onclick = () => { if (!ui.resetArmed) { ui.resetArmed = true; renderRecord(); return; } ui.resetArmed = false; engine.reset(); ui.summary = null; ui.renderedCaseKey = null; renderAll(); renderRecord(); };
      $('btn-hint').onclick = () => { engine.useHint(); ui.renderedCaseKey = null; renderBench(); };
      $('btn-scroll').onclick = () => { engine.useScroll(); ui.renderedCaseKey = null; renderBench(); };
      $('btn-witness').onclick = () => { engine.useWitness(); ui.renderedCaseKey = null; renderBench(); };
      $('btn-codex').onclick = () => { const c = engine.currentCase(); ui.codexFocus = c ? c.codex.slice() : null; ui.view = 'codex'; switchView('codex'); };

      /* delegated clicks for anything inside rendered markup */
      root.addEventListener('click', (ev) => {
        const t = ev.target instanceof Element ? ev.target.closest('[data-opt],[data-wager]') : null;
        if (!t || t.disabled) return;
        const u = engine.cur();
        if (t.hasAttribute('data-opt')) {
          const id = t.getAttribute('data-opt');
          if (u && !u.done && u.removed.indexOf(id) === -1 && !u.pendingWrong) pickOption(id);
        } else if (t.hasAttribute('data-wager')) {
          pickWager(t.getAttribute('data-wager'));
        }
      });

      engine.on('sessionStart', () => { ui.summary = null; ui.renderedCaseKey = null; renderAll(); });
      engine.on('reset', () => { ui.summary = null; ui.renderedCaseKey = null; renderAll(); });
      switchView('bench'); renderAll();
    }

    init();
    return { render: renderAll, switchView: switchView, state: ui };
  }

  CG.UI = { mount: mount };
})(typeof globalThis !== 'undefined' ? globalThis : window);
