/* ------------------------------- HUD --------------------------------- */

function updateHud(force){
  const now = performance.now();
  if (!force && now - state.lastHud < 110) return;
  state.lastHud = now;

  const quota = state.day % 7 === 6 ? dailyQuota()*2 : dailyQuota();
  const remaining = Math.max(0, Math.ceil((24 - state.hour) / 24 * DAY_LENGTH / Math.max(1, state.speed)));
  $('hudManna').textContent = state.manna;
  $('hudQuota').textContent = state.day % 7 === 0 ? 'Sabbath' : quota;
  $('hudYear').textContent = yearOfMonth();
  $('hudMonth').textContent = monthOfYear();
  $('hudDay').textContent = dayOfMonth();
  $('hudClock').textContent = remaining + 's';
  $('hudSilver').textContent = state.silver;
  const cw = $('hudCampWater');
  cw.textContent = Math.round(state.campWater);
  cw.style.color = state.campWater < 18 ? '#e0584a' : '';
  cw.style.fontWeight = state.campWater < 18 ? '700' : '';

  const s = currentStation();
  if (s){
    $('stationName').textContent = s.name;
    const d = dist(state.player, s);
    const dx = s.x - state.player.x;
    const dy = s.y - state.player.y;
    const bearing = Math.atan2(dx, -dy) - settledYaw();
    const degrees = (bearing * 180 / Math.PI + 360) % 360;
    const dirs = ['N','NE','E','SE','S','SW','W','NW'];
    const cardinal = dirs[Math.round(degrees/45) % 8];
    const req = stationRequirements();
    // Show only what the player must act on: distance near, requirements in range.
    if (d < 4) $('stationMeta').textContent = `Needs ${req.manna} manna · ${req.water} water · ${req.faith}% faith`;
    else if (d < 10) $('stationMeta').textContent = `${fmtDist(d)} ${cardinal} · needs ${req.manna} manna / ${req.water} water / ${req.faith}% faith`;
    else $('stationMeta').textContent = `${fmtDist(d)} ${cardinal}`;
    $('compassCardinal').textContent = cardinal;
    $('compassArrow').style.transform = `rotate(${degrees}deg)`;
  } else {
    $('stationName').textContent = 'The Promised Land';
    $('stationMeta').textContent = 'All eight stations are behind you.';
    $('compassCardinal').textContent = '—';
    $('compassArrow').style.transform = 'rotate(0deg)';
  }

  /* Moses' survival bars are always visible on the parchment card; the
     classes only colour them amber when strained and red when critical. */
  const vitalAlerts = [
    { row:'vitalHealth',  bar:'bHealth',  val:'vHealthVal',  value:state.health,    low:55, critical:25 },
    { row:'vitalHunger',  bar:'bHunger',  val:'vHungerVal',  value:state.hunger,    low:40, critical:15 },
    { row:'vitalWater',   bar:'bWater',   val:'vWaterVal',   value:state.hydration, low:40, critical:15 },
    { row:'vitalWarmth',  bar:'bWarmth',  val:'vWarmthVal',  value:state.warmth,    low:45, critical:15 },
    { row:'vitalStamina', bar:'bStamina', val:'vStaminaVal', value:state.stamina,   low:25, critical:10 }
  ];
  for (const v of vitalAlerts){
    const row = $(v.row), bar = $(v.bar), val = $(v.val);
    if (row){
      row.classList.toggle('low', v.value < v.low && v.value > v.critical);
      row.classList.toggle('critical', v.value <= v.critical);
    }
    if (bar) bar.style.width = clamp(v.value,0,100) + '%';
    if (val) val.textContent = Math.round(v.value);
  }
  const dt2 = state.dayTracking || { manna:0, water:0, wood:0, stone:0 };
  $('dhManna').textContent = dt2.manna;
  $('dhWater').textContent = dt2.water;
  const dhWood = $('dhWood'); if (dhWood) dhWood.textContent = dt2.wood;
  const dhStone = $('dhStone'); if (dhStone) dhStone.textContent = dt2.stone;
  /* Stack the left rail under the survival card. */
  stackDailyHud();
  /* Faith belongs to the community, so it sits with the camp chips. */
  /* The five camp condition tracks from the weekly campaign core. */
  const rTracks = $('rTracks');
  if (rTracks){
    const tk = state.weekly && window.MannaWeekly ? MannaWeekly.serialize(state.weekly).tracks : null;
    if (tk){
      const lab = { health:'Hl', food:'Fd', water:'Wt', faith:'Fa', order:'Or' };
      rTracks.innerHTML = Object.entries(tk).map(([k, v]) =>
        `<span style="color:${v <= 20 ? '#ff6a52' : v < 40 ? '#ff9a5a' : v < 70 ? '#e8c15a' : '#a8c46e'}">${lab[k]}${Math.round(v)}</span>`
      ).join(' ');
    } else rTracks.textContent = '—';
  }

  const rFaith = $('rFaith');
  if (rFaith){
    rFaith.textContent = Math.round(state.faith) + '%';
    rFaith.style.color = state.faith < 40 ? '#ff8a6a' : '#a8c46e';
  }

  $('rSkin').textContent = state.waterskin;
  $('rQuota').textContent = state.day % 7 === 0 ? 'Sabbath' : quota;
  const order = orderInfo();
  state.order = order.label;
  $('rSouls').textContent = totalPopulation().toLocaleString();
  $('rOrder').textContent = order.label;
  $('rOrder').style.color = order.color;
  const rWood = $('rWood'); if (rWood) rWood.textContent = state.wood;
  const rStone = $('rStone'); if (rStone) rStone.textContent = state.stone;
  const rArmy = $('rArmy');
  if (rArmy){
    rArmy.textContent = armySize().toLocaleString();
    const foe = state.foeCamp ? FOES[state.foeCamp.id] : null;
    rArmy.style.color = foe ? '#ff9a86' : foeReady(foe || FOES.amalek) ? '#9dbb74' : '';
  }
  const rHoard = $('rHoard'); if (rHoard) rHoard.textContent = totalHoard();
  const rLivestock = $('rLivestock'); if (rLivestock) rLivestock.textContent = totalLivestock().toLocaleString();
  const coverChip = $('rCover');
  if (coverChip){
    const cs = coverageStatus();
    coverChip.textContent = cs.text;
    coverChip.style.color = cs.color;
  }
  const raidChip = $('rRaidCamp');
  if (raidChip) raidChip.hidden = !state.raiderCamp;

  updateBuildBar();
  updateStageMenu();
}

