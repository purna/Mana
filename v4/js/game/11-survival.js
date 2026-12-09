function eat(){
  if (state.mode !== 'playing') return;
  if (state.manna < 2){ say('Not enough manna in the basket. Gather more first.'); return; }
  state.manna -= 2;
  state.hunger = clamp(state.hunger + 38, 0, 100);
  state.health = clamp(state.health + 6, 0, 100);
  state.faith = clamp(state.faith + 1, 0, 100);
  say('You eat manna. Hunger eases, and the people take heart.');
  playSfx('pickup', 0.3);
  updateHud(true);
}

function drink(){
  if (state.mode !== 'playing') return;
  if (state.waterskin <= 0){ say('The waterskin is empty. Draw water at a spring with E.'); return; }
  state.waterskin--;
  state.hydration = clamp(state.hydration + 40, 0, 100);
  state.health = clamp(state.health + 2, 0, 100);
  say('You drink from the waterskin. The dust loosens its grip.');
  playSfx('water', 0.3);
  updateHud(true);
}

function interact(){
  if (state.mode !== 'playing') return;
  const it = state.interaction;
  if (it?.type === 'raider'){ openRaidDefense(it.raider); return; }
  if (it?.type === 'wood'){ gatherWood(it.node); return; }
  if (it?.type === 'rock'){ gatherStone(it.node); return; }
  if (it?.type === 'foe'){ openBattle(it.foe); return; }
  if (it?.type === 'citizen'){ counselCitizen(it.citizen); return; }
  if (it?.type === 'market'){ openMarket(); return; }
  if (it?.type === 'fire'){
    state.warmth = clamp(state.warmth + 45, 0, 100);
    state.stamina = clamp(state.stamina + 22, 0, 100);
    if (state.sick > 0 && Math.random() < 0.5){
      healSickCitizens(1);
      say('You warm yourself at the fire. One of the sick recovers a little.');
    } else {
      say('You warm yourself at the fire. Strength returns.');
    }
    burst(state.player.x, state.player.y, '#ffb257', 9);
    playSfx('day', 0.18);
    updateHud(true);
    return;
  }
  if (it?.type === 'water'){
    state.waterskin = 3;
    state.campWater = clamp(state.campWater + 25, 0, 100);
    if (state.monthTracking) state.monthTracking.waterDrawn += 25;
    if (state.dayTracking) state.dayTracking.water += 25;
    state.hydration = clamp(state.hydration + 12, 0, 100);
    say('You fill the waterskin and carry water back for the camp.');
    burst(state.player.x, state.player.y, '#7fc4e8', 10);
    playSfx('water', 0.4);
    updateHud(true);
    return;
  }
  say('Nothing to draw from here. Look for the blue springs.');
}

function waitHour(){
  if (state.mode !== 'playing') return;
  addGameTime(1);
  state.hunger = clamp(state.hunger - 2.5, 0, 100);
  state.hydration = clamp(state.hydration - 3, 0, 100);
  say('You wait an hour.');
  updateHud(true);
}

function setSpeed(speed){
  state.speed = speed;
}

/* ---------------------------- interactions --------------------------- */

function openStation(){
  const s = currentStation();
  if (!s) return;
  state.mode = 'station';
  state.focusStation = s;
  state.visited.add(state.stationIndex);
  if (!state.routeLog.includes(s.id)) state.routeLog.push(s.id);
  // Remember when each halt was reached, so the journey chart can retell it.
  state.stationVisits = state.stationVisits || {};
  if (!state.stationVisits[s.id]) state.stationVisits[s.id] = { d: state.day };
  $('stationKicker').textContent = s.scripture;
  $('stationTitle').textContent = s.title;
  $('stationText').textContent = s.text;
  $('stationTrial').textContent = s.trial;
  const bits = [];
  const b = s.blessing || {};
  if (b.health){ state.health = clamp(state.health + b.health, 0, 100); bits.push(`Wellbeing +${b.health}`); }
  if (b.hydration){ state.hydration = 100; bits.push('Water restored'); }
  if (b.campWater){ state.campWater = clamp(state.campWater + b.campWater, 0, 100); bits.push(`Camp water +${b.campWater}`); }
  if (b.warmth){ state.warmth = clamp(state.warmth + b.warmth, 0, 100); bits.push(`Warmth +${b.warmth}`); }
  if (b.faith){ state.faith = clamp(state.faith + b.faith, 0, 100); bits.push(`Faith +${b.faith}`); }
  if (b.manna){ state.manna += b.manna; bits.push(`Manna +${b.manna}`); }
  state.score += 100;
  $('stationBlessing').textContent = bits.length ? 'Blessing: ' + bits.join(' · ') : '';
  $('stationOverlay').classList.add('open');
  playSfx('coins', 0.3);
  revealAround(s.x, s.y, 6);
  updateHud(true);
}

