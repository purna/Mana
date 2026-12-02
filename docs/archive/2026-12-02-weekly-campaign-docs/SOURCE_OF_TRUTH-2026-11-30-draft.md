# Manna Collector — A Wilderness Chronicle
## Game Source of Truth

**Updated:** 2 December 2026  
**Product:** Manna Collector — A Wilderness Chronicle  
**Design direction:** Tribal survival, camp management, migration and conquest  
**Status:** New campaign design approved in principle; implementation and balancing remain to be completed.

---

## 1. Purpose and authority

This document defines the intended game direction. It supersedes the previous individual-wanderer survival loop as the target design.

The existing prototype contains a 3D wilderness gathering experience, manna and water systems, weather, faith-related events, a market, and a proposed worker-assignment system. Those existing features are not automatically evidence that the new campaign systems are implemented. Implementation status must be verified against the current code.

Use these status labels throughout project documentation:

- **Implemented:** present in the current source and verified.
- **Partially implemented:** some of the required behaviour exists, but the full feature does not.
- **Planned:** part of the agreed target design but not yet implemented.
- **Open decision:** needs a design choice or playtest before implementation.

If code and this document disagree, record the discrepancy. Do not silently describe planned behaviour as shipped.

## 2. The player promise

**Lead a people through the wilderness, keep the community healthy and faithful, grow its population and flocks, survive threats, follow the pillar of cloud and fire, and ultimately take possession of the Holy Land.**

The player is responsible for the welfare and future of the whole community, not just one character.

The central challenge is balancing immediate survival against long-term growth. Taking too much from the land, assigning people unfairly, making poor judgements, neglecting defence or losing faith can undermine the whole community.

The campaign is a sequence of locations and events. Each move should feel like a meaningful stage in the Exodus journey.

### Core design pillars

1. **Collective survival:** the people must remain healthy, fed, hydrated, faithful and orderly.
2. **Responsible stewardship:** resource gathering must meet needs without exhausting the land or damaging the community.
3. **Leadership and judgement:** the player resolves disputes and crimes; poor decisions cause unrest.
4. **Protection and consequence:** raiders and hostile tribes create pressure that can be addressed through preparation, defence or attack.
5. **Growth and readiness:** population and flocks are strategic assets that must be nurtured before the next challenge.
6. **A purposeful journey:** the pillar of cloud/fire directs the camp through a sequence of locations towards the Holy Land.
7. **A clear ending:** victory comes only after reaching the final location and successfully taking possession of the Holy Land.

## 3. Main campaign loop

The intended game is organised around **weeks** rather than a real-time individual gathering day.

| Phase | Player activity | Main consequences |
|---|---|---|
| 1. Weekly overview | Review population, flocks, health, hunger, thirst, faith, order and available resources | Understand the community's condition |
| 2. Assign workers | Allocate people to manna/quail, water, wood, stone and watch duties | Resources are gathered; workload and morale are affected |
| 3. Resolve judgement | Hear cases involving disputes, crimes and community problems | Correct judgements maintain order; poor judgements create unrest |
| 4. Resolve threats | Respond to raider activity, attacks or opportunities to raid | Defences, losses, recovered possessions and order may change |
| 5. Community reckoning | Consume food and water, apply health and order changes, assess growth | The community enters the next week stronger or weaker |
| 6. Journey decision | Follow the pillar when it moves; prepare and pack the camp | Camp relocates to the next campaign location |
| 7. Tribal battle | When the campaign timeline requires it, assess readiness and fight hostile tribes | Population, faith and preparation determine the chance of victory |
| 8. Continue or end | Continue the journey, recover from setbacks, or claim the final land | Game over if a required community score reaches zero; victory at the Holy Land |

The exact order of threat resolution, judgement and reckoning can be tuned, but all weekly actions must be resolved consistently and explained to the player.

## 4. Community condition and game over

The community has five principal condition scores. Each is visible, understandable and supported by clear reasons for gains and losses.

