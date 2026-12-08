/*
 * MANNA tactical battles — ported from examples/Desert Siege-15.html.
 *
 * A self-contained battle simulator in the Desert Outpost isometric style:
 * the camp/city is an NxN tactical grid of structures drawn as isometric
 * prisms (diamond tiles, yaw rotation, zoom); squads path and fight on it;
 * raiders loot the grain stores and flock pens; fire spreads with the wind;
 * assaults bring rams and ladder teams against walls and gates.
 *
 * Rendering is dependency-free canvas 2D (the wilderness outside stays
 * Three.js and keeps running untouched). Touch is a first-class input:
 * one pointer taps and deploys, drag pans, pinch zooms; the command panel
 * collapses to a bottom sheet on phones.
 *
 * The host opens a battle with Siege.open(config, onEnd). While the battle
 * is up the host drives state.mode to 'siege', freezing the campaign loop.
 * Cities: Greenvale (easy) and Ironwall (medium) are simple attacks on
 * local raiders; Dread Citadel and Stonehold are the final battles.
 */

(function (root) {
  'use strict';

  /* ------------------------------ tuning ------------------------------ */

  const N = 28, C = 14, TL = 0.7, PI = Math.PI;
  const LOOT = { granary: 150, pen: 100 };
  const TCOST = [0, 60, 110, 170, 240];            // tower upgrade cost
  const WR = l => 5 + 3.5 * l;                     // tower warning range
  const FR = l => 2.5 + l;                         // tower attack range
  const TENTC = [0, 15, 25, 45], TENTR = [0, 1, 2, 4], TENTK = [0, 20, 40, 80];
  const TENTN = ['', 'Small', 'Medium', 'Large'];
  const DAY_LENGTH = 240;                          // battle time limit (s)

  const S = {
    wall:      { n: 'Sentry post',  hp: 700,  cost: 6,  blk: 1 },
    tower:     { n: 'Watchtower',   blk: 1 },
    spikes:    { n: 'Spike trench', hp: 1,   cost: 12 },
    granary:   { n: 'Grain store',  hp: 500, cost: 40 },
    pen:       { n: 'Flock pen',    hp: 300, cost: 30 },
    gate:      { n: 'Gate',         hp: 1200, cost: 0, blk: 1 },
    house:     { n: 'House',        hp: 350, cost: 0, blk: 1 },
    firebreak: { n: 'Firebreak',    hp: 1,   cost: 10 },
    tent:      { n: 'Tent',         hp: 260, cost: 25, blk: 1 },
    palace:    { n: 'Hall tent',    hp: 3000, cost: 0, blk: 1 }
  };

  const T = {
    spear:  { n: 'Spearmen',       c: 70,  hp: 30, d: 2.6, r: 1.6, sp: 1.5 },
    sword:  { n: 'Swordsmen',      c: 80,  hp: 30, d: 3.0, r: 1.4, sp: 1.9 },
    archer: { n: 'Archers',        c: 90,  hp: 24, d: 2.2, r: 6,   sp: 1.6 },
    water:  { n: 'Water carriers', c: 50,  hp: 20, d: 0.5, r: 1.2, sp: 1.6 },
    ram:    { n: 'Battering ram',  c: 100, hp: 45, d: 6.0, ds: 0.8, r: 1.3, sp: 1.0 },
    ladder: { n: 'Ladder team',    c: 70,  hp: 30, d: 2.0, ds: 2.4, r: 1.4, sp: 1.7 }
  };
  const BEAT = { spear: 'sword', sword: 'archer', archer: 'spear' };
  const BM = { sword: 1, spear: 0.5, archer: 0.5, water: 0.1, ram: 1, ladder: 0.4 };

  const mhp = (t, l) => t === 'tower' ? 450 + 250 * l : t === 'tent' ? [0, 150, 260, 420][l] : S[t].hp;
  const fullc = b => b.t === 'tower' ? TCOST[b.lv] : b.t === 'tent' ? TENTC[b.lv] : S[b.t].cost;
  const mkb = (t, x, y, lv = 1, lootMax = 0) => ({ t, x, y, lv, hp: mhp(t, lv), max: mhp(t, lv), fire: 0, cd: 0, loot: lootMax, lootMax, stone: 0, ladder: 0 });
  const SQ = 40;                                   // men per squad (default)
  /* Squad hit points: a squad of menPerSquad men has menPerSquad x T[t].hp. */
  function squadHp(t, menPerSquad) { return Math.max(T[t].hp, Math.round(T[t].hp * (menPerSquad || SQ))); }
  function makeSquad(side, t, x, y, menPerSquad) {
    const hp = squadHp(t, menPerSquad);
    return { side, t, x, y, hx: undefined, hy: undefined, hp, max: hp, fa: 0, mvg: 0, ac: 0, carry: 0, cap: 60, adv: side === 'A', st: side === 'D' ? 'engage' : 'guard', fire: 0 };
  }
  const nn = q => Math.max(1, Math.round(q.hp / T[q.t].hp));
  const dps = (a, b) => nn(a) * (T[a.t].ds || T[a.t].d) * (BEAT[a.t] === b.t ? 1.6 : 1);
  const dstage = b => { const r = 1 - b.hp / b.max; return r < .25 ? 0 : r < .5 ? 1 : r < .75 ? 2 : 3; };

  const CITY_NAMES = ['Greenvale', 'Ironwall', 'Dread Citadel', 'Stonehold'];
  const CITY_TAG = ['local raiders', 'local raiders', 'the final battles', 'the final battles'];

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
  let opts_rec = false;
  let raf = 0, lastTs = 0, tool = 'sword', running = false, ended = false;
  let onEndCb = null, rng = Math.random, hover = null, WIND = 0, windStrength = 1;
  let selected = null, speedMul = 1, keyHandler = null;

  const say = m => { const s = sim; if (!s) return; s.log.unshift('' + Math.floor(s.t) + 's ' + m); if (s.log.length > 44) s.log.length = 44; syncLog(); };
  const live = () => sim.bl.filter(b => !b.dead);
  const tentSum = A => sim.bl.reduce((a, b) => a + (b.t === 'tent' && b.hp > 0 ? A[b.lv] : 0), 0);
  const hgAt = () => 0; // flat battlefield: no terrain gating

  function rg(s) {
    s.g = {}; s.fb = {};
    for (const b of s.bl) {
      if (b.hp > 0 && S[b.t] && S[b.t].blk && !(b.ladder > 0)) s.g[b.x + b.y * N] = b;
      if (b.t === 'firebreak' && !b.dead) s.fb[b.x + b.y * N] = 1;
    }
  }

  function newSim(bl, mode, reserve) {
    sim = { bl, sq: [], arr: [], dust: [], t: 0, go: mode === 'defend', paused: false, over: false, mode, reserve,
      rate: 8, cap: 320, res: reserve, log: [], waves: [], dirty: 1, defAI: 0, dk: 0,
      edge: null, warn: null, contact: null, stolen: 0, txt: '', total: bl.reduce((a, b) => a + (b.loot || 0), 0),
      fireAll: false, storm: false, wt: 0, br: 0, rec: !!opts_rec };
    rg(sim);
    selected = null;
  }

  /* Flat tile everywhere: every tile is walkable. Ladder-planted walls stay
   * passable so squads can pour over the breach. */
  const inG = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const okTile = (x, y) => inG(x, y) && !sim.g[x + y * N];

  function fld(s, tx, ty) {
    const D = new Float32Array(N * N).fill(1e9);
    const T0 = tx + ty * N, q = [T0]; D[T0] = 0;
    while (q.length) {
      const i = q.shift(), x = i % N, y = i / N | 0;
      const pen = s.g[i] && i !== T0 ? (s.g[i].t === 'gate' ? 8 : s.g[i].stone ? 28 : 18) : 0;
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
    const sp = T[q.t].sp * dt * (q.slow ? 0.4 : 1) * (s.lad && s.lad[(q.x | 0) + (q.y | 0) * N] ? 0.5 : 1);
    const k = Math.min(sp, d - sd) / d;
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
      if (q.t === 'ladder' && bd.t === 'wall') {
        q.pl = (q.pl || 0) + dt;
        if (q.pl >= 2) {
          q.pl = 0; bd.ladder = 14; bd.ld = [q.x - bd.x - .5, q.y - bd.y - .5];
          s.dirty = 1; say('Ladders are up against the wall!');
        }
        return 2;
      }
      bd.hp -= nn(q) * (T[q.t].ds || T[q.t].d) * (BM[q.t] || 1) * dt;
      if (bd.t === 'tent' && !(bd.fire > 0) && q.side === 'A' && rng() < 0.8 * dt) { bd.fire = 12; say('Raiders torch a tent!'); }
      return 2;
    }
    return mv(s, q, bi % N + .5, (bi / N | 0) + .5, dt, .05);
  }

  const FLAM = (n, mode) => n.t === 'tent' ? 0.35 : n.t === 'house' && mode === 'attack' ? 0.22 : mode === 'defend' ? ({ granary: .25, tower: .15, wall: .03, pen: .15, palace: .1 }[n.t] || 0) : 0;

  /* --------------------- raid planner (waves) ------------------------- */

  const EDGE = ['north-east', 'north-west', 'south-east', 'south-west'];
  function planRaidWaves() {
    const tw = live().filter(b => b.t === 'tower'), ring = [];
    for (let i = 0; i < N; i++) for (const [j, k] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) ring.push([j, k]);
    const th = ([x, y]) => tw.reduce((s2, b) => {
      const k = Math.hypot(b.x - x, b.y - y), r = WR(b.lv) * (sim && sim.storm ? 0.6 : 1);
      return s2 + (k <= r ? 20 : k <= r + 3 ? 8 : 0);
    }, 0);
    ring.sort((a, b) => th(a) - th(b) || rng() - .5);
    const best = ring[0], e0 = best[1] === 0 ? 0 : best[0] === 0 ? 1 : best[1] === N - 1 ? 2 : 3;
    const seqs = [
      ['sword', 'spear', 'sword', 'archer', 'spear', 'archer'],
      ['sword', 'archer', 'spear', 'sword', 'sword', 'archer', 'spear', 'sword', 'archer', 'sword', 'spear'],
      ['sword', 'spear', 'archer', 'sword', 'sword', 'archer', 'spear', 'sword', 'archer', 'sword', 'spear', 'archer', 'sword', 'sword', 'spear', 'archer'],
      ['sword', 'spear', 'archer', 'sword', 'sword', 'archer', 'spear', 'sword', 'archer', 'sword', 'spear', 'archer', 'sword', 'sword', 'spear', 'archer', 'sword', 'archer', 'spear', 'sword', 'archer']
    ];
    const lv = Math.max(0, Math.min(3, opts.level || 0)), sq = seqs[lv].slice();
    const grow = Math.max(0, (opts.day || 1) - 1);
    for (let i = 0; i < Math.min(6, Math.floor(grow * 0.5)) && sq.length < 24; i++) sq.push(['sword', 'archer', 'spear', 'sword'][i % 4]);
    const w = [];
    for (let k = 0; k * 3 < sq.length; k++) {
      w.push({ t: k * 16, e: k ? [e0, (e0 + 2) % 4, (e0 + 1) % 4, (e0 + 3) % 4][k % 4] : e0,
        p: k ? 6 + (k * 7) % 16 : (e0 === 0 || e0 === 3 ? best[0] : best[1]), u: sq.slice(k * 3, k * 3 + 3) });
    }
    return { waves: w, e0 };
  }

  function spawnWave(u) {
    const e = u.e, p = Math.max(3, Math.min(N - 3, u.p));
    const lv = Math.max(0, Math.min(3, opts.level || 0));
    u.u.forEach((t, k) => {
      const off = p + (k - 1) * 1.5;
      const pos = e === 0 ? [off, -1] : e === 1 ? [-1, off] : e === 2 ? [N, off] : [off, N];
      const q = makeSquad('A', t, pos[0], pos[1], opts.menPerSquad);
      q.adv = true;
      if (k === 0 && u.t > 0) q.role = 'decoy';
      else if (rng() < [0.15, 0.3, 0.45, 0.55][lv]) q.role = 'arson';
      sim.sq.push(q);
    });
  }

  /* --------------------- enemy city generation ------------------------ */

  function genCity(L) {
    if (L >= 3) return genStone();
    const o = [mkb('palace', C, C)];
    const R = [5, 6, 7][L];
    const gp = L === 0 ? [3, -3, 3, -3] : L === 1 ? [2, -4, 99, 99] : [-2, 2, 99, 99];
    for (let i = -R; i <= R; i++) {
      [[C + i, C - R], [C - R, C + i], [C + R, C + i], [C + i, C + R]].forEach(([x, y], s2) => {
        const g = gp[s2];
        if (g !== 99 && Math.abs(i - g) <= 1) { if (L && i === g) { o.push(mkb('spikes', x, y)); } }
        else o.push(mkb('wall', x, y));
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

  /* Stonehold: a walled stone city — stone walls (slow to break), a gate,
   * tall towers, houses that burn, and spikes before the gate. */
  function genStone() {
    const o = [], R = 6;
    const put = (t, x, y, lv, hp) => { const b = mkb(t, x, y, lv || 1); if (hp) { b.stone = 1; b.hp = b.max = hp; } o.push(b); };
    put('palace', C, C, 1, 4000);
    for (let i = -R; i <= R; i++) {
      [[C + i, C - R], [C - R, C + i], [C + R, C + i], [C + i, C + R]].forEach(([x, y]) => put('wall', x, y, 1, 2600));
    }
    put('gate', C, C + R, 1);
    [[-R, -R], [R, -R], [-R, R], [R, R], [-1, R], [1, R]].forEach(([a, b]) => put('tower', C + a, C + b, 3, 2200));
    [[-4, -3], [-4, -1], [-4, 1], [-4, 3], [4, -3], [4, -1], [4, 1], [4, 3], [-2, -4], [2, -4], [-2, 3], [2, 3]].forEach(([a, b]) => put('house', C + a, C + b));
    put('granary', C - 2, C - 1); put('granary', C + 2, C + 1);
    [[0, 1], [-1, 1], [1, 1], [0, 2]].forEach(([a, b]) => put('spikes', C + a, C + R + b));
    return o;
  }

  const CITY_GAR = [
    [['sword', -2, 0], ['spear', 3, 0]],
    [['spear', 0, -3], ['sword', 3, 0], ['archer', 0, 3]],
    [['spear', 0, -4], ['sword', 0, 4], ['sword', -4, 0], ['archer', 4, 0], ['archer', -1, -1]],
    [['spear', 0, 4], ['spear', -1, 4], ['archer', -3, -2], ['sword', 0, 1], ['archer', 3, 0], ['sword', -3, 0]]
  ];

  /* -------------------------- simulation step ------------------------- */

  function step(dt) {
    const s = sim;
    if (!s || s.over || !s.go || s.paused) return;
    s.t += dt;
    rg(s);
    WIND = (WIND + (rng() - .5) * .5 * dt + PI * 2) % (PI * 2);
    windStrength = Math.max(.4, Math.min(1.8, windStrength + (rng() - .5) * .3 * dt));
    const WV = [Math.cos(WIND) * .76 * windStrength, Math.sin(WIND) * .76 * windStrength];
    if (s.dirty) {
      s.pf = fld(s, C, C);
      s.lad = {}; for (const b of s.bl) if (b.ladder > 0 && b.hp > 0) s.lad[b.x + b.y * N] = 1;
      s.dirty = 0;
      s.sq.forEach(q => { if (q.ot) q.of = fld(s, q.ot[0], q.ot[1]); });
    }

    while (s.waves.length && s.waves[0].t <= s.t) spawnWave(s.waves.shift());

    const A = s.sq.filter(q => q.side === 'A' && q.hp > 0), D = s.sq.filter(q => q.side === 'D' && q.hp > 0);
    const pal = s.bl.find(b => b.t === 'palace');

    s.bl.forEach(b => {
      if (b.hp <= 0 || b.t !== 'tower') return;
      const r = FR(b.stone ? 2 : b.lv); b.cd -= dt; let tgt = null, m = 1e9;
      A.forEach(q => { const k = Math.hypot(q.x - b.x - .5, q.y - b.y - .5); if (k <= r && k < m) { m = k; tgt = q; } });
      if (tgt) {
        tgt.hp -= (45 + 10 * (b.stone ? 2 : b.lv)) * (tgt.t === 'ram' ? 0.3 : 1) * dt;
        if (b.cd <= 0) { b.cd = .4; for (let i = 0; i < 3; i++) s.arr.push({ ax: b.x + .5, ay: b.y + .5, bx: tgt.x + rng() - .5, by: tgt.y + rng() - .5, l: .55 }); }
      }
    });

    if (opts.mode === 'defend') {
      A.forEach(q => {
        if (q.seen) return;
        const tw = s.bl.find(b => b.hp > 0 && b.t === 'tower' && Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y) <= WR(b.lv) * (s.storm ? 0.6 : 1));
        if (tw || Math.hypot(q.x - C, q.y - C) <= 6) {
          q.seen = 1;
          if (s.warn == null) { s.warn = s.t; say('The watchtower sounds the horn — raiders sighted! Troops are mustering.'); }
          s.defAI = 0;
        }
      });
      if (s.warn != null) s.res = Math.min(s.cap, s.res + (8 + tentSum(TENTR)) * dt);
      if (s.warn != null && !s.contact && A.some(q => Math.hypot(q.x - C, q.y - C) <= 9 || q.carry > 0)) {
        s.contact = s.t;
        say('Raiders reach the camp — you had ' + Math.floor(s.t - s.warn) + 's of warning (' + Math.floor(s.res) + ' troop points mustered).');
      }
      /* Raiders cut off by their own pathing give up after standing still. */
      A.forEach(q => {
        q.st5 = (q.st5 || 0) + dt;
        if (q.st5 >= 5) {
          q.st5 = 0;
          if (q.px !== undefined && Math.hypot(q.x - q.px, q.y - q.py) < .4 && !q.busy && !q.stl) q.stall = (q.stall || 0) + 1; else q.stall = 0;
          q.px = q.x; q.py = q.y;
          if (q.stall >= 3) {
            if (q.carry > 0 && q.site) q.site.loot = Math.min(q.site.lootMax, q.site.loot + q.carry);
            q.gone = 1; q.hp = 0; say('A raider squad is cut off and gives up.');
          }
        }
      });
    } else {
      // Enemy reinforcements muster at the enemy hall, driven by the city's
      // muster yard and its surviving tents.
      if (s.musterOn) {
        s.defAI += (([4, 6, 9, 2][clampLevel(opts.level || 0)] + .7 * tentSum(TENTR) + .1 * s.bl.filter(b => b.t === 'house' && b.hp > 0).length) * dt);
        if (s.defAI >= 70) {
          s.defAI -= 70;
          const k = s.dk++;
          s.sq.push(makeSquad('D', ['spear', 'sword', 'archer'][k % 3], C + .5 + (k % 3) - 1, C + 1.5, opts.menPerSquad));
          say('Enemy reinforcements muster at the hall.');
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
      q.busy = 0; q.mvg = 0; q.wat = 0; q.stl = 0; q.ac -= dt;
      if (foe && m <= d.r) {
        q.fa = Math.atan2(foe.x - q.x, foe.y - q.y);
        foe.hp -= dps(q, foe) * dt; q.busy = 1;
        if (m < 3 && rng() < .14) puff((q.x + foe.x) / 2, (q.y + foe.y) / 2, '#ffe9a0', .25, .35);
        if (q.t === 'archer' && q.ac <= 0) { q.ac = .5; for (let i = 0; i < 4; i++) s.arr.push({ ax: q.x, ay: q.y, bx: foe.x + rng() - .5, by: foe.y + rng() - .5, l: .55 }); }
      } else if (q.side === 'D' && q.t === 'water' && waterAI(s, q, dt)) {
      } else if (q.side === 'D') {
        // Engage: hunt raiders on their own while the alarm is up, then go home.
        const ag = q.st === 'hold' || q.st === 'back' || q.t === 'water' ? 0 : q.st === 'charge' ? 16 : q.st === 'engage' ? 14 : (q.t === 'archer' ? 7 : 6);
        const ch = foe && m <= ag && Math.hypot(q.x - q.hx, q.y - q.hy) < (q.st === 'charge' ? 99 : q.st === 'engage' ? (s.contact != null ? 99 : 16) : 9);
        if (ch) q.mvg = mv(s, q, foe.x, foe.y, dt, d.r * .8);
        else { if (q.hx === undefined) { q.hx = q.x; q.hy = q.y; } q.mvg = mv(s, q, q.hx, q.hy, dt, .1); }
      } else if (s.mode === 'defend') lootAI(s, q, dt, foe, m);
      else {
        // Attacking squads: archers torch tents and houses, snipe towers at
        // range; rams smash gates and walls; the rest march for the hall.
        let tb = null;
        if (q.t === 'archer' && q.fire) {
          tb = s.bl.find(b => b.hp > 0 && (b.t === 'tent' || b.t === 'house') && !(b.fire > 0) && Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y) <= d.r);
        }
        if (!tb && q.t === 'archer') tb = s.bl.find(b => b.hp > 0 && b.t === 'tower' && Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y) <= d.r) || (pal && !pal.dead && Math.hypot(pal.x + .5 - q.x, pal.y + .5 - q.y) <= d.r ? pal : null);
        if (tb) {
          q.fa = Math.atan2(tb.x + .5 - q.x, tb.y + .5 - q.y);
          tb.hp -= nn(q) * d.d * BM.archer * dt; q.busy = 1;
          if (q.ac <= 0) {
            q.ac = .5; const fa = q.fire && (tb.t === 'tent' || tb.t === 'house');
            for (let i = 0; i < 4; i++) s.arr.push({ ax: q.x, ay: q.y, bx: tb.x + .5, by: tb.y + .5, l: .55, fire: fa });
            if (fa && rng() < .55 && !(tb.fire > 0)) { tb.fire = 12; say('Fire arrows ignite an enemy ' + (tb.t === 'house' ? 'house' : 'tent') + '!'); }
          }
        } else {
          if (q.fire && q.t === 'archer' && q.adv && !(q.hunt > s.t)) {
            let nt = null, mm = 1e9;
            s.bl.forEach(b => { if (b.hp > 0 && (b.t === 'tent' || b.t === 'house') && !(b.fire > 0)) { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < mm) { mm = k; nt = b; } } });
            if (nt) {
              if (!q.ot || q.ot[0] !== nt.x || q.ot[1] !== nt.y) {
                const f = fld(s, nt.x, nt.y);
                if (f[(q.x | 0) + (q.y | 0) * N] < 26) { q.ot = [nt.x, nt.y]; q.of = f; q.autoT = 1; }
                else { q.ot = null; q.autoT = 0; q.hunt = s.t + 3; }
              }
            } else if (q.autoT) { q.ot = null; q.autoT = 0; }
          }
          const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1;
        }
      }
      if ((q.busy || q.mvg) && rng() < .5 && s.dust.length < 210) puff(q.x + rng() - .5, q.y + rng() - .5, '#d6b076', .9);
      if (q.t === 'ram' && q.mvg && !s.over) {
        q.tr = (q.tr || 0) + (s.storm ? 24 : 18) * dt;
        const fx = Math.sin(q.fa), fz = Math.cos(q.fa), b = .7 + rng() * .9;
        while (q.tr >= 1) { q.tr--; puffTrail(q.x - fx * b + (rng() - .5) * .6, q.y - fz * b + (rng() - .5) * .6, '#d6b076', 2.8); }
      }
    });

    /* Ladders decay; defenders nearby throw them down three times faster. */
    s.bl.forEach(b => {
      if (b.ladder > 0 && b.hp > 0) {
        b.ladder -= dt * (D.some(q => Math.hypot(q.x - b.x - .5, q.y - b.y - .5) < 1.6) ? 3 : 1);
        if (b.ladder <= 0) { b.ladder = 0; s.dirty = 1; say('A ladder is thrown down.'); }
      }
    });

    /* Fire: burns structures, jumps with the wind across one empty tile
     * (tent to tent only, unless a firebreak is laid), and harms squads. */
    s.bl.forEach(b => {
      if (b.fire > 0 && b.hp > 0) {
        b.fire -= dt; b.hp -= b.max * (b.t === 'tent' ? .18 : b.t === 'granary' ? .09 : b.t === 'house' ? .1 : .07) * dt;
        s.bl.forEach(n => {
          if (n === b || n.hp <= 0 || n.fire > 0) return;
          const f = FLAM(n, s.mode); if (!f) return;
          const dx = n.x - b.x, dy = n.y - b.y, dd = Math.max(Math.abs(dx), Math.abs(dy));
          if (dd > 2 || (dd === 2 && !(b.t === 'tent' && n.t === 'tent'))) return;
          if (dd === 2) {
            const mx = b.x + dx / 2, my = b.y + dy / 2;
            if ([Math.floor(mx), Math.ceil(mx)].some(X => [Math.floor(my), Math.ceil(my)].some(Y => s.fb[X + Y * N]))) return;
          }
          const w = dd ? (dx * WV[0] + dy * WV[1]) / Math.hypot(dx, dy) : 0;
          if (rng() < f * (w > 0 ? 1.8 : .5) * (dd === 2 ? .3 : 1) * windStrength * dt) {
            n.fire = n.t === 'tent' ? 12 : 8;
            if (n.t !== 'wall') say('Fire jumps to a ' + bnName(n).toLowerCase() + '!');
          }
        });
        s.sq.forEach(q => { if (Math.hypot(q.x - b.x - .5, q.y - b.y - .5) < 1.3) q.hp -= q.max * .02 * dt; });
      }
    });

    /* Destruction: rubble, loot lost; in an assault masonry rains on the
     * neighbours, in a defence fire spreads to adjacent structures. */
    s.bl.forEach(b => {
      if (b.hp <= 0 && !b.dead && b.t !== 'spikes' && b.t !== 'firebreak') {
        b.dead = 1; s.dirty = 1;
        b.rs = ((b.x * 73856093) ^ (b.y * 19349663)) >>> 0; // ruin seed — keeps the wreck shape stable
        b.deadT = s.t;                                     // battle time it fell, for the collapse animation
        if (b.loot > 0) { say(b.t === 'pen' ? 'The flock scatters in the flames!' : 'The grain is lost!'); b.loot = 0; }
        s.bl.forEach(n => {
          if (n === b || n.hp <= 0 || !S[n.t] || !S[n.t].blk) return;
          const dd = Math.max(Math.abs(n.x - b.x), Math.abs(n.y - b.y));
          if (s.mode === 'attack') {
            if (dd <= 1) { n.hp -= n.max * (b.t === 'tower' || b.t === 'palace' ? .5 : .35); if (b.t === 'tent' && n.t === 'tent') n.fire = 10; }
            else if (dd === 2) n.hp -= n.max * .12;
          } else if (dd <= 1) n.fire = n.t === 'tent' ? 12 : 8;
        });
        if (s.mode === 'attack') s.sq.forEach(q => { if (Math.hypot(q.x - b.x - .5, q.y - b.y - .5) < 1.6) q.hp -= q.max * (b.t === 'tower' ? .12 : .06); });
        say(bnName(b) + ' destroyed' + (s.mode === 'attack' ? ' — masonry rains down on its neighbours' : ' — fire spreads to adjacent structures'));
        for (let i = 0; i < 14; i++) puff(b.x + .5 + rng() - .5, b.y + .5 + rng() - .5, i % 3 ? '#b59a6a' : '#3a3128', 1.8, .2 + rng() * .6);
        if (b.t === 'wall' && !s.br) { s.br = 1; say('Wall breached!'); }
      }
    });

    s.sq.forEach(q => {
      if (q.hp <= 0 && !q.dead) {
        q.dead = 1;
        if (q.side === 'A') s.lostA = (s.lostA || 0) + 1; else s.lostD = (s.lostD || 0) + 1;
        if (q.gone) return;
        if (q.carry > 0 && q.site) { q.site.loot = Math.min(q.site.lootMax, q.site.loot + q.carry); say('Loot recovered.'); }
        say((q.side === 'A' ? 'Raider ' : 'Friendly ') + T[q.t].n + ' routed.');
        /* Panic: raiders hauling loot near a routed squad flee the field with it. */
        if (q.side === 'A') s.sq.forEach(f => {
          if (f.side === 'A' && f.hp > 0 && f.carry > 0 && !f.fl && Math.hypot(f.x - q.x, f.y - q.y) < 5) {
            f.fl = 1; f.ot = edgeT(f); f.of = fld(s, f.ot[0], f.ot[1]);
            say('A raider panics and flees with the loot!');
          }
        });
      }
    });
    s.sq = s.sq.filter(q => q.hp > 0);
    s.arr.forEach(a => a.l -= dt); s.arr = s.arr.filter(a => a.l > 0);
    s.dust.forEach(p => { p.l -= dt; p.z = (p.z || 0) + dt * .35; }); s.dust = s.dust.filter(p => p.l > 0);
    if (selected && selected.hp <= 0) selected = null;

    const al = s.sq.filter(q => q.side === 'A').length;
    if (s.mode === 'attack' && pal.dead) endBattle('The hall tent lies in ruins.');
    else if (s.mode === 'defend' && !al && !s.waves.length) endBattle('');
    else if (s.mode === 'attack' && al === 0 && s.res < 70) endBattle('assault-broken');
    else if (s.t > DAY_LENGTH) endBattle('time');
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
    const deadA = s.lostA || 0, deadD = s.lostD || 0;
    const menPerSquad = opts.menPerSquad || SQ;
    s.over = true; running = false;
    let win;
    if (s.mode === 'defend') win = reason !== 'retreat' && savedPct >= 60;
    else win = s.rec ? true : palDead(s) === true;   // recovery: any reclaimed plunder counts
    const recd = Math.round((s.recAmt || 0) + (s.rec && palDead(s) ? lootLeft : 0));
    const recoveredPct = s.rec ? Math.round(100 * recd / Math.max(1, s.total)) : 0;
    const result = {
      mode: s.mode, win, reason: reason || '',
      savedPct, stolen, stolenPct: Math.round(100 * (s.total ? stolen / s.total : 0)),
      recovered: s.rec ? recd : 0, recoveredPct,
      structuresLost: destroyed, structuresTotal: L.length,
      playerSquadsLost: s.mode === 'defend' ? deadD : deadA,
      enemySquadsLost: s.mode === 'defend' ? deadA : deadD,
      menPerSquad, seconds: Math.round(s.t)
    };
    if (s.mode === 'defend') {
      result.defenses = s.bl.filter(b => Number.isInteger(b.defenseIndex)).map(b => ({
        index:b.defenseIndex, integrity:b.dead ? 0 : Math.max(0, Math.min(1, b.hp/b.max))
      }));
      result.blurb = (win ? 'Raid repelled — ' : 'The raid breaks through — ') +
        savedPct + '% of grain and flocks secured' +
        (s.contact != null && s.warn != null ? ' · warned ' + Math.max(0, Math.round(s.contact - s.warn)) + 's before contact' : '') +
        ' (' + destroyed + ' structures in ruins).';
    } else if (s.rec) {
      result.blurb = (recoveredPct >= 100 ? 'Recovery complete! ' : !palDead(s) ? 'Recovery failed — the raiders held their camp. ' : recoveredPct >= 60 ? 'Recovery succeeded. ' : 'Partly recovered. ') +
        recoveredPct + '% of the stolen flocks and grain reclaimed (' + recd + ' of ' + s.total + ').';
    } else {
      result.blurb = win ? reason + ' Fought ' + result.seconds + 's.' :
        reason === 'assault-broken' ? 'The assault is broken — the camp falls back.'
        : reason === 'time' ? 'The sun sets on the field. The assault fails.' : reason;
    }
    finish(result);
  }
  function palDead(s) { const p = s.bl.find(b => b.t === 'palace'); return !!p.dead; }
  const DEF_NAMES = { wall: 'Sentry post', tower: 'Watch tower', granary: 'Grain store', pen: 'Flock pen', firebreak: 'Firebreak', tent: 'Tent', palace: 'Hall tent', gate: 'Gate', house: 'House' };
  function bnName(b) { return (opts.mode === 'defend' && DEF_NAMES[b.t]) || S[b.t].n; }

  function waterAI(s, q, dt) {
    if (q.st === 'hold') return false;
    let bt = null, mm = 1e9;
    s.bl.forEach(b => { if (b.fire > 0 && b.hp > 0) { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < mm) { mm = k; bt = b; } } });
    if (!bt || mm > 14) return false;
    if (mm <= 2.2) {
      q.fa = Math.atan2(bt.x + .5 - q.x, bt.y + .5 - q.y); q.wat = 1;
      bt.fire = Math.max(0, bt.fire - dt * nn(q) * .15);
      bt.hp = Math.min(bt.max, bt.hp + bt.max * .01 * dt);
      if (bt.fire <= 0) { bt.fire = 0; say('Water carriers put out the fire at a ' + bnName(bt).toLowerCase() + '.'); puff(bt.x + .5, bt.y + .5, '#dde6ea', 1.2, .4); }
    } else q.mvg = mv(s, q, bt.x + .5, bt.y + .5, dt, 1.8);
    return true;
  }

  const onB = q => q.x < 1 || q.y < 1 || q.x > N - 1 || q.y > N - 1;
  function edgeT(q) {
    let best = null, bd = 1e9;
    for (let i = 0; i < N; i++) for (const [a, b] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) {
      const d = Math.hypot(a + .5 - q.x, b + .5 - q.y);
      if (d < bd) { bd = d; best = [a, b]; }
    }
    return best || [0, q.y | 0];
  }

  function lootAI(s, q, dt, foe, m) {
    const flee = () => { q.fl = 1; q.ot = edgeT(q); q.of = fld(s, q.ot[0], q.ot[1]); };
    /* Wounded raiders: a carrier drops the loot back at the store it was
     * taken from, then scatters away from the fight for a moment. */
    if (q.hp < q.max * .5 && !q.hurt) {
      q.hurt = 1;
      if (q.carry > 0 && q.site) { q.site.loot = Math.min(q.site.lootMax, q.site.loot + q.carry); q.carry = 0; say('A wounded raider dropped the loot — it is back at the ' + bnName(q.site).toLowerCase()); }
      if (foe && m > 2) { q.sc = 2.5; q.sx = Math.max(1, Math.min(N - 1, q.x + (q.x - foe.x) / m * 6)); q.sy = Math.max(1, Math.min(N - 1, q.y + (q.y - foe.y) / m * 6)); }
    }
    if (q.sc > 0) { q.sc -= dt; q.mvg = mv(s, q, q.sx, q.sy, dt, 1.2); return; }
    if (q.carry >= q.cap && !q.fl) { flee(); say('Raider squads flee with loot!'); }
    if (q.fl) {
      if (onB(q)) {
        if (q.carry > 0) { s.stolen += q.carry; say('Plunder carried off the field.'); }
        q.gone = true; q.hp = 0; return;
      }
      const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1; return;
    }
    if (q.role === 'arson') {
      let tg = q.at;
      if (!tg || tg.hp <= 0 || tg.fire > 0) {
        tg = q.at = null; let m = 1e9;
        s.bl.forEach(b => { if (b.hp > 0 && !(b.fire > 0) && (b.t === 'tent' || b.t === 'granary')) { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < m) { m = k; tg = q.at = b; } } });
        if (tg) { q.ot = [tg.x, tg.y]; q.of = fld(s, tg.x, tg.y); if (!q.ann) { q.ann = 1; say('Arsonists are heading for a ' + bnName(tg).toLowerCase() + '!'); } }
        else q.role = null;
      }
      if (tg) {
        if (Math.hypot(tg.x + .5 - q.x, tg.y + .5 - q.y) < 1.5) {
          q.tm = (q.tm || 0) + dt; q.busy = 1; q.fa = Math.atan2(tg.x + .5 - q.x, tg.y + .5 - q.y);
          if (q.tm > 1.2) { tg.fire = tg.t === 'tent' ? 12 : 9; q.tm = 0; q.at = null; say('A ' + bnName(tg).toLowerCase() + ' is set alight!'); q.torched = (q.torched || 0) + 1; if (q.torched >= 3) q.role = null; }
        } else { const r = march(s, q, dt); q.busy = r === 2; q.mvg = r === 1; }
        return;
      }
    }
    if (q.role === 'decoy') {
      let tg = q.dt;
      if (!tg || tg.hp <= 0 || tg.dead) {
        tg = q.dt = null; let m = 1e9;
        s.bl.forEach(b => { if (b.hp > 0 && b.t === 'tower') { const k = Math.hypot(b.x + .5 - q.x, b.y + .5 - q.y); if (k < m) { m = k; tg = q.dt = b; } } });
        if (tg) { q.ot = [tg.x, tg.y]; q.of = fld(s, tg.x, tg.y); say('A decoy squad is assaulting a watchtower!'); }
        else q.role = null;
      }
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

  /* ------------------------------ render ------------------------------ */
  /* Isometric canvas in the Desert Outpost style: 2:1 diamond tiles,
   * extruded prisms for structures, yaw rotation in quarter turns and a
   * pinch/wheel zoom. Flat ground keeps picking exact. */

  let zoom = 1, camX = 0, camY = 0, ROT = 0;
  let groundPattern = null; // scratch canvas for future textured tiles

  const rotP = (x, y) => {
    switch (((ROT % 4) + 4) % 4) {
      case 1: return [y, N - 1 - x];
      case 2: return [N - 1 - x, N - 1 - y];
      case 3: return [N - 1 - y, x];
      default: return [x, y];
    }
  };
  const rotPInv = (x, y) => {
    switch (((ROT % 4) + 4) % 4) {
      case 1: return [N - 1 - y, x];
      case 2: return [N - 1 - x, N - 1 - y];
      case 3: return [y, N - 1 - x];
      default: return [x, y];
    }
  };

  function geo() {
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, r.width), h = Math.max(1, r.height);
    const tile = Math.max(10, Math.floor(Math.min(w, h) / (N * 0.95) * zoom));
    /* On phones the command sheet covers the lower half: centre the field
     * in the space above it. */
    const sheet = w <= 700 ? Math.min(h * 0.44, 360) : 0;
    return {
      tw: tile, th: Math.max(5, Math.round(tile / 2)),
      ox: Math.floor(w / 2) + Math.round(camX * tile), oy: Math.floor((h - sheet) / 2 - N * tile / 4) + Math.round(camY * tile),
      rx: r.left, ry: r.top, w, h
    };
  }

  /* tile (x,y) -> screen centre of the diamond */
  function toScreen(G2, x, y) {
    const [rx, ry] = rotP(x, y);
    return [G2.ox + (rx - ry) * G2.tw / 2, G2.oy + (rx + ry) * G2.th / 2];
  }
  /* screen -> tile float coords */
  function toTile(G2, px, py) {
    const a = (px - G2.ox) / (G2.tw / 2), b = (py - G2.oy) / (G2.th / 2);
    const rx = (a + b) / 2, ry = (b - a) / 2;
    return rotPInv(rx, ry);
  }

  /* Isometric prism: top diamond + left/right faces. */
  function prism(G2, gx, gy, w, d, h, cTop, cL, cR, lift) {
    const [sx, sy] = toScreen(G2, gx, gy);
    return prismAt(G2, sx, sy, w, d, h, cTop, cL, cR, lift);
  }
  /* Same prism at an arbitrary screen point (ruins, debris). */
  function prismAt(G2, sx, sy, w, d, h, cTop, cL, cR, lift) {
    const hw = w * G2.tw / 2, hd = d * G2.th / 2, hh = h * G2.tw / 4;
    const y0 = sy - (lift || 0) * G2.tw / 4;
    ctx.beginPath();
    ctx.moveTo(sx, y0 - hd); ctx.lineTo(sx + hw, y0);
    ctx.lineTo(sx, y0 + hd); ctx.lineTo(sx - hw, y0); ctx.closePath();
    ctx.fillStyle = cTop; ctx.fill();
    if (h > 0) {
      // left face (south-west)
      ctx.beginPath();
      ctx.moveTo(sx - hw, y0); ctx.lineTo(sx, y0 + hd);
      ctx.lineTo(sx, y0 + hd + hh); ctx.lineTo(sx - hw, y0 + hh); ctx.closePath();
      ctx.fillStyle = cL; ctx.fill();
      // right face (south-east)
      ctx.beginPath();
      ctx.moveTo(sx + hw, y0); ctx.lineTo(sx, y0 + hd);
      ctx.lineTo(sx, y0 + hd + hh); ctx.lineTo(sx + hw, y0 + hh); ctx.closePath();
      ctx.fillStyle = cR; ctx.fill();
    }
    return [sx, sy, hh];
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, Math.round(((n >> 16) & 255) * f)), g = Math.min(255, Math.round(((n >> 8) & 255) * f)), b = Math.min(255, Math.round((n & 255) * f));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  /* A fallen watchtower: one storey left standing as a cracked stump,
   * masonry scattered around it, and the crown with its snapped pennant
   * lying beside it. The wreck settles over about a second from b.deadT,
   * and the same seed always draws the same ruin for a given tower. */
  function drawTowerRuin(G2, b) {
    const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
    const p = b.deadT == null ? 1 : Math.min(1, Math.max(0, (sim.t - b.deadT) / 1.1));
    const settle = 1 - p;                       // 1 just after the fall, 0 when settled
    const r = mulberry32(((b.x * 73856093) ^ (b.y * 19349663) ^ (b.rs || 0)) >>> 0);
    const stone = !!b.stone;
    const cols = stone ? ['#d8cdb4', '#c9bd9f', '#b9ad94', '#9d9482'] : ['#b8a070', '#9d8050', '#8a6a40', '#a9894f'];

    // scorch mark where the tower stood
    ctx.fillStyle = 'rgba(60,45,30,.55)';
    ctx.beginPath(); ctx.ellipse(sx, sy, G2.tw * .46, G2.th * .46, 0, 0, 7); ctx.fill();

    // scattered masonry, still airborne for a moment after the collapse
    const n = 9 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const a = r() * PI * 2, d = .14 + r() * .3;
      const spread = .5 + .5 * p;
      const lift = settle * settle * (.3 + r() * .55);
      const bx = sx + Math.cos(a) * d * spread * G2.tw;
      const by = sy + Math.sin(a) * d * spread * G2.th;
      const w2 = .1 + r() * .14, d2 = .1 + r() * .12, h2 = .06 + r() * .16;
      const c = cols[Math.floor(r() * cols.length)];
      prismAt(G2, bx, by, w2, d2, h2, c, shade(c, .82), shade(c, .68), lift);
    }

    // the stump: the bottom storey, broken down to a jagged remnant
    const stub = stone ? .22 + r() * .08 : .16 + r() * .1;
    const c0 = cols[Math.floor(r() * 2)];
    prismAt(G2, sx, sy, stone ? .58 : .5, stone ? .58 : .5, stub + settle * .3, c0, shade(c0, .82), shade(c0, .68));
    for (let i = 0; i < 3; i++) {             // jagged top edge
      const jx = (r() - .5) * .3, jy = (r() - .5) * .3, jh = .04 + r() * .09;
      prismAt(G2, sx + jx * G2.tw, sy + jy * G2.th, .1 + r() * .06, .1 + r() * .06, jh, shade(c0, .92), shade(c0, .78), shade(c0, .64));
    }

    // the crown and its pennant, tumbled down beside the stump
    const ca = r() * PI * 2, cd = .36 + r() * .08;
    const cx = sx + Math.cos(ca) * cd * G2.tw, cy = sy + Math.sin(ca) * cd * G2.th;
    ctx.fillStyle = '#2a8f86';
    ctx.beginPath(); ctx.ellipse(cx, cy, G2.tw * .16, G2.th * .16, 0, 0, 7); ctx.fill();
    ctx.fillStyle = shade('#2a8f86', .7);
    ctx.beginPath(); ctx.ellipse(cx, cy + 1.5, G2.tw * .16, G2.th * .16, 0, 0, PI, true); ctx.fill();
    // snapped pole lying flat, pointing away from the stump
    ctx.strokeStyle = '#6a4628'; ctx.lineWidth = Math.max(1.5, G2.tw * .04); ctx.lineCap = 'round';
    const pa = ca + PI + (r() - .5) * 1.2, pl = .3 + r() * .15;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(pa) * pl * G2.tw, cy + Math.sin(pa) * pl * G2.th);
    ctx.stroke();
    ctx.fillStyle = '#e8c04a';                // a torn scrap of the pennant
    const fx = cx + Math.cos(pa) * pl * G2.tw, fy = cy + Math.sin(pa) * pl * G2.th;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + G2.tw * .08, fy - G2.th * .04); ctx.lineTo(fx + G2.tw * .04, fy + G2.th * .05); ctx.closePath(); ctx.fill();
    ctx.lineCap = 'butt';
  }

  function buildGround() {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#e6c98f'; g.fillRect(0, 0, 64, 64);
    let r = mulberry32(11);
    for (let i = 0; i < 220; i++) {
      g.fillStyle = ['#e6c98f', '#e0c086', '#dcb97c', '#e9cf98', '#d8b678'][Math.floor(r() * 5)];
      g.fillRect(r() * 60, r() * 60, 5 + r() * 10, 4 + r() * 8);
    }
    groundPattern = c; // kept for future textured tiles
  }

  function puff(x, y, col, l, z) { if (sim) sim.dust.push({ x, y, z: z || 0, l: l, m: l, c: col }); }
  /* Siege-17: moving machines kick up a ground dust trail that the sandstorm
     haze does not wash out — follow the ram across the map by its wake. */
  function puffTrail(x, y, col, l) { if (sim && sim.dust.length < 280) sim.dust.push({ x, y, z: .12, l: l, m: l, c: col, tr: 1 }); }

  function draw(ts) {
    if (!sim) return;
    const G2 = geo();
    const w = G2.w, h = G2.h;
    ctx.save();
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.fillStyle = '#2a2018'; ctx.fillRect(0, 0, w, h);
    const s = sim;

    // Ground: patterned diamonds
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [sx, sy] = toScreen(G2, x + .0, y + .0);
      ctx.beginPath();
      ctx.moveTo(sx, sy - G2.th / 2); ctx.lineTo(sx + G2.tw / 2, sy);
      ctx.lineTo(sx, sy + G2.th / 2); ctx.lineTo(sx - G2.tw / 2, sy); ctx.closePath();
      if (((x + y) & 1) === 0) { ctx.fillStyle = ctx.createPattern ? '#e2c489' : '#e2c489'; ctx.fillStyle = '#e2c489'; }
      else ctx.fillStyle = '#dcbd7f';
      ctx.fill();
    }
    // subtle border
    ctx.strokeStyle = 'rgba(120,90,50,.35)'; ctx.lineWidth = 1;
    const corners = [toScreen(G2, 0, 0), toScreen(G2, N, 0), toScreen(G2, N, N), toScreen(G2, 0, N)];
    ctx.beginPath();
    corners.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
    ctx.closePath(); ctx.stroke();

    // border deploy zone tint (attack)
    if (s.mode === 'attack' && !s.over) {
      ctx.fillStyle = 'rgba(255,210,58,.14)';
      for (let i = 0; i < N; i++) for (const [x, y] of [[i, 0], [i, N - 1], [0, i], [N - 1, i]]) {
        const [sx, sy] = toScreen(G2, x, y);
        ctx.beginPath();
        ctx.moveTo(sx, sy - G2.th / 2); ctx.lineTo(sx + G2.tw / 2, sy); ctx.lineTo(sx, sy + G2.th / 2); ctx.lineTo(sx - G2.tw / 2, sy); ctx.closePath();
        ctx.fill();
      }
    }

    // hover tile
    if (hover && !s.over) {
      const [hx, hy] = hover;
      if (inG(hx, hy)) {
        const [sx, sy] = toScreen(G2, hx, hy);
        ctx.beginPath();
        ctx.moveTo(sx, sy - G2.th / 2); ctx.lineTo(sx + G2.tw / 2, sy); ctx.lineTo(sx, sy + G2.th / 2); ctx.lineTo(sx - G2.tw / 2, sy); ctx.closePath();
        ctx.fillStyle = opts.mode === 'attack' ? 'rgba(184,71,47,.3)' : 'rgba(255,255,255,.3)';
        ctx.fill();
      }
    }

    // painter's order: by rotated depth (x+y), buildings then units at equal depth
    const drawList = [];
    s.bl.forEach(b => drawList.push({ d: b.x + b.y, kind: 'b', o: b }));
    s.sq.forEach(q => drawList.push({ d: q.x + q.y, kind: 'q', o: q }));
    drawList.sort((a, b) => a.d - b.d);
    drawList.forEach(it => { if (it.kind === 'b') drawBuilding(G2, it.o, ts); else drawUnit(G2, it.o); });

    // arrows fly above everything
    s.arr.forEach(a => {
      const t = 1 - a.l / .55;
      const p0 = toScreen(G2, a.ax, a.ay), p1 = toScreen(G2, a.bx, a.by);
      const arc = Math.sin(PI * t) * G2.tw * .5;
      const px = p0[0] + (p1[0] - p0[0]) * t, py = p0[1] + (p1[1] - p0[1]) * t - arc;
      ctx.strokeStyle = a.fire ? '#ff7a1a' : '#5a4a30'; ctx.lineWidth = 1.5;
      const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), L2 = G2.tw * .3;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(ang) * L2, py + Math.sin(ang) * L2); ctx.stroke();
    });

    // dust & smoke puffs (ground trails are held back for the haze pass)
    s.dust.forEach(p => {
      if (p.tr) return;
      const u = 1 - p.l / p.m;
      const [sx, sy] = toScreen(G2, p.x, p.y);
      ctx.globalAlpha = Math.max(0, 1 - u) * .6;
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(sx, sy - u * G2.tw * .5 - (p.z || 0) * G2.tw * .3, G2.tw * (.1 + u * .15), 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    });

    // wind arrow (top-right)
    ctx.fillStyle = '#e8dcc0'; ctx.font = '11px system-ui'; ctx.textAlign = 'right';
    ctx.fillText('wind', w - 10, 20);
    const wc = [w - 24, 32];
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wc[0] - Math.cos(WIND) * 12, wc[1] - Math.sin(WIND) * 12);
    ctx.lineTo(wc[0] + Math.cos(WIND) * 12, wc[1] + Math.sin(WIND) * 12); ctx.stroke();
    ctx.beginPath();
    const wx = wc[0] + Math.cos(WIND) * 14, wy = wc[1] + Math.sin(WIND) * 14;
    ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(WIND + 2.4) * 5, wy + Math.sin(WIND + 2.4) * 5);
    ctx.lineTo(wx + Math.cos(WIND - 2.4) * 5, wy + Math.sin(WIND - 2.4) * 5);
    ctx.fillStyle = '#e8dcc0'; ctx.fill();

    // sandstorm haze
    if (s.storm && !s.over) { ctx.fillStyle = 'rgba(210,170,110,.16)'; ctx.fillRect(0, 0, w, h); }
    // machine dust trails ride above the haze so a moving ram stays visible
    s.dust.forEach(p => {
      if (!p.tr) return;
      const u = 1 - p.l / p.m;
      const [sx, sy] = toScreen(G2, p.x, p.y);
      ctx.globalAlpha = Math.max(0, 1 - u) * (s.storm ? .75 : .5);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(sx, sy - u * G2.tw * .4 - (p.z || 0) * G2.tw * .3, G2.tw * (.12 + u * .18), 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    });
    // fire glow over field during fires
    const fires = s.bl.filter(b => b.fire > 0).length;
    if (fires) { ctx.fillStyle = 'rgba(255,122,26,' + Math.min(.14, fires * .03) + ')'; ctx.fillRect(0, 0, w, h); }

    if (s.paused && !s.over) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f6e9d6'; ctx.font = '700 20px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(s.t < 1 ? 'Prepare — deploy your troops' : 'Paused', w / 2, h / 2);
    }
    ctx.restore();
    syncHud();
  }

  function drawBuilding(G2, b, ts) {
    const st = dstage(b);
    ctx.save();
    if (b.dead) {
      if (b.t === 'tower') { drawTowerRuin(G2, b); ctx.restore(); return; }
      // ruin: scattered rubble
      const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
      ctx.fillStyle = 'rgba(90,70,50,.75)';
      ctx.beginPath(); ctx.ellipse(sx, sy, G2.tw * .3, G2.th * .3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(60,45,30,.7)';
      [[-.16, -.08], [.1, .06], [-.02, .14], [.14, -.14]].forEach(([dx, dy]) => ctx.fillRect(sx + dx * G2.tw, sy + dy * G2.th, 4, 3));
      ctx.restore(); return;
    }
    if (b.fire > 0) {
      const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
      ctx.fillStyle = 'rgba(255,122,26,' + (.35 + .1 * Math.sin(ts / 90 + b.x)) + ')';
      ctx.beginPath();
      ctx.moveTo(sx, sy - G2.th / 2); ctx.lineTo(sx + G2.tw / 2, sy); ctx.lineTo(sx, sy + G2.th / 2); ctx.lineTo(sx - G2.tw / 2, sy); ctx.closePath();
      ctx.fill();
    }
    const lift = b.t === 'wall' ? .28 * (b.stone ? 1.6 : 1) + b.lv * 0 : 0;
    switch (b.t) {
      case 'wall': {
        const h2 = b.stone ? .62 : .3 + b.lv * .08;
        const top = b.stone ? '#d8cdb4' : '#b8a070';
        prism(G2, b.x + .5, b.y + .5, .62, .62, h2, top, shade('#8a7a65', .85), shade('#8a7a65', .7));
        if (b.ladder > 0) { // planted ladder
          const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
          ctx.strokeStyle = '#6a4628'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(sx - G2.tw * .2, sy + G2.th * .5); ctx.lineTo(sx - G2.tw * .1, sy - G2.tw * .35); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(sx + G2.tw * .05, sy + G2.th * .5); ctx.lineTo(sx + G2.tw * .15, sy - G2.tw * .35); ctx.stroke();
        }
        break;
      }
      case 'tower': {
        const storeys = b.stone ? 3 : b.lv;
        for (let l = 0; l < storeys; l++) {
          const w2 = .78 - .05 * l;
          prism(G2, b.x + .5, b.y + .5, w2, w2, .55, l === 0 ? '#8a6a40' : '#9d8050', shade('#6a4a28', .9), shade('#6a4a28', .75), l * .55);
        }
        // crown + pennant
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        const topY = sy - storeys * .55 * G2.tw / 4;
        ctx.fillStyle = '#2a8f86';
        ctx.beginPath(); ctx.arc(sx, topY - 2, G2.tw * .14, 0, 7); ctx.fill();
        ctx.strokeStyle = '#6a4628'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx, topY - 4); ctx.lineTo(sx, topY - G2.tw * .38); ctx.stroke();
        ctx.fillStyle = '#e8c04a';
        ctx.beginPath(); ctx.moveTo(sx, topY - G2.tw * .38); ctx.lineTo(sx + G2.tw * .2, topY - G2.tw * .32); ctx.lineTo(sx, topY - G2.tw * .26); ctx.closePath(); ctx.fill();
        break;
      }
      case 'tent': case 'palace': {
        const big = b.t === 'palace';
        const k = big ? 1.25 : [0, .72, 1, 1.3][b.lv] || 1;
        const enemy = opts.mode === 'defend';
        const cc = big ? '#b8472f' : enemy ? ['#8a2a22', '#4a3a30', '#b8472f', '#2f2a26'][Math.floor((b.x * 7 + b.y) % 4)] : ['#e8dcc0', '#c79a52', '#a4502f', '#d9c9a0'][Math.floor((b.x * 7 + b.y) % 4)];
        // tent: pyramid in iso — draw as two triangles over a base diamond
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        const bw = .62 * k * G2.tw / 2, bh = .62 * k * G2.th / 2, ph = (big ? .95 : .55 + .12 * b.lv) * G2.tw / 4 * 1.6;
        ctx.fillStyle = cc;
        ctx.beginPath(); ctx.moveTo(sx, sy - ph); ctx.lineTo(sx + bw, sy); ctx.lineTo(sx, sy + bh); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(cc, .78);
        ctx.beginPath(); ctx.moveTo(sx, sy - ph); ctx.lineTo(sx - bw, sy); ctx.lineTo(sx, sy + bh); ctx.closePath(); ctx.fill();
        if (big) { // banner
          ctx.strokeStyle = '#6a4628'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(sx, sy - ph); ctx.lineTo(sx, sy - ph - G2.tw * .3); ctx.stroke();
          ctx.fillStyle = '#e8c04a';
          ctx.beginPath(); ctx.moveTo(sx, sy - ph - G2.tw * .3); ctx.lineTo(sx + G2.tw * .18, sy - ph - G2.tw * .24); ctx.lineTo(sx, sy - ph - G2.tw * .18); ctx.closePath(); ctx.fill();
        }
        break;
      }
      case 'granary': {
        prism(G2, b.x + .5, b.y + .5, .55, .55, .42, '#d9b97a', '#a9894f', '#93743f');
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        ctx.fillStyle = '#a9894f';
        ctx.beginPath(); ctx.moveTo(sx, sy - G2.th * .62 - G2.tw * .17); ctx.lineTo(sx + G2.tw * .21, sy - G2.th * .62); ctx.lineTo(sx, sy - G2.th * .62 + G2.tw * .17); ctx.lineTo(sx - G2.tw * .21, sy - G2.th * .62); ctx.closePath(); ctx.fill();
        break;
      }
      case 'pen': {
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        ctx.strokeStyle = '#a4502f'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx - G2.tw * .3, sy); ctx.lineTo(sx, sy - G2.th * .3); ctx.lineTo(sx + G2.tw * .3, sy); ctx.lineTo(sx, sy + G2.th * .3); ctx.closePath(); ctx.stroke();
        const sheep = Math.max(0, Math.min(4, Math.ceil((b.loot || 0) / 25)));
        ctx.fillStyle = '#f1ecdc';
        for (let i = 0; i < sheep; i++) {
          const a = i / 4 * PI * 2 + 1;
          ctx.beginPath(); ctx.ellipse(sx + Math.cos(a) * G2.tw * .12, sy + Math.sin(a) * G2.th * .12, G2.tw * .07, G2.th * .07, 0, 0, 7); ctx.fill();
        }
        break;
      }
      case 'gate': {
        prism(G2, b.x + .5, b.y + .5, .8, .8, .8, '#d8cdb4', '#b9ad94', '#a2967e');
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        ctx.fillStyle = dstage(b) >= 2 ? '#7a6a50' : '#3a3a42';
        ctx.fillRect(sx - G2.tw * .12, sy - G2.th * .1, G2.tw * .24, G2.th * .55);
        break;
      }
      case 'house': {
        prism(G2, b.x + .5, b.y + .5, .68, .68, .38, ['#d9b97a', '#cfae6e', '#e0c68a'][(b.x + b.y) % 3], '#a9894f', '#93743f');
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        ctx.fillStyle = '#b8472f';
        ctx.beginPath(); ctx.moveTo(sx, sy - G2.th * .3 - G2.tw * .16); ctx.lineTo(sx + G2.tw * .3, sy - G2.th * .3); ctx.lineTo(sx, sy - G2.th * .3 + G2.tw * .16); ctx.lineTo(sx - G2.tw * .3, sy - G2.th * .3); ctx.closePath(); ctx.fill();
        break;
      }
      case 'spikes': {
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        ctx.strokeStyle = '#6a4628'; ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          const dx = (i - 1.5) * G2.tw * .16;
          ctx.beginPath(); ctx.moveTo(sx + dx, sy + G2.th * .3); ctx.lineTo(sx + dx + G2.tw * .08, sy - G2.th * .3); ctx.stroke();
        }
        break;
      }
      case 'firebreak': {
        const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
        ctx.fillStyle = '#8f7a55';
        ctx.beginPath();
        ctx.moveTo(sx, sy - G2.th / 2); ctx.lineTo(sx + G2.tw / 2, sy); ctx.lineTo(sx, sy + G2.th / 2); ctx.lineTo(sx - G2.tw / 2, sy); ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#7a6644'; ctx.lineWidth = 1;
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(sx - G2.tw * .3, sy + i * G2.th * .18); ctx.lineTo(sx + G2.tw * .3, sy + i * G2.th * .18 + 1); ctx.stroke(); }
        break;
      }
    }
    // damage cracks
    if (st && b.t !== 'spikes' && b.t !== 'firebreak') {
      const [sx, sy] = toScreen(G2, b.x + .5, b.y + .5);
      ctx.strokeStyle = 'rgba(30,20,12,.7)'; ctx.lineWidth = 1;
      for (let i = 0; i < st; i++) { ctx.beginPath(); ctx.moveTo(sx + (i - st / 2) * 5, sy - 6); ctx.lineTo(sx + (i - st / 2) * 5 + 3, sy + 5); ctx.stroke(); }
    }
    // loot / health bar
    const [scx, scy] = toScreen(G2, b.x + .5, b.y + .5);
    if (b.lootMax > 0) {
      const w2 = G2.tw - 8, f = Math.max(0, b.loot / b.lootMax);
      ctx.fillStyle = '#5a4632'; ctx.fillRect(scx - w2 / 2, scy - G2.th / 2 - 5, w2, 3);
      ctx.fillStyle = '#c9a44a'; ctx.fillRect(scx - w2 / 2, scy - G2.th / 2 - 5, w2 * f, 3);
    } else if (b.max > 0 && b.hp < b.max) {
      const w2 = G2.tw - 8, f = Math.max(0, b.hp / b.max);
      ctx.fillStyle = '#5a4632'; ctx.fillRect(scx - w2 / 2, scy - G2.th / 2 - 5, w2, 3);
      ctx.fillStyle = f > .45 ? '#7ba05a' : f > .2 ? '#d6c04a' : '#e0584a'; ctx.fillRect(scx - w2 / 2, scy - G2.th / 2 - 5, w2 * f, 3);
    }
    ctx.restore();
  }

  function drawUnit(G2, q) {
    // Unspotted raiders stay hidden until a tower sees them.
    if (q.side === 'A' && opts.mode === 'defend' && !q.seen) return;
    const [sx, sy] = toScreen(G2, q.x, q.y);
    const sideA = q.side === 'A';
    ctx.save();
    ctx.fillStyle = 'rgba(60,45,24,.25)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, G2.tw * .13, G2.th * .13, 0, 0, 7); ctx.fill();
    ctx.fillStyle = sideA ? '#b8472f' : (q.t === 'water' ? '#4a7ba0' : q.t === 'archer' ? '#2f7f5a' : q.t === 'spear' ? '#b8862f' : q.t === 'ram' ? '#8a8a92' : '#c79a52');
    ctx.beginPath(); ctx.arc(sx, sy - G2.th * .15, G2.tw * .12, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(20,14,8,.75)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(sx, sy - G2.th * .15);
    ctx.lineTo(sx + Math.cos(q.fa) * G2.tw * .2, sy - G2.th * .15 + Math.sin(q.fa) * G2.th * .2); ctx.stroke();
    if (q.carry > 0) { ctx.fillStyle = '#e8c04a'; ctx.fillRect(sx - 3, sy + 2, 5, 4); }
    if (selected === q) {
      ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(sx, sy + 1, G2.tw * .24, G2.th * .24, 0, 0, 7); ctx.stroke();
    }
    if (q.hp < q.max) {
      const f = Math.max(0, q.hp / q.max), w2 = G2.tw * .34;
      ctx.fillStyle = '#5a4632'; ctx.fillRect(sx - w2 / 2, sy - G2.tw * .3, w2, 2.5);
      ctx.fillStyle = f > .5 ? '#7ba05a' : f > .25 ? '#d6c04a' : '#e0584a'; ctx.fillRect(sx - w2 / 2, sy - G2.tw * .3, w2 * f, 2.5);
    }
    ctx.restore();
  }

  /* ------------------------------ HUD -------------------------------- */

  function syncHud() {
    if (!sim) return;
    const s = sim;
    el('sgTimer').textContent = Math.max(0, Math.ceil(DAY_LENGTH - s.t)) + 's';
    el('sgReserve').style.width = (100 * Math.min(1, s.res / Math.max(1, s.cap))) + '%';
    el('sgResLbl').textContent = s.mode === 'defend'
      ? (s.warn == null
          ? 'Troop points ' + Math.floor(s.res) + ' (one squad on watch). More muster once a tower spots raiders.'
          : 'Troop points ' + Math.floor(s.res) + ' / ' + Math.floor(s.cap) + ' (+' + s.rate + '/s)')
      : 'Army points ' + Math.floor(s.res);
    const loss = s.mode === 'defend'
      ? Math.round(100 * (1 - (s.bl.reduce((a, b) => a + (b.dead ? 0 : (b.loot || 0)), 0) + s.stolen) / Math.max(1, s.total)))
      : 0;
    el('sgLoss').textContent = s.mode === 'defend' ? 'Grain & flocks at risk: ' + loss + '%' : '';
    const al = s.sq.filter(q => q.side === 'A').length, dl = s.sq.filter(q => q.side === 'D').length;
    const status = s.over ? (el('sgResult').hidden ? s.txt || '' : '')
      : s.paused ? 'Paused'
      : s.go ? 'Battle ' + Math.floor(s.t) + 's · attackers ' + al + ' · defenders ' + dl +
          (s.mode === 'defend' ? ' · wave ' + (s.wt - s.waves.length) + '/' + s.wt + (s.storm ? ' · storm' : '') : '')
        : 'Deploy your army, then sound the trumpet.';
    el('sgStatus').textContent = status;
  }

  function overlapButtons() {
    const sel = panel.querySelector('#sgTool');
    tool = sel.value;
  }

  function syncLog() {
    const e = panel && panel.querySelector('#sgLog');
    if (e && sim) e.innerHTML = sim.log.map(l => '<div>' + l + '</div>').join('');
  }

  function el(id) { return panel ? panel.querySelector('#' + id) : null; }

  /* ------------------------------ input ------------------------------- */
  /* One pointer model for mouse and touch: tap picks / deploys / orders,
   * drag pans the field, pinch or wheel zooms. */

  const pointers = new Map();
  let drag = null, pinch0 = 0;

  function canvasPoint(cx, cy) {
    const G2 = geo();
    const t = toTile(G2, cx - G2.rx, cy - G2.ry);
    return [Math.floor(t[0]), Math.floor(t[1])];
  }

  function clearPtr() { pointers.clear(); drag = null; pinch0 = 0; }
  function onDown(e) {
    if (!canvas) return;
    canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      // a lost mouse-up must never leave the game thinking a finger is down
      pointers.clear();
      drag = { x: e.clientX, y: e.clientY, moved: 0, button: e.button, tp: 0 };
      return;
    }
    const now = performance.now();
    pointers.forEach((v, k) => { if (now - v.t > 4000) pointers.delete(k); });
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now });
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0, button: 0, tp: 1 };
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
      if (drag) drag.moved = 1;
    }
  }
  function onMove(e) {
    if (!canvas) return;
    const G2 = geo();
    const t = toTile(G2, e.clientX - G2.rx, e.clientY - G2.ry);
    hover = [Math.floor(t[0]), Math.floor(t[1])];
    if (e.pointerType !== 'mouse') {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    }
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0) zoom = Math.max(.45, Math.min(2.2, zoom * d / pinch0));
      pinch0 = d;
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > (drag.tp ? 14 : 6)) drag.moved = 1;
    if (drag.moved) {
      camX += e.clientX - drag.x; camY += e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
    }
  }
  function onUp(e) {
    if (!canvas) return;
    const mouse = e.pointerType === 'mouse', wasDrag = drag, was = pointers.size;
    if (!mouse) pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch0 = 0;
    if (wasDrag && !wasDrag.moved && wasDrag.button === 0 && (mouse || was === 1) && e.type === 'pointerup') {
      // the click lands where the finger lifted, measured against the canvas
      act(e.clientX, e.clientY, wasDrag.button === 2);
    }
    if (mouse || pointers.size === 0) drag = null;
  }

  function act(cx, cy, erase) {
    if (!sim || sim.over) return;
    const [x, y] = canvasPoint(cx, cy);
    if (!inG(x, y)) return;
    const side = sim.mode === 'defend' ? 'D' : 'A';
    // Select an own squad first; a second tap orders it to move.
    // With a troop type selected the grip tightens so a tap beside a squad
    // deploys a new one instead of stealing the click (Siege-17).
    let near = null, m = T[tool] ? .4 : .9;
    sim.sq.forEach(q => { const k = Math.hypot(q.x - x - .5, q.y - y - .5); if (q.side === side && k < m) { m = k; near = q; } });
    if (near && !erase && tool === 'select') { selected = near; return; }
    if (selected && selected.hp > 0 && tool === 'select') {
      selected.hx = x + .5; selected.hy = y + .5;
      if (side === 'D') selected.st = 'engage';
      else { selected.adv = false; selected.ot = [x, y]; selected.of = fld(sim, x, y); }
      return;
    }
    if (tool === 'select') return;
    // Deploy a new squad
    if (sim.paused) { sim.paused = false; }
    if (sim.mode === 'attack' && !(x <= 2 || y <= 2 || x >= N - 3 || y >= N - 3)) {
      say('Deploy on the glowing border tiles — the foe musters inside.'); return;
    }
    if (sim.mode === 'defend' && Math.hypot(x - C, y - C) > 13) {
      say('Deploy on open ground within about 13 tiles of the chief\u2019s tent (not on a structure or water).'); return;
    }
    if (sim.g[x + y * N]) { say('A tree, rock or structure is in the way.'); return; }
    if (!T[tool]) { say('Pick a troop type from the panel to deploy, or click a squad to give it orders.'); return; }
    const cost = T[tool].c;
    if (sim.res < cost) {
      say(sim.mode === 'defend'
        ? 'Not enough troop points yet (' + Math.floor(sim.res) + '). More muster over time, faster once a tower spots raiders.'
        : 'Not enough army budget (' + Math.floor(sim.res) + ' left).');
      return;
    }
    sim.res -= cost;
    const q = makeSquad(side, tool, x + .5, y + .5, opts.menPerSquad);
    q.hx = x + .5; q.hy = y + .5;
    if (side === 'A') { q.adv = false; if (sim.fireAll && q.t === 'archer') q.fire = true; }
    sim.sq.push(q);
  }

  function stance(st) {
    if (!sim) return;
    const ps = sim.mode === 'attack' ? 'A' : 'D';
    if (st === 'launch') {
      sim.go = true; sim.musterOn = true;
      sim.sq.forEach(q => { if (q.side === 'A') { q.adv = true; q.ot = null; } });
      say('The trumpet sounds — the assault begins'); return;
    }
    if (st === 'fire') {
      sim.fireAll = !sim.fireAll;
      sim.sq.forEach(q => { if (q.side === ps && q.t === 'archer') q.fire = sim.fireAll; });
      say('Fire arrows ' + (sim.fireAll ? 'readied' : 'doused'));
      return;
    }
    sim.sq.forEach(q => {
      if (q.side !== ps || (tool !== 'select' ? q.t !== tool : q !== selected)) return;
      if (ps === 'A') { q.adv = st === 'charge'; return; }
      q.st = st;
      if (st === 'back') { q.hx = q.x; q.hy = q.y; } else if (q.hx === undefined) { q.hx = q.x; q.hy = q.y; }
    });
    say(T[tool].n + ' now ' + (st === 'charge' ? 'marching on the foe' : st === 'engage' ? 'engaging raiders on its own' : st === 'guard' ? 'hold fast' : 'falling back'));
  }

  /* ---------------------------- lifecycle ----------------------------- */

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    if (!sim) return;
    const dt = Math.min(.05, (ts - lastTs) / 1000 || 0); lastTs = ts;
    if (running && !sim.over && !sim.paused) step(dt * speedMul);
    draw(ts);
  }

  const isCoarse = () => window.matchMedia && window.matchMedia('(pointer:coarse)').matches;

  function ensureDom() {
    if (document.getElementById('siegeOverlay')) return;
    const css = document.createElement('style');
    css.textContent = `
#siegeOverlay{position:fixed;inset:0;background:rgba(24,17,11,.86);display:none;z-index:90;align-items:stretch;justify-content:center;
  padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
#siegeOverlay.open{display:flex}
#sgArea{position:relative;flex:1;min-width:0}
#sgArea canvas{display:block;touch-action:none}
#sgPanel{width:302px;flex:0 0 302px;background:#f6ead2;color:#3a2a1c;font:13px/1.45 system-ui,sans-serif;padding:12px;overflow:auto;border-left:1px solid #d9c7a4;display:flex;flex-direction:column;gap:8px}
@media (prefers-color-scheme:dark){#sgPanel{background:#241a10;color:#f6e9d6;border-left-color:#5a4632}}
#sgPanel h3{margin:0;font-size:15px}
#sgSub{opacity:.75;font-size:12px}
#sgStatus{font-weight:600;font-size:12.5px}
.sg-bar{height:7px;background:rgba(120,90,50,.35);border-radius:4px;overflow:hidden}
.sg-bar i{display:block;height:100%;background:#b8472f}
#sgLog{font-size:12px;flex:1;min-height:90px;overflow:auto;white-space:pre-wrap;opacity:.88;display:flex;flex-direction:column;gap:1px}
.sg-row{display:flex;flex-wrap:wrap;gap:5px}
.sg-row select{flex:1}
#sgPanel button,#sgPanel select{font:inherit;font-size:12.5px;color:inherit;background:transparent;border:1px solid rgba(120,90,50,.55);border-radius:8px;padding:5px 9px;cursor:pointer}
#sgPanel button{flex:1}
#sgPanel button.go{background:#3f6f6a;color:#fff;border-color:#3f6f6a}
#sgPanel button.danger{background:#b8472f;color:#fff;border-color:#b8472f}
#sgBrief{padding:8px 10px;background:rgba(184,71,47,.12);border:1px solid rgba(184,71,47,.4);border-radius:10px;font-size:12.5px}
#sgResult{padding:8px 10px;background:rgba(63,111,106,.12);border:1px solid rgba(63,111,106,.4);border-radius:10px;font-size:13px}
#sgCam{position:absolute;left:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 10px);display:flex;flex-direction:column;gap:6px;z-index:5}
#sgCam button{width:40px;height:40px;border-radius:50%;border:1px solid #d9c7a4;background:rgba(246,234,210,.92);color:#3a2a1c;font-size:17px;padding:0}
#sgBanner{position:absolute;top:calc(env(safe-area-inset-top,0px) + 10px);left:50%;transform:translateX(-50%);max-width:min(520px,90vw);
  padding:8px 18px;border-radius:10px;font-weight:700;font-size:15px;display:none;color:#fff;background:#b8472f;text-align:center;z-index:5}
/* Mobile: the panel becomes a collapsible bottom sheet; buttons grow for
   fingers (coarse pointers). */
@media (max-width:700px){
  #sgPanel{position:absolute;left:8px;right:8px;bottom:8px;top:auto;width:auto;flex:0 0 auto;max-height:46%;
    border-left:1px solid #d9c7a4;border-radius:12px;box-shadow:0 -8px 30px #0008}
  #sgPanel.collapsed{display:none}
  #sgCam{flex-direction:row;left:auto;right:10px;bottom:calc(env(safe-area-inset-bottom,0px) + 14px)}
}
@media (pointer:coarse){
  #sgPanel button,#sgPanel select{padding:9px 12px;font-size:14px}
  #sgCam button{width:46px;height:46px}
}
#sgPanelToggle{display:none}
@media (max-width:700px){ #sgPanelToggle{display:block} }
`;
    document.head.appendChild(css);
    const ov = document.createElement('div');
    ov.id = 'siegeOverlay'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Battle');
    ov.innerHTML = `
<div id="sgArea">
  <canvas id="sgCanvas"></canvas>
  <div id="sgBanner"></div>
  <div id="sgCam" role="toolbar" aria-label="View controls">
    <button id="sgRotL" title="Turn the view left" aria-label="Turn view left">&#8630;</button>
    <button id="sgRotR" title="Turn the view right" aria-label="Turn view right">&#8631;</button>
    <button id="sgZi" title="Zoom in" aria-label="Zoom in">&#65291;</button>
    <button id="sgZo" title="Zoom out" aria-label="Zoom out">&#65293;</button>
  </div>
</div>
<div id="sgPanel">
  <button id="sgPanelToggle" aria-label="Hide commands">Hide commands</button>
  <h3 id="sgTitle">Battle</h3>
  <div id="sgSub"></div>
  <div class="sg-row"><span id="sgStatus" style="flex:2"></span><b id="sgTimer" style="flex:1;text-align:right"></b></div>
  <div id="sgBrief"></div>
  <div>Reserve <div class="sg-bar" style="height:7px;margin-top:3px"><i id="sgReserve" style="width:0"></i></div><small id="sgResLbl"></small></div>
  <div id="sgLoss" style="font-size:12px;opacity:.85"></div>
  <div class="sg-row"><button id="sgPause">Pause</button><button id="sgSpeed">Speed x1</button></div>
  <div class="sg-row"><select id="sgTool" aria-label="Troop to deploy">
    <option value="select">Command squads (tap squad, tap ground)</option>
    <option value="sword">Swordsmen (80)</option><option value="spear">Spearmen (70)</option>
    <option value="archer">Archers (90)</option><option value="water">Water carriers (50)</option>
  </select></div>
  <div class="sg-row" id="sgStances">
    <button data-stance="engage">Engage</button><button data-stance="charge">Charge</button><button data-stance="guard">Hold</button><button data-stance="back">Fall back</button>
  </div>
  <div class="sg-row"><button data-stance="fire" id="sgFire" hidden>Fire arrows</button></div>
  <div id="sgLog" aria-live="polite"></div>
  <div id="sgResult" hidden></div>
  <div class="sg-row"><button id="sgSound" class="go" hidden>Sound the trumpet</button><button id="sgRetreat" class="danger">Retreat</button></div>
</div>`;
    document.body.appendChild(ov);
    canvas = ov.querySelector('#sgCanvas');
    ctx = canvas.getContext('2d');
    panel = ov;
    ov.querySelector('#sgPause').addEventListener('click', () => { if (sim && !sim.over) sim.paused = !sim.paused; });
    ov.querySelector('#sgSpeed').addEventListener('click', e => { speedMul = speedMul === 1 ? 2 : speedMul === 2 ? 3 : 1; e.target.textContent = 'Speed x' + speedMul; });
    ov.querySelector('#sgTool').addEventListener('change', overlapButtons);
    ov.querySelectorAll('button[data-stance]').forEach(b => b.addEventListener('click', () => stance(b.dataset.stance)));
    ov.querySelector('#sgSound').addEventListener('click', () => stance('launch'));
    ov.querySelector('#sgRetreat').addEventListener('click', () => { if (sim && !sim.over) { sim.go = false; endBattle('retreat'); } });
    ov.querySelector('#sgRotL').addEventListener('click', () => { ROT = (ROT + 3) % 4; });
    ov.querySelector('#sgRotR').addEventListener('click', () => { ROT = (ROT + 1) % 4; });
    ov.querySelector('#sgZi').addEventListener('click', () => { zoom = Math.min(2.2, zoom * 1.2); });
    ov.querySelector('#sgZo').addEventListener('click', () => { zoom = Math.max(.45, zoom / 1.2); });
    const pt = ov.querySelector('#sgPanelToggle');
    pt.addEventListener('click', () => {
      const p = ov.querySelector('#sgPanel');
      const collapsed = p.classList.toggle('collapsed');
      pt.textContent = collapsed ? 'Commands' : 'Hide commands';
    });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.45, Math.min(2.2, zoom * (e.deltaY < 0 ? 1.1 : .9))); }, { passive: false });
    window.addEventListener('resize', resizeCanvas);
    window.addEventListener('orientationchange', resizeCanvas);
    window.addEventListener('blur', clearPtr);
    document.addEventListener('visibilitychange', clearPtr);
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
   *    layout    [ {t,x,y,lv,loot,lootMax} ] buildings of the battle field
   *    reserve   starting reserve points for deploying squads
   *    level     0 Greenvale | 1 Ironwall | 2 Dread Citadel | 3 Stonehold
   *    cityName  override for the assault title
   *    day       month index, grows raid waves
   *    menPerSquad  campaign men per squad
   *    storm     force a sandstorm (defend)
   */
  function open(cfg, onEnd) {
    ensureDom();
    opts = cfg; onEndCb = onEnd; ended = false; speedMul = 1;
    opts_rec = !!cfg.rec;
    rng = mulberry32((cfg.seed || 12345) >>> 0);
    WIND = rng() * PI * 2; windStrength = .6 + rng() * 1.1;
    zoom = 1; camX = 0; camY = 0; ROT = 0; tool = 'select';
    panel.querySelector('#sgTitle').textContent = cfg.title || 'Battle';
    panel.querySelector('#sgSub').textContent = cfg.subtitle || '';
    panel.querySelector('#sgBrief').hidden = !cfg.brief;
    panel.querySelector('#sgBrief').textContent = cfg.brief || '';
    panel.querySelector('#sgResult').hidden = true;
    panel.querySelector('#sgResult').textContent = '';
    panel.querySelector('#sgLog').innerHTML = '';
    panel.querySelector('#sgSpeed').textContent = 'Speed x1';
    panel.querySelector('#sgSound').hidden = cfg.mode !== 'attack';
    panel.querySelector('#sgFire').hidden = cfg.mode !== 'attack';
    panel.querySelector('#sgTool').value = tool;

    buildGround();
    const reserve = cfg.reserve || 0;
    const bl = modeLayout(cfg);
    newSim(bl, cfg.mode, reserve);
    const level = clampLevel(cfg.level || 0);

    if (cfg.mode === 'attack') {
      if (cfg.rec) {
        /* Recovery raid: a palisaded raider camp whose stores hold the
         * plunder. Wreck the stores to carry the stolen goods home; the
         * hall is a tent of the chiefs — breaking it ends the raid. */
        const R = 4, st = Math.max(0, Math.min(3, cfg.level || 0));
        for (let i = -R; i <= R; i++) [[C + i, C - R], [C - R, C + i], [C + R, C + i], [C + i, C + R]].forEach(([x, y]) => {
          if (!((y === C - R || y === C + R) && x === C)) bl.push(mkb('wall', x, y));
        });
        [[-R, -R], [R, -R], [-R, R], [R, R]].slice(0, 2 + st).forEach(([a, b]) => bl.push(mkb('tower', C + a, C + b, st >= 2 ? 2 : 1)));
        [[0, -2], [-2, 0], [2, 0], [0, 2]].slice(0, 2 + st).forEach(([a, b]) => bl.push(mkb('tent', C + a, C + b, st >= 2 ? 2 : 1)));
        if (st >= 2) { bl.push(mkb('spikes', C, C - R - 1)); bl.push(mkb('spikes', C, C + R + 1)); }
        const loot = Math.max(0, cfg.loot || 0);
        const nB = Math.min(4, 1 + st), off = [[-2, -2], [2, -2], [-2, 2], [2, 2]];
        let remL = loot;
        for (let i = 0; i < nB; i++) {
          const amt = i === nB - 1 ? remL : Math.min(Math.ceil(loot / nB), remL);
          const b = mkb(i % 2 ? 'pen' : 'granary', C + off[i][0], C + off[i][1], 1, amt);
          bl.push(b); remL -= amt;
        }
        sim.total = bl.reduce((a, b) => a + (b.loot || 0), 0);
      } else if (cfg.outpost) {
        bl.push({ ...mkb('palace', C, C), hp:900, max:900 }, mkb('tent', C-2, C), mkb('tent', C+2, C),
          mkb('wall', C-1, C-2), mkb('wall', C+1, C-2));
      } else {
        // The enemy city needs its walls, stores and garrison inside.
        const G = genCity(level);
        bl.push(...G);
        CITY_GAR[level].forEach(([t, a, b]) => {
          const q = makeSquad('D', t, C + a + .5, C + b + .5, opts.menPerSquad);
          q.hx = q.x; q.hy = q.y; sim.sq.push(q);
        });
      }
      // Raider watch fires back: a few guards round the chief's tent.
      const guards = cfg.outpost ? 2 : cfg.rec ? Math.max(2, 2 + clampLevel(cfg.level || 0)) : 0;
      for (let i = 0; i < guards; i++) {
        const q = makeSquad('D', ['spear', 'sword'][i % 2], C + (i % 3) - 1 + .5, C - 1 + (i > 2 ? 2 : 0) + .5, opts.menPerSquad);
        q.hx = q.x; q.hy = q.y; sim.sq.push(q);
      }
      // Roster adds siege gear for assaults on walled cities.
      const toolSel = panel.querySelector('#sgTool');
      if (!toolSel.querySelector('option[value="ram"]')) {
        toolSel.insertAdjacentHTML('beforeend',
          '<option value="ram">Battering ram (100)</option><option value="ladder">Ladder team (70)</option>');
      }
      tool = 'sword'; toolSel.value = 'sword';
      sim.cap = reserve; sim.rate = 0;
    } else {
      sim.storm = !!cfg.storm || (level >= 1 && rng() < .4);
      if (sim.storm) say('A sandstorm is blowing — tower warning range is cut by 40%.');
      const plan = planRaidWaves();
      sim.waves = plan.waves; sim.wt = plan.waves.length;
      sim.weakEdge = EDGE[plan.e0];
      sim.cap = Math.max(reserve, 320 + tentSum(TENTK));
      sim.rate = 8 + tentSum(TENTR);
      sim.res = Math.max(reserve, 120);
      panel.querySelector('#sgTool').value = 'spear'; tool = 'spear';
      say('Raiders approach from the ' + sim.weakEdge + '. Deploy the watch and hold the stores.');
    }
    document.getElementById('siegeOverlay').classList.add('open');
    document.body.style.overflow = 'hidden';
    resizeCanvas();
    running = true; lastTs = 0;
    keyHandler = ev => {
      if (!sim || sim.over) return;
      if (ev.key === 'Escape' || ev.key === ' ') { ev.preventDefault(); sim.paused = !sim.paused; }
      if (ev.key === 'q' || ev.key === 'Q') { ROT = (ROT + 3) % 4; }
      if (ev.key === 'e' || ev.key === 'E') { ROT = (ROT + 1) % 4; }
    };
    window.addEventListener('keydown', keyHandler);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    if (cfg.mode === 'defend') {
      say('Raiders are coming for the grain and the flocks. Deploy the watch and hold the stores.');
    } else {
      say('The enemy camp lies before you. Deploy along the border, then sound the trumpet.');
    }
  }
  const clampLevel = l => Math.max(0, Math.min(3, l | 0));

  function modeLayout(cfg) {
    // Host passes absolute camp coordinates (same scale as the campaign map).
    // They are centred on the tactical grid, clamped inside, clashing tiles
    // fall through to the next free ring around the centre.
    const layout = cfg.layout || [];
    const out = [];
    const cx = layout.length ? layout.reduce((a, b) => a + b.x, 0) / layout.length : 0;
    const cy = layout.length ? layout.reduce((a, b) => a + b.y, 0) / layout.length : 0;
    const take = b => {
      let x = Math.round(C + (b.x - cx)), y = Math.round(C + (b.y - cy));
      x = Math.max(1, Math.min(N - 2, x)); y = Math.max(1, Math.min(N - 2, y));
      for (let r = 0; out.some(o => o.x === x && o.y === y); r++) {
        const s2 = r / 8 * PI * 2;
        x = Math.max(1, Math.min(N - 2, x + Math.round(Math.cos(s2))));
        y = Math.max(1, Math.min(N - 2, y + Math.round(Math.sin(s2))));
        if (r > 60) break;
      }
      const nb = mkb(b.t, x, y, b.lv || 1, b.lootMax || b.loot || 0);
      if (b.loot != null) nb.loot = b.loot;
      if (b.stone) { nb.stone = 1; }
      if (Number.isInteger(b.defenseIndex)){
        nb.defenseIndex = b.defenseIndex;
        nb.hp = Math.max(1, nb.max * b.integrity);
      }
      out.push(nb);
    };
    layout.forEach(take);
    return out;
  }

  function finish(result) {
    if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
    document.getElementById('siegeOverlay').classList.remove('open');
    document.body.style.overflow = '';
    setTimeout(() => { cancelAnimationFrame(raf); raf = 0; }, 0);
    const cb = onEndCb; onEndCb = null;
    if (opts && opts.keepOpen === undefined) sim = null;
    if (cb) cb(result);
  }

  function close() {
    if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
    if (sim && !sim.over) finish(null);
    document.getElementById('siegeOverlay') && document.getElementById('siegeOverlay').classList.remove('open');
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
    /* Test bench: deploy a squad for the player's side and launch the assault. */
    _deploy: (t, x, y) => {
      if (!sim || sim.over || !T[t]) return null;
      const side = sim.mode === 'defend' ? 'D' : 'A';
      const q = makeSquad(side, t, x + .5, y + .5, opts.menPerSquad);
      q.hx = x + .5; q.hy = y + .5; q.adv = false;
      if (side === 'D') q.st = 'engage';
      sim.sq.push(q);
      return q;
    },
    _launch: () => { if (sim && sim.mode === 'attack') stance('launch'); },
    CITY_NAMES,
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
