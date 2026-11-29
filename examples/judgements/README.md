# Judges at the City Gate: embeddable module

A court-day mini-game played at the end of each round of a larger game (designed for 40 years x 12 monthly rounds = 480 rounds). Each round the player judges one or more petitions under the Mosaic Law. Their rulings change **Covenant Standing**, **Renown**, power-ups, badges and rank, and your game can read the result.

## Folder layout

```
index.html               HTML only: the embeddable fragment is everything inside #city-gate
css/city-gate.base.css   original styling, scoped under .cg-root (cannot leak into your game)
css/city-gate.css        styles for the new components (wagers, timer, power-ups, badges…)
js/rng.js                seeded random numbers
js/generator.js          turns templates into concrete, non-repeating petitions
js/engine.js             all rules + state + persistence (no DOM)
js/ui.js                 renders engine state into the HTML (no rules)
js/boot.js               loads data, wires everything, public API
data/config.json         scoring, wagers, hints, difficulties, power-ups, bands, ranks, badges, epilogues
data/pools.json          names, towns, scene openers/closers, bribe text
data/codex.json          36 statute entries      data/ane-comparison.json  Torah vs ANE table
data/templates/*.json    32 case templates in 7 domains (the content)
data/bundle.js           generated copy of all JSON, for opening index.html from disk (file://)
tools/validate-data.js   checks every template combination; --sim 480 simulates a whole game
tools/build-bundle.js    regenerates data/bundle.js after you edit any JSON
```

Run it: serve the folder (`python3 -m http.server`) and open `index.html`, or just double-click `index.html` (uses `data/bundle.js`).
After editing JSON, run `node tools/validate-data.js` then `node tools/build-bundle.js`.

## Using it inside your game

```js
const gate = await CityGate.boot(document.getElementById('city-gate'), {
  dataBase: 'data/',
  casesPerSession: 2,            // petitions per round (1-5)
  difficulty: 'scholar',         // 'scholar' | 'elder' | 'shofet'
  storage: { get: async k => …, set: async (k, v) => … },   // optional; default = localStorage, then memory
  onSessionComplete(result) { /* feed back into your game */ }
});
gate.startSession({ round: currentRound });   // at the end of each of your rounds
```

`result` contains `standingAfter`, `standingDelta`, `renownGained`, `rank`, `band: { id, label, modifiers }`, `cases[]`, `newBadges`, `powerupsEarned`, `flawless`.
`band.modifiers` (e.g. `{ harvest: 0.10, unrest: -0.10, treasury: 0.05 }`) are example hooks defined in `config.json → bands`; rename or extend them to match your game's economy.
Other API: `gate.getState()`, `getStanding()`, `getBand()`, `getRank()`, `getEpilogue()` (call after year 40), `setDifficulty()`, `reset()` (archives the term, keeps records).
DOM events on the root: `citygate:ready`, `citygate:session-start`, `citygate:verdict`, `citygate:session-complete`.
A session in progress survives a page reload (cases are saved), so a player cannot re-roll a petition.

## Rules summary (all tunable in `config.json`)