/* ------------------------------- map --------------------------------- */

/* The journey map is painted from the same location map the scene is built
   from (js/location-map.json): sea, shallows, shore, desert, dunes, scrub,
   hills, mountains, oasis and plains, at a true scale — one tile is 25 m.
   No satellite plate: the map can no longer promise land the scene lacks. */
let mapLegendBuilt = false;
function buildMapLegend(){
  const terrain = $('mapTerrainLegend');
  if (!terrain || mapLegendBuilt || !GEO) return;
  terrain.innerHTML = Object.values(GEO.legend).map(entry =>
    `<li title="${entry.note || ''}"><i style="background:${entry.color}"></i>${entry.name}</li>`).join('');
  terrain.hidden = false;
  mapLegendBuilt = true;
}

/* The journey map is drawn as a raised relief chart. The location map's
   terrain codes become isometric cells at a regional scale — one cell is
   100 metres — with the sea lying low and hills and mountains standing
   proud of the plain. Every visited halt and pitched camp is pinned to the
   chart; tap one and the card beneath tells its story: the scripture, what
   happened there, the blessing received and when the camp reached it. */
const ISO_ELEV = { S:0, s:.55, B:1.9, D:2.6, K:3.1, C:2.4, G:2.8, O:2.2, H:5.6, M:8.6 };
const ISO_WATER = .8;                 // codes at or below this depth sit at sea level
const BLESSING_NAMES = { faith:'Faith', health:'Strength', stamina:'Vigour', hydration:'Water', warmth:'Warmth', manna:'Manna', campWater:'Camp water' };
let mapHotspots = [];                 // {x,y,r,kind,i,d} tap targets, rebuilt each draw
let mapSelection = null;              // wilderness station, camp or foe

const MAP_REGIONS = {
  egypt: {
    name:'Egypt', subtitle:'Leaving the Nile Delta', scripture:'Exodus 12:31–42',
    text:'After the Passover, the Israelites leave Rameses and set out for Succoth. The Nile and its fields mark the beginning of their journey.'
  },
  crossing: {
    name:'Red Sea Crossing', subtitle:'A path through the sea', scripture:'Exodus 14:21–31',
    text:'With Pharaoh’s chariots behind them, the Israelites cross on dry ground between the waters. They reach the far shore before the sea closes.'
  },
  wilderness: { name:'Wilderness', subtitle:'Following the pillar' }
};
let mapRegion = 'overview';
let mapPurpose = 'journey';

