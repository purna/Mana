# Manna Collector — Implementation Plan

**Companion to:** `SOURCE_OF_TRUTH.md`  
**Updated:** 2 December 2026  
**Purpose:** Turn the approved campaign direction into a safe, testable implementation sequence.

## Guiding rule

Do not try to build every campaign feature on top of the old daily loop at once. First establish a reliable weekly simulation model, then add the systems that feed it. Keep the old prototype playable until the new campaign loop can run end-to-end.

## Phase 0 — Repository and code audit

- [ ] Confirm the active repository, default branch and active playable entry point.
- [ ] Identify which files are current and which are historical prototypes.
- [ ] Map existing game state, save format, UI screens and tests.
- [ ] Inventory reusable Three.js terrain, landmarks, weather, audio, effects and controls.
- [ ] Identify legacy daily timer, market, silver, household quota and individual health dependencies.
- [ ] Produce a short architecture map and migration notes.
- [ ] Record the actual implementation status in the source of truth.

**Exit condition:** the team can identify the authoritative game entry point and state ownership without guessing.

## Phase 1 — Weekly simulation foundation

Implement a deterministic weekly resolution model before adding elaborate visuals.

- [ ] Add campaign week, current location and campaign phase.
- [ ] Add community state: population, flocks, health, food security, water security, faith and order.
- [ ] Add resource stocks: food, water, wood, stone and possessions.
- [ ] Define weekly consumption from population and flock counts.
- [ ] Define score clamps, warning thresholds and zero-score game over.
- [ ] Add a weekly report that explains every state change.
- [ ] Add save/load migration and round-trip tests.

**Exit condition:** a test can advance several weeks without rendering the 3D world and produce predictable, explainable state changes.

## Phase 2 — Workforce and gathering

- [ ] Build assignment UI for food, water, wood, stone and watch.
- [ ] Enforce workforce accounting: no person can be assigned twice.
- [ ] Calculate expected weekly output from workers and local availability.
- [ ] Add location-dependent resource capacity/depletion.
- [ ] Add assignment repetition and rotation/fairness effects.
- [ ] Add under-gathering and over-gathering consequences.
- [ ] Preview output and consumption before committing a week.
- [ ] Add tests for assignment totals, output, depletion, rotation and shortages.

**Exit condition:** the player can plan and resolve a week using assignments alone, with meaningful trade-offs.

## Phase 3 — Community growth and judgement

- [ ] Implement population growth conditions.
- [ ] Implement flock growth and upkeep.
- [ ] Ensure growth increases future food/water demand.
- [ ] Add judgement cases with evidence/context and clear outcomes.
- [ ] Connect poor judgements and unresolved issues to order/unrest.
- [ ] Add tests for growth, upkeep, judgement outcomes and order changes.

**Exit condition:** stable leadership and sustainable resource planning create visible long-term growth; poor management creates understandable decline.

## Phase 4 — Camp construction and raiders

- [ ] Add buildable sentry points and watchtowers.
- [ ] Spend wood/stone on construction; stockpiles alone do not count as defence.
- [ ] Connect watch assignments and structures to camp protection.
- [ ] Add raider threat and attack resolution.
- [ ] Add losses to resources, people, flocks and structures as appropriate.
- [ ] Add player-initiated raids to recover possessions.
- [ ] Explain attack/raid outcomes and test their calculations.

**Exit condition:** defence investment and watch staffing measurably reduce risk; raiding is a deliberate risk/reward choice.

## Phase 5 — Journey map and migration

- [ ] Define campaign locations and their resource profiles.
- [ ] Define the location timeline and battle/event markers.
- [ ] Add pillar-of-cloud/fire movement state.
- [ ] Add pack-up review and relocation confirmation.
- [ ] Show camp marker transitioning from old location to new location.
- [ ] Apply location changes and resource availability.
- [ ] Handle structures and possessions left behind or carried.
- [ ] Test location transitions and save/load during each transition.

**Exit condition:** the player can follow a multi-location route and understand why each move is required.

## Phase 6 — Tribal battles and victory

- [ ] Define each battle's minimum population and faith requirement.
- [ ] Ensure fighters are removed from worker/guard assignments for the battle resolution.
- [ ] Add battle readiness preview and outcome explanation.
- [ ] Connect victories/defeats to the campaign timeline.
- [ ] Define recoverable defeat versus campaign-ending defeat.
- [ ] Implement final Holy Land possession objective.
- [ ] Add complete victory and defeat summaries.
- [ ] Test a complete campaign path.

**Exit condition:** a player can reach the final location, meet the requirements, win the final challenge and receive a clear victory state.

## Phase 7 — UX, balance and release

- [ ] Replace the old individual survival HUD with a community overview.
- [ ] Add weekly review, worker assignment, judgement, defence, map and battle screens.
- [ ] Add contextual help and clear warnings before irreversible decisions.
- [ ] Playtest short and long campaigns; tune output, consumption, growth and threat curves.
- [ ] Test desktop, tablet and mobile layouts.
- [ ] Verify save migration from any retained legacy save format.
- [ ] Update README, screenshots, controls/help and release notes.

**Exit condition:** the full campaign is understandable, balanced enough for a public prototype and verified on target devices.

## First vertical slice

Build this before implementing the entire campaign:

1. Start at the first location with a small population and flock.
2. Assign workers to food, water, wood, stone and watch.
3. Preview and resolve one week.
4. Show consumption, score changes and population/flock changes.
5. Resolve one judgement that can improve or damage order.
6. Trigger one simple raider threat and show how watch/defence changes the outcome.
7. Move the camp to a second location using a map transition.

This vertical slice validates the central management loop before battles and the full journey are built.

## Decisions to settle during implementation

These are deliberately not invented as fixed rules in the source of truth:

- Exact starting population and flock size.
- Exact resource output per worker and weekly consumption per person/animal.
- Whether condition scores are independent or derived from stock coverage.
- Exact population and flock growth formula.
- How many weeks an assignment can repeat before unhappiness rises.
- Whether workers have individual identities or are represented as population groups.
- Judgement case structure and whether multiple outcomes can be defensible.
- Raid and battle resolution formulas.
- Campaign location list and which locations contain battles.
- What can be carried when the camp moves and what is abandoned.
- Minimum population and faith values for each battle.
- Whether a lost battle can be retried or requires a different route.

Record each decision in `SOURCE_OF_TRUTH.md` when agreed, with tests for its implementation.
