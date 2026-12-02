#!/usr/bin/env node
/* Assembles examples/judgements/standalone/index.html: one self-contained
 * file with the City Gate fragment, all JSON data, engine, optimised UI and
 * the Desert Outpost v8 skin inlined. Works from file:// (double-click). */
'use strict';
const fs = require('fs');
const path = require('path');

const base = path.join(__dirname, '.');
const gate = path.join(__dirname, 'city-gate');
const read = (p) => fs.readFileSync(path.join(base, p), 'utf8').trim();
const readGate = (p) => fs.readFileSync(path.join(gate, p), 'utf8').trim();

const html = readGate('index.html')
  .replace(/<!-- =+ Embeddable fragment: copy everything inside #city-gate into your game =+ -->/, '')
  .replace('<div class="cg-root" id="city-gate">', '<div class="cg-root" id="city-gate" data-engine-root>')
  .replace('<!DOCTYPE html>\n<html lang="en-GB">', '<!DOCTYPE html>\n<html lang="en-GB" data-page="judgement-test">');

const baseCss = readGate('css/city-gate.base.css');
const compCss = readGate('css/city-gate.css');
const skinCss = read('standalone/skin.css');
const dataJs = readGate('data/bundle.js');
const js = ['rng.js', 'generator.js', 'engine.js', 'boot.js'].map((f) => readGate('js/' + f)).join('\n;\n');
const uiJs = read('standalone/ui.js');

/* replace emoji used by the fragment chrome with nothing — schema-less icon slots */
const chromeNoEmoji = html
  .replace(/>⚖ /g, '>')
  .replace(/>📜 /g, '>')
  .replace(/>🏛 /g, '>');

/* icons injected by the optimised UI: replace the emoji counters where the UI
 * writes them (timer chip, badges) stay clean via ICONS in ui.js */

const page = `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Judgement Test — Judges at the City Gate (Desert Outpost skin)</title>
<style>
/* page chrome around the module (v8 chip feel) */
html, body { margin: 0; min-height: 100%; }
body { background: #f0d7a4; }
@media (prefers-color-scheme: dark) { body { background: #2c2018; } }
.test-note { max-width: 1180px; margin: 14px auto 0; padding: 8px 16px; font: 13px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color: #3a2a1c;
  background: rgba(255,247,232,.93); border-radius: 10px; }
@media (prefers-color-scheme: dark) { .test-note { background: rgba(44,32,24,.93); color: #f6e9d6; } }
.test-note code { font-family: ui-monospace, Menlo, monospace; }
.test-note b { }
</style>
<style>
/* === city-gate.base.css === */
${baseCss}
</style>
<style>
/* === city-gate components === */
${compCss}
</style>
<style>
/* === Desert Outpost v8 skin === */
${skinCss}
</style>
</head>
<body>
<p class="test-note"><b>Judgement system test build.</b> Standalone City Gate court-day module, skinned with the Desert Outpost v8 look and an optimised UI (delegated clicks, targeted renders, cached writes). Progress is saved in <code>localStorage</code> under <code>citygate.v1</code> — use <b>Judicial Record → Begin a New Term</b> to wipe it.</p>
${chromeNoEmoji.replace(/^<meta|<!-- /, '<!-- ')}
<script>
${dataJs}
</script>
<script>
${js}
</script>
<script>
${uiJs}
</script>
<script>
CityGate.boot(document.getElementById('city-gate'), { data: window.CityGateData });
</script>
</body>
</html>
`;

const out = path.join(base, 'standalone', 'index.html');
fs.writeFileSync(out, page);
console.log('wrote', out, '(' + Math.round(page.length / 1024) + ' KB)');