function drawAtlasLandmark(ctx, region, x, y, scale){
  const point = (u,v,z=0) => [x+(u-v)*scale, y+(u+v)*scale*.5-z*scale];
  const polygon = (vertices, color) => {
    ctx.beginPath();
    vertices.forEach(([u,v,z], i) => {
      const p = point(u,v,z);
      if (i) ctx.lineTo(...p);
      else ctx.moveTo(...p);
    });
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  };
  const tile = (u,v,h,color,w=1,d=1,base=-.35) => {
    polygon([[u+w,v,h],[u+w,v+d,h],[u+w,v+d,base],[u+w,v,base]], shadeMix(color,-.26));
    polygon([[u+w,v+d,h],[u,v+d,h],[u,v+d,base],[u+w,v+d,base]], shadeMix(color,-.39));
    polygon([[u,v,h],[u+w,v,h],[u+w,v+d,h],[u,v+d,h]], color);
  };

  for (let diagonal=0; diagonal<=18; diagonal++){
    for (let u=Math.max(0,diagonal-9); u<=Math.min(9,diagonal); u++){
      const v = diagonal-u;
      let color = '#cfad70', height = 0;
      if (region === 'egypt'){
        if (v === 2 || v === 3) color = '#387e91';
        else if (v < 6) color = '#829a56';
      } else if (region === 'crossing'){
        if (u >= 2 && u <= 7 && v !== 4 && v !== 5){
          color = v === 3 || v === 6 ? '#539eab' : '#307d94';
          height = v === 3 || v === 6 ? 1.35 : .18;
        } else if (v === 4 || v === 5) color = '#efd599';
      } else {
        if (u > 1 && u < 7 && v < 5){
          height = Math.max(0, 3.2 - Math.hypot(u-4,v-2));
          color = '#937a87';
        } else if (u > 6 && v < 4) color = '#8d9b57';
      }
      tile(u,v,height,shadeMix(color,(isoHash(u,v)-.5)*.16));
    }
  }

  if (region === 'egypt'){
    for (const [u,v] of [[2,6],[3.4,6],[2,7.4],[4.8,6.5],[3.4,7.5]]){
      tile(u,v,.85,'#bd854e',1.05,.9,0);
      tile(u+.12,v+.12,1.12,'#e0b279',.81,.66,.85);
    }
    for (const [u,v] of [[1,4.5],[5,4.5],[7,4.4]]) tile(u,v,.24,'#a4b66a',1.7,.8,0);
  } else if (region === 'wilderness'){
    for (const [u,v] of [[5,6],[7,5],[7,7]]) {
      polygon([[u,v,.65],[u+.9,v,.65],[u+.9,v+.65,0],[u,v+.65,0]], '#f5dda4');
      polygon([[u+.9,v,.65],[u+.9,v+.65,0],[u+.9,v-.65,0]], '#795032');
    }
  } else {
    ctx.beginPath(); ctx.moveTo(...point(1,5,.03)); ctx.lineTo(...point(9,5,.03));
    ctx.strokeStyle = '#8e6033'; ctx.lineWidth = Math.max(1,scale*.09);
    ctx.setLineDash([scale*.18,scale*.19]); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawAtlas(ctx, w, h){
  const regions = Object.keys(MAP_REGIONS);
  ctx.textAlign = 'center';
  if (mapRegion !== 'overview'){
    drawAtlasLandmark(ctx,mapRegion,w/2,h*.23,Math.min(w,h)*.056);
    ctx.fillStyle = '#382416'; ctx.font = '600 24px Cinzel, Georgia, serif';
    ctx.fillText(MAP_REGIONS[mapRegion].name,w/2,h*.91);
    return;
  }

  const positions = [[w*.19,h*.33],[w*.50,h*.48],[w*.81,h*.33]];
  ctx.strokeStyle = '#805e39'; ctx.lineWidth = 2;
  ctx.setLineDash([5,5]); ctx.beginPath();
  positions.forEach(([x,y],i) => {
    if (i) ctx.lineTo(x,y+45);
    else ctx.moveTo(x,y+45);
  });
  ctx.stroke(); ctx.setLineDash([]);
  regions.forEach((region,i) => {
    const [x,y] = positions[i];
    drawAtlasLandmark(ctx,region,x,y,Math.min(w,h)*.018);
    ctx.fillStyle = '#382416'; ctx.font = '700 17px Cinzel, Georgia, serif';
    ctx.fillText(MAP_REGIONS[region].name,x,y+Math.min(w,h)*.24);
    mapHotspots.push({x,y:y+38,r:90,region});
  });
  ctx.fillStyle = '#594027'; ctx.font = '13px Cinzel, Georgia, serif';
  ctx.fillText('Route overview · schematic',w/2,h*.91);
}

function renderMapNavigation(){
  $('mapRegions').querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.region === mapRegion));
  });
  const local = mapRegion === 'wilderness';
  $('mapLegend').hidden = !local;
  $('mapCanvas').setAttribute('aria-label', local ? 'Wilderness relief map'
    : mapRegion === 'overview' ? 'Isometric route from Egypt to the Red Sea Crossing and the Wilderness'
    : `Isometric view of ${MAP_REGIONS[mapRegion].name}`);
  $('mapStopsLabel').hidden = !local;
  if (!local) return;
  const attack = mapPurpose === 'attack';
  $('mapStopsTitle').textContent = attack ? 'Attack targets' : 'Wilderness location';
  const options = [new Option(attack ? 'All foe camps' : 'Whole wilderness', '')];
  if (!attack){
    options.push(new Option('Current camp', 'camp:-1'));
    STATIONS.forEach((station,i) => {
      if (state.visited.has(i) || i === state.stationIndex){
        options.push(new Option(station.name, `station:${i}`));
      }
    });
    (state.campSites || []).forEach((camp,i) => {
      options.push(new Option(`Earlier camp · ${isoVisitText(camp.d)}`, `camp:${i}`));
    });
  }
  foeCamps.forEach((camp,i) => {
    if (FOES[camp.id]) options.push(new Option(FOES[camp.id].name, `foe:${i}`));
  });
  const stops = $('mapStops');
  stops.replaceChildren(...options);
  stops.disabled = attack && options.length === 1;
  stops.value = mapSelection && (!attack || mapSelection.kind === 'foe') ? `${mapSelection.kind}:${mapSelection.i}` : '';
}

function selectMapRegion(region, sound=true, selection=null){
  mapRegion = region;
  mapSelection = selection;
  renderMapNavigation();
  renderMapInfo();
  drawMap();
  if (sound) playSfx('click', .12);
}

$('mapRegions').addEventListener('click', event => {
  const region = event.target.closest('button[data-region]')?.dataset.region;
  if (region) selectMapRegion(region);
});
$('mapStops').addEventListener('change', event => {
  const [kind,index] = event.target.value.split(':');
  const i = Number(index);
  const selection = kind ? {kind,i,d:state.campSites?.[i]?.d} : null;
  selectMapRegion('wilderness', true, selection);
});

function isoHash(a,b){
  let h = (a*73856093) ^ (b*19349663);
  h = Math.imul(h ^ (h>>>13), 0x45d9f3b); h ^= h>>>16;
  return (h>>>0)/4294967296;
}
function shadeMix(hex, t){            // t<0 darkens, t>0 lightens a #rrggbb colour
  const n = parseInt(hex.slice(1),16);
  let r=(n>>16)&255, g=(n>>8)&255, b=n&255;
  if (t > 0){ r += (255-r)*t; g += (255-g)*t; b += (255-b)*t; }
  else { r *= 1+t; g *= 1+t; b *= 1+t; }
  return `rgb(${r|0},${g|0},${b|0})`;
}
function isoVisitText(d){
  if (!d) return 'an earlier halt';
  return `Year ${yearOfMonth(d)} · ${monthName(d)} · day ${dayOfMonth(d)}`;
}
/* Names are laid around their pins so nothing overlaps: each candidate spot
   is measured against the labels and markers already placed, and the first
   clear one wins. block() reserves space for a pin or dot itself. */