function advanceStation(){
  state.focusStation = null;
  state.mode = 'playing';
  syncWorldExtent();
  // The pillar chooses the next halt: one of the three nearest places not
  // yet visited (Kadesh and the Plains of Moab close the journey).
  const nextIdx = pickNextStation(CAMP);
  if (nextIdx < 0){
    endGame(true, 'Every station of the wilderness lies behind you. The pillar stands still on the Plains of Moab, and the Promised Land lies open before the people.');
    return;
  }
  state.stationIndex = nextIdx;
  const next = currentStation();
  // Decamp: the pillar leads to new ground near the next station. The
  // tabernacle and the tents travel and are re-pitched free; sentry posts
  // and watchtowers go into the store and must be built out again.
  const site = findCampSiteNear(next);
  if (site){
    migrateCamp(site);
    say(`Israel breaks camp and follows the pillar to ${next.name}. The tabernacle and the tents are re-pitched; set out the watchtowers and sentry posts again.`);
    playSfx('day', 0.3);
    revealAround(Math.floor(next.x), Math.floor(next.y), 7);
    markGridsSeen();
  } else {
    say(`The pillar moves on to ${next.name}. Follow the cloud.`);
  }
  showQuest(next);
  saveGame();
  updateHud(true);
}

function closeStation(){
  $('stationOverlay').classList.remove('open');
  const s = state.focusStation || currentStation();
  state.mode = 'playing';
  if (s){
    if (s.id === 'rephidim' && !state.events.rock){ openEvent('rephidim'); return; }
    if (s.id === 'sinai' && !state.events.law){ openEvent('sinai'); return; }
    if (s.id === 'sinai' && !state.events.calf){ openEvent('goldenCalf'); return; }
    if (s.id === 'moab' && !state.events.jordan){ openEvent('moab'); return; }
  }
  onStationLeft(s);
  advanceStation();
}

/* As the camp moves through the wilderness it meets the named foes of the
   Exodus story. Each encounter is tied to the station it belongs to. */
function onStationLeft(s){
  if (!s) return;
  if (s.id === 'rephidim'){
    spawnFoeCamp('amalek', s);
    say('Word of the battle at Rephidim spreads: the Amalekites may strike the camp at any nightfall.');
  } else if (s.id === 'kadesh'){
    spawnFoeCamp('sihon', s);
    say('Sihon king of the Amorites has refused Israel passage. His host waits at Jahaz.');
  } else if (s.id === 'moab'){
    spawnFoeCamp('midian', s);
    say('The Midianites seduced Israel at Peor. The Lord commands: afflict the Midianites.');
  }
  updateHud(true);
}

