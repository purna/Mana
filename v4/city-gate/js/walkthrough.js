/* City Gate — walkthrough UI.
 * A compact, one-screen-at-a-time presentation of the judgement system for
 * embedding in the game: Step 1 assemble the court, Step 2 hear the petition,
 * Step 3 the verdict, Step 4 the court adjourns. No roaming chrome, no page
 * scrolling: only the step in play is on screen.
 *
 * CityGate.Walkthrough.boot(root, {
 *   data: window.CityGateData,          // same bundle as the game
 *   casesPerSession: 2, difficulty: 'casual',
 *   onSessionComplete(result) {},        // mirrors the full UI's callback
 *   onVerdict(verdict) {},
 *   onContinue(result) {}                // player closed the court
 * });
 * → api.startSession({ round }) / api.getState() / api.getStanding() …
 */
(function (g) {
  'use strict';
  const CG = (g.CityGate = g.CityGate || {});

  function boot(root, options) {
    options = options || {};
    const data = options.data;
    if (!data) throw new Error('Walkthrough needs CityGateData (city-gate/data/bundle.js)');

    const TIER = ['', 'Routine', 'Contested', 'Complex'];
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sign = (n) => (n > 0 ? '+' + n : String(n));
    const cls = (d) => d > 0 ? 'cgw-up' : d < 0 ? 'cgw-down' : '';

    const CSS = `
.cgw-root,.cgw-actions{--cgw-gold:#e8b84a;--cgw-dim:#cbb894;--cgw-ink:#f6e9d0;--cgw-sage:#9dbb74;--cgw-red:#e05a4a;--cgw-line:rgba(232,184,74,.34)}
.cgw-root{height:100%;display:flex;flex-direction:column;text-align:left;color:var(--cgw-ink);
  font-family:'EB Garamond','Cormorant Garamond',Georgia,serif;-webkit-font-smoothing:antialiased}
.cgw-root *{box-sizing:border-box}
.cgw-bar{flex:0 0 auto;display:flex;align-items:center;gap:10px;padding:2px 0 8px;flex-wrap:wrap}
.cgw-chip{font-size:12.5px;color:var(--cgw-dim);white-space:nowrap}
.cgw-chip b{color:var(--cgw-gold)}
.cgw-spacer{flex:1}
.cgw-root select{background:#2b1d12;color:var(--cgw-ink);border:1px solid var(--cgw-line);border-radius:8px;padding:5px 8px;font:inherit;font-size:13px}
:is(.cgw-root,.cgw-actions) :is(.cgw-btn-gold,.cgw-btn-ghost){font-family:Cinzel,serif;font-weight:700;letter-spacing:.04em;font-size:13px;
  border-radius:8px;cursor:pointer;padding:11px 18px}
:is(.cgw-root,.cgw-actions) .cgw-btn-gold{background:linear-gradient(180deg,#e8b84a,#c9932f);color:#241708;border:0;text-transform:uppercase}
:is(.cgw-root,.cgw-actions) .cgw-btn-gold:hover:not(:disabled){background:linear-gradient(180deg,#f5cf73,#dfa840);color:#241708}
:is(.cgw-root,.cgw-actions) .cgw-btn-gold:disabled{background:#4d3b20;color:#e1cfaa;opacity:1;cursor:default}
.cgw-root .cgw-btn-ghost{background:#24190f;color:var(--cgw-ink);border:1px solid var(--cgw-line);text-transform:none}
.cgw-root .cgw-btn-ghost:hover:not(:disabled){background:#3d2b16}
.cgw-root button:disabled{opacity:.45;cursor:default}
.cgw-root .cgw-btn-ghost:disabled{opacity:1;color:var(--cgw-dim)}
:is(.cgw-root,.cgw-actions) button:focus-visible{outline:2px solid var(--cgw-gold);outline-offset:2px}
.cgw-rail{flex:0 0 auto;display:flex;gap:6px;padding:0 0 8px}
.cgw-rail span{flex:1;text-align:center;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--cgw-dim);
  padding:4px 2px;border:1px solid transparent;border-radius:999px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:default}
.cgw-rail span.is-now{color:var(--cgw-gold);border-color:var(--cgw-line);background:rgba(232,184,74,.08)}
.cgw-rail span.is-done{color:var(--cgw-sage)}
.cgw-rail span.can-go{cursor:pointer}
.cgw-rail span.can-go:hover{border-color:var(--cgw-line);background:rgba(232,184,74,.16)}
.cgw-stage{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:auto;
  border:1px solid var(--cgw-line);border-radius:12px;background:rgba(0,0,0,.25);padding:12px 14px}
:is(.cgw-root,.cgw-actions) .is-hidden{display:none !important}
.cgw-kicker{font-family:Cinzel,serif;font-size:10.5px;letter-spacing:.18em;text-transform:uppercase;color:var(--cgw-gold-dim,#b98c34);margin:0 0 8px}
.cgw-stage h3{font-family:Cinzel,serif;font-size:22px;color:var(--cgw-gold);margin:0}
.cgw-stage p{margin:9px 0;font-size:14px;line-height:1.5;color:#e8dcc4}
.cgw-muted{color:var(--cgw-dim)} .cgw-small{font-size:12.5px}
.cgw-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.cgw-petition{border:1px solid var(--cgw-line);border-radius:10px;padding:8px 11px;background:rgba(0,0,0,.25);margin:6px 0}
.cgw-petition p{margin:0}
.cgw-pressure{border:1px dashed var(--cgw-amber,#e8a04a);border-radius:10px;padding:7px 12px;color:var(--cgw-amber,#e8a04a);font-size:13.5px;margin:8px 0}
.cgw-badge{display:inline-block;font-size:11px;padding:2px 9px;border-radius:999px;border:1px solid var(--cgw-line);color:var(--cgw-gold);margin:0 6px 4px 0}
.cgw-badge.ok{color:var(--cgw-sage);border-color:rgba(157,187,116,.5)}
.cgw-badge.bad{color:var(--cgw-red);border-color:rgba(224,90,74,.5)}
.cgw-timer{font-size:12.5px;color:var(--cgw-gold);white-space:nowrap}
.cgw-timer.urgent{color:var(--cgw-red)}
.cgw-options{display:grid;grid-template-columns:1fr;gap:7px;margin:9px 0}
@media (min-width:700px){ .cgw-options{grid-template-columns:1fr 1fr} }
.cgw-root .cgw-opt{display:flex;gap:8px;align-items:flex-start;text-align:left;width:100%;background:rgba(0,0,0,.25);
  border:1px solid var(--cgw-line);border-radius:10px;padding:7px 10px;color:var(--cgw-ink);font-family:inherit;
  font-size:13.5px;letter-spacing:0;font-weight:400;line-height:1.35;text-transform:none}
.cgw-opt > span:last-child{font-weight:700}
.cgw-opt .cgw-letter{font-family:Cinzel,serif;color:var(--cgw-gold);flex:0 0 auto}
.cgw-opt small{display:block;color:var(--cgw-dim);font-size:12.5px;font-weight:400}
.cgw-root .cgw-opt:hover:not(:disabled):not(.is-selected){border-color:var(--cgw-gold);background:rgba(232,184,74,.07)}
.cgw-opt.is-selected{border-color:var(--cgw-gold);background:rgba(232,184,74,.12)}
.cgw-opt.is-correct{border-color:var(--cgw-sage);background:rgba(157,187,116,.12)}
.cgw-opt.is-wrong{border-color:var(--cgw-red);background:rgba(224,90,74,.12)}
.cgw-root .cgw-opt:disabled{opacity:1}
.cgw-root .cgw-opt.is-removed{color:var(--cgw-dim);text-decoration:line-through}
.cgw-wager{display:inline-flex;gap:6px;flex-wrap:wrap;margin:0 0 0 6px;vertical-align:middle}
.cgw-wager button{background:rgba(0,0,0,.25);border:1px solid var(--cgw-line);color:var(--cgw-ink);text-transform:none;font-family:inherit;
  font-size:12.5px;letter-spacing:0;font-weight:400;padding:4px 10px;border-radius:8px}
.cgw-wager button b{color:var(--cgw-gold);font-family:Cinzel,serif;font-size:12px;margin-right:5px}
.cgw-wager button small{color:var(--cgw-dim)}
.cgw-wager button.is-selected{border-color:var(--cgw-gold);background:rgba(232,184,74,.12)}
.cgw-verdict{border-radius:10px;padding:8px 12px;margin:6px 0;border:1px solid var(--cgw-line)}
.cgw-verdict.is-blessing{border-color:rgba(157,187,116,.6);background:rgba(157,187,116,.08)}
.cgw-verdict.is-penalty{border-color:rgba(224,90,74,.6);background:rgba(224,90,74,.08)}
.cgw-verdict h4{font-family:Cinzel,serif;margin:0 0 4px;font-size:18px}
.cgw-verdict.is-blessing h4{color:var(--cgw-sage)} .cgw-verdict.is-penalty h4{color:var(--cgw-red)}
.cgw-hint{border:1px solid var(--cgw-line);border-radius:10px;padding:6px 11px;font-size:13px;background:rgba(0,0,0,.25);margin:6px 0}
.cgw-up{color:var(--cgw-sage);font-weight:700} .cgw-down{color:var(--cgw-red);font-weight:700}
.cgw-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:10px 0}
.cgw-stat{border:1px solid var(--cgw-line);border-radius:10px;padding:8px 10px;text-align:center}
.cgw-stat b{display:block;font-size:19px;color:var(--cgw-gold);font-family:Cinzel,serif}
.cgw-stat span{font-size:11px;color:var(--cgw-dim)}
.cgw-foot{flex:0 0 auto;display:flex;gap:10px;align-items:center;padding-top:9px;margin-top:8px;border-top:1px solid rgba(255,255,255,.08)}
.cgw-foot .cgw-spacer{flex:1}`;

    /* ---------- markup ---------- */
    root.classList.add('cgw-root');
    const style = document.createElement('style');
    style.textContent = CSS;
    root.appendChild(style);
    const wrap = document.createElement('div');
    wrap.innerHTML = `
<header class="cgw-bar">
  <span class="cgw-chip" data-w="hud-standing"></span>
  <span class="cgw-spacer"></span>
  <span class="cgw-chip" data-w="hud-diff"></span>
  <span class="cgw-chip" data-w="hud-petition"></span>
</header>
<nav class="cgw-rail" data-w="rail">
  <span data-step="1">1 · Assemble</span><span data-step="2">2 · Petition</span><span data-step="3">3 · Verdict</span><span data-step="4">4 · Adjourn</span>
</nav>
<main class="cgw-stage" data-w="stage">

  <section data-step-block="1" class="is-hidden">
    <p class="cgw-kicker">Step 1 · Assemble the court</p>
    <h3>The Gate Awaits</h3>
    <p class="cgw-muted" data-w="intro-text"></p>
    <div class="cgw-foot">
      <span class="cgw-small cgw-muted" data-w="band-note"></span>
      <span class="cgw-spacer"></span>
      <button class="cgw-btn-gold" data-w="begin">Hear today's petitions</button>
    </div>
  </section>

  <section data-step-block="2" class="is-hidden">
    <div class="cgw-row" style="justify-content:space-between">
      <p class="cgw-kicker" data-w="p-kicker" style="margin:0 0 6px"></p>
      <span class="cgw-timer is-hidden" data-w="p-timer"></span>
    </div>
    <h3 data-w="p-title" style="margin:0 0 4px"></h3>
    <div><span class="cgw-badge" data-w="p-cat"></span><span class="cgw-badge" data-w="p-tier"></span></div>
    <p class="cgw-small cgw-muted" data-w="p-witness" style="margin:2px 0"></p>
    <div class="cgw-petition"><p data-w="p-petition" style="margin:0"></p><p class="cgw-small cgw-muted" data-w="p-evidence2" style="margin:4px 0 0"></p></div>
    <div class="cgw-pressure is-hidden" data-w="p-pressure"></div>
    <div class="cgw-hint is-hidden" data-w="p-hint"></div>
    <div class="cgw-row is-hidden" data-w="p-tools" style="margin:5px 0">
      <button class="cgw-btn-ghost" data-w="p-hint-btn" style="padding:6px 12px"></button>
      <button class="cgw-btn-ghost" data-w="p-scroll-btn" style="padding:6px 12px"></button>
      <button class="cgw-btn-ghost" data-w="p-witness-btn" style="padding:6px 12px"></button>
    </div>
    <div data-w="p-wager-wrap">
      <p class="cgw-muted" style="margin:2px 0;font-size:12px">How sure are you? <span class="cgw-wager" data-w="p-wager"></span></p>
    </div>
    <div class="cgw-options" data-w="p-options" role="radiogroup" aria-label="Rulings"></div>
    <div class="cgw-verdict is-hidden" data-w="p-appeal">
      <h4>The elders shake their heads…</h4>
      <p class="cgw-small">That ruling will not stand. You hold an <strong>Appeal to the Elders</strong>: re-judge at half credit and keep your streak, or accept the penalty.</p>
      <div class="cgw-row">
        <button class="cgw-btn-gold" data-w="p-appeal-yes">Use the Appeal</button>
        <button class="cgw-btn-ghost" data-w="p-appeal-no">Accept the Penalty</button>
      </div>
    </div>
    <div class="cgw-foot">
      <span class="cgw-small cgw-muted" data-w="p-status"></span>
      <span class="cgw-spacer"></span>
      <button class="cgw-btn-gold" data-w="p-submit" disabled>Deliver Judgement</button>
      <button class="cgw-btn-gold is-hidden" data-w="p-next">Next Petition</button>
    </div>
  </section>

  <section data-step-block="3" class="is-hidden">
    <p class="cgw-kicker">Step 3 · The verdict</p>
    <div class="cgw-verdict" data-w="v-panel">
      <h4 data-w="v-head"></h4>
      <p data-w="v-deltas"></p>
      <p data-w="v-issue"></p>
      <p data-w="v-chosen"></p>
      <div data-w="v-torah"></div>
      <p class="cgw-small cgw-muted" data-w="v-breakdown"></p>
    </div>
    <div class="cgw-foot">
      <span class="cgw-small cgw-muted" data-w="v-note"></span>
      <span class="cgw-spacer"></span>
      <button class="cgw-btn-gold" data-w="v-continue"></button>
    </div>
  </section>

  <section data-step-block="4" class="is-hidden">
    <p class="cgw-kicker">Step 4 · Court adjourned</p>
    <h3>Court Adjourned</h3>
    <p class="cgw-muted" data-w="s-line"></p>
    <div class="cgw-stat-grid" data-w="s-grid"></div>
    <p class="cgw-small cgw-muted" data-w="s-cases"></p>
    <p class="cgw-small" data-w="s-band"></p>
    <p data-w="s-earned"></p>
    <div class="cgw-foot">
      <span class="cgw-small cgw-muted">This result now feeds the journey.</span>
      <span class="cgw-spacer"></span>
      <button class="cgw-btn-gold" data-w="continue">Return to the journey</button>
    </div>
  </section>

</main>`;
    while (wrap.firstChild) root.appendChild(wrap.firstChild);

    const footer = options.footerActions;
    const $ = (n) => {
      const selector = '[data-w="' + n + '"]';
      return root.querySelector(selector) || footer?.querySelector(selector);
    };
    const footerSteps = new Map();
    if (footer){
      footer.classList.add('cgw-actions');
      footer.replaceChildren();
      for (const [step, actions] of [[2,['p-submit','p-next']],[3,['v-continue']]]){
        const group = document.createElement('div');
        group.hidden = true;
        group.append(...actions.map($));
        footer.append(group);
        footerSteps.set(step,group);
      }
      $('continue').classList.add('is-hidden');
    }
    const stepEls = Array.prototype.slice.call(root.querySelectorAll('[data-w="rail"] span'));
    const blockEls = Array.prototype.slice.call(root.querySelectorAll('[data-step-block]'));

    /* ---------- engine ---------- */
    const engine = CG.Engine.create(data, options);
    return engine.load().then(() => {
      if (options.difficulty) engine.setDifficulty(options.difficulty);

      let step = 1, wager = 'cautious', selected = null, timerInt = null;
      const ui = {};

      /* The rail is a working index, not decoration: tapping a reachable
         step opens it again (back to the bench, the last verdict, the
         summary of the adjourned court). The listener is delegated at the
         document so it survives span re-renders and the overlay stack. */
      const railTitles = { 1: 'Assemble the court', 2: 'Open the bench', 3: 'Review the last verdict', 4: 'Review the adjourned court' };
      const railNav = root.querySelector('[data-w="rail"]');
      stepEls.forEach((el) => {
        const t = Number(el.getAttribute('data-step'));
        if (railTitles[t]) el.setAttribute('aria-label', railTitles[t]);
      });
      const followRail = (e) => {
        const el = e.target && e.target.closest ? e.target.closest('span[data-step]') : null;
        if (!el || !railNav || !railNav.contains(el) || !root.contains(el)) return;
        const t = Number(el.getAttribute('data-step'));
        if (t === step || !railCan(t)) return;
        if (t === 2) { selected = null; show(2); renderStep2(); }
        else if (t === 3) { show(3); renderStep3(); }
        else if (t === 4) { show(4); renderStep4(engine.state.lastSession); }
      };
      document.addEventListener('click', followRail);

      /* Which rail steps open right now: the bench while a hearing sits,
         the verdict once one has been delivered, the adjourned summary
         once the court has closed. Step 1 is the door of the day and stays
         a marker of arrival rather than a further door. */
      function railCan(target) {
        const s = engine.state.session;
        if (target === 2) return !!s && step !== 2;
        if (target === 3) return !!s && s.results.length > 0 && step !== 3;
        if (target === 4) return !s && !!engine.state.lastSession && step !== 4;
        return false;
      }
      function show(n) {
        step = n;
        footerSteps.forEach((group, key) => { group.hidden = key !== n; });
        blockEls.forEach((b) => b.classList.toggle('is-hidden', b.getAttribute('data-step-block') !== String(n)));
        stepEls.forEach((el) => {
          const s = Number(el.getAttribute('data-step'));
          el.classList.toggle('is-now', s === n);
          el.classList.toggle('is-done', s < n);
          el.classList.toggle('can-go', railCan(s));
        });
      }
      function hud() {
        const st = engine.state, band = engine.getBand(), rank = engine.getRank();
        $('hud-standing').innerHTML = `Standing <b>${st.standing}</b> · ${esc(band.label)} · ${esc(rank.title)}`;
        const s = st.session;
        $('hud-petition').innerHTML = s ? `Petition <b>${s.index + 1}</b> of <b>${s.cases.length}</b>` : 'Court not sitting';
        const d = engine.difficulty();
        $('hud-diff').innerHTML = `Difficulty <b>${esc(d.label)}</b>${d.renownMult && d.renownMult !== 1 ? ` · renown ×${d.renownMult}` : ''}`;
      }

      /* The court's strictness is not the player's to choose: the years in
         the wilderness set it (the game passes difficultyFor). Each sitting
         syncs the difficulty the round calls for before it opens. */
      const diffFor = options.difficultyFor || null;
      function syncDifficulty(round) {
        if (!diffFor) return;
        const want = diffFor(round == null ? engine.state.round + 1 : round);
        if (want && engine.cfg.difficulties[want] && engine.state.difficulty !== want) {
          engine.setDifficulty(want);
          hud();
        }
      }

      /* ---- step 1 ---- */
      function renderStep1() {
        const st = engine.state, cal = engine.calendar(Math.max(1, st.round + 1));
        const n = engine.cfg.session.casesPerSession;
        $('intro-text').textContent = `Court sits for Year ${cal.year}, Month ${cal.month}. ${n} petition${n > 1 ? 's' : ''} await your judgement.`;
        $('band-note').textContent = `Standing ${st.standing} · ${engine.getBand().label}`;
        hud();
      }
      $('begin').onclick = () => {
        selected = null; wager = 'cautious';
        syncDifficulty(engine.state.round + 1);
        engine.startSession({ round: engine.state.round + 1 });
        show(2); renderStep2();
      };

      /* ---- step 2 ---- */
      function renderWager() {
        const w = engine.cfg.scoring.wagers;
        $('p-wager').innerHTML = Object.keys(w).map((k) =>
          `<button type="button" data-wager="${k}" class="${wager === k ? 'is-selected' : ''}"><b>${esc(w[k].label)}</b>${esc(w[k].note)}</button>`).join('');
        $('p-wager').querySelectorAll('[data-wager]').forEach((b) => b.onclick = () => { wager = b.getAttribute('data-wager'); renderWager(); });
      }
      function renderTools(c, u) {
        const inv = engine.state.inventory, hint = engine.canUseHint(), active = !u.done && !u.pendingWrong;
        $('p-tools').classList.toggle('is-hidden', !active);
        if (!active) return;
        const hb = $('p-hint-btn');
        if (hint) { hb.textContent = `${hint.label} (−${hint.cost} Standing, ×${hint.winMult} reward)`; hb.disabled = false; }
        else { hb.textContent = (u.hintStage > 0) ? 'All counsel received' : 'No counsel on this difficulty'; hb.disabled = true; }
        hb.onclick = () => { engine.useHint(); renderStep2(); };
        const sb = $('p-scroll-btn');
        sb.classList.toggle('is-hidden', inv.scroll < 1 || u.freeHint);
        sb.textContent = `📜 Scroll of the Elders (${inv.scroll})`;
        sb.onclick = () => { engine.useScroll(); renderStep2(); };
        const wb = $('p-witness-btn');
        wb.classList.toggle('is-hidden', inv.witness < 1 || u.removed.length > (u.appealed ? 1 : 0));
        wb.textContent = `🗣 Second Witness (${inv.witness})`;
        wb.onclick = () => { engine.useWitness(); renderStep2(); };
        const hp = $('p-hint');
        if (u.hintStage >= 1) {
          let html = `<strong>Torah principle:</strong> ${esc(c.hint)}`;
          if (u.hintStage >= 2) html += `<br><strong>Elders point you to:</strong> ${c.citations.map(esc).join('; ')}`;
          hp.innerHTML = html; hp.classList.remove('is-hidden');
        } else hp.classList.add('is-hidden');
      }
      function renderOptions(c, u) {
        const list = $('p-options'), v = u.verdict;
        list.innerHTML = c.options.map((o, i) => {
          const removed = u.removed.indexOf(o.id) !== -1;
          let k = 'cgw-opt';
          if (u.done) { if (o.id === c.correctId) k += ' is-correct'; else if (v && o.id === v.chosenId) k += ' is-wrong'; else if (removed) k += ' is-removed'; }
          else { if (removed) k += ' is-removed'; if (selected === o.id) k += ' is-selected'; }
          const tag = c.pressure && c.pressure.optionId === o.id && !u.done ? `<small style="color:var(--cgw-amber,#e8a04a)">${esc(c.pressure.tag)}</small>` : '';
          return `<button type="button" class="${k}" data-opt="${esc(o.id)}" ${u.done || removed || u.pendingWrong ? 'disabled' : ''}>` +
            `<span class="cgw-letter">${String.fromCharCode(65 + i)}</span><span><span>${esc(o.label)}</span><small>${esc(o.summary)}</small>${tag}</span></button>`;
        }).join('');
        list.querySelectorAll('[data-opt]').forEach((b) => b.onclick = () => { selected = b.getAttribute('data-opt'); renderStep2(); });
      }
      function stopTimer() { if (timerInt) { clearInterval(timerInt); timerInt = null; } }
      function renderTimer(u) {
        stopTimer();
        const chip = $('p-timer');
        if (!u.deadline || u.done) { chip.classList.add('is-hidden'); return; }
        chip.classList.remove('is-hidden');
        const tick = () => {
          const left = u.deadline - Date.now();
          if (left <= 0) { stopTimer(); engine.timeout(); show(3); renderStep3(); return; }
          const s = Math.ceil(left / 1000);
          chip.textContent = '⏳ ' + Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
          chip.classList.toggle('urgent', left < 10000);
        };
        tick(); timerInt = setInterval(tick, 250);
      }
      function renderStep2() {
        hud();
        const s = engine.state.session; if (!s) return;
        const c = engine.currentCase(), u = engine.cur();
        $('p-kicker').textContent = `Petition ${s.index + 1} of ${s.cases.length} · Year ${s.calendar.year}, Month ${s.calendar.month} · ${TIER[c.tier]}`;
        $('p-title').textContent = c.title;
        $('p-cat').textContent = c.category;
        $('p-tier').textContent = 'Tier ' + c.tier + (c.review ? ' · Review' : '');
        $('p-witness').textContent = c.witness;
        $('p-petition').textContent = c.petition;
        $('p-evidence2').textContent = c.evidence ? 'Evidence note: ' + c.evidence : '';
        const pr = $('p-pressure');
        if (c.pressure) { pr.innerHTML = '<strong>A whisper at your ear.</strong> ' + esc(c.pressure.text); pr.classList.remove('is-hidden'); }
        else pr.classList.add('is-hidden');
        renderTools(c, u);
        $('p-wager-wrap').classList.toggle('is-hidden', u.done || u.appealed || !!u.pendingWrong);
        if (!u.done && !u.pendingWrong) renderWager();
        renderOptions(c, u);
        $('p-appeal').classList.toggle('is-hidden', !u.pendingWrong);
        $('p-submit').classList.toggle('is-hidden', u.done || !!u.pendingWrong);
        $('p-next').classList.toggle('is-hidden', !u.done);
        $('p-submit').disabled = !selected;
        $('p-next').textContent = s.index < s.cases.length - 1 ? 'Next Petition' : 'Close the Session';
        $('p-status').textContent = u.done ? 'Ruling delivered — see the verdict.' : (selected ? '' : 'Choose a ruling to continue.');
        if (u.done) { stopTimer(); show(3); renderStep3(); return; }
        renderTimer(u);
      }
      $('p-submit').onclick = () => {
        if (!selected) return;
        const res = engine.submit(selected, wager);
        if (res && res.status === 'appealOffer') selected = null;
        renderStep2();
      };
      $('p-appeal-yes').onclick = () => { engine.useAppeal(); selected = null; renderStep2(); };
      $('p-appeal-no').onclick = () => { engine.declineAppeal(); renderStep2(); };
      $('p-next').onclick = () => {
        const r = engine.next();
        if (r && r.status === 'complete') { show(4); renderStep4(r.result); }
        else { selected = null; wager = 'cautious'; renderStep2(); }
      };

      /* ---- step 3 ---- */
      function renderStep3() {
        stopTimer(); hud();
        const s = engine.state.session; if (!s) return;
        const v = s.results[s.results.length - 1]; if (!v) return;
        let head;
        if (v.timedOut) head = 'The Hour Has Passed';
        else if (v.accurate) head = 'Righteous Ruling';
        else if (v.appealed && v.rawCorrect) head = 'Appeal Granted';
        else head = 'Flawed Ruling';
        $('v-panel').className = 'cgw-verdict ' + (v.accurate ? 'is-blessing' : 'is-penalty');
        $('v-head').textContent = head;
        $('v-deltas').innerHTML = `<span class="${v.standingDelta >= 0 ? 'cgw-up' : 'cgw-down'}">Standing ${sign(v.standingDelta)}</span> · <span class="cgw-up">Renown +${v.renown}</span>` +
          (v.streak ? ` · <span class="cgw-muted" style="font-weight:400">righteous run ${v.streak}</span>` : '');
        $('v-issue').innerHTML = `<strong>The issue:</strong> ${esc(v.title)}`;
        $('v-chosen').innerHTML = `<strong>Your ruling:</strong> ${esc(v.chosenLabel || 'No ruling given')}`;
        $('v-torah').innerHTML = (!v.rawCorrect || v.timedOut)
          ? `<p><strong>The Torah’s ruling:</strong> ${esc(v.correctLabel)}</p><p class="cgw-small cgw-muted">${esc(engine.currentCase().rationale)}</p>` : '';
        $('v-breakdown').innerHTML = v.breakdown && v.breakdown.length ? '<strong>How it was weighed:</strong> ' + v.breakdown.map(esc).join(' · ') : '';
        const more = s.index < s.cases.length - 1;
        $('v-note').textContent = more ? `Petition ${s.index + 2} of ${s.cases.length} awaits.` : 'That was the last petition — the court will adjourn.';
        $('v-continue').textContent = more ? 'Back to the bench' : 'Adjourn the court';
        $('v-continue').onclick = () => {
          /* advance the session from here, whichever petition this was */
          const r = engine.next();
          if (r && r.status === 'complete') { show(4); renderStep4(r.result); }
          else { selected = null; wager = 'cautious'; show(2); renderStep2(); }
        };
      }

      /* ---- step 4 ---- */
      function renderStep4(r) {
        hud();
        $('s-line').innerHTML = `Year ${r.calendar.year}, Month ${r.calendar.month} (round ${r.round}): <b>${r.correctCount} of ${r.total}</b> rulings upheld the Torah${r.flawless ? ' — <span class="cgw-badge ok">Flawless session</span>' : ''}.`;
        $('s-grid').innerHTML = `
          <div class="cgw-stat"><b class="${cls(r.standingDelta)}">${sign(r.standingDelta)}</b><span>Standing (${r.standingBefore} → ${r.standingAfter})</span></div>
          <div class="cgw-stat"><b>+${r.renownGained}</b><span>Renown earned</span></div>
          <div class="cgw-stat"><b>${r.streak}</b><span>Righteous run</span></div>
          <div class="cgw-stat"><b>${esc(r.rank.title)}</b><span>Current rank</span></div>`;
        $('s-cases').innerHTML = r.cases.map((c) =>
          `${esc(c.title)} <small>(${esc(c.category)})</small> — <span class="${c.correct ? 'cgw-up' : 'cgw-down'}">${c.timedOut ? 'Timed out' : c.correct ? 'Righteous' : 'Flawed'} ${sign(c.standingDelta)}</span>`).join('<br>');
        $('s-band').innerHTML = `<strong>${esc(r.band.label)}.</strong> <span class="cgw-muted">${esc(engine.getBand().narrative)}</span>`;
        $('s-earned').innerHTML = (r.newBadges.length || r.powerupsEarned.length)
          ? r.newBadges.map((b) => `<span class="cgw-badge ok">★ ${esc(b.label || b)} of ${esc(b.category || '')}</span>`).join('') +
            r.powerupsEarned.map((k) => `<span class="cgw-badge">${esc(engine.cfg.powerups[k].icon)} ${esc(engine.cfg.powerups[k].label)}</span>`).join('')
          : '';
      }
      $('continue').onclick = () => { if (options.onContinue) options.onContinue(engine.state.lastSession); };

      engine.on('verdict', (v) => { if (options.onVerdict) options.onVerdict(v); });
      syncDifficulty();
      show(1); renderStep1();

      return {
        engine: engine,
        show: show,
        startSession: (o) => {
          selected = null; wager = 'cautious';
          syncDifficulty(o && o.round);
          engine.startSession(o || {});
          show(2); renderStep2();
        },
        render: hud,
        getState: () => JSON.parse(JSON.stringify(engine.state)),
        getStanding: () => engine.state.standing,
        getBand: () => engine.getBand(),
        getRank: () => engine.getRank(),
        setDifficulty: (d) => { engine.setDifficulty(d); hud(); if (step === 1) renderStep1(); },
        hasSessionInProgress: () => !!engine.state.session,
        on: engine.on
      };
    });
  }

  CG.Walkthrough = { boot: boot };
})(typeof globalThis !== 'undefined' ? globalThis : window);