function isoLabelPlacer(mg){
  const placed = [];
  const hits = (rx, ry, w, h) => placed.some(r => rx < r.x2 && r.x1 < rx+w && ry < r.y2 && r.y1 < ry+h);
  return {
    block(x, y, w, h){ placed.push({ x1:x, y1:y, x2:x+w, y2:y+h }); },
    place(x, y, text, bold){
      mg.font = (bold ? '600 9.5px' : '600 9px') + ' Cinzel, Georgia, serif';
      const w = mg.measureText(text).width + 4, h = 11;
      const tries = [
        { dx:  7, dy: -15, al: 'left'  }, { dx:  7, dy:  1, al: 'left'  },
        { dx: -7, dy: -15, al: 'right' }, { dx: -7, dy:  1, al: 'right' },
        { dx:  0, dy: -23, al: 'center'}, { dx:  0, dy:  7, al: 'center'},
        { dx:  0, dy: -34, al: 'center'}
      ];
      for (const t of tries){
        const rx = t.al === 'left' ? x+t.dx : t.al === 'right' ? x+t.dx-w : x-w/2;
        const ry = y+t.dy-h+3;
        if (hits(rx, ry, w, h)) continue;
        placed.push({ x1:rx, y1:ry, x2:rx+w, y2:ry+h });
        mg.textAlign = t.al;
        mg.fillText(text, x+t.dx, y+t.dy);
        return true;
      }
      return false;
    }
  };
}
function isoCellElev(ax, ay){
  const cx = Math.floor(ax/GEO_CELL), cz = Math.floor(ay/GEO_CELL);
  if (cx<0 || cz<0 || cx>=GEO_CELLS || cz>=GEO_CELLS) return 0;
  return ISO_ELEV[GEO_GRID[cz]?.[cx]] ?? ISO_ELEV.D;
}