**Game-over rule:** if any required community condition score reaches zero, the campaign ends. This includes the community's health, hunger/food security, thirst/water security, faith or order/peace score. The UI must explain what failed and what caused it.

Recommended interpretation:

| Score | What it represents | How the player maintains it | Typical causes of decline |
|---|---|---|---|
| Health | Overall physical wellbeing of the people | Adequate food and water, sustainable work, recovery and avoiding disease | Hunger, dehydration, overwork, plague and other harmful events |
| Hunger / food security | Whether the people have enough food | Gather enough manna and quail to meet the weekly requirement | Too little food, failed gathering or excessive population growth without food capacity |
| Thirst / water security | Whether the people have enough water | Gather or secure enough water for the community | Insufficient water, depleted sources or poor allocation |
| Faith | Trust, obedience and spiritual readiness | Faithful leadership, appropriate decisions and responding to events | Poor choices, disobedience, loss of trust and relevant story events |
| Order / peace | Stability, cooperation and willingness to follow leadership | Fair workloads, good judgements, protection and resolving grievances | Raiders, unfair assignments, poor judgements, crime and unresolved unrest |

### Score presentation

- Use a consistent 0–100 scale for each score unless implementation constraints make a different scale necessary.
- Show the current value, a plain-language status and recent reasons for changes.
- Distinguish a resource stock from a community condition score. For example, a water stock is not itself the thirst score.
- Avoid hidden penalties. A weekly report should state exactly why each score changed.
- Zero is a campaign-ending threshold, not merely a warning.

**Open balance decision:** whether the five scores are independent or whether hunger and thirst are derived from resource coverage. The preferred design is to display them as distinct community condition scores, with food and water stocks feeding their weekly calculation.

## 5. Resources and worker assignments

At the start of each week, the player assigns available people to jobs. Assignments determine what the community gathers and how safely it operates.

### Jobs

| Assignment | Output / purpose | Main trade-off |
|---|---|---|
| Food gatherers | Collect manna and quail | Too few means hunger; excessive gathering or poor handling can harm health or waste resources |
| Water collectors | Collect water | Too few means thirst; water availability may vary by location |
| Wood collectors | Collect wood for camp structures and repairs | More wood supports defence and settlement, but workers are not available elsewhere |
| Stone collectors | Collect stone for stronger structures and fortifications | Stone supports durable protection and construction |
| Watch / sentry | Guard the camp, patrol approaches and man watch positions | Fewer raider losses, but fewer people gathering resources |

The player can change assignments each week.

### Workload variety and fairness

- Repeating the same assignments for the same people for too long should make them unhappy.
- Rotating assignments helps maintain satisfaction and order.
- The system should show who is assigned to each role and make reassignment straightforward.
- The game should communicate the effect of an assignment before the week is committed.
- Assignment changes should be resolved at a clear weekly boundary.

### Sustainable gathering

Gathering must balance need, supply and the land's capacity.

- **Under-gathering:** the community does not receive enough food or water, reducing food/water security and eventually health.
- **Over-gathering:** excessive or unsustainable collection can make people unhealthy, damage wellbeing or waste resources. The exact consequence depends on resource type and should be explained.
- **Appropriate gathering:** meets expected consumption while leaving the community able to work, defend itself and grow.
- Resource availability is location-dependent. A camp may need to move when water or wood becomes scarce.

The player should receive a forecast of expected weekly consumption and estimated output before confirming assignments.

### Population and workforce

The total population is the pool from which workers, sentries and battle forces are drawn. Do not allow the same person to be counted in two assignments during the same week or battle.

The UI should show:
- Total population.
- People available for assignment.
- People assigned to each job.
- People unavailable or recovering, if that system is introduced.
- Population change during the previous week.

**Open decision:** exact worker production rates, assignment caps, whether workers have individual identities/traits, and how much output varies by location.

## 6. Food, water and community growth

### Food

Manna and quail are the community's food sources.

Food gathering must be compared with the amount needed to feed the current population for the week. Population growth should increase future food requirements, so growth is valuable but creates additional responsibility.

### Water

