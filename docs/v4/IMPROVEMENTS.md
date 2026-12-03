# MANNA — Improvements

## Completed in the Exodus overhaul

- [x] **PWA update prompt**: updated builds wait behind a Reload banner.
- [x] **Resource-flight feedback**: gathered manna and wood visibly arc to camp stores.
- [x] **Layout editor polish**: half-tile snapping, footprint previews, undo/redo.
- [x] **Raid scout intel**: approach quadrants, exposed marking, expected losses and coverage.
- [x] **Determinism tests**: terrain replay, save/load round-trips and centralised raid rolls.
- [x] **40-year campaign loop**: eight stations, year tracking, Pillar guidance, blessings and ending.
- [x] **Pillar of Cloud & Fire**: day/night visual and movement between stations.
- [x] **Survival layer**: wellbeing, fed, water, warmth, stamina and faith.
- [x] **Living camp**: citizen crowd, tents, fire and market stalls.
- [x] **1 km terrain streaming**: Wadi Rum pilot and deterministic fallback.
- [x] **Rocks and stone gathering**: finite boulder nodes and stone for construction.
- [x] **Tribal quarters and Tabernacle**: twelve-tribe layout and central sacred area.
- [x] **Camp migration**: pack/re-pitch when an area is harvested out.
- [x] **Army and named battles**: war council, deterministic outcomes, spoils and casualties.
- [x] **Weekly watch**: defences are returned to the watch store at the weekly boundary for re-placement.
- [x] **Isometric WebGL world**: Three.js orthographic camera and screen-to-world targeting.
- [x] **Muster redesign**: tribe overview and troop-role deployment.
- [x] **Judgement test bench**: City Gate verdict feedback wired to a test journey model.

## Next (weekly campaign gameplay)

- [ ] **Weekly campaign turn**: make workforce allocation and camp resolution the main management cycle; retain month/year milestones, weekly watch and month-end raid hooks.
- [ ] **Shared camp condition**: camp-wide health, hunger, thirst, faith and order tracks; zero in any track ends the campaign with an explanation.
- [ ] **Civilian workforce management**: assign people to manna/quail, water, wood, stone, watch and rest; distinguish this from military Muster.
- [ ] **Work rotation and fatigue**: repeated heavy work raises fatigue/unhappiness; rotation and rest improve recovery and order.
- [ ] **Population and flock growth**: connect weekly growth/decline to stores, camp condition, workload, raids and resource demand.
- [ ] **Judgement integration**: connect citizen disputes and City Gate verdicts to shared faith and order.
- [ ] **Holy Land objective**: validate final campaign flow as taking possession of the Holy Land before the year-40 deadline.

## Next (terrain)

- [ ] More pilot regions: AlUla/Hegra, Sinai, Petra/Dana and Yemen highlands.
- [ ] Higher-resolution regional elevation data where available.
- [ ] Wadi hydrology, satellite-derived ground colour and rock/stratigraphy textures.
- [ ] Smooth real-DEM updates for sections loaded after the player arrives.

## Next (UX / accessibility)

- [ ] Onboarding checklist for the first station with contextual tips.
- [ ] Minimap / route line in addition to the compass.
- [ ] Reduced-motion option for the pillar, stars and camp bob.
- [ ] Screen-reader labels for vitals and compass; colour-independent status text.
- [ ] Separate music/SFX sliders with persistence.

## Next (visuals / technical)

- [ ] Runtime GLB integration for character, tents, trees and landmarks; keep procedural fallbacks.
- [ ] Walk animation polish: staff planting, robe sway and dust timing.
- [ ] Instancing/LOD for station stones, palms and rocks on mobile.
- [ ] Automated browser smoke test once preview automation is reliable.
- [ ] Performance budget for camp crowd and station scenes on low-end devices.