function drawMap(){
  const c = $('mapCanvas');
  const mg = c.getContext('2d');
  const mw = c.width, mh = c.height;
  mg.clearRect(0,0,mw,mh);
  buildMapLegend();
  mapHotspots = [];

  // Parchment ground.
  const bg = mg.createLinearGradient(0,0,0,mh);
  bg.addColorStop(0,'#d8bd8a'); bg.addColorStop(1,'#b9955e');
  mg.fillStyle = bg; mg.fillRect(0,0,mw,mh);
  mg.fillStyle = 'rgba(120,80,40,.07)';
  for (let i=0;i<520;i++) mg.fillRect((i*97)%mw, (i*53)%mh, 1.3, 1.3);

  if (mapRegion !== 'wilderness'){
    drawAtlas(mg, mw, mh);
    return;
  }

  const legendSpace = mw * .26;
  if (!GEO_GRID.length){
    // No location map: fall back to the explored window mosaic.
    const margin = 34;
    const scale = Math.min((mw-legendSpace-margin*2)/N, (mh-margin*2)/N);
    const mx = x => legendSpace + margin + x*scale, my = y => margin + y*scale;
    for (let x=0;x<N;x++) for (let y=0;y<N;y++){
      if (!state.explored.has(x*1000+y)) continue;
      let col = '#cdb07a';
      if (gtype[x][y] === 2) col = '#679ab0';
      else if (ter[x][y] >= 2) col = '#a98b6a';
      else if (ter[x][y] === 1) col = '#c2a478';
      mg.fillStyle = col; mg.fillRect(mx(x),my(y),scale+0.5,scale+0.5);
    }
    return;
  }

  // The charted window: every named halt, the camp and Moses, padded.
  const absOf = (v, w) => v + w*GSIZE;   // window-local -> absolute tiles
  const campAX = absOf(CAMP.x, windowGX), campAY = absOf(CAMP.y, windowGZ);
  const mAX = absOf(state.player.x, windowGX), mAY = absOf(state.player.y, windowGZ);
  let ax0 = Math.min(campAX, mAX), ax1 = Math.max(campAX, mAX);
  let ay0 = Math.min(campAY, mAY), ay1 = Math.max(campAY, mAY);
  STATIONS.forEach(st => {
    ax0 = Math.min(ax0, st.ax); ax1 = Math.max(ax1, st.ax);
    ay0 = Math.min(ay0, st.ay); ay1 = Math.max(ay1, st.ay);
  });
  for (const camp of foeCamps){
    if (!FOES[camp.id]) continue;
    const ax = absOf(camp.x, windowGX), ay = absOf(camp.y, windowGZ);
    ax0 = Math.min(ax0, ax); ax1 = Math.max(ax1, ax);
    ay0 = Math.min(ay0, ay); ay1 = Math.max(ay1, ay);
  }
  const selection = mapSelection;
  const selectedSite = selection?.kind === 'camp' ? state.campSites?.[selection.i]
    : selection?.kind === 'foe' ? foeCamps[selection.i] : null;
  const focus = selection?.kind === 'station' ? STATIONS[selection.i]
    : selectedSite ? {ax:absOf(selectedSite.x,windowGX), ay:absOf(selectedSite.y,windowGZ)}
    : selection?.kind === 'camp' ? {ax:campAX,ay:campAY} : null;
  if (focus){
    ax0 = Math.min(ax0, focus.ax); ax1 = Math.max(ax1, focus.ax);
    ay0 = Math.min(ay0, focus.ay); ay1 = Math.max(ay1, focus.ay);
  }
  ax0 -= 26; ax1 += 26; ay0 -= 26; ay1 += 26;

  const MAXE = Math.max(...Object.values(ISO_ELEV));
  const diffMin = ax0 - ay1, diffMax = ax1 - ay0;      // (ax-ay) across the corners
  const sumMin = ax0 + ay0, sumMax = ax1 + ay1;        // (ax+ay)
  const zoom = focus ? 1.9 : 1;
  const A = zoom * Math.min((mw-legendSpace-42)/(diffMax-diffMin), (mh-96)/((sumMax-sumMin)*.5 + MAXE*.55));
  const Z = A*.55;                                     // screen rise per elevation step
  const contentH = (sumMax-sumMin)*.5*A + MAXE*Z;
  const chartCenterX = (legendSpace + mw)/2;
  let ox = chartCenterX - (diffMax-diffMin)*A/2;
  let oy = (mh - contentH)/2 + MAXE*Z + 26;
  const pt = (ax, ay, e=0) => ({ x: ox + ((ax-ay) - diffMin)*A, y: oy + ((ax+ay) - sumMin)*A*.5 - e*Z });
  if (focus){
    const target = pt(focus.ax, focus.ay, isoCellElev(focus.ax, focus.ay));
    ox += chartCenterX-target.x;
    oy += mh/2-target.y;
  }
  const labelNb = isoLabelPlacer(mg);
  // Moses' dot is known before the labels are laid: reserve its place.
  {
    const mq = pt(mAX, mAY, isoCellElev(mAX, mAY));
    labelNb.block(mq.x-4, mq.y-8, 8, 12);
  }

  const elevAt = (cx, cz) => {
    if (cx<0 || cz<0 || cx>=GEO_CELLS || cz>=GEO_CELLS) return 0;
    return ISO_ELEV[GEO_GRID[cz][cx]] ?? ISO_ELEV.D;
  };
  const cx0 = Math.max(0, Math.floor(ax0/GEO_CELL)), cx1 = Math.min(GEO_CELLS-1, Math.ceil(ax1/GEO_CELL));
  const cz0 = Math.max(0, Math.floor(ay0/GEO_CELL)), cz1 = Math.min(GEO_CELLS-1, Math.ceil(ay1/GEO_CELL));

  // The geography, cell by cell: a raised diamond per 100 m square, painted
  // back to front so the sides stack into cliffs at every shore and scarp.
  for (let d = cx0+cz0; d <= cx1+cz1; d++){
    for (let cx = Math.max(cx0, d-cz1); cx <= Math.min(cx1, d-cz0); cx++){
      const cz = d - cx;
      const code = GEO_GRID[cz][cx], L = GEO.legend[code] || GEO.legend.D;
      const e = elevAt(cx, cz);
      const a0 = cx*GEO_CELL, b0 = cz*GEO_CELL;
      const pN = pt(a0,b0,e), pE = pt(a0+GEO_CELL,b0,e), pS = pt(a0+GEO_CELL,b0+GEO_CELL,e), pW = pt(a0,b0+GEO_CELL,e);
      mg.fillStyle = e <= ISO_WATER ? L.color : shadeMix(L.color, (isoHash(cx,cz)-.5)*.14);
      mg.beginPath();
      mg.moveTo(pN.x,pN.y); mg.lineTo(pE.x,pE.y); mg.lineTo(pS.x,pS.y); mg.lineTo(pW.x,pW.y);
      mg.closePath(); mg.fill();
      // The two faces the viewer sees: where this cell stands higher than
      // its seaward neighbours, a stepped cliff falls away beneath it.
      const eE = elevAt(cx+1,cz), eS = elevAt(cx,cz+1);
      const dl = Math.max(0, e-eE)*Z, dr = Math.max(0, e-eS)*Z;
      if (dl > .3){
        mg.fillStyle = shadeMix(L.color, -.34);
        mg.beginPath();
        mg.moveTo(pE.x,pE.y); mg.lineTo(pS.x,pS.y); mg.lineTo(pS.x,pS.y+dl); mg.lineTo(pE.x,pE.y+dl);
        mg.closePath(); mg.fill();
      }
      if (dr > .3){
        mg.fillStyle = shadeMix(L.color, -.46);
        mg.beginPath();
        mg.moveTo(pS.x,pS.y); mg.lineTo(pW.x,pW.y); mg.lineTo(pW.x,pW.y+dr); mg.lineTo(pS.x,pS.y+dr);
        mg.closePath(); mg.fill();
      }
      // A few hand-cut glyphs, kept sparse at this scale.
      const h = isoHash(cx*3+1, cz*5+2);
      const mid = pt(a0+GEO_CELL/2, b0+GEO_CELL/2, e);
      const s = GEO_CELL*A;
      if (code === 'M' && h < .55){
        mg.fillStyle = 'rgba(44,30,50,.6)';
        mg.beginPath();
        mg.moveTo(mid.x, mid.y-s*.24); mg.lineTo(mid.x+s*.2, mid.y+s*.12); mg.lineTo(mid.x-s*.2, mid.y+s*.12);
        mg.closePath(); mg.fill();
      } else if (code === 'H' && h < .4){
        mg.strokeStyle = 'rgba(90,58,30,.4)'; mg.lineWidth = 1;
        mg.beginPath(); mg.arc(mid.x, mid.y+s*.08, s*.14, Math.PI*1.05, Math.PI*1.95); mg.stroke();
      } else if (code === 'K' && h < .36){
        mg.strokeStyle = 'rgba(150,112,50,.45)'; mg.lineWidth = 1;
        mg.beginPath(); mg.moveTo(mid.x-s*.22, mid.y+s*.1); mg.quadraticCurveTo(mid.x, mid.y-s*.12, mid.x+s*.22, mid.y+s*.1); mg.stroke();
      } else if (code === 'O'){
        mg.fillStyle = '#33622a';
        mg.beginPath(); mg.arc(mid.x-s*.08, mid.y, s*.09, 0, 6.28); mg.arc(mid.x+s*.11, mid.y+s*.05, s*.07, 0, 6.28); mg.fill();
      }
    }
  }

  // The lands the journey has touched keep a faint candle of gold; the rest
  // of the chart fades into shadow — what Israel has not walked, it does not
  // know. The known circle grows with every halt and pitched camp.
  const anchors = [];
  STATIONS.forEach((st,i) => { if (state.visited.has(i)) anchors.push([st.ax, st.ay]); });
  (state.campSites||[]).forEach(cs => anchors.push([absOf(cs.x, windowGX), absOf(cs.y, windowGZ)]));
  anchors.push([campAX, campAY], [mAX, mAY]);
  const cellAnchorDist = (a0, b0) => {
    let best = 1e9;
    for (const [axp, ayp] of anchors){
      const d = Math.hypot(axp-a0, ayp-b0);
      if (d < best) best = d;
    }
    return best;
  };
  const smoothstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v-a)/(b-a))); return t*t*(3-2*t); };
  for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++){
    const a0 = cx*GEO_CELL, b0 = cz*GEO_CELL;
    const d = cellAnchorDist(a0+GEO_CELL/2, b0+GEO_CELL/2);
    if (d > 40) continue;
    const e = elevAt(cx,cz);
    const pN = pt(a0,b0,e), pE = pt(a0+GEO_CELL,b0,e), pS = pt(a0+GEO_CELL,b0+GEO_CELL,e), pW = pt(a0,b0+GEO_CELL,e);
    mg.beginPath(); mg.moveTo(pN.x,pN.y); mg.lineTo(pE.x,pE.y); mg.lineTo(pS.x,pS.y); mg.lineTo(pW.x,pW.y); mg.closePath();
    if (d < 7){
      mg.fillStyle = 'rgba(232,184,74,.09)'; mg.fill();
    } else {
      const veil = smoothstep(20, 38, d)*.44;
      if (veil > .02){ mg.fillStyle = `rgba(20,12,6,${veil.toFixed(3)})`; mg.fill(); }
    }
  }

  // Journey line: dotted legs through every visited halt, then the open leg
  // toward where the pillar now stands, hugging the relief.
  const routeStations = (state.routeLog||[]).map(id => STATIONS.findIndex(st => st.id === id)).filter(i => i >= 0);
  mg.strokeStyle = 'rgba(46,28,14,.55)';
  mg.lineWidth = 1.7; mg.setLineDash([4,3.5]);
  mg.beginPath();
  routeStations.forEach((i,k) => {
    const st = STATIONS[i], q = pt(st.ax, st.ay, isoCellElev(st.ax, st.ay));
    k ? mg.lineTo(q.x,q.y) : mg.moveTo(q.x,q.y);
  });
  const dest = currentStation();
  if (dest){
    const fromSt = routeStations.length ? STATIONS[routeStations[routeStations.length-1]] : null;
    const fx = fromSt ? fromSt.ax : campAX, fy = fromSt ? fromSt.ay : campAY;
    const qs = pt(fx, fy, isoCellElev(fx, fy)), qd = pt(dest.ax, dest.ay, isoCellElev(dest.ax, dest.ay));
    mg.moveTo(qs.x,qs.y); mg.lineTo(qd.x,qd.y);
  }
  mg.stroke(); mg.setLineDash([]);

  // Camps pitched along the journey: a tent on every site; the live camp carries its name.
  const tentAt = (axq, ayq) => {
    const q = pt(axq, ayq, isoCellElev(axq, ayq));
    mg.fillStyle = 'rgba(20,10,4,.22)';
    mg.beginPath(); mg.ellipse(q.x,q.y+1,4.5,2.1,0,0,6.28); mg.fill();
    mg.fillStyle = '#cfb98d'; mg.strokeStyle = 'rgba(42,26,16,.85)'; mg.lineWidth = 1.2;
    mg.beginPath(); mg.moveTo(q.x-4.5,q.y+2.5); mg.lineTo(q.x,q.y-4.2); mg.lineTo(q.x+4.5,q.y+2.5); mg.closePath();
    mg.fill(); mg.stroke();
    return q;
  };
  (state.campSites||[]).forEach((cs,k) => {
    const axq = absOf(cs.x, windowGX), ayq = absOf(cs.y, windowGZ);
    const q = tentAt(axq, ayq);
    mapHotspots.push({ x:q.x, y:q.y-4, r:16, kind:'camp', i:k, d:cs.d });
  });
  {
    const q = tentAt(campAX, campAY);
    mapHotspots.push({ x:q.x, y:q.y-4, r:18, kind:'camp', i:-1, d:0 });
    mg.fillStyle = '#332112';
    labelNb.place(q.x, q.y-9, 'Camp', false);
  }

  // Stations: pins over every visited halt and the living pillar; the rest keep quiet.
  STATIONS.forEach((st,i) => {
    const visited = state.visited.has(i);
    const active = state.stationIndex === i;
    if (!visited && !active) return;
    const q = pt(st.ax, st.ay, isoCellElev(st.ax, st.ay));
    if (active){
      mg.strokeStyle = 'rgba(232,184,74,.6)'; mg.lineWidth = 1.8;
      mg.beginPath(); mg.ellipse(q.x,q.y,12,5.6,0,0,6.28); mg.stroke();
    }
    mg.fillStyle = 'rgba(20,10,4,.25)';
    mg.beginPath(); mg.ellipse(q.x,q.y,4.5,2,0,0,6.28); mg.fill();
    mg.strokeStyle = 'rgba(24,14,8,.85)'; mg.lineWidth = 1.2;
    mg.beginPath(); mg.moveTo(q.x,q.y); mg.lineTo(q.x,q.y-9); mg.stroke();
    mg.beginPath(); mg.arc(q.x,q.y-11.5, visited ? 3.6 : 4.6, 0, 6.28);
    mg.fillStyle = active ? '#e8b84a' : '#9dbb74'; mg.fill(); mg.stroke();
    mg.fillStyle = '#332112';
    labelNb.block(q.x-2.5, q.y-15, 5, 17);
    labelNb.place(q.x, q.y-13, st.name, true);
    mapHotspots.push({ x:q.x, y:q.y-9, r:20, kind:'station', i });
    if (mapSelection && mapSelection.kind === 'station' && mapSelection.i === i){
      mg.strokeStyle = '#f2cc6b'; mg.lineWidth = 2.2;
      mg.beginPath(); mg.ellipse(q.x,q.y,16,7.4,0,0,6.28); mg.stroke();
    }
  });
  if (mapSelection && mapSelection.kind === 'camp'){
    const cs = mapSelection.i >= 0 ? (state.campSites||[])[mapSelection.i] : null;
    const qx = cs ? absOf(cs.x, windowGX) : campAX, qy = cs ? absOf(cs.y, windowGZ) : campAY;
    const q = pt(qx, qy, isoCellElev(qx, qy));
    mg.strokeStyle = '#f2cc6b'; mg.lineWidth = 2.2;
    mg.beginPath(); mg.ellipse(q.x,q.y,14,6.6,0,0,6.28); mg.stroke();
  }

  // Foe camps: a red tents pin warning of the foe — tap one to read its
  // story and muster the army against it.
  foeCamps.forEach((c, k) => {
    const foe = FOES[c.id];
    if (!foe) return;
    const fax = absOf(c.x, windowGX), fay = absOf(c.y, windowGZ);
    const q = pt(fax, fay, isoCellElev(fax, fay));
    mg.fillStyle = 'rgba(40,12,6,.35)';
    mg.beginPath(); mg.ellipse(q.x, q.y+1, 9, 4, 0, 0, 6.28); mg.fill();
    mg.strokeStyle = 'rgba(224,88,74,.75)'; mg.lineWidth = 1.6;
    mg.beginPath(); mg.ellipse(q.x, q.y+1, 9.5, 4.4, 0, 0, 6.28); mg.stroke();
    for (const dx of [-3.6, 3.6]){
      mg.fillStyle = '#b8472f'; mg.strokeStyle = 'rgba(42,16,10,.9)'; mg.lineWidth = 1;
      mg.beginPath(); mg.moveTo(q.x+dx, q.y-4); mg.lineTo(q.x+dx+3, q.y+2.4); mg.lineTo(q.x+dx-3, q.y+2.4);
      mg.closePath(); mg.fill(); mg.stroke();
    }
    const chosen = mapSelection && mapSelection.kind === 'foe' && mapSelection.i === k;
    if (chosen){
      mg.strokeStyle = '#e0584a'; mg.lineWidth = 2.2;
      mg.beginPath(); mg.ellipse(q.x, q.y, 13, 6, 0, 0, 6.28); mg.stroke();
    }
    mg.fillStyle = '#5a1c12';
    labelNb.block(q.x-3, q.y-14, 6, 15);
    labelNb.place(q.x, q.y-12, foe.name.replace(/^the /, 'The '), true);
    mapHotspots.push({ x:q.x, y:q.y-6, r:18, kind:'foe', i:k });
  });

  // Moses.
  {
    const q = pt(mAX, mAY, isoCellElev(mAX, mAY));
    mg.fillStyle = '#f6e9d0';
    mg.beginPath(); mg.arc(q.x,q.y,3.8,0,6.28); mg.fill();
    mg.strokeStyle = '#2a1a10'; mg.lineWidth = 1.5; mg.stroke();
    mg.fillStyle = '#2a1a10';
    labelNb.place(q.x, q.y-8, 'Moses', false);
  }

  // Compass: north runs up the right-hand diagonal of the chart.
  const nAng = Math.atan2(-.5*A, A) + Math.PI/2;
  mg.save();
  mg.translate(mw-44, 46);
  mg.rotate(nAng);
  mg.strokeStyle = 'rgba(60,40,20,.5)'; mg.fillStyle = 'rgba(60,40,20,.7)'; mg.lineWidth = 1;
  mg.beginPath(); mg.arc(0,0,15,0,6.28); mg.stroke();
  mg.beginPath(); mg.moveTo(0,-13); mg.lineTo(4.5,0); mg.lineTo(0,-5); mg.lineTo(-4.5,0); mg.closePath(); mg.fill();
  mg.restore();
  // 'N' rides the tip of the needle: north climbs the chart's right diagonal.
  mg.font = '9px Georgia, serif'; mg.textAlign = 'center'; mg.fillStyle = 'rgba(60,40,20,.8)';
  mg.fillText('N', mw-44 + Math.cos(nAng - Math.PI/2)*21, 46 + Math.sin(nAng - Math.PI/2)*21 + 3);

  // True scale, bottom-left: one chart cell is a hundred metres.
  const barPx = 40*A;   // 1000 m / 25 m per tile
  mg.fillStyle = 'rgba(42,26,16,.8)';
  mg.fillRect(16, mh-24, barPx, 4);
  mg.fillStyle = 'rgba(42,26,16,.85)';
  mg.font = '10px Cinzel, Georgia, serif'; mg.textAlign = 'left';
  mg.fillText('1 km · one cell = 100 m', 16, mh-30);
  mg.textAlign = 'right';
  if (!focus) mg.fillText(`the charted lands run ${fmtDist(ax1-ax0)} by ${fmtDist(ay1-ay0)}`, mw-52, mh-16);
}