const STORY_EVENTS = {
  rephidim: {
    kicker:'Exodus 17:1-7',
    title:'Strike the Rock',
    text:'The people camp at Rephidim, and there is no water. They quarrel with Moses and test the Lord. God tells Moses to take the staff and strike the rock at Horeb.',
    list:['The camp is dry and afraid.','Strike the rock, and water will come out for the people and their livestock.'],
    choices:[{ label:'Strike the rock with the staff', action:'strikeRock', cls:'primary' }]
  },
  sinai: {
    kicker:'Exodus 19-20',
    title:'The Ten Commandments',
    text:'Mount Sinai trembles. Moses ascends into the thick cloud, and the Lord gives the covenant to Israel.',
    list:[
      'You shall have no other gods before me.',
      'Do not make or worship idols.',
      'Do not take the name of the Lord in vain.',
      'Remember the Sabbath and keep it holy.',
      'Honour your father and your mother.',
      'Do not murder.',
      'Do not commit adultery.',
      'Do not steal.',
      'Do not bear false witness.',
      'Do not covet what belongs to your neighbour.'
    ],
    choices:[{ label:'Receive the commandments', action:'receiveLaw', cls:'primary' }]
  },
  goldenCalf: {
    kicker:'Exodus 32',
    title:'The Golden Calf',
    text:'While Moses is on the mountain, the people grow afraid. They gather gold and silver and build a calf to worship. The camp stands on the edge of rebellion.',
    list:['The people need a leader. Confront the idolatry, intercede for them, or let the calf stand.'],
    choices:[
      { label:'Confront the idolaters (-8 wellbeing, faith restored)', action:'confrontCalf', cls:'danger' },
      { label:'Intercede for the people (-12 silver, great mercy)', action:'intercedeCalf', cls:'calm', cost:'silver' },
      { label:'Allow the calf (faith falls, rebellion grows)', action:'allowCalf', cls:'danger' }
    ]
  },

  moab: {
    kicker:'Deuteronomy 34 · Joshua 3',
    title:'Cross the Jordan',
    text:'Moses looks across the Jordan from the plains of Moab. The forty years are ended. Joshua will lead the people through the parted waters into the land promised to their fathers.',
    list:['The pillar stands still. The Promised Land lies beyond the river.'],
    choices:[{ label:'Cross the Jordan into Israel', action:'crossJordan', cls:'primary' }]
  }
};

function openEvent(id){
  const ev = STORY_EVENTS[id];
  if (!ev) return;
  state.mode = 'event';
  $('eventKicker').textContent = ev.kicker;
  $('eventTitle').textContent = ev.title;
  $('eventText').textContent = ev.text;
  $('eventList').innerHTML = (ev.list || []).map(item => `<li>${item}</li>`).join('');
  $('eventChoices').innerHTML = ev.choices.map(choice => {
    const disabled = choice.cost === 'silver' && state.silver < 12;
    return `<button class="${choice.cls || ''}" data-event-action="${choice.action}" ${disabled ? 'disabled' : ''}>${choice.label}${disabled ? ' — not enough silver' : ''}</button>`;
  }).join('');
  $('eventOverlay').classList.add('open');
  playSfx('coins', 0.2);
}

function closeEvent(){
  $('eventOverlay').classList.remove('open');
  if (state.mode === 'event') state.mode = 'playing';
}

function handleEventAction(action){
  if (action === 'strikeRock'){
    state.events.rock = true;
    state.campWater = 100;
    state.hydration = 100;
    state.faith = clamp(state.faith + 6, 0, 100);
    state.health = clamp(state.health + 8, 0, 100);
    say('Moses strikes the rock, and water pours out for the people.');
    burst(state.player.x, state.player.y, '#7fc4e8', 14);
  } else if (action === 'receiveLaw'){
    state.events.law = true;
    state.faith = clamp(state.faith + 8, 0, 100);
    state.health = clamp(state.health + 5, 0, 100);
    state.score += 50;
    say('Moses receives the Ten Commandments on Sinai.');
    closeEvent();
    saveGame();
    openEvent('goldenCalf');
    return;
  } else if (action === 'confrontCalf'){
    state.events.calf = true;
    state.calf = 0;
    state.faith = clamp(state.faith + 8, 0, 100);
    state.health = clamp(state.health - 8, 0, 100);
    state.score += 40;
    say('Moses confronts the Golden Calf and calls the people back.');
  } else if (action === 'intercedeCalf'){
    if (state.silver < 12) return;
    state.events.calf = true;
    state.calf = 0;
    state.silver -= 12;
    state.faith = clamp(state.faith + 10, 0, 100);
    state.health = clamp(state.health + 4, 0, 100);
    state.score += 35;
    say('Moses intercedes, and the Lord spares the camp.');
  } else if (action === 'allowCalf'){
    state.events.calf = true;
    state.calf = clamp(state.calf + 30, 0, 100);
    state.faith = clamp(state.faith - 15, 0, 100);
    say('The calf remains, and disobedience spreads through the camp.');
    if (state.calf >= 100){
      closeEvent();
      endGame(false, 'The Golden Calf is completed, and divine favour is withdrawn from the camp.');
      return;
    }
  } else if (action === 'crossJordan'){
    state.events.jordan = true;
    closeEvent();
    endGame(true, 'The waters of the Jordan part. Moses and the people cross into the Promised Land, and the forty years of wandering are ended.');
    return;
  }
  saveGame();
  closeEvent();
  onStationLeft(state.focusStation || currentStation());
  advanceStation();
}