Water must be collected and stored for community use. Water availability depends on the current location and may become a reason to move.

### Population growth

The campaign objective requires the player to grow the population. Growth should be a deliberate outcome of maintaining a healthy, stable community rather than an automatic reward every week.

**Planned design:** sustained adequate food, water, health, faith and order create the conditions for population growth. Poor conditions should slow or prevent growth. Exact growth rates and any additional mechanics (families, births, newcomers or events) remain open for design.

### Flock growth

Flocks are a second growth objective and a strategic resource. They should grow when properly maintained and should be vulnerable to shortages, raiders and other relevant events.

Flocks may provide food or other campaign benefits, but the exact relationship between livestock, quail and food production must be specified before implementation. Do not treat gathered quail and owned flocks as the same resource without an explicit rule.

### Growth trade-off

The player should not be able to grow population and flocks without limit. More people and animals increase demand for food, water, space and protection. Growth without preparation can push the community towards failure.

## 7. Judgement, crime and unrest

The player acts as the community's leader and judge.

Cases arise from issues and crimes within the camp. The player reviews the situation and delivers a judgement.

- A fair and appropriate judgement supports order and confidence in leadership.
- A wrong, unfair or poorly considered judgement creates unrest.
- Unresolved problems may worsen over time.
- Judgements should present enough evidence or testimony for the player to make an informed decision.
- The result should explain why the judgement was considered appropriate or harmful.

**Open decision:** whether cases have one correct answer, several defensible outcomes, or a mix. The design should avoid arbitrary punishment: consequences must be foreshadowed and explained.

## 8. Raiders, defence and recovering possessions

Raiders threaten the camp, its people, resources and flocks.

### Defence

The player protects the camp by assigning watch personnel and constructing defensive positions.

| Defence measure | Requirement | Purpose |
|---|---|---|
| Sentry point | Watch personnel; basic materials if needed | Detect or deter threats at key approaches |
| Watchtower | Wood and stone, plus construction time/workers | Improve visibility and defensive coverage |
| Camp watch | People assigned to watch | Respond to threats and reduce vulnerability |

Defensive capability depends on the amount of wood and stone collected, the structures actually built, their placement and the number of people assigned to guard duty.

A stockpile of materials alone should not count as a completed defence structure.

### Raider attacks

Attacks should be influenced by the camp's preparedness. The player should be able to understand why an attack succeeded or failed.

Possible consequences include:
- Loss of possessions or stored resources.
- Losses among people or flocks.
- Reduced order and confidence.
- Damage to camp structures.

### Raiding

The player can choose to attack raiders to recover stolen possessions.

A raid is a risk-bearing operation. Its outcome should depend on the people committed, their readiness and the strength of the target. A failed raid may cause losses or unrest.

**Open decision:** whether raids are a separate tactical encounter or a campaign resolution based on comparative strength. The initial implementation should favour a clear, readable resolution rather than requiring a large real-time combat system.

## 9. The journey, map and pillar of cloud/fire

The campaign follows a sequence of locations. The pillar of cloud/fire indicates when the people should move.

### Movement between locations

- When the pillar moves, the player must prepare the camp and relocate.
- Movement should be a simple transition, not a continuous animated migration simulation.
- The map should show the camp's current location and its destination.
- On confirmation, show the camp marker moving from the current location to the next location, then update the active location.
- The journey timeline should show completed, current and upcoming locations.
- Each location can have different resources, threats, events and campaign battles.

### Reasons to move

The camp may need to move because:
- The pillar has moved and the journey must continue.
- Water has run out or become insufficient.
- Nearby wood or other essential resources are depleted.
- A campaign event requires travel.

The pillar's instruction takes precedence over treating a location as a permanent base. Resource depletion can create pressure to prepare for the next move.

### Packing and relocation

Before moving, the player should be shown:
- Current population and flock totals.
- Resources being carried.
- Any possessions at risk of being abandoned.
- The next location and known dangers.
- Whether the camp is sufficiently prepared to travel.