/* Tap a pin: the card beneath the chart retells that place's story. */
function renderMapInfo(){
  const box = $('mapInfo');
  if (!box) return;
  if (mapRegion === 'overview'){
    box.innerHTML = '<h4>From Egypt to the Wilderness</h4><p>Follow the route from the Nile Delta through the Red Sea. Select a region to see it up close, or open the wilderness chart to revisit the stations and camps you have reached.</p>';
    return;
  }
  if (mapRegion !== 'wilderness'){
    const region = MAP_REGIONS[mapRegion];
    box.innerHTML = `<div class="mi-kicker">${region.scripture}</div><h4>${region.name}</h4><div class="mi-title">${region.subtitle}</div><p>${region.text}</p><div class="mi-visit">Earlier in the journey</div>`;
    return;
  }
  if (!mapSelection && mapPurpose === 'attack'){
    box.innerHTML = foeCamps.some(camp => FOES[camp.id])
      ? '<h4>Choose a foe camp</h4><p>Select red tents on the map or choose an attack target to see its details and muster the army.</p>'
      : '<h4>No foe camps available</h4><p>Continue the journey. When a foe sets up camp, its red tents will appear here as an attack target.</p>';
    return;
  }
  if (!mapSelection){
    box.innerHTML = `<span class="mi-hint">${state.visited.size ? `Tap a visited station or the camp — ${state.visited.size} of ${STATIONS.length} stations reached.` : 'Follow the pillar to the first station; its story will gather here.'}</span>`;
    return;
  }
  if (mapSelection.kind === 'foe'){
    const c = foeCamps[mapSelection.i];
    if (!c){ mapSelection = null; return renderMapInfo(); }
    const foe = FOES[c.id];
    if (!foe){ mapSelection = null; return renderMapInfo(); }
    const army = armySize();
    const ready = army >= foe.required;
    box.innerHTML =
      `<div class="mi-kicker">War counsel · ${foe.scripture}</div>` +
      `<h4>${foe.name.replace(/^the /, 'The ')}</h4>` +
      `<p>${foe.text}</p>` +
      `<div class="mi-chips"><span class="mi-chip"><b>Needed</b> ${foe.required.toLocaleString()} men</span>` +
      `<span class="mi-chip"><b>Army of Israel</b> ${army.toLocaleString()}</span>` +
      `<span class="mi-chip"><b>If won</b> ${foe.spoils.livestock} flocks · ${foe.spoils.silver} silver</span></div>` +
      `<button class="mi-action" id="mapMusterAttack" title="Open the war council and choose troops from each tribe">Muster the army</button>` +
      `<div class="mi-visit">${ready ? 'The host is able. Choose which tribes march.' : `${(foe.required-army).toLocaleString()} fighting men short of the need.`}</div>`;
    return;
  }
  if (mapSelection.kind === 'station'){
    const i = mapSelection.i, st = STATIONS[i];
    if (!st){ mapSelection = null; return renderMapInfo(); }
    const active = state.stationIndex === i;
    const halt = (state.routeLog||[]).indexOf(st.id);
    const when = isoVisitText((state.stationVisits||{})[st.id]?.d);
    const chips = st.blessing
      ? Object.entries(st.blessing).map(([k,v]) => `<span class="mi-chip"><b>${BLESSING_NAMES[k]||k}</b> +${v}</span>`).join('')
      : '';
    box.innerHTML =
      `<div class="mi-kicker">${st.scripture}${halt >= 0 ? ` · halt ${halt+1} of the journey` : ''}</div>` +
      `<h4>${st.name}</h4>` +
      `<div class="mi-title">${st.title}</div>` +
      `<p>${st.text}</p>` +
      (st.trial ? `<p class="mi-trial">The trial: ${st.trial}</p>` : '') +
      (chips ? `<div class="mi-chips">${chips}</div>` : '') +
      `<div class="mi-visit">${active ? 'The pillar of cloud stands here now' : `Reached · ${when}`}</div>`;
  } else if (mapSelection.i >= 0){
    box.innerHTML =
      '<div class="mi-kicker">A halt of Israel</div><h4>An earlier camp</h4>' +
      `<div class="mi-visit">Pitched · ${isoVisitText(mapSelection.d)}</div>`;
  } else {
    const souls = TRIBES.reduce((s,t) => s + ((state.tribeStats[t.name]||{}).population || t.population), 0);
    const flocks = totalLivestock();
    box.innerHTML =
      `<div class="mi-kicker">A halt of Israel</div>` +
      `<h4>The camp of the Twelve Tribes</h4>` +
      `<p>The tents stand pitched, the flocks penned, the watch set from the towers. From here the pillar leads the people on.</p>` +
      `<div class="mi-chips"><span class="mi-chip"><b>Souls</b> ${souls.toLocaleString()}</span>` +
      `<span class="mi-chip"><b>Flocks</b> ${Math.round(flocks).toLocaleString()}</span>` +
      `<span class="mi-chip"><b>Manna</b> ${Math.floor(state.manna)}</span>` +
      `<span class="mi-chip"><b>Water</b> ${Math.round(state.campWater)}</span></div>` +
      `<div class="mi-visit">The camp rests here now</div>`;
  }
}