function openMarket(){
  state.mode = 'market';
  updateMarket();
  $('marketOverlay').classList.add('open');
}
function updateMarket(){
  $('marketInfo').textContent = `Manna in basket: ${state.manna} · Silver: ${state.silver} · Faith: ${Math.round(state.faith)}%`;
  $('mSell').disabled = state.manna < 5;
  $('mWater').disabled = state.silver < 8;
  $('mTithe').disabled = state.silver < 10 || state.faith >= 100;
  $('sellPrice').textContent = `(+${5*2} silver)`;
}
function closeMarket(){
  $('marketOverlay').classList.remove('open');
  state.mode = 'playing';
  updateHud(true);
}

function openPause(){
  if (state.mode === 'playing'){
    state.mode = 'paused';
    saveGame();
    $('pauseOverlay').classList.add('open');
  } else if (state.mode === 'paused'){
    closePause();
  }
}
function closePause(){
  $('pauseOverlay').classList.remove('open');
  if (state.mode === 'paused') state.mode = 'playing';
}

function openAbout(){
  if (state.mode !== 'playing') return;
  state.mode = 'about';
  renderTribeStats();
  renderJourneyMap();
  renderJourneyStations();
  $('aboutOverlay').classList.add('open');
}

/* Journey panel: the route walked so far and the stations along it.
   Same parchment cartography as the map overlay, sized to the panel. */
