# MANNA — Forty Years in the Wilderness

An Exodus-inspired wilderness survival, settlement-management and campaign game. Lead the Israelites through the wilderness under Moses, sustain and grow the people and flocks, manage resources, defend the camp and complete the journey to take possession of the Holy Land.

## Live version

GitHub Pages publishes the active implementation from `v4/`:

- Play: https://purna.github.io/Mana/
- Source: [v4/](v4/)
- Feature inventory: [v4/FEATURES.md](v4/FEATURES.md)
- Product source of truth: [docs/SOURCE_OF_TRUTH.md](docs/SOURCE_OF_TRUTH.md)
- Weekly campaign implementation plan: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)

## Gameplay interfaces

The game retains three connected interfaces over one campaign state:

1. **Camp layout:** arrange tents, Tabernacle area, sentries and watchtowers in the isometric world.
2. **People and work:** manage tribes, stores and the civilian workforce; the target design makes weekly job assignments the main management turn.
3. **Play as Moses:** explore the world, follow the Pillar of Cloud/Fire, consult with God and people, and take part in story events.

Military Muster is separate from civilian job allocation.

## Time and campaign

The agreed design uses weekly management turns, with months and years retained as campaign milestones. The initial calendar proposal is four weeks per month (48 weeks per campaign year), configurable for pacing. The existing eight-station, forty-year Exodus journey and named battles are to be preserved.

## Development

The Pages build workflow runs `npm run build:pages`, which builds `v4/` and publishes its output.

For local development:

```bash
cd v4
npm install
npm run dev
npm test
npm run build
```

## Documentation layout

- `SOURCE_OF_TRUTH.md` — the current product direction (weekly campaign).
- `IMPLEMENTATION_PLAN.md` — the phased implementation plan.
- `v4/` — docs for the active v4 build (feature addendum, improvements, README).
- `archive/` — superseded documentation retained for reference only:
  - `SOURCE_OF_TRUTH-2026-07-14.md` — the July daily/solo-wanderer design.
  - `2026-12-02-weekly-campaign-docs/` — earlier drafts of the weekly-campaign direction, the pre-campaign design notes (`GAME_DESIGN`, wilderness economy, mana migration) and the library integration plan items (Item 1–18). None of these are current; do not implement from them.

Historical implementations in `v1/`, `v2/` and `v3/` are retained for reference; do not assume they are the live build.