| Mechanic | How it works |
|---|---|
| Option order / tells | Options are shuffled every time; wrong options are chosen to match the correct one's length; at least one "trap" (Hammurabi-style or too-harsh/lenient answer) is always offered when the template has one. |
| Hints | Stage 1 "Torah principle": −2 Standing, ×0.85 reward. Stage 2 "verses": −4 Standing, ×0.65 reward. Costs double and only stage 1 on *Judge at the Gate*. |
| Wager | Cautious ×1 win / ×0.75 loss · Confident ×1.25 / ×1.25 · Certain ×1.6 / ×2.0 |
| Penalty by severity | Wrong ruling costs 4 / 8 / 12 / 18 Standing for harm 0-3 (wrongful execution is worst). |
| Streaks | 3 / 5 / 8 / 12 in a row: +10 / 25 / 50 / 75% renown (half of that on Standing). |
| Power-ups | 📜 Scroll (free full hint) every 3-streak, max 3 · 👁 Second Witness (removes a wrong option) every 5-streak, max 2 · ⚖ Appeal (re-judge after a wrong ruling at half credit, streak kept) every 10-streak or a Master badge, max 1. Flawless court day = +1 scroll. |
| Timers | *Elder*: 75 s on tier 2, 60 s on tier 3, Codex locked while the clock runs. *Judge at the Gate*: 60/45/40 s on every tier. Timeout = −8 and the answer is shown. Harder difficulties earn +25% / +50% renown. |
| Standing | 0-100, starts at 65. Gains are damped above 55 and Standing drifts 8% a round toward 55, so it must be earned continually. |
| Nation bands | Rain in Due Season (85+) · Peace (60+) · Covenant Strained (40+) · Land Imperilled. Low bands bring **bribe offers**: a wrong ruling is tagged with silver; taking it costs extra, refusing it earns +2. |
| Spaced review | A missed template returns 6-14 rounds later in a *different* fact pattern. Weak domains (<70%) are drawn more often. |
| Ranks | Need renown **and** recent accuracy (last 50 rulings) **and** Standing. Renown thresholds scale with `casesPerSession`. Below 45% recent accuracy = *Compromised Judge*. |
| Badges | Per domain: Adept (6+ rulings, 80%), Master (15+, 90%; also grants an Appeal), Sage (30+, 92%). |
| Legacy | `getEpilogue()` returns a tiered ending plus the best and worst rulings; the Judicial Record tab shows it live. |
| Records | Best streak, best court day, flawless days, best term; `reset()` archives each term. |

## Avoiding repeats over 480 rounds

* 32 templates -> **628** distinct (fact-pattern × narrative-frame) variants, then names, towns, sums and scene-setting openers/closers vary on top, so no two petitions read alike.
* The generator always prefers variants not yet seen this term, avoids the last 6 templates, and ramps difficulty with the year (mostly tier 1 in year 1, 40% tier 3 after year 15).
* Simulated: at 1 petition/round, 480 rounds produce 42 exact repeats (all late in the game); at 2/round, 390 of 960. A bigger corpus is the only real cure: add templates (below).

## Adding a template (`data/templates/*.json`)

```jsonc
{
  "id": "unique-id", "category": "Property & Negligence", "tier": 1,        // 1 routine, 2 contested, 3 complex
  "titles": ["Title with {town}"],
  "slots": { "a": "man", "b": "man", "town": "town", "amt": {"num":[50,200,25]} },  // pools in pools.json
  "frames": ["Narrative using {a}, {a:his}, {@axisId}, {@axisId.ev}…"],     // add several framings
  "evidence": "{@axisId.ev}.", "witness": "{@axisId.w}",
  "axes": [ { "id": "case", "options": [ {"id":"x","text":"…","ev":"…","w":"…","weight":1,"requires":{"otherAxis":"id"}} ] } ],
  "hint": "Vague principle (shown after paying).",
  "codex": ["codex-id"],
  "rulings": { "good": {"label":"…","summary":"…","harm":2,"trap":"ane"} },   // trap: ane | harsh | lenient | feud
  "rules": [ {"when":{"case":"x"},"ruling":"good","rationale":"…","citations":["Exod 22:1"],"blessing":{"title":"…","effect":"…"}}, {"ruling":"fallback", …} ]
}
```
Tokens: `{slot}`, `{slot:he|his|him|himself|He|l|t|c}`, `{@axis}` (option text), `{@axis.ev}`, `{@axis.w}`. Rules are checked in order; the first whose `when` matches wins (no `when` = default). Give every template **at least 4 rulings**, keep correct and wrong options similar in length, then run `node tools/validate-data.js`: it reports unresolved tokens, unknown ids, too few options and length tells.

## Notes

* Fonts load from Google Fonts with system fallbacks. There are no other external dependencies.
* The original single file (`Mana.html`) is untouched. All 16 original cases are covered by templates (several as variable fact patterns); the original Standing/Accuracy/Docket UI is replaced by the session model.
* The law content follows the original file's framing (Pentateuchal text plus the codex's scholarly notes). Please review the new templates (in particular the interest, bondservant and Karet cases) against your own sources.