**Open decision:** what happens to buildings and defensive structures when the camp moves. The default assumption is that temporary structures are left behind unless the game explicitly allows dismantling and carrying materials.

## 10. Tribal battles and campaign timeline

The map timeline links locations to major encounters with other tribes.

Battles are campaign milestones, not random unrelated encounters.

### Readiness

A minimum population is required for each battle. The required size should be shown on the timeline before the player commits.

Battle readiness should consider:
- Population available to fight.
- Faith.
- Community health and order.
- Relevant equipment, supplies or defensive preparation if those systems are implemented.

The player must not be able to send the same people to gather, guard the camp and fight in the same resolution.

### Battle outcomes

- Meeting the minimum population is a prerequisite, not necessarily an automatic victory.
- Faith is essential: low faith prevents the player from entering a battle or taking possession of the Holy Land.
- Preparation and strength should influence the outcome.
- A loss should have understandable consequences and, where appropriate, allow recovery before another attempt.
- Battle results should update the campaign map/timeline and explain the outcome.

**Open decision:** exact battle formula, whether battles are deterministic or contain controlled uncertainty, and whether defeat is recoverable or ends the campaign.

## 11. Victory and defeat

### Victory

The player wins when all of the following are true:

1. The campaign reaches the final location.
2. The community has grown sufficiently to meet the final challenge.
3. Faith is high enough to proceed.
4. The final battle or possession objective is completed.
5. The people successfully take possession of the Holy Land.

Reaching the final map location alone is not victory.

### Defeat

The campaign ends if any required community condition score reaches zero.

A battle or raid may cause serious setbacks, but should only cause immediate game over if it triggers one of the defined defeat conditions or an explicitly designed campaign-ending event.

The game-over screen should explain the cause and provide a campaign summary.

## 12. Warmth, weather and shelter

**Decision: do not add warmth as a separate community score or worker assignment in the initial version.**

The setting is a wilderness journey, but the current core loop already asks the player to manage health, food, water, faith and order. A separate warmth meter risks adding complexity without strengthening the main strategic decisions.

Weather can remain as a situational event:
- Heat can increase water consumption.
- Cold or severe weather, if used at a particular location, can create a temporary health or shelter challenge.
- Shelter can mitigate relevant weather effects.

Do not add a permanent warmth bar unless playtesting demonstrates that temperature creates a distinct, meaningful decision that cannot be represented through health, water or shelter.

## 13. Map, interface and feedback

The interface should prioritise the community overview.

The main HUD should show:
- Population and flock count.
- Health, food security, water security, faith and order.
- Food, water, wood and stone stocks.
- Current location and next destination.
- Current week and next campaign event.
- Available workers and their assignments.

Use clear warnings when a score is at risk. Each weekly report should show:
- Resources gathered and consumed.
- Population and flock changes.
- Condition-score changes and their causes.
- Judgement outcomes.
- Raider activity and defensive results.
- Whether the camp must prepare to move.
- Progress towards the next battle.

The map should communicate the whole journey, not just the local camp. It should show the timeline, location sequence, battle markers and current progress towards the Holy Land.

## 14. Technical and implementation guidance

The current prototype's existing code ownership and architecture should be audited before refactoring. Do not assume the older daily gathering, market and individual-player systems can simply be relabelled as weekly campaign systems.

Recommended logical systems (names are suggestions, not a mandate to create duplicate managers):

- **CampaignState:** week, current location, journey timeline, battle progress and campaign outcome.
- **CommunityState:** population, flocks and condition scores.
- **ResourceState:** food, water, wood, stone and possessions.
- **WorkforceSystem:** weekly worker assignments, output and rotation/fairness.
- **ConsumptionSystem:** weekly food/water demand and health consequences.
- **JudgementSystem:** cases, decisions and order consequences.
- **RaidSystem:** detection, defence, attacks, losses and recovery raids.
- **JourneySystem:** pillar movement, packing and location transitions.
- **BattleSystem:** readiness checks, battle resolution and timeline updates.
- **SaveSystem:** versioned persistence of the full campaign.

