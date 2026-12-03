/*
 * MANNA tactical battles — ported from examples/desert-siege-13.html.
 *
 * A self-contained battle simulator: the camp/city is an NxN tactical grid of
 * structures; squads path and fight on it; raiders loot the grain stores and
 * flock pens; fire spreads with the wind. Rendering is dependency-free canvas
 * 2D (the wilderness outside stays Three.js and keeps running untouched).
 *
 * The host opens a battle with Siege.open(config, onEnd). While the battle is
 * up the host drives state.mode to 'siege', freezing the campaign loop.
 * No emoji is used in any UI text (game art rules).
 */

(function (root) {
  'use strict';

  /* ------------------------------ tuning ------------------------------ */

  const N = 28, C = 14, TL = 0.7, PI = Math.PI;
  const LOOT = { granary: 150, pen: 100 };
  const TCOST = [0, 60, 110, 170, 240];          // tower upgrade cost
  const WR = l => 5 + 3.5 * l;                   // tower warning range
  const FR = l => 2.5 + l;                       // tower attack range
  const TENTC = [0, 15, 25, 45], TENTR = [0, 1, 2, 4], TENTK = [0, 20, 40, 80];
  const TENTN = ['', 'Small', 'Medium', 'Large'];

  const S = {
    wall:      { n: 'Sentry post',  hp: 700,  cost: 6, blk: 1 },
    tower:     { n: 'Watchtower',   blk: 1 },
    spikes:    { n: 'Spike trench', hp: 1,   cost: 12 },
    granary:   { n: 'Grain store',  hp: 500, cost: 40 },
    pen:       { n: 'Flock pen',    hp: 300, cost: 30 },
    firebreak: { n: 'Firebreak',    hp: 1,   cost: 10 },
    tent:      { n: 'Tent',         hp: 260, cost: 25, blk: 1 },
    palace:    { n: 'Hall tent',    hp: 3000, cost: 0, blk: 1 }
  };

  const T = {
    spear: { n: 'Spearmen',       c: 70, hp: 30, d: 2.6, r: 1.6, sp: 1.5 },
    sword: { n: 'Swordsmen',      c: 80, hp: 30, d: 3.0, r: 1.4, sp: 1.9 },
    archer:{ n: 'Archers',        c: 90, hp: 24, d: 2.2, r: 6,   sp: 1.6 },
    water: { n: 'Water carriers', c: 50, hp: 20, d: 0.5, r: 1.2, sp: 1.6 }
  };
  const BEAT = { spear: 'sword', sword: 'archer', archer: 'spear' };
  const BM = { sword: 1, spear: 0.5, archer: 0.35, water: 0.1 };

  const mhp = (t, l) => t === 'tower' ? 450 + 250 * l : t === 'tent' ? [0, 150, 260, 420][l] : S[t].hp;
  const fullc = b => b.t === 'tower' ? TCOST[b.lv] : b.t === 'tent' ? TENTC[b.lv] : S[b.t].cost;
  const bcost = b => b.dead ? 0 : fullc(b);
  const mkb = (t, x, y, lv = 1, lootMax = 0) => ({ t, x, y, lv, hp: mhp(t, lv), max: mhp(t, lv), fire: 0, cd: 0, loot: lootMax, lootMax });
  const mkq = (side, t, x, y) => ({ side, t, x, y, st: 'guard', hp: SQunit(t), max: SQunit(t), fa: 0, mvg: 0, carry: 0, cap: 60 });
  const SQunit = t => T[t].hp * 14;
  const nn = q => Math.ceil(q.hp / T[q.t].hp);
  const dps = (a, b) => nn(a) * T[a.t].d * (BEAT[a.t] === b.t ? 1.6 : 1);
  const stage = b => { const r = 1 - b.hp / b.max; return r < .25 ? 0 : r < .5 ? 1 : r < .75 ? 2 : 3; };

  /* Random stream — the host seeds it from the campaign raid stream so a
   * given campaign seed replays identical battles. */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* --------------------------- battlefield ---------------------------- */

  let sim = null, opts = null, canvas = null, ctx = null, panel = null;
  let raf = 0, lastTs = 0, tool = 'sword', running = false, ended = false;
  let onEndCb = null, rng = Math.random, hover = null, WIND = 0;

  const say = m => { const s = sim; if (!s) return; s.log.unshift('' + Math.floor(s.t) + 's ' + m); if (s.log.length > 44) s.log.length = 44; syncLog(); };
  const live = () => sim.bl.filter(b => !b.dead);
  const tentSum = A => sim.bl.reduce((a, b) => a + (b.t === 'tent' && b.hp > 0 ? A[b.lv] : 0), 0);
  const hgAt = () => 0; // flat ground: no terrain gating

  function rg(s) {
    s.g = {}; s.fb = {};
    for (const b of s.bl) {
      if (b.hp > 0 && S[b.t] && S[b.t].blk) s.g[b.x + b.y * N] = b;
      if (b.t === 'firebreak' && !b.dead) s.fb[b.x + b.y * N] = 1;
    }
  }

  function newSim(bl, mode, reserve) {
    sim = { bl, sq: [], arr: [], dust: [], t: 0, go: mode === 'defend', paused: false, over: false, mode, reserve,
      rate: 8, cap: 320, res: reserve, log: [], waves: [], dirty: 1, defAI: 0, dk: 0,
      edge: null, warn: null, contact: null, stolen: 0, txt: '', total: bl.reduce((a, b) => a + (b.loot || 0), 0) };
    rg(sim);
  }


  /* Flat tile everywhere: every tile is walkable and buildable. */
  const inG = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const stepOK = () => true;
  const okTile = (x, y) => inG(x, y) && !sim.g[x + y * N];

  function fld(s, tx, ty) {
    const D = new Float32Array(N * N).fill(1e9);
    const T0 = tx + ty * N, q = [T0]; D[T0] = 0;
    while (q.length) {
      const i = q.shift(), x = i % N, y = i / N | 0, pen = s.g[i] && i !== T0 ? 18 : 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const a = x + dx, b = y + dy;
        if ((!dx && !dy) || a < 0 || b < 0 || a >= N || b >= N) continue;
        const j = a + b * N, nd = D[i] + (dx && dy ? 1.41 : 1) + pen;
        if (nd < D[j]) { D[j] = nd; q.push(j); }
      }
    }
    return D;
  }

  function mv(s, q, tx, ty, dt, sd = 0.1) {
    const d = Math.hypot(tx - q.x, ty - q.y);
    if (d <= sd) return 0;
    q.fa = Math.atan2(tx - q.x, ty - q.y);
    const sp = T[q.t].sp * dt * (q.slow ? 0.4 : 1), k = Math.min(sp, d - sd) / d;
    let nx = q.x + (tx - q.x) * k, ny = q.y + (ty - q.y) * k;
    const c1x = Math.floor(nx), c1y = Math.floor(ny);
    if ((c1x !== Math.floor(q.x) || c1y !== Math.floor(q.y)) && !inG(c1x, c1y)) { if (c1x !== Math.floor(q.x)) ny = q.y; else nx = q.x; }
    q.x = nx; q.y = ny; return 1;
  }

  function march(s, q, dt) {
    const D = q.ot ? q.of : (q.adv ? s.pf : null);
    if (!D) return 0;
    if (q.x < .5 || q.y < .5 || q.x > N - .5 || q.y > N - .5) return mv(s, q, Math.min(N - .6, Math.max(.6, q.x)), Math.min(N - .6, Math.max(.6, q.y)), dt, .05);
    const x = q.x | 0, y = q.y | 0; let bi = x + y * N, bv = D[bi];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const a = x + dx, b = y + dy;
      if (a < 0 || b < 0 || a >= N || b >= N) continue;
      const j = a + b * N;
      if (D[j] < bv - 1e-6) { bv = D[j]; bi = j; }
    }
    const bd = s.g[bi];
    if (bd && bi !== x + y * N) {
      q.fa = Math.atan2(bd.x + .5 - q.x, bd.y + .5 - q.y);
      bd.hp -= nn(q) * T[q.t].d * BM[q.t] * dt;
      if (bd.t === 'tent' && !(bd.fire > 0) && q.side === 'A' && Math.random() < 0.8 * dt) { bd.fire = 12; say('Raiders torch a tent!'); }
      return 2;
    }
    return mv(s, q, bi % N + .5, (bi / N | 0) + .5, dt, .05);
  }

  const FLAM = (n, mode) => n.t === 'tent' ? 0.35 : mode === 'defend' ? ({ granary: .25, tower: .15, wall: .03, pen: .15, palace: .1 }[n.t] || 0) : 0;

  /* --------------------- raid planner (waves) ------------------------- */

  const EDGE = ['north-east', 'north-west', 'south-east', 'south-west'];
  function planRaidWaves() {
    const tw = live().filter(b => b.t === 'tower'), ring = [];
    for (let i = 0; i < N; i++) for (const [j, k] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) ring.push([j, k]);
    const th = ([x, y]) => tw.reduce((s2, b) => {
      const k = Math.hypot(b.x - x, b.y - y), r = WR(b.lv);
      return s2 + (k <= r ? 20 : k <= r + 3 ? 8 : 0);
    }, 0);
    ring.sort((a, b) => th(a) - th(b) || rng() - .5);
    const best = ring[0], e0 = best[1] === 0 ? 0 : best[0] === 0 ? 1 : best[1] === N - 1 ? 2 : 3;
    const seqs = [
      ['sword', 'spear', 'sword', 'archer', 'spear', 'archer'],
      ['sword', 'archer', 'spear', 'sword', 'sword', 'archer', 'spear', 'sword', 'archer', 'sword', 'spear'],
      ['sword', 'spear', 'archer', 'sword', 'sword', 'archer', 'spear', 'sword', 'archer', 'sword', 'spear', 'archer', 'sword', 'sword', 'spear', 'archer']
    ];
    const lv = opts.level || 0, sq = seqs[lv].slice();
    const grow = Math.max(0, (opts.day || 1) - 1);
    for (let i = 0; i < Math.min(6, Math.floor(grow * 0.5)) && sq.length < 18; i++) sq.push(['sword', 'archer', 'spear', 'sword'][i % 4]);
    const w = [];
    for (let k = 0; k * 3 < sq.length; k++) {
      w.push({ t: k * 16, e: k ? [e0, (e0 + 2) % 4, (e0 + 1) % 4, (e0 + 3) % 4][k % 4] : e0,
        p: k ? 6 + (k * 7) % 16 : (e0 === 0 || e0 === 3 ? best[0] : best[1]), u: sq.slice(k * 3, k * 3 + 3) });
    }
    return { waves: w, e0 };
  }

  function spawnWave(u) {
    const e = u.e, p = Math.max(3, Math.min(N - 3, u.p));
    u.u.forEach((t, k) => {
      const off = p + (k - 1) * 1.5;
      const pos = e === 0 ? [off, -1] : e === 1 ? [-1, off] : e === 2 ? [N, off] : [off, N];
      const q = mkq('A', t, pos[0], pos[1]);
      q.adv = true;
      if (k === 0 && u.t > 0) q.role = 'decoy';
      else if (Math.random() < [0.15, 0.3, 0.45][opts.level || 0]) q.role = 'arson';
      sim.sq.push(q);
    });
  }

  /* --------------------- enemy city generation ------------------------ */

  function genCity(L) {
    const o = [mkb('palace', C, C)];
    const R = [5, 6, 7][L];
    const gaps = [[3, -3], [-4, 99], [-2, 99, 99, 99]][L] || [-2, -2];
    const gp = L === 0 ? [3, -3, 3, -3] : L === 1 ? [2, -4, 99, 99] : [-2, 2, 99, 99];
    for (let i = -R; i <= R; i++) {
      [[C + i, C - R], [C - R, C + i], [C + R, C + i], [C + i, C + R]].forEach(([x, y], s2) => {
        const g = gp[s2];
        if (g !== 99 && Math.abs(i - g) <= 1) { if (L && i === g) { o.push(mkb('spikes', x, y)); } }
        else { o.push(mkb('wall', x, y)); }
      });
    }
    [[-R, -R], [R, -R], [-R, R], [R, R]].forEach(([a, b]) => o.push(mkb('tower', C + a, C + b, [1, 2, 3][L])));
    if (L > 0) o.push(mkb('tower', C, C - R, 2));
    if (L > 1) o.push(mkb('tower', C - R, C, 2));
    [[-2, -2], [2, 2], [2, -2], [-2, 2]].slice(0, L + 2).forEach(([a, b]) => o.push(mkb('granary', C + a, C + b)));
    o.push(mkb('pen', C, C - 3)); o.push(mkb('pen', C, C + 3));
    const cnt = [5, 8, 11][L], pat = [2, 1, 3, 1, 2, 1, 3, 2, 1, 2, 3];
    for (let i = 0; i < cnt; i++) {
      const a = i / cnt * PI * 2 + .35, x = C + Math.round(Math.cos(a) * (R + 2)), y = C + Math.round(Math.sin(a) * (R + 2));
      if (!o.some(b => b.x === x && b.y === y) && okTile(x, y)) o.push(mkb('tent', x, y, pat[i % 11]));
    }
    return o;
  }

  const CITY_GAR = [
    [['sword', -2, 0], ['spear', 3, 0]],
    [['spear', 0, -3], ['sword', 3, 0], ['archer', 0, 3]],
    [['spear', 0, -4], ['sword', 0, 4], ['sword', -4, 0], ['archer', 4, 0], ['archer', -1, -1]]
  ];

  /* -------------------------- simulation step ------------------------- */

  function step(dt) {
    const s = sim;
    if (!s || s.over || !s.go || s.paused) return;
    s.t += dt;
    rg(s);
    WIND = (WIND + (rng() - .5) * .5 * dt + PI * 2) % (PI * 2);
    const WV = [Math.cos(WIND), Math.sin(WIND)];
    if (s.dirty) { s.pf = fld(s, C, C); s.dirty = 0; }

    while (s.waves.length && s.waves[0].t <= s.t) spawnWave(s.waves.shift());

    const A = s.sq.filter(q => q.side === 'A' && q.hp > 0), D = s.sq.filter(q => q.side === 'D' && q.hp > 0);
    const pal = s.bl.find(b => b.t === 'palace');

    s.bl.forEach(b => {
      if (b.hp <= 0 || b.t !== 'tower') return;
      const r = FR(b.lv); b.cd -= dt; let tgt = null, m = 1e9;
      A.forEach(q => { const k = Math.hypot(q.x - b.x - .5, q.y - b.y - .5); if (k <= r && k < m) { m = k; tgt = q; } });
      if (tgt) { tgt.hp -= (45 + 10 * b.lv) * dt; if (b.cd <= 0) { b.cd = .4; for (let i = 0; i < 3; i++) s.arr.push({ ax: b.x + .5, ay: b.y + .5, bx: tgt.x + rng() - .5, by: tgt.y + rng() - .5, l: .55 }); } }
    });

    if (opts.mode === 'defend') {
      A.forEach(q => {
        if (q.seen) return;
        const tw = s.bl.find(b => b.hp > 0 && b.t === 'tower' && Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y) <= WR(b.lv));
        if (tw || Math.hypot(q.x - C, q.y - C) <= 6) {
          q.seen = 1;
          if (s.warn == null) { s.warn = s.t; say('The watchtower sounds the horn — raiders sighted!'); }
          s.defAI = 0;
        }
      });
      if (s.warn != null) s.res = Math.min(s.cap, s.res + (6 + tentSum(TENTR)) * dt);
      if (s.warn != null && !s.contact && A.some(q => Math.hypot(q.x - C, q.y - C) <= 9 || q.carry > 0)) {
        s.contact = s.t;
        say('Raiders reach the camp — you held ' + Math.floor(s.t) + 's of warning.');
      }
    } else {
      // Enemy reinforcements muster at the enemy hall, tent by tent.
      if (s.musterOn) {
        s.defAI += (2 + tentSum(TENTR)) * dt;
        if (s.defAI >= 70) {
          s.defAI -= 70;
          const k = s.dk++;
          s.sq.push(mkq('D', ['spear', 'sword', 'archer'][k % 3], C + .5 + (k % 3) - 1, C + 1.5));
        }
      }
    }

    s.sq.forEach(q => {
      if (q.hp <= 0) return;
      const d = T[q.t], foes = q.side === 'A' ? D : A;
      let foe = null, m = 1e9;
      foes.forEach(f => { const k = Math.hypot(f.x - q.x, f.y - q.y); if (k < m) { m = k; foe = f; } });
      q.slow = q.side === 'A' && s.bl.some(b => b.t === 'spikes' && b.hp > 0 && b.x === (q.x | 0) && b.y === (q.y | 0));
      if (q.slow) q.hp -= 30 * dt;
      q.busy = 0; q.mvg = 0; q.wat = 0; q.ac = (q.ac || 0) - dt;
      if (foe && m <= d.r) {
        q.fa = Math.atan2(foe.x - q.x, foe.y - q.y);
        foe.hp -= dps(q, foe) * dt; q.busy = 1;
        if ((q.x + foe.x) / 2 && rng() < .12) puff((q.x + foe.x) / 2, (q.y + foe.y) / 2, '#ffe9a0', .25);
        if (q.t === 'archer' && q.ac <= 0) { q.ac = .5; for (let i = 0; i < 4; i++) s.arr.push({ ax: q.x, ay: q.y, bx: foe.x + rng() - .5, by: foe.y + rng() - .5, l: .55 }); }
      } else if (q.side === 'D' && q.t === 'water' && waterAI(s, q, dt)) {
      } else if (q.side === 'D') {
        const ag = q.st === 'hold' || q.st === 'back' || q.t === 'water' ? 0 : q.st === 'charge' ? 16 : (q.t === 'archer' ? 7 : 6);
        const ch = foe && m <= ag && Math.hypot(q.x - q.hx, q.y - q.hy) < (q.st === 'charge' ? 99 : 9);
        if (ch) q.mvg = mv(s, q, foe.x, foe.y, dt, d.r * .8);
        else { if (q.hx === undefined) { q.hx = q.x; q.hy = q.y; } q.mvg = mv(s, q, q.hx, q.hy, dt, .1); }
      } else if (s.mode === 'defend') lootAI(s, q, dt);
      else {
        // Attacking squads: archers torch tents and snipe towers at range;
        // the rest march for the hall.
        let tb = null;
        if (q.t === 'archer' && q.fire) {
          tb = s.bl.find(b => b.hp > 0 && b.t === 'tent' && !(b.fire > 0) && Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y) <= d.r)
            || s.bl.find(b => b.hp > 0 && !(b.fire > 0) && Math.abs(b.x - q.x) + Math.abs(b.y - q.y) <= d.r);
        } else if (q.t === 'archer') tb = s.bl.find(b => b.hp > 0 && b.t === 'tower' && Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y) <= d.r) || (Math.hypot(pal.x + .5 - q.x, pal.y + .5 - q.y) <= d.r ? pal : null);
        if (tb) {
          q.fa = Math.atan2(tb.x + .5 - q.x, tb.y + .5 - q.y);
          tb.hp -= nn(q) * d.d * BM.archer * dt; q.busy = 1;
          if (q.ac <= 0) {
            q.ac = .5; const fa = q.fire && tb.t === 'tent';
            for (let i = 0; i < 4; i++) s.arr.push({ ax: q.x, ay: q.y, bx: tb.x + .5, by: tb.y + .5, l: .55, fire: fa });
            if (fa && rng() < .55 && !(tb.fire > 0)) { tb.fire = 12; }
          }
        } else {
          if (q.fire && q.t === 'archer' && q.adv) {
            let nt = null, mm = 1e9;
            s.bl.forEach(b => { if (b.hp > 0 && b.t === 'tent' && !(b.fire > 0)) { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < mm) { mm = k; nt = b; } } });
            if (nt) { q.ot = [nt.x, nt.y]; q.of = fld(s, nt.x, nt.y); }
          }
          const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1;
        }
      }
      if ((q.busy || q.mvg) && rng() < .5 && s.dust.length < 210) puff(q.x + rng() - .5, q.y + rng() - .5, '#d6b076', .9);
    });

    s.bl.forEach(b => {
      if (b.fire > 0 && b.hp > 0) {
        b.fire -= dt; b.hp -= b.max * (b.t === 'tent' ? .18 : b.t === 'granary' ? .09 : .07) * dt;
        s.bl.forEach(n => {
          if (n === b || n.hp <= 0 || n.fire > 0) return;
          const f = FLAM(n, s.mode); if (!f) return;
          const dx = n.x - b.x, dy = n.y - b.y, dd = Math.max(Math.abs(dx), Math.abs(dy));
          if (dd > 2) return;
          if (dd === 2) {
            const mx = b.x + dx / 2, my = b.y + dy / 2;
            if ([Math.floor(mx), Math.ceil(mx)].some(X => [Math.floor(my), Math.ceil(my)].some(Y => s.fb[X + Y * N]))) return;
          }
          const w = dd ? (dx * WV[0] + dy * WV[1]) / Math.hypot(dx, dy) : 0;
          if (rng() < f * (w > 0 ? 1.8 : .5) * (dd === 2 ? .3 : 1) * dt) { n.fire = n.t === 'tent' ? 12 : 8; }
        });
      }
    });

    s.bl.forEach(b => {
      if (b.hp <= 0 && !b.dead && b.t !== 'spikes' && b.t !== 'firebreak') {
        b.dead = 1;
        s.dirty = 1;
        s.sq.forEach(q => { if (q.side === 'D' && q.hx !== undefined && Math.hypot(q.x - b.x, q.y - b.y) < 4) { /* keep holds */ } });
        for (let i = 0; i < 14; i++) puff(b.x + .5 + rng() - .5, b.y + .5 + rng() - .5, i % 3 ? '#b59a6a' : '#3a3128', 1.8);
        if (b.loot > 0) { b.loot = 0; say((b.t === 'pen' ? 'The flocks scatter in the flames' : 'The grain is lost') + '!'); }
      }
    });

    s.sq.forEach(q => {
      if (q.hp <= 0 && !q.dead) {
        q.dead = 1;
        if (q.side === 'A') s.lostA = (s.lostA || 0) + 1; else s.lostD = (s.lostD || 0) + 1;
        if (q.carry > 0 && q.site) { q.site.loot = Math.min(q.site.lootMax, q.site.loot + q.carry); say('Loot recovered'); }
      }
    });
    s.sq = s.sq.filter(q => q.hp > 0);
    s.arr.forEach(a => a.l -= dt); s.arr = s.arr.filter(a => a.l > 0);
    s.dust.forEach(p => { p.l -= dt; }); s.dust = s.dust.filter(p => p.l > 0);

    const al = s.sq.filter(q => q.side === 'A').length;
    if (s.mode === 'attack' && pal.dead) endBattle('The hall tent lies in ruins.');
    else if (s.mode === 'defend' && !al && !s.waves.length) endBattle('');
    else if (s.mode === 'attack' && al === 0 && s.res < 70) endBattle('assault-broken');
    else if (s.t > 300) endBattle('time');
  }

  function endBattle(reason) {
    if (ended) return;
    ended = true;
    const s = sim;
    const L = s.bl.filter(b => b.t !== 'spikes' && b.t !== 'firebreak');
    const destroyed = L.filter(b => b.dead).length;
    const lootLeft = s.bl.reduce((a, b) => a + (b.dead ? 0 : (b.loot || 0)), 0);
    const stolen = s.stolen;
    const savedPct = Math.round(100 * lootLeft / Math.max(1, s.total));
    const deadA = s.lostA || s.sq.filter(q => q.side === 'A' && q.dead).length;
    const deadD = s.lostD || s.sq.filter(q => q.side === 'D' && q.dead).length;
    const menPerSquad = opts.menPerSquad || 14;
    s.over = true; running = false;
    let win;
    if (s.mode === 'defend') win = savedPct >= 85 && !reason;
    else win = palDead(s) === true;
    const result = {
      mode: s.mode, win, reason: reason || '',
      savedPct, stolen, stolenPct: Math.round(100 * (s.total ? stolen / s.total : 0)),
      structuresLost: destroyed, structuresTotal: L.length,
      playerSquadsLost: s.mode === 'defend' ? deadD : deadA,
      enemySquadsLost: s.mode === 'defend' ? deadA : deadD,
      menPerSquad, seconds: Math.round(s.t)
    };
    if (s.mode === 'defend') {
      result.blurb = win
        ? 'Raid repelled — ' + savedPct + '% of grain and flocks secured (' + destroyed + ' structures in ruins).'
        : 'The raid breaks through — only ' + savedPct + '% of grain and flocks were saved; ' +
          Math.round(100 * (s.total ? stolen / s.total : 0)) + '% carried off (' + destroyed + ' structures in ruins).';
    } else {
      result.blurb = win ? reason + ' Fought ' + result.seconds + 's.' :
        reason === 'assault-broken' ? 'The assault is broken — the camp falls back.'
        : reason === 'time' ? 'The sun sets on the field. The assault fails.' : reason;
    }
    finish(result);
  }
  function palDead(s) { const p = s.bl.find(b => b.t === 'palace'); return !!p.dead; }

  function waterAI(s, q, dt) {
    if (q.st === 'hold') return false;
    let bt = null, mm = 1e9;
    s.bl.forEach(b => { if (b.fire > 0 && b.hp > 0) { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < mm) { mm = k; bt = b; } } });
    if (!bt || mm > 14) return false;
    if (mm <= 2.2) {
      bt.fire = Math.max(0, bt.fire - dt * nn(q) * .15);
      bt.hp = Math.min(bt.max, bt.hp + bt.max * .01 * dt);
      if (bt.fire <= 0) { bt.fire = 0; puff(bt.x + .5, bt.y + .5, '#dde6ea', 1.2); }
    } else q.mvg = mv(s, q, bt.x + .5, bt.y + .5, dt, 1.8);
    return true;
  }

  function lootAI(s, q, dt) {
    const flee = () => { q.fl = 1; q.ot = edgeOut(); q.of = fld(s, q.ot[0], q.ot[1]); };
    if (q.carry >= q.cap && !q.fl) { flee(); say('A raider squad flees with the plunder!'); }
    if (q.fl) {
      if (onB(q)) {
        if (q.carry > 0) { s.stolen += q.carry; say('Plunder carried off the field'); }
        q.gone = true; q.hp = 0; return;
      }
      const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1; return;
    }
    if (q.role === 'arson') {
      let tg = q.at;
      if (!tg || tg.hp <= 0 || tg.fire > 0) {
        tg = q.at = null; let m = 1e9;
        s.bl.forEach(b => { if (b.hp > 0 && !(b.fire > 0) && (b.t === 'tent' || b.t === 'granary')) { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < m) { m = k; tg = q.at = b; } } });
        if (tg) { q.ot = [tg.x, tg.y]; q.of = fld(s, tg.x, tg.y); }
        else q.role = null;
      }
      if (tg) {
        if (Math.hypot(tg.x + .5 - q.x, tg.y + .5 - q.y) < 1.5) {
          q.tm = (q.tm || 0) + dt; q.busy = 1;
          if (q.tm > 1.2) { tg.fire = tg.t === 'tent' ? 12 : 9; q.tm = 0; q.at = null; q.torched = (q.torched || 0) + 1; if (q.torched >= 3) q.role = null; }
        } else { const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1; }
        return;
      }
    }
    if (q.role === 'decoy') {
      let tg = q.dt;
      if (!tg || tg.hp <= 0 || tg.dead) { tg = q.dt = null; let m = 1e9; s.bl.forEach(b => { if (b.hp > 0 && b.t === 'tower') { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < m) { m = k; tg = q.dt = b; } } }); if (tg) { q.ot = [tg.x, tg.y]; q.of = fld(s, tg.x, tg.y); } else q.role = null; }
      if (tg) { const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1; return; }
    }
    let st = q.site;
    if (!st || st.loot <= .5) {
      let m = 1e9; st = q.site = null;
      s.bl.forEach(b => { if (b.loot > .5 && !b.dead) { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < m) { m = k; st = q.site = b; } } });
      if (st) { q.ot = [st.x, st.y]; q.of = fld(s, st.x, st.y); }
    }
    if (!st) { flee(); return; }
    if (Math.hypot(st.x + .5 - q.x, st.y + .5 - q.y) < 1.1) {
      const t2 = Math.min(st.loot, nn(q) * .35 * dt, q.cap - q.carry);
      st.loot -= t2; q.carry += t2; q.stl = 1;
    } else { const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1; }
  }
  const onB = q => q.x < 1 || q.y < 1 || q.x > N - 1 || q.y > N - 1;
  function edgeOut() { const a = Math.random() < .5 ? 0 : N - 1, b = Math.random() < .5 ? 0 : N - 1; return Math.random() < .5 ? [a, b] : [b, a]; }

  /* ------------------------------ render ------------------------------ */

  let groundCanvas = null, tileSize = 24, ox = 0, oy = 0;

  /* Geometry is derived from the live canvas rect, so click mapping stays
   * correct even before the first RAF frame lays the field out. */
  function geo() {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const t = Math.max(8, Math.floor(Math.min(w, h - 8) / N));
    return { tile: t, ox: Math.floor((w - t * N) / 2), oy: Math.floor((h - 8 - t * N) / 2) + 8, rx: r.left, ry: r.top };
  }

  function buildGround() {
    const c = document.createElement('canvas');
    c.width = c.height = N * 24;
    const gx = c.getContext('2d');
    gx.fillStyle = '#e6c98f'; gx.fillRect(0, 0, c.width, c.height);
    let r = mulberry32(11);
    for (let i = 0; i < N * N; i++) {
      gx.fillStyle = ['#e6c98f', '#e0c086', '#dcb97c', '#e9cf98', '#d8b678'][Math.floor(r() * 5)];
      gx.fillRect((i % N) * 24, (i / N | 0) * 24, 24, 24);
    }
    for (let i = 0; i < N; i++) {
      gx.fillStyle = 'rgba(160,120,70,0.8)'; gx.fillRect(i * 24, 0, 24, 3); gx.fillRect(0, i * 24, 3, 24);
      gx.fillRect((N - 1) * 24 + 21, i * 24, 3, 24); gx.fillRect(i * 24, (N - 1) * 24 + 21, 24, 3);
    }
    groundCanvas = c;
  }
  function puff(x, y, col, l, z) { if (sim) sim.dust.push({ x, y, l: l, m: l, c: col }); }
  function addArrow(u) { sim.arr.push({ ax: u.ax, ay: u.ay, bx: u.bx, by: u.by, l: .55, fire: u.fire }); }

  function draw(ts) {
    if (!sim) return;
    // Fit the square field into the canvas.
    const G2 = geo();
    const w = canvas.getBoundingClientRect().width, h = canvas.getBoundingClientRect().height;
    tileSize = G2.tile; ox = G2.ox; oy = G2.oy;
    ctx.save();
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.fillStyle = '#2a2018'; ctx.fillRect(0, 0, w, h);
    const s = sim;
    // Burning tint of the field when fires are live
    ctx.drawImage(groundCanvas, ox, oy, tileSize * N, tileSize * N);
    if (hover && !s.over) {
      ctx.fillStyle = opts.mode === 'attack' ? 'rgba(184,71,47,.25)' : 'rgba(255,255,255,.25)';
      ctx.fillRect(ox + hover[0] * tileSize, oy + hover[1] * tileSize, tileSize, tileSize);
    }
    s.bl.forEach(b => drawBuilding(b));
    s.dust.forEach(p => {
      const px = ox + p.x * tileSize, py = oy + (p.y - (1 - p.l / p.m) * 0.8) * tileSize;
      ctx.globalAlpha = Math.max(0, p.l / p.m) * .6;
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(px, py, tileSize * .12, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    });
    s.sq.forEach(q => drawUnit(q));
    s.arr.forEach(a => {
      const t = 1 - a.l / .55;
      const px = ox + (a.ax + (a.bx - a.ax) * t) * tileSize, py = oy + (a.ay + (a.by - a.ay) * t) * tileSize;
      ctx.strokeStyle = a.fire ? '#ff7a1a' : '#5a4a30'; ctx.lineWidth = 1.5;
      const ang = Math.atan2(a.by - a.ay, a.bx - a.ax), L2 = tileSize * .38;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(ang) * L2, py + Math.sin(ang) * L2); ctx.stroke();
    });
    // Wind arrow (top-right of field)
    ctx.fillStyle = '#e8dcc0'; ctx.font = '11px system-ui'; ctx.textAlign = 'right';
    ctx.fillText('wind', ox + tileSize * N - 8, oy + 14);
    ctx.beginPath();
    const wc = [ox + tileSize * N - 20, oy + 26];
    ctx.moveTo(wc[0] + Math.cos(WIND) * 12, wc[1] + Math.sin(WIND) * 12);
    ctx.lineTo(wc[0] - Math.cos(WIND) * 12, wc[1] - Math.sin(WIND) * 12); ctx.stroke();
    ctx.beginPath();
    const wx = wc[0] + Math.cos(WIND) * 14, wy = wc[1] + Math.sin(WIND) * 14;
    ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(WIND + 2.4) * 5, wy + Math.sin(WIND + 2.4) * 5);
    ctx.lineTo(wx + Math.cos(WIND - 2.4) * 5, wy + Math.sin(WIND - 2.4) * 5);
    ctx.fill();
    // Fire glow over field during fires
    const fires = s.bl.filter(b => b.fire > 0).length;
    if (fires) { ctx.fillStyle = 'rgba(255,122,26,' + Math.min(.14, fires * .03) + ')'; ctx.fillRect(ox, oy, tileSize * N, tileSize * N); }
    if (s.paused && !s.over) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(ox, oy, tileSize * N, tileSize * N);
      ctx.fillStyle = '#f6e9d6'; ctx.font = '700 20px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(s.t < 1 ? 'Prepare — press the horn to begin' : 'Paused', ox + tileSize * N / 2, oy + tileSize * N / 2);
    }
    ctx.restore();
    syncHud();
  }

  function drawBuilding(b) {
    if (b.dead) {
      // Ruin: drifted rubble
      ctx.fillStyle = 'rgba(90,70,50,.75)';
      const cx = ox + b.x * tileSize + tileSize / 2, cy = oy + b.y * tileSize + tileSize / 2;
      ctx.beginPath(); ctx.arc(cx, cy, tileSize * .30, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(60,45,30,.7)';
      [[-.16, -.08], [.1, .06], [-.02, .14], [.14, -.14]].forEach(([dx, dy]) => ctx.fillRect(cx + dx * tileSize, cy + dy * tileSize, 4, 3));
      return;
    }
    const cx = ox + b.x * tileSize + tileSize / 2, cy = oy + b.y * tileSize + tileSize / 2;
    const st = stage(b);
    ctx.save();
    if (b.fire > 0) { ctx.fillStyle = 'rgba(255,122,26,' + (.35 + .1 * Math.sin(performance.now() / 90 + b.x)) + ')'; ctx.fillRect(cx - tileSize / 2, cy - tileSize / 2, tileSize, tileSize); }
    const colors = {
      wall: '#9d8c75', tower: b.side === undefined ? '#8a6a40' : '#8a6a40', spikes: '#b8a06a', granary: '#d9b97a',
      pen: '#c9a572', firebreak: '#c9b48a', tent: '#e8dcc0', palace: '#b8472f'
    };
    const c = colors[b.t] || '#c9a572';
    ctx.fillStyle = c;
    const pad = b.t === 'spikes' || b.t === 'firebreak' ? 5 : 4;
    ctx.fillRect(cx - tileSize / 2 + pad, cy - tileSize / 2 + pad, tileSize - pad * 2, tileSize - pad * 2);
    ctx.strokeStyle = 'rgba(60,42,24,.6)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - tileSize / 2 + pad, cy - tileSize / 2 + pad, tileSize - pad * 2, tileSize - pad * 2);
    if (b.t === 'tower') {
      ctx.fillStyle = '#2a8f86';
      ctx.beginPath(); ctx.arc(cx, cy - 2, tileSize * .18, 0, 7); ctx.fill();
    } else if (b.t === 'tent' || b.t === 'palace') {
      ctx.fillStyle = b.t === 'palace' ? '#e8dcc0' : '#a4502f';
      ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 6, cy + 5); ctx.lineTo(cx - 6, cy + 5); ctx.fill();
    } else if (b.t === 'granary') {
      ctx.fillStyle = '#a9894f'; ctx.fillRect(cx - 4, cy - 2, 8, 6);
    } else if (b.t === 'pen') {
      ctx.strokeStyle = '#a4502f'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx - 5, cy + 3); ctx.lineTo(cx - 1, cy - 1); ctx.lineTo(cx + 3, cy + 3); ctx.stroke();
    } else if (b.t === 'spikes') {
      ctx.strokeStyle = '#6a4628';
      ctx.beginPath(); ctx.moveTo(cx - 5, cy + 5); ctx.lineTo(cx + 1, cy - 3); ctx.moveTo(cx + 1, cy + 5); ctx.lineTo(cx + 6, cy - 2); ctx.stroke();
    } else if (b.t === 'firebreak') {
      ctx.fillStyle = '#3f6f6a'; ctx.fillRect(cx - 6, cy - 3, 12, 5);
    }
    if (st) { // damage cracks
      ctx.strokeStyle = 'rgba(30,20,12,.7)'; ctx.lineWidth = 1;
      for (let i = 0; i < st; i++) { ctx.beginPath(); ctx.moveTo(cx + (i - st / 2) * 5, cy - 6); ctx.lineTo(cx + (i - st / 2) * 5 + 3, cy + 5); ctx.stroke(); }
    }
    // Loot bar for stores
    if (b.lootMax > 0) {
      const w2 = tileSize - 8, f = Math.max(0, b.loot / b.lootMax);
      ctx.fillStyle = '#5a4632'; ctx.fillRect(cx - w2 / 2, cy - tileSize / 2 - 4, w2, 3);
      ctx.fillStyle = '#c9a44a'; ctx.fillRect(cx - w2 / 2, cy - tileSize / 2 - 4, w2 * f, 3);
    } else if (b.max > 0 && b.hp < b.max) {
      const w2 = tileSize - 8, f = Math.max(0, b.hp / b.max);
      ctx.fillStyle = '#5a4632'; ctx.fillRect(cx - w2 / 2, cy - tileSize / 2 - 4, w2, 3);
      ctx.fillStyle = f > .45 ? '#7ba05a' : f > .2 ? '#d6c04a' : '#e0584a'; ctx.fillRect(cx - w2 / 2, cy - tileSize / 2 - 4, w2 * f, 3);
    }
    ctx.restore();
  }

  function drawUnit(q) {
    const cx = ox + q.x * tileSize, cy = oy + q.y * tileSize;
    const sideA = q.side === 'A';
    // shadow
    ctx.fillStyle = 'rgba(60,45,24,.25)';
    ctx.beginPath(); ctx.arc(cx, cy + 3, tileSize * .16, 0, 7); ctx.fill();
    // body
    ctx.fillStyle = sideA ? '#b8472f' : (q.t === 'water' ? '#4a7ba0' : q.t === 'archer' ? '#2f7f5a' : q.t === 'spear' ? '#b8862f' : '#6a5a8a');
    ctx.beginPath(); ctx.arc(cx, cy, tileSize * .16, 0, 7); ctx.fill();
    // facing wedge
    ctx.strokeStyle = 'rgba(20,14,8,.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(q.fa) * tileSize * .26, cy + Math.sin(q.fa) * tileSize * .26); ctx.stroke();
    if (q.carry > 0) { // stolen bundle
      ctx.fillStyle = '#e8c04a'; ctx.fillRect(cx - 3, cy + 3, 5, 4);
    }
    // flicker for carrying stance visual only
    if (q.hp < q.max) {
      const f = Math.max(0, q.hp / q.max), w2 = tileSize * .42;
      ctx.fillStyle = '#5a4632'; ctx.fillRect(cx - w2 / 2, cy - 8, w2, 2.5);
      ctx.fillStyle = f > .5 ? '#7ba05a' : f > .25 ? '#d6c04a' : '#e0584a'; ctx.fillRect(cx - w2 / 2, cy - 8, w2 * f, 2.5);
    }
  }

  /* ------------------------------ HUD -------------------------------- */

  function syncHud() {
    if (!sim) return;
    const s = sim;
    el('sgTimer').textContent = Math.max(0, Math.ceil(300 - s.t)) + 's';
    el('sgReserve').style.width = (100 * Math.min(1, s.res / Math.max(1, s.cap))) + '%';
    el('sgResLbl').textContent = 'Reserve ' + Math.floor(s.res) + ' pts';
    const loss = s.mode === 'defend'
      ? Math.round(100 * (1 - (s.bl.reduce((a, b) => a + (b.dead ? 0 : (b.loot || 0)), 0) + s.stolen) / Math.max(1, s.total)))
      : 0;
    el('sgLoss').textContent = s.mode === 'defend' ? 'Grain & flocks at risk: ' + loss + '%' : '';
  }

  function overlapButtons() {
    // Command stances and deploys are wired by host functions; stances are
    // per troop type, chosen in the select.
    const sel = panel.querySelector('#sgTool');
    tool = sel.value;
  }

  function syncLog() {
    const el = panel.querySelector('#sgLog');
    if (el) el.innerHTML = sim.log.map(l => '<div>' + l + '</div>').join('');
  }

  function el(id) { return panel ? panel.querySelector('#' + id) : null; }

  /* ------------------------------ input ------------------------------- */

  function canvasPoint(ev) {
    const G2 = geo();
    const x = Math.floor((ev.clientX - G2.rx - G2.ox) / G2.tile), y = Math.floor((ev.clientY - G2.ry - G2.oy) / G2.tile);
    return [x, y];
  }
  canvasMove = ev => { hover = canvasPoint(ev); };
  var canvasMove;

  function onCanvasClick(ev) {
    if (!sim || sim.over) return;
    if (sim.paused) { sim.paused = false; return; }
    const [x, y] = canvasPoint(ev);
    if (!inG(x, y) || sim.g[x + y * N]) return;
    if (sim.mode === 'attack' && !(x <= 2 || y <= 2 || x >= N - 3 || y >= N - 3)) {
      say('Deploy in the border ring — the foe musters inside.');
      return;
    }
    const cost = T[tool].c;
    if (sim.res < cost) { say('Not enough reserve points (' + Math.floor(sim.res) + ')'); return; }
    sim.res -= cost;
    // In defend mode the player commands the camps defenders (side D);
    // in attack mode the player is the assaulting side (side A).
    const side = sim.mode === 'attack' ? 'A' : 'D';
    const q = mkq(side, tool, x + .5, y + .5);
    q.hx = x + .5; q.hy = y + .5;
    if (side === 'A') q.adv = sim.blessOrder ? true : false;
    sim.sq.push(q);
  }

  function stance(st) {
    if (!sim) return;
    const ps = sim.mode === 'attack' ? 'A' : 'D';
    if (st === 'fire') {
      sim.sq.forEach(q => { if (q.side === ps && q.t === 'archer') q.fire = !q.fire; });
      say('Fire arrows ' + (sim.sq.some(q => q.side === ps && q.t === 'archer' && q.fire) ? 'readied' : 'doused'));
      return;
    }
    sim.sq.forEach(q => {
      if (q.side !== ps || q.t !== tool) return;
      if (ps === 'A') { q.adv = st === 'charge'; return; }
      q.st = st;
      if (st === 'back') { q.hx = q.x; q.hy = q.y; } else if (q.hx === undefined) { q.hx = q.x; q.hy = q.y; }
    });
    say(T[tool].n + ' now ' + (st === 'charge' ? 'marching on the camp' : st === 'guard' ? 'hold fast' : 'falling back'));
  }

  /* ---------------------------- lifecycle ----------------------------- */

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (!sim) return;
    const dt = Math.min(.05, (ts - lastTs) / 1000 || 0); lastTs = ts;
    if (running && !sim.over && !sim.paused) step(dt * (speedMul || 1));
    draw(ts);
  }
  var speedMul = 1;

  function ensureDom() {
    if (document.getElementById('siegeOverlay')) return;
    const css = document.createElement('style');
    css.textContent = `
#siegeOverlay{position:fixed;inset:0;background:rgba(24,17,11,.86);display:none;z-index:90;align-items:stretch;justify-content:center}
#siegeOverlay.open{display:flex}
#sgArea{position:relative;flex:1;min-width:0}
#sgArea canvas{display:block;touch-action:none}
#sgPanel{width:302px;flex:0 0 302px;background:#f6ead2;color:#3a2a1c;font:13px/1.45 system-ui,sans-serif;padding:12px;overflow:auto;border-left:1px solid #d9c7a4;display:flex;flex-direction:column;gap:8px}
@media (prefers-color-scheme:dark){#sgPanel{background:#241a10;color:#f6e9d6;border-left-color:#5a4632}}
#sgPanel h3{margin:0;font-size:15px}
#sgSub{opacity:.75;font-size:12px}
.sg-bar{height:7px;background:rgba(120,90,50,.35);border-radius:4px;overflow:hidden}
.sg-bar i{display:block;height:100%;background:#b8472f}
#sgLog{font-size:12px;flex:1;min-height:120px;overflow:auto;white-space:pre-wrap;opacity:.88;display:flex;flex-direction:column;gap:1px}
.sg-row{display:flex;flex-wrap:wrap;gap:5px}
.sg-row select{flex:1}
#sgPanel button,#sgPanel select{font:inherit;font-size:12.5px;color:inherit;background:transparent;border:1px solid rgba(120,90,50,.55);border-radius:8px;padding:5px 9px;cursor:pointer}
#sgPanel button{flex:1}
#sgPanel button.go{background:#3f6f6a;color:#fff;border-color:#3f6f6a}
#sgPanel button.danger{background:#b8472f;color:#fff;border-color:#b8472f}
#sgBrief{padding:8px 10px;background:rgba(184,71,47,.12);border:1px solid rgba(184,71,47,.4);border-radius:10px;font-size:12.5px}
#sgResult{padding:8px 10px;background:rgba(63,111,106,.12);border:1px solid rgba(63,111,106,.4);border-radius:10px;font-size:13px}
`;
    document.head.appendChild(css);
    const ov = document.createElement('div');
    ov.id = 'siegeOverlay'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Battle');
    ov.innerHTML = `
<div id="sgArea"><canvas id="sgCanvas"></canvas></div>
<div id="sgPanel">
  <h3 id="sgTitle">Battle</h3>
  <div id="sgSub"></div>
  <div id="sgBrief"></div>
  <div>Reserve <div class="sg-bar" style="height:7px;margin-top:3px"><i id="sgReserve" style="width:0"></i></div><small id="sgResLbl"></small></div>
  <div id="sgLoss" style="font-size:12px;opacity:.85"></div>
  <div class="sg-row"><button id="sgPause">Pause</button><button id="sgSpeed">Speed x1</button></div>
  <div class="sg-row"><select id="sgTool" aria-label="Troop to deploy">
    <option value="sword">Swordsmen (80)</option><option value="spear">Spearmen (70)</option>
    <option value="archer">Archers (90)</option><option value="water">Water carriers (50)</option>
  </select></div>
  <div class="sg-row"><button data-stance="charge">Charge</button><button data-stance="guard">Hold</button><button data-stance="back">Fall back</button></div>
  <div class="sg-row"><button data-stance="fire" id="sgFire" hidden>Fire arrows</button></div>
  <div id="sgLog" aria-live="polite"></div>
  <div id="sgResult" hidden></div>
  <div class="sg-row"><button id="sgSound" class="go" hidden>Sound the trumpet</button><button id="sgRetreat" class="danger">Retreat</button></div>
</div>`;
    document.body.appendChild(ov);
    canvas = ov.querySelector('#sgCanvas');
    ctx = canvas.getContext('2d');
    panel = ov;
    ov.querySelector('#sgPause').addEventListener('click', () => { if (sim && !sim.over) { sim.paused = !sim.paused; } });
    ov.querySelector('#sgSpeed').addEventListener('click', e => { speedMul = speedMul === 1 ? 2 : speedMul === 2 ? 3 : 1; e.target.textContent = 'Speed x' + speedMul; });
    ov.querySelector('#sgTool').addEventListener('change', overlapButtons);
    ov.querySelectorAll('button[data-stance]').forEach(b => b.addEventListener('click', () => stance(b.dataset.stance)));
    ov.querySelector('#sgSound').addEventListener('click', () => { if (sim && sim.mode === 'attack' && !sim.go) { sim.go = true; sim.musterOn = true; say('The trumpet sounds — the assault begins'); } });
    ov.querySelector('#sgRetreat').addEventListener('click', () => { if (sim && !sim.over) { sim.go = false; endBattle('retreat'); } });
    canvas.addEventListener('mousemove', canvasMove);
    canvas.addEventListener('click', onCanvasClick);
    window.addEventListener('resize', resizeCanvas);
  }

  function resizeCanvas() {
    const area = document.getElementById('sgArea');
    if (!canvas || !area) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = area.clientWidth * dpr;
    canvas.height = area.clientHeight * dpr;
    canvas.style.width = area.clientWidth + 'px';
    canvas.style.height = area.clientHeight + 'px';
  }

  /* ------------------------------- API -------------------------------- */

  /**
   * open(config, onEnd)
   *  config:
   *    mode      'defend' (hold the camp) | 'attack' (storm the foe's camp)
   *    title, subtitle, brief
   *    layout    [ {t,x,y,lv,loot} ] buildings of the battle field
   *    reserve   starting reserve points for deploying squads
   *    level     0 easy | 1 medium | 2 hard (city generation / raid scaling)
   *    day       month index, grows raid waves
   *    menPerSquad  campaign men lost per fallen squad
   */
  function open(cfg, onEnd) {
    ensureDom();
    opts = cfg; onEndCb = onEnd; ended = false; speedMul = 1;
    rng = mulberry32((cfg.seed || 12345) >>> 0);
    WIND = rng() * PI * 2;
    panel.querySelector('#sgTitle').textContent = cfg.title || 'Battle';
    panel.querySelector('#sgSub').textContent = cfg.subtitle || '';
    panel.querySelector('#sgBrief').hidden = !cfg.brief;
    panel.querySelector('#sgBrief').textContent = cfg.brief || '';
    panel.querySelector('#sgResult').hidden = true;
    panel.querySelector('#sgLog').innerHTML = '';
    panel.querySelector('#sgSpeed').textContent = 'Speed x1';
    panel.querySelector('#sgSound').hidden = cfg.mode !== 'attack';
    panel.querySelector('#sgFire').hidden = cfg.mode !== 'attack';

    buildGround();
    const reserve = cfg.reserve || 0;
    const bl = modeLayout(cfg);
    newSim(bl, cfg.mode, reserve);
    sim.cap = sim.mode === 'defend' ? Math.max(reserve, 320 + tentSum(TENTK)) : reserve;
    sim.rate = sim.mode === 'defend' ? 6 + tentSum(TENTR) : 0;

    if (cfg.mode === 'attack') {
      // The enemy hall needs a little camp around it and defenders inside.
      const G = genCity(clampLevel(cfg.level));
      bl.push(...G);
      CITY_GAR[clampLevel(cfg.level)].forEach(([t, a, b]) => {
        const q = mkq('D', t, C + a + .5, C + b + .5); q.hx = q.x; q.hy = q.y; sim.sq.push(q);
      });
    } else {
      const plan = planRaidWaves();
      sim.waves = plan.waves;
      // Ground radar: the weak quarter
      sim.weakEdge = EDGE[plan.e0];
      sim.cap = Math.max(reserve, 320 + tentSum(TENTK));
      sim.rate = 6 + tentSum(TENTR);
      sim.res = reserve;
    }
    document.getElementById('siegeOverlay').classList.add('open');
    document.body.style.overflow = 'hidden';
    resizeCanvas();
    running = true; lastTs = 0;
    keyHandler = ev => {
      if (!sim || sim.over) return;
      if (ev.key === 'Escape'){ ev.preventDefault(); sim.paused = !sim.paused; }
    };
    window.addEventListener('keydown', keyHandler);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    say(cfg.mode === 'defend'
      ? 'Raiders are coming for the grain and the flocks. Deploy the watch and hold the stores.'
      : 'The enemy camp lies before you. Deploy along the border, then sound the trumpet.');
  }
  const clampLevel = l => Math.max(0, Math.min(2, l | 0));

  function modeLayout(cfg) {
    // Host passes absolute camp coordinates (same scale as the campaign map).
    // They are centred on the tactical grid, clamped inside, clashing tiles
    // fall through to the next free ring around the centre.
    const layout = cfg.layout || [];
    const out = [];
    const cx = layout.length ? layout.reduce((a, b) => a + b.x, 0) / layout.length : 0;
    const cy = layout.length ? layout.reduce((a, b) => a + b.y, 0) / layout.length : 0;
    const take = (b) => {
      let x = Math.round(C + (b.x - cx)), y = Math.round(C + (b.y - cy));
      x = Math.max(1, Math.min(N - 2, x)); y = Math.max(1, Math.min(N - 2, y));
      for (let r = 0; out.some(o => o.x === x && o.y === y); r++) {
        const s2 = r / 8 * PI * 2;
        x = Math.max(1, Math.min(N - 2, x + Math.round(Math.cos(s2))));
        y = Math.max(1, Math.min(N - 2, y + Math.round(Math.sin(s2))));
        if (r > 60) break;
      }
      out.push(mkb(b.t, x, y, b.lv || 1, b.loot || 0));
    };
    layout.forEach(take);
    return out;
  }

  var keyHandler = null;

  function finish(result) {
    if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
    document.getElementById('siegeOverlay').classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(() => { cancelAnimationFrame(raf); raf = 0; }, 0);
    const cb = onEndCb; onEndCb = null; opts && opts.keepOpen === undefined && (sim = null);
    if (cb) cb(result);
  }

  function close() {
    if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
    if (sim && !sim.over) finish(null);
    document.getElementById('siegeOverlay')?.classList.remove('open');
    document.body.style.overflow = '';
    cancelAnimationFrame(raf);
    sim = null;
  }

  /* --------------------------- briefing modal -------------------------- */
  root.Siege = {
    open,
    close,
    /* Test bench: observe/advance the sim without wall-clock RAF. */
    _sim: () => sim,
    _advance: dt => { if (sim && !sim.over && !sim.paused) step(dt); },
    _done: () => ended,
    _proj: () => geo(),
    /** Simple campaign briefing dialog; cb(win) fires. */
    briefing(cfg, cb) {
      ensureDom();
      const ov = document.createElement('div');
      ov.className = 'overlay open';
      ov.id = 'siegeBriefOverlay';
      ov.innerHTML = `
<div class="modal">
  <h2 id="briefTitle">${cfg.title || 'Battle'}</h2>
  <div class="modal-sub">${cfg.subtitle || ''}</div>
  <p class="modal-body" style="white-space:pre-wrap">${cfg.body || ''}</p>
  <div class="modal-actions">
    <button class="primary" id="briefGo">${cfg.goLabel || 'Battle'}</button>
    <button class="ghost" id="briefNo">Withdraw</button>
  </div>
</div>`;
      document.body.appendChild(ov);
      const done = go => { ov.remove(); cb(go); };
      ov.querySelector('#briefGo').addEventListener('click', () => done(true));
      ov.querySelector('#briefNo').addEventListener('click', () => done(false));
    }
  };
})(window);