$('mapCanvas').addEventListener('click', e => {
  const c = $('mapCanvas'), r = c.getBoundingClientRect();
  const x = (e.clientX - r.left) * (c.width/Math.max(1, r.width));
  const y = (e.clientY - r.top) * (c.height/Math.max(1, r.height));
  let best = null, bd = 1e9;
  for (const h of mapHotspots){
    const d = Math.hypot(h.x-x, h.y-y);
    if (d < h.r+6 && d < bd){ bd = d; best = h; }
  }
  if (!best) return;
  if (best.region) selectMapRegion(best.region);
  else selectMapRegion('wilderness', true, {kind:best.kind,i:best.i,d:best.d});
});

/* Keep the daily tally directly under the survival card, whatever size the
   card currently is (minimised or scrolled). */
function stackDailyHud(){
  const hp = $('hudPanel'), daily = $('dailyHud');
  if (hp && daily) daily.style.top = (hp.offsetTop + hp.offsetHeight + 6) + 'px';
}

/* Minimise/maximise the survival card: the chevron folds the details away
   and, when open, they scroll inside a bounded column. The choice survives
   reloads (localStorage, like the key bindings). */
(function wireHudCollapse(){
  const panel = document.getElementById('hudPanel');
  const btn = document.getElementById('hudCollapse');
  if (!panel || !btn) return;
  const KEY = 'manna-hud-collapsed-v1';
  let min = false;
  try { min = localStorage.getItem(KEY) === '1'; } catch (_) {}
  const apply = () => {
    panel.classList.toggle('is-min', min);
    btn.setAttribute('aria-expanded', String(!min));
    btn.title = min ? 'Show survival details' : 'Minimise survival details';
    btn.setAttribute('aria-label', btn.title);
    if (typeof stackDailyHud === 'function') stackDailyHud();
  };
  btn.addEventListener('click', () => {
    min = !min;
    try { localStorage.setItem(KEY, min ? '1' : '0'); } catch (_) {}
    apply();
    playSfx('click', 0.12);
  });
  apply();
})();

/* Choose the war counsel's target from the map: the foe camp card's muster
   button opens the battle war council (the tribal muster follows). */
$('mapInfo').addEventListener('click', e => {
  if (!e.target.closest('#mapMusterAttack')) return;
  const camp = mapSelection?.kind === 'foe' ? foeCamps[mapSelection.i] : null;
  if (!camp) return;
  state.foeCamp = camp;
  closeMap();
  openBattle();
});