Keep balance values in data/configuration where practical. Use deterministic, testable weekly resolution functions. Save all campaign-critical state, including assignments, location resources, structures, scores, flocks, population, event state and timeline progress.

## 15. Acceptance criteria

The campaign direction is not considered implemented until the following can be demonstrated in a playable build.

### Survival and community
- [ ] Population and flock counts are visible and persist.
- [ ] Health, hunger/food security, thirst/water security, faith and order are visible.
- [ ] A zero score triggers game over with a clear reason.
- [ ] Weekly food and water consumption are calculated from the community size.
- [ ] Population and flock growth respond to community conditions.

### Worker assignments
- [ ] The player assigns workers to food, water, wood, stone and watch.
- [ ] The available workforce cannot be double-counted.
- [ ] Assignments produce resources at a visible, explainable rate.
- [ ] Repeated assignments create unhappiness; rotation helps.
- [ ] Under-gathering creates shortages and over-gathering has visible consequences.
- [ ] Weekly output and consumption are previewed and reported.

### Judgement and order
- [ ] The player can resolve community cases.
- [ ] Judgements affect order in a transparent way.
- [ ] Unresolved issues and poor decisions can cause unrest.

### Raiders and defence
- [ ] The player can build sentry points and watchtowers using wood/stone.
- [ ] Watch assignments contribute to defence.
- [ ] Raiders can attack and cause meaningful consequences.
- [ ] The player can launch a raid to recover possessions.
- [ ] Outcomes explain the effect of preparation and strength.

### Journey and battles
- [ ] The campaign map shows the route and timeline.
- [ ] Pillar movement triggers a clear pack-up and relocation choice.
- [ ] The camp marker visibly transitions between locations.
- [ ] Resource depletion can create a reason to move.
- [ ] Campaign battles are linked to timeline locations.
- [ ] Minimum population and faith requirements are checked before battle.
- [ ] The final Holy Land objective is a playable victory condition.

### Persistence and quality
- [ ] Save/load preserves all campaign-critical state.
- [ ] Automated tests cover weekly resolution, game-over conditions, assignment accounting, judgements, raids, movement and battles.
- [ ] A complete campaign can be played from the first location to victory or defeat.
- [ ] Mobile and desktop layouts remain usable.

## 16. Migration from the previous prototype

The previous source of truth described an individual wanderer collecting manna in a daily timed loop, reserving household food, trading surplus for silver, and managing personal hydration and health. It also documented weather, shelter, faith events and a proposed worker-assignment layer.

The new campaign direction changes the core structure:

| Previous prototype concept | New campaign direction |
|---|---|
| One player character survives each day | The player leads a whole community across a campaign |
| Daily timed gathering | Weekly workforce planning and resolution |
| Household food quota | Community food demand based on population |
| Personal hydration | Community water security |
| Silver market and trading | Resource stockpiles for survival, construction and defence |
| Proposed worker assignment | Core gameplay system |
| Individual health | Community health score |
| Faith as a secondary system | Faith is a core survival and battle requirement |
| No campaign ending | Journey timeline and Holy Land victory |
| No raider campaign | Camp defence, raider attacks and recovery raids |
| No tribal battles | Population-gated campaign battles |

Existing Three.js terrain, landmarks, weather, audio, effects and touch controls may be reusable where they support the new experience. Reuse must be confirmed in code; do not preserve a mechanic merely because it exists.

The market, silver economy, daily timer, personal movement drain and daily quota loop should be treated as legacy mechanics pending an explicit decision to retain them. They must not remain the organising structure of the new campaign.

## 17. Change record

**2 December 2026:** Reframed Manna Collector as a tribal survival, workforce management, migration and conquest campaign. Established five core community condition scores, weekly resource assignments, judgement and unrest, raider defence and recovery raids, population/flock growth, pillar-led location transitions, timeline-linked tribal battles and Holy Land victory. Decided not to introduce a separate warmth score in the initial design. Detailed implementation status remains to be audited against the active repository.
