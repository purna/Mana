# MANNA — Forty Years in the Wilderness

An Exodus-inspired survival, settlement-management and campaign game. Lead the Israelites through the wilderness under Moses, sustain and grow the people and flocks, manage resources and weekly work, defend the camp, resolve disputes, and complete the journey to take possession of the Holy Land. The published game is the Three.js/WebGL isometric implementation in this folder.

### Colony-sim slice

- 28 visible citizen agents with traits (greedy, lazy, murmurer, devout, ordinary) gather manna and acacia wood, deposit stores, hoard, murmur, fall sick and can be counselled.
- Faith drives an obedience ladder: Optimal Order → Growing Unrest → Secret Idolatry → Open Rebellion.
- Hoarded manna rots at midnight, breeding disease and feeding Golden Calf progress.
- Build tents, sentry posts and watchtowers from acacia wood; sentries damage and deter raiders, while watchtowers provide heavy ranged defense.
- Open the **Camp** panel with `C` for population, traits, stores, construction and defense.
- The isometric world uses the current Three.js/WebGL engine; do not restore the removed legacy tilemap renderer.

The game retains three connected interfaces over one campaign:

1. **Camp layout and placement** — arrange tents, Tabernacle area, sentry posts and watchtowers.
2. **People and jobs** — manage tribes, stores and civilian work assignments. The target design makes weekly job allocation the main management turn.
3. **Play as Moses** — explore the world, follow the Pillar of Cloud/Fire, consult with God and people, and take part in story events.

Military Muster remains separate from civilian job allocation.

## Play

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Time and pressure

The agreed direction is to make **one week the main management turn**. Each week the player reviews the camp, assigns people to jobs, prepares through the Moses/camp interfaces, resolves production and consumption, and receives a report. Months and years remain campaign milestones. The initial calendar proposal is four weeks per month (48 weeks per year), configurable and subject to pacing tests. Existing month/year triggers must be mapped carefully rather than discarded.

The weekly cycle will coordinate population, flocks, food, water, wood, stone, wellbeing, faith, order, work rotation and defence. A camp condition track reaching zero ends the campaign. See [the source of truth](../docs/SOURCE_OF_TRUTH.md) and [implementation plan](../docs/IMPLEMENTATION_PLAN.md).

## Story events

The journey includes scripted Moses events: striking the rock at Rephidim, receiving the Ten Commandments at Mount Sinai, confronting or interceding over the Golden Calf, and the final crossing of the Jordan into Israel from the Plains of Moab.

## Controls

| Input | Action |
|---|---|
| `WASD` / arrow keys | Walk screen-relative |
| `Shift` | Run (drains stamina) |
| `F` | Eat manna from the basket |
| `R` | Drink from the waterskin |
| `E` | Draw water, warm at the fire, gather acacia wood, counsel a citizen, or trade |
| `C` | Open the Camp panel |
| `M` | Open the explored wilderness map |
| `Esc` | Pause |
| Mouse / touch | Click/tap to walk |
| `i` / ♫ | About / Credits and music toggle |

## Terrain pilot: Wadi Rum, Jordan

The game streams **1 km terrain sections** around Moses. Each section is one game tile and is populated with sandstone massifs, carved dry wadis, date palms, acacias, tamarisk, desert shrubs, boulders and layered rock outcrops.

- Default region: Wadi Rum, Jordan (`29.5765 N, 35.4207 E`), set in `js/config.js` → `terrain.real.region`.
- `terrain.real.provider: 'auto'` tries public Mapzen Terrarium / SRTM elevation tiles from AWS Open Data. If the network/CORS blocks them, it falls back to a deterministic Wadi Rum terrain model.
- The first 3×3 section ring is loaded before the camp, stations and player are placed.
- Change `provider` to `'procedural'` to force the offline model, or to `'terrarium'` to require real elevation.

### Explored map, real basemap and JSON sections

- Every 1 km section is stored as a JSON-serializable record in IndexedDB via localForage (`MannaTerrain/tiles`).
- Sections load from that cache instantly; if absent, the game tries real DEM, then saves the generated Wadi Rum fallback.
- The map panel (`M`) reveals explored sections. Explored sections use Esri World Imagery; unknown sections stay under fog of war.
- Progress, explored sections and terrain records are saved automatically in IndexedDB; manual save remains available from the pause menu.

## The journey

- The forty-year Exodus campaign retains its eight stations: the Red Sea Shore, Marah, Elim, the Wilderness of Sin, Rephidim, Mount Sinai, Kadesh-Barnea and the Plains of Moab.
- The Pillar of Cloud and Fire guides the camp between stations.
- **Survive and sustain the camp:** manage wellbeing, food, water, warmth, stamina and faith while supporting the needs of the people and flocks.
- **The weekly management direction:** allocate workers to manna/quail, water, wood, stone, watch and rest; months and years remain milestones.
- **Win** by completing the journey and taking possession of the Holy Land before the fortieth-year deadline. The target camp condition tracks are health, hunger, thirst, faith and order; any reaching zero ends the campaign.

## Key files

| Path | Purpose |
|---|---|
| `index.html` | Isometric game, HUD, map, camp, story and menu overlays |
| `js/` | Game logic and supporting modules |
| `js/Game.js` | Main loop, survival, campaign time, actions and win/loss |
| `js/JourneyManager.js` | 40-year campaign, stations, pillar target and compass |
| `js/PillarManager.js` | Pillar of Cloud & Fire visuals |
| `js/TerrainStreamer.js` | 1 km terrain streaming and Wadi Rum terrain model |
| `js/TerrainStore.js` | JSON-serializable terrain cache |
| `js/MapManager.js` | Explored sections, satellite basemap and fog of war |
| `js/SceneManager.js` | Landmarks, stations, camp and pickups |
| `js/PlayerManager.js` | Moses movement, sprint/stamina and collisions |
| `js/GameState.js` | Persisted state and journey defaults |
| `js/config.js` | Survival tuning and station data |
| `js/UIManager.js` | HUD, vitals, compass, story and management panels |
| `js/tribes.json` | Tribe and household tuning |
| `assets/audio/` | Music, SFX and credits |

## Verification

```bash
npm run build
npm test
```

`npm test` runs the Node regression suite. Manual browser smoke tests are listed in `TESTING.md`.