function renderJourneyMap(c = $('aboutMapCanvas'), inset = 0, selected = null){
  if (!c) return [];
  const pins = [];
  const mg = c.getContext('2d');
  const mw = c.width, mh = c.height;
  mg.clearRect(0,0,mw,mh);
  const absOf = (v, w) => v + w*GSIZE;   // window-local -> absolute tiles

  // Bounds: every station, the camp and Moses, padded for labels.
  const campX = absOf(CAMP.x, windowGX), campY = absOf(CAMP.y, windowGZ);
  const px = absOf(state.player.x, windowGX), py = absOf(state.player.y, windowGZ);
  let minX = Math.min(campX, px), maxX = Math.max(campX, px);
  let minY = Math.min(campY, py), maxY = Math.max(campY, py);
  STATIONS.forEach(st => { minX = Math.min(minX, st.ax); maxX = Math.max(maxX, st.ax); minY = Math.min(minY, st.ay); maxY = Math.max(maxY, st.ay); });
  const padX = 78, padY = 46;
  const scale = Math.min((mw - inset - padX*2) / Math.max(1, maxX - minX), (mh - padY*2) / Math.max(1, maxY - minY));
  const startX = inset + (mw-inset-(maxX-minX)*scale)/2;
  const startY = (mh-(maxY-minY)*scale)/2;
  const mx = ax => startX + (ax-minX)*scale;
  const my = ay => startY + (ay-minY)*scale;

  // Parchment ground.
  const bg = mg.createLinearGradient(0,0,0,mh);
  bg.addColorStop(0,'#d8bd8a'); bg.addColorStop(1,'#b9955e');
  mg.fillStyle = bg; mg.fillRect(0,0,mw,mh);
  mg.fillStyle = 'rgba(120,80,40,.07)';
  for (let i=0;i<420;i++) mg.fillRect((i*97)%mw, (i*53)%mh, 1.3, 1.3);

  // Geography, if the location map is loaded: faint land colouring under the route.
  if (GEO_GRID.length){
    mg.globalAlpha = .5;
    const cellPx = GEO_CELL*scale;
    for (let cz=0;cz<GEO_CELLS;cz++) for (let cx=0;cx<GEO_CELLS;cx++){
      const code = GEO_GRID[cz][cx], L = GEO.legend[code] || GEO.legend.D;
      mg.fillStyle = L.color;
      mg.fillRect(mx(cx*GEO_CELL), my(cz*GEO_CELL), cellPx+.6, cellPx+.6);
    }
    mg.globalAlpha = 1;
  }

  if (inset){
    mg.fillStyle = '#c6a571';
    mg.fillRect(0,0,inset,mh);
  }

  // Compass rose.
  mg.strokeStyle = 'rgba(60,40,20,.5)'; mg.fillStyle = 'rgba(60,40,20,.7)'; mg.lineWidth = 1;
  mg.beginPath(); mg.arc(mw-30,28,15,0,6.28); mg.stroke();
  mg.beginPath(); mg.moveTo(mw-30,13); mg.lineTo(mw-25.5,28); mg.lineTo(mw-30,23.5); mg.lineTo(mw-34.5,28); mg.closePath(); mg.fill();
  mg.font = '9px Georgia, serif'; mg.textAlign = 'center';
  mg.fillText('N', mw-30, 10);

  // Journey line: dotted legs through every halt, then the open leg toward the pillar.
  const route = (state.routeLog||[]).map(id => STATIONS.findIndex(st => st.id === id)).filter(i => i >= 0);
  const dest = currentStation();
  mg.strokeStyle = 'rgba(58,36,16,.55)'; mg.lineWidth = 1.5; mg.setLineDash([4,4]);
  mg.beginPath();
  route.forEach((i,k) => k ? mg.lineTo(mx(STATIONS[i].ax),my(STATIONS[i].ay)) : mg.moveTo(mx(STATIONS[i].ax),my(STATIONS[i].ay)));
  if (dest){
    const fromSt = route.length ? STATIONS[route[route.length-1]] : null;
    mg.moveTo(fromSt ? mx(fromSt.ax) : mx(campX), fromSt ? my(fromSt.ay) : my(campY));
    mg.lineTo(mx(dest.ax), my(dest.ay));
  }
  mg.stroke(); mg.setLineDash([]);

  // Camps pitched along the way.
  const tent = (ax, ay) => {
    const x = mx(ax), y = my(ay);
    mg.fillStyle = '#cfb98d';
    mg.beginPath(); mg.moveTo(x-4.5,y+3); mg.lineTo(x,y-3.5); mg.lineTo(x+4.5,y+3); mg.closePath(); mg.fill();
    mg.strokeStyle = 'rgba(42,26,16,.85)'; mg.lineWidth = 1.2; mg.stroke();
  };
  (state.campSites||[]).forEach(cs => tent(absOf(cs.x, windowGX), absOf(cs.y, windowGZ)));
  tent(campX, campY);
  mg.fillStyle = '#332112'; mg.font = '600 9px Cinzel, Georgia, serif'; mg.textAlign = 'center';
  mg.fillText('Camp', mx(campX), my(campY)-7);

  // Stations: visited halts, the pillar's next stop, and the halts still ahead.
  STATIONS.forEach((st,i) => {
    const visited = state.visited.has(i);
    const active = state.stationIndex === i;
    const x = mx(st.ax), y = my(st.ay);
    pins.push({x,y,r:11,kind:'station',i});
    mg.beginPath(); mg.arc(x,y,visited ? 4.5 : 3.5,0,6.28);
    mg.fillStyle = visited ? '#9dbb74' : active ? '#e8b84a' : '#cdb07a';
    if (!visited && !active) mg.fillStyle = '#d8bd8a';
    mg.fill();
    mg.strokeStyle = (!visited && !active) ? '#6d5330' : '#2a1a10';
    mg.lineWidth = visited || active ? 1.4 : 1.6; mg.stroke();
    if (active || selected === i){
      mg.strokeStyle = 'rgba(232,184,74,.65)'; mg.lineWidth = 1.8;
      mg.beginPath(); mg.arc(x,y,8.5,0,6.28); mg.stroke();
    }
    mg.font = visited || active || selected === i ? '700 11px Georgia, serif' : 'italic 10px Georgia, serif';
    mg.fillStyle = '#332112';
    const left = x+8+mg.measureText(st.name).width > mw-8;
    mg.textAlign = left ? 'right' : 'left';
    const tx = left ? x-8 : x+8;
    mg.strokeStyle = '#e9d2a3'; mg.lineWidth = 2.4; mg.lineJoin = 'round';
    mg.strokeText(st.name,tx,y+3);
    mg.fillText(st.name,tx,y+3);
  });

  // Moses.
  mg.fillStyle = '#f6e9d0';
  mg.beginPath(); mg.arc(mx(px),my(py),3.5,0,6.28); mg.fill();
  mg.strokeStyle = '#2a1a10'; mg.lineWidth = 1.4; mg.stroke();

  // Progress note, bottom-left.
  mg.fillStyle = 'rgba(42,26,16,.8)'; mg.font = '600 9.5px Cinzel, Georgia, serif'; mg.textAlign = 'left';
  mg.fillText(state.visited.size + ' of ' + STATIONS.length + ' stations reached', inset+12, mh-12);
  return pins;
}

