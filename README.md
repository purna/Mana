# MANNA — Forty Years in the Wilderness

An Exodus-inspired wilderness survival, settlement-management and campaign game. Lead the Israelites through the wilderness under Moses, sustain and grow the people and flocks, manage resources, defend the camp and complete the journey to take possession of the Holy Land.

## Current version — v4 (live)

`v4/` is the **live game**. GitHub Pages publishes the active implementation from `v4/`:

- **Play:** https://purna.github.io/Mana/
- **Source:** [v4/](v4/)
- **Feature inventory:** [v4/FEATURES.md](v4/FEATURES.md)
- **Product source of truth:** [docs/SOURCE_OF_TRUTH.md](docs/SOURCE_OF_TRUTH.md)
- **Weekly campaign implementation plan:** [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)

### What v4 is

A Three.js/WebGL isometric edition with three connected ways to play over one campaign state:

1. **Camp layout** — arrange tents, tribal quarters, the Tabernacle area, sentries and watchtowers in the isometric world.
2. **People and work** — manage tribes, stores and the camp workforce; the target design makes weekly job assignments the main management turn.
3. **Play as Moses** — explore the world, follow the Pillar of Cloud/Fire, consult with God and people, and take part in story events.

Designed around weekly management turns with month and year milestones, shared camp condition tracks (health, hunger, thirst, faith, order/peace), judgement of the people, raider defence, camp migration and named battles — See [docs/SOURCE_OF_TRUTH.md](docs/SOURCE_OF_TRUTH.md) for the full direction and [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the implementation status.

Military Muster is separate from civilian job allocation.

### v4 development

```bash
cd v4
npm install
npm run dev      # http://localhost:5173
npm test
npm run build
```

The Pages build workflow runs `npm run build:pages`, which builds `v4/` and publishes its output.

## Historical versions

- `v1/` — the original Three.js game: Moses, the Pillar of Cloud/Fire, manna, water, stations, camp, market and survival systems.
- `v2/` — the isometric edition prototype, built as a self-contained 2D canvas game with a parchment HUD, twelve tribe population/livestock stats, a colony-sim slice, building and night raids.

- `v3/` — the previous live build, superseded by `v4/`; retained for reference only.

All are retained for reference only; do not assume they are the live build.