function renderJourneyStations(box = $('journeyStations'), interactive = false, selected = null){
  if (!box) return;
  const dest = currentStation();
  box.innerHTML = STATIONS.map((st,i) => {
    const visited = state.visited.has(i);
    const next = dest && dest.id === st.id;
    const cls = visited ? 'is-visited' : next ? 'is-next' : 'is-ahead';
    const status = visited ? 'Blessing received' : next ? 'The pillar waits here' : 'Still ahead';
    const tag = interactive ? 'button' : 'div';
    const action = interactive ? ` type="button" data-route-station="${i}" aria-pressed="${selected === i}"` : '';
    return `<${tag} class="jm-row ${cls}"${action}><b>${st.name}</b><span class="jm-scripture">${st.scripture}</span>` +
      `<span class="jm-status">${status}</span></${tag}>`;
  }).join('');
}
function closeAbout(){
  $('aboutOverlay').classList.remove('open');
  if (state.mode === 'about') state.mode = 'playing';
}
const SETTINGS_TABS = ['access','controls','data','credits'];
let settingsTab = 'access';
function selectSettingsTab(id){
  if (!SETTINGS_TABS.includes(id)) id = 'access';
  settingsTab = id;
  for (const t of SETTINGS_TABS){
    const btn = document.querySelector(`[data-settings-tab="${t}"]`);
    const panel = $('settingsPanel-' + t);
    if (btn) btn.setAttribute('aria-selected', t === id ? 'true' : 'false');
    if (panel) panel.hidden = t !== id;
  }
}
function openSettings(){
  if (state.trial) return;
  state.settingsReturn = state.mode === 'menu' ? 'menu' : 'playing';
  state.mode = 'settings';
  $('pauseOverlay').classList.remove('open');
  updateSettingsUI();
  keymapListening = null;
  renderKeymapUI();
  selectSettingsTab(settingsTab || 'access');
  $('settingsOverlay').classList.add('open');
}
function closeSettings(){
  keymapListening = null;
  $('settingsOverlay').classList.remove('open');
  if (state.mode === 'settings') state.mode = state.settingsReturn || 'playing';
}
function openControls(){
  if (state.trial) return;
  state.controlsReturn = ['menu','paused','settings','playing','camp'].includes(state.mode) ? state.mode : 'playing';
  state.mode = 'controls';
  $('pauseOverlay').classList.remove('open');
  $('settingsOverlay').classList.remove('open');
  $('controlsOverlay').classList.add('open');
}
function closeControls(){
  $('controlsOverlay').classList.remove('open');
  if (state.mode === 'controls'){
    const back = state.controlsReturn || 'playing';
    state.mode = back;
    if (back === 'settings') $('settingsOverlay').classList.add('open');
    else if (back === 'paused') $('pauseOverlay').classList.add('open');
  }
}
function openCredits(){
  if (state.mode !== 'playing' && state.mode !== 'menu' && state.mode !== 'paused' && state.mode !== 'settings') return;
  state.creditsReturn = state.mode;
  state.mode = 'credits';
  updateMusicToggle();
  $('settingsOverlay').classList.remove('open');
  $('creditsOverlay').classList.add('open');
}
function closeCredits(){
  $('creditsOverlay').classList.remove('open');
  if (state.mode === 'credits'){
    const back = state.creditsReturn || 'playing';
    state.mode = back;
    if (back === 'settings') $('settingsOverlay').classList.add('open');
  }
}

function openMap(purpose = 'journey'){
  if (state.mode !== 'playing') return;
  if (purpose === 'attack' && preparePracticeRaiderCamps()) saveGame();
  if (typeof playSfx === 'function') playSfx('ui');
  // Re-opening with the same purpose keeps the reader's place; changing
  // purpose (map button -> Attack) jumps to the matching folder.
  const keepSelection = mapPurpose === purpose && mapSelection &&
    (purpose === 'journey' ? mapRegion === 'route' : mapRegion === 'wilderness');
  mapPurpose = purpose;
  state.mode = 'map';
  mapPassageInquiry = null;
  mapFoeInquiry = null;
  mapLoreOpen = null;
  $('mapOverlay').classList.add('open');
  if (!keepSelection && mapPurpose !== 'attack' && mapRegion !== 'wilderness'){ selectMapRegion('wilderness'); return; }
  if (!keepSelection && mapPurpose === 'attack'){
    selectMapRegion('wilderness');
    const camp = foeCamps[0];
    mapSelection = camp ? {kind:'foe', i:0, id:camp.id} : null;
    renderMapNavigation(); renderMapInfo(); drawMap();
    return;
  }
  renderMapNavigation(); renderMapInfo(); drawMap();
}
function closeMap(){
  $('mapOverlay').classList.remove('open');
  if (state.mode === 'map') state.mode = 'playing';
  updateHud(true);
}

function endGame(win, reason){
  if (state.mode === 'end') return;
  state.mode = 'end';
  state.endShown = true;
  $('endKicker').textContent = win ? 'Deuteronomy 34:1-4' : 'The wilderness';
  $('endTitle').textContent = win ? 'The Promised Land in sight' : 'The journey ends';
  $('endReason').textContent = reason;
  const reached = state.visited.size;
  $('endStats').innerHTML = `
    <div><b>${yearOfMonth()}</b>Year</div>
    <div><b>${monthOfYear()}/12</b>Month</div>
    <div><b>${reached}/8</b>Stations</div>
    <div><b>${Math.round(state.faith)}%</b>Faith</div>
    <div><b>${state.score}</b>Renown</div>`;
  $('endOverlay').classList.add('open');
  $('menuOverlay').classList.remove('open');
  $('campOverlay').classList.remove('open');
  $('reportOverlay').classList.remove('open');
  $('eventOverlay').classList.remove('open');
  $('eventOverlay').classList.remove('open');
  $('raidOverlay').classList.remove('open');
  $('settingsOverlay').classList.remove('open');
  $('tutorialPanel').hidden = true;
  state.tutorialStep = -1;
  playSfx(win ? 'coins' : 'over', 0.5);
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_BACKUP_KEY); } catch (_) {}
}

