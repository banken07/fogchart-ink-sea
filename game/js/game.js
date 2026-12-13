// FOGCHART II — Atlas of the Ink Sea.
// 8 seeded atlases x 3 difficulties, fog-of-war charting, sequential ink
// keys and sealed gates, 3 warden kinds, portals, ink-pool traps, relic
// upgrades between atlases, 18 feats and par stars. Step-by-step movement
// only: WASD / arrows / click a neighbouring cell. No auto-pathfind.
import {
  ATLASES, DIFFICULTIES, DIRS, buildAtlas, solve, parFor, bfs, pathFrom,
  lineOfSight, xy, idx,
} from './maze.js';
import { drawBoard, drawChart, cellSize } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const board = $('board');
const chart = $('chart');

export const UPGRADES = [
  { id: 'lantern', icon: '🏮', name: 'Lantern+', max: 3, costs: [3, 5, 8], desc: '+0.5 fog radius per level. See farther into the ink.' },
  { id: 'tank', icon: '🛢️', name: 'Oil Tank', max: 2, costs: [4, 7], desc: '+30 max lantern oil per level.' },
  { id: 'boots', icon: '🥾', name: 'Swift Boots', max: 2, costs: [4, 7], desc: '+15% par time and par bonus per level.' },
  { id: 'charm', icon: '🧿', name: 'Warden Charm', max: 2, costs: [5, 8], desc: 'Longer grace after a warden catches you.' },
  { id: 'chartink', icon: '🗺️', name: 'Chart Ink', max: 2, costs: [4, 7], desc: 'The chart inks one extra ring around your lantern.' },
];

export const FEATS = [
  { id: 'first-key', icon: '🗝️', name: 'First Ink Key', desc: 'Pick up an ink key.' },
  { id: 'first-gate', icon: '🚪', name: 'Seal Breaker', desc: 'Open a sealed gate.' },
  { id: 'first-clear', icon: '🌅', name: 'Dawn Reached', desc: 'Clear any atlas.' },
  { id: 'no-damage', icon: '🕊️', name: 'Untouched', desc: 'Clear an atlas without losing a heart.' },
  { id: 'par-star', icon: '⭐', name: 'Par Star', desc: 'Earn a 3-star par clear.' },
  { id: 'chart-90', icon: '🧭', name: 'Full Chart', desc: 'Chart 90% of an atlas.' },
  { id: 'relic-sweep', icon: '💎', name: 'Relic Sweep', desc: 'Collect every relic in an atlas.' },
  { id: 'portal', icon: '🌀', name: 'Ink Current', desc: 'Ride a portal.' },
  { id: 'escape', icon: '🏃', name: 'Scent Lost', desc: 'Break a warden chase and survive.' },
  { id: 'flask', icon: '🔥', name: 'Second Flame', desc: 'Refill oil from a flask.' },
  { id: 'checkpoint', icon: '🚩', name: 'Flag Planted', desc: 'Light a checkpoint flag.' },
  { id: 'upgrade', icon: '⬆️', name: 'Better Equipped', desc: 'Buy any upgrade.' },
  { id: 'full-kit', icon: '🎒', name: 'Full Kit', desc: 'Own all five upgrades.' },
  { id: 'tempest', icon: '🌪️', name: 'Tempest Walker', desc: 'Clear an atlas on Tempest.' },
  { id: 'hintless', icon: '🧵', name: 'No Thread', desc: 'Clear an atlas without a hint.' },
  { id: 'three-seals', icon: '🔱', name: 'Three Seals', desc: 'Clear a 3-gate atlas.' },
  { id: 'half-sea', icon: '⚓', name: 'Half the Sea', desc: 'Clear Atlas IV.' },
  { id: 'ink-sea', icon: '👑', name: 'Heart of the Ink Sea', desc: 'Clear Atlas VIII.' },
];

const SAVE_KEY = 'fogchart2-save-v1';
function loadSave() {
  const fresh = {
    bank: 0, upgrades: {}, feats: [], stars: {}, atlas: 0,
    difficulty: 'standard', totalScore: 0, clears: 0,
  };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { ...fresh, ...JSON.parse(raw) };
  } catch { /* private mode: play session-only */ }
  return fresh;
}
const save = loadSave();
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* ignore */ }
}

const G = {
  screen: 'play', // play | upgrade | cleared | gameover
  paused: false,
  atlasIndex: Math.min(save.atlas || 0, ATLASES.length - 1),
  difficulty: save.difficulty || 'standard',
  m: null, par: null,
  player: 0, explored: new Set(), lit: new Set(),
  keysHeld: 0, keysTaken: new Set(), gatesOpen: new Set(),
  relicsTaken: new Set(), flasksTaken: new Set(), checkpointsHit: new Set(),
  checkpoint: 0, wardens: [], hintPath: [],
  moves: 0, seconds: 0, oil: 100, hearts: 3, graceUntil: 0,
  scoreParts: {}, message: '', danger: false, wasDanger: false,
  hintsUsed: 0, damageTaken: 0, lastClear: null, toast: null,
  shotMode: false,
};

const diff = () => DIFFICULTIES[G.difficulty];
const upgradeLevel = (id) => save.upgrades[id] || 0;
const fogRadius = () => diff().fog + upgradeLevel('lantern') * 0.5;
const oilMax = () => 100 + upgradeLevel('tank') * 30;
const parSeconds = () => Math.round(G.par.parSeconds * (1 + upgradeLevel('boots') * 0.15));
const totalStars = () => Object.values(save.stars).reduce((a, b) => a + b, 0);

function addScore(part, points) {
  G.scoreParts[part] = (G.scoreParts[part] || 0) + points;
}
const score = () => Object.values(G.scoreParts).reduce((a, b) => a + b, 0);

function unlockFeat(id) {
  if (save.feats.includes(id)) return;
  const feat = FEATS.find((f) => f.id === id);
  if (!feat) return;
  save.feats.push(id);
  persist();
  G.toast = { text: `${feat.icon} Feat unlocked: ${feat.name}`, until: performance.now() + 3400 };
  sfx.feat();
  if (G.lastClear) G.lastClear.newFeats.push(feat);
}

function computeLit() {
  const m = G.m;
  const p = xy(m, G.player);
  const radius = fogRadius();
  G.lit = new Set();
  const r = Math.ceil(radius);
  for (let y = Math.max(0, p.y - r); y <= Math.min(m.h - 1, p.y + r); y++) {
    for (let x = Math.max(0, p.x - r); x <= Math.min(m.w - 1, p.x + r); x++) {
      const dist = Math.hypot(x - p.x, y - p.y);
      if (dist > radius) continue;
      const cell = idx(m, x, y);
      // walls block the lantern: sample the straight line cell by cell
      let blocked = false;
      const steps = Math.max(1, Math.round(dist * 3));
      for (let k = 1; k < steps; k++) {
        const sx = Math.round(p.x + ((x - p.x) * k) / steps);
        const sy = Math.round(p.y + ((y - p.y) * k) / steps);
        const a = idx(m, sx, sy);
        const b = idx(m, Math.round(p.x + ((x - p.x) * (k + 1)) / steps),
          Math.round(p.y + ((y - p.y) * (k + 1)) / steps));
        if (a !== b && !adjacentOpen(m, a, b)) { blocked = true; break; }
      }
      if (!blocked) G.lit.add(cell);
    }
  }
  G.lit.add(G.player);
  const inkRing = upgradeLevel('chartink');
  for (const cell of G.lit) {
    G.explored.add(cell);
    if (inkRing > 0) {
      const c = xy(m, cell);
      for (const d of DIRS) {
        const nx = c.x + d.dx, ny = c.y + d.dy;
        if (nx >= 0 && ny >= 0 && nx < m.w && ny < m.h) G.explored.add(idx(m, nx, ny));
      }
    }
  }
  const charted = G.explored.size / (m.w * m.h);
  if (charted >= 0.9) unlockFeat('chart-90');
}

function adjacentOpen(m, a, b) {
  const A = xy(m, a), B = xy(m, b);
  const d = DIRS.find((dd) => dd.dx === B.x - A.x && dd.dy === B.y - A.y);
  if (!d) return Math.abs(B.x - A.x) + Math.abs(B.y - A.y) <= 1;
  return !(m.walls[a] & d.bit);
}

function startAtlas(index) {
  G.atlasIndex = index;
  save.atlas = index;
  persist();
  const spec = ATLASES[index];
  G.m = buildAtlas(spec);
  G.par = parFor(G.m);
  G.player = G.m.start;
  G.checkpoint = G.m.start;
  G.explored = new Set();
  G.keysHeld = 0;
  G.keysTaken = new Set();
  G.gatesOpen = new Set();
  G.relicsTaken = new Set();
  G.flasksTaken = new Set();
  G.checkpointsHit = new Set();
  G.hintPath = [];
  G.moves = 0;
  G.seconds = 0;
  G.oil = oilMax();
  G.hearts = diff().hearts;
  G.graceUntil = 0;
  G.scoreParts = {};
  G.hintsUsed = 0;
  G.damageTaken = 0;
  G.danger = false;
  G.wasDanger = false;
  G.screen = 'play';
  G.paused = false;
  const count = G.shotMode ? 0
    : Math.max(0, Math.min(G.m.wardenPosts.length, spec.wardens + diff().wardenBonus));
  G.wardens = G.m.wardenPosts.slice(0, count).map((post, i) => ({
    cell: post.cell, type: post.type, home: post.cell,
    alert: false, patrolTarget: null, facing: i % 4, cooldown: 0,
  }));
  computeLit();
  setMessage(`Chart the fog. Find ${G.m.keys.length} ink key${G.m.keys.length > 1 ? 's' : ''}, open every sealed gate, reach the Dawn Gate.`);
  render();
}

function setMessage(text) {
  G.message = text;
  $('message').textContent = text;
}

function objectiveText() {
  const total = G.m.gates.length;
  const open = G.gatesOpen.size;
  if (open >= total) return 'Every seal is open · reach the Dawn Gate';
  if (G.keysHeld > 0) return `Ink key in hand · unseal the next gate · ${open}/${total} gates open`;
  return `Chart the fog · gate ${open}/${total} open · find the next ink key`;
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function breakdownText() {
  const names = {
    keys: 'Keys', gates: 'Gates', relics: 'Relics', checkpoints: 'Checkpoints',
    oil: 'Oil', clear: 'Clear bonus', par: 'Par bonus',
  };
  const parts = Object.entries(G.scoreParts)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${names[k] || k} +${v}`);
  return parts.length ? `Score ${score()} = ${parts.join(' · ')}` : 'Score 0 — chart, collect, unseal.';
}

function render() {
  const m = G.m;
  if (!m) return;
  const spec = ATLASES[G.atlasIndex];
  $('atlas-name').textContent = spec.name;
  $('objective').textContent = objectiveText();
  $('hud-time').textContent = fmtTime(G.seconds);
  $('hud-moves').textContent = G.moves;
  $('hud-score').textContent = score();
  $('par-line').textContent = `par ${G.par.parMoves} moves · ${fmtTime(parSeconds())}`;
  $('oil-fill').style.width = `${Math.max(0, Math.min(100, (G.oil / oilMax()) * 100))}%`;
  $('oil-label').textContent = `Lantern oil ${Math.ceil(G.oil)}/${oilMax()}`;
  const keysLeft = m.keys.length - G.keysTaken.size;
  $('keys-line').textContent =
    `🗝️ Keys ${G.keysHeld} held · ${keysLeft} hidden · Gates ${G.gatesOpen.size}/${m.gates.length} open`;
  $('relics-line').textContent =
    `💎 Relics ${G.relicsTaken.size} / ${m.relics.length} (+100 each) · bank ${save.bank}`;
  $('hearts-line').textContent = `♥ Hearts ${G.hearts} / ${diff().hearts} · ${diff().label}`;
  $('score-breakdown').textContent = breakdownText();
  const charted = Math.round((G.explored.size / (m.w * m.h)) * 100);
  $('charted').textContent = `${charted}% charted`;
  $('feats-mini').textContent =
    `🏅 Feats ${save.feats.length}/${FEATS.length} · ⭐ ${totalStars()}/${ATLASES.length * 3} stars`;
  $('danger-banner').style.display = G.danger && G.screen === 'play' ? 'block' : 'none';
  const toast = $('toast');
  if (G.toast && performance.now() < G.toast.until) {
    toast.textContent = G.toast.text;
    toast.style.display = 'block';
  } else {
    toast.style.display = 'none';
  }
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === G.difficulty);
  });
  drawBoard(board, {
    m, explored: G.explored, lit: G.lit, player: G.player,
    keysTaken: G.keysTaken, gatesOpen: G.gatesOpen,
    relicsTaken: G.relicsTaken, flasksTaken: G.flasksTaken,
    checkpointsHit: G.checkpointsHit, wardens: G.wardens,
    hintPath: G.hintPath, t: performance.now(),
  });
  drawChart(chart, {
    m, explored: G.explored, lit: G.lit, player: G.player,
    keysTaken: G.keysTaken, gatesOpen: G.gatesOpen,
  });
}

function gameOver(reason) {
  G.screen = 'gameover';
  sfx.lose();
  $('overlay-title').textContent = 'THE INK TAKES THE CHART';
  $('overlay-body').innerHTML =
    `${reason}<br>${ATLASES[G.atlasIndex].name} · ${fmtTime(G.seconds)} · ${G.moves} moves<br>` +
    `<b>Score ${score()}</b> · charted ${Math.round((G.explored.size / (G.m.w * G.m.h)) * 100)}%<br>` +
    `<span class="overlay-hint">Press R or click Retry atlas. Your relics, upgrades and feats are kept.</span>`;
  $('overlay-buttons').innerHTML = '<button id="ov-retry" class="big-btn">Retry atlas</button>';
  $('overlay').style.display = 'flex';
  $('ov-retry').onclick = () => { $('overlay').style.display = 'none'; startAtlas(G.atlasIndex); };
  render();
}

function clearAtlas() {
  const m = G.m;
  addScore('clear', 500);
  const timeLeft = parSeconds() - G.seconds;
  const moveLeft = G.par.parMoves - G.moves;
  let parBonus = 0;
  if (timeLeft > 0) parBonus += Math.round(timeLeft * 2);
  if (moveLeft > 0) parBonus += moveLeft * 2;
  parBonus = Math.round(parBonus * (1 + upgradeLevel('boots') * 0.15));
  if (parBonus > 0) addScore('par', parBonus);
  let stars = 1;
  if (G.moves <= G.par.parMoves) stars = 2;
  if (G.moves <= G.par.parMoves && G.seconds <= parSeconds()) stars = 3;
  const prevStars = save.stars[G.atlasIndex] || 0;
  save.stars[G.atlasIndex] = Math.max(prevStars, stars);
  save.bank += G.relicsTaken.size;
  save.totalScore += score();
  save.clears += 1;
  G.lastClear = {
    stars, score: score(), moves: G.moves, seconds: G.seconds,
    relics: G.relicsTaken.size, newFeats: [],
  };
  unlockFeat('first-clear');
  if (G.damageTaken === 0) unlockFeat('no-damage');
  if (stars === 3) unlockFeat('par-star');
  if (G.relicsTaken.size === m.relics.length) unlockFeat('relic-sweep');
  if (G.difficulty === 'tempest') unlockFeat('tempest');
  if (G.hintsUsed === 0) unlockFeat('hintless');
  if (m.gates.length >= 3) unlockFeat('three-seals');
  if (G.atlasIndex >= 3) unlockFeat('half-sea');
  if (G.atlasIndex >= 7) unlockFeat('ink-sea');
  persist();
  G.screen = 'cleared';
  setMessage('The Dawn Gate opens. The chart is yours, cartographer.');
  sfx.clear();
  const featLine = G.lastClear.newFeats.length
    ? `<br>🏅 New feats: ${G.lastClear.newFeats.map((f) => f.name).join(', ')}`
    : '';
  $('overlay-title').textContent = 'THE DAWN GATE OPENS';
  $('overlay-body').innerHTML =
    `${ATLASES[G.atlasIndex].name} — charted on ${diff().label}<br>` +
    `Time ${fmtTime(G.seconds)} · Moves ${G.moves} · Relics ${G.relicsTaken.size}/${m.relics.length}<br>` +
    `<b>Score ${score()}</b> · par ${G.par.parMoves} moves · ${fmtTime(parSeconds())}<br>` +
    `<span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span> ` +
    `total ⭐ ${totalStars()}/${ATLASES.length * 3}${featLine}<br>` +
    `<span class="overlay-hint">Spend relics on upgrades, then chart the next atlas.</span>`;
  const last = G.atlasIndex >= ATLASES.length - 1;
  $('overlay-buttons').innerHTML =
    '<button id="ov-upgrade" class="big-btn">⬆️ Upgrades</button>' +
    `<button id="ov-next" class="big-btn">${last ? '↺ Replay Atlas I' : 'Next atlas →'}</button>`;
  $('overlay').style.display = 'flex';
  $('ov-upgrade').onclick = showUpgrades;
  $('ov-next').onclick = () => {
    $('overlay').style.display = 'none';
    startAtlas(last ? 0 : G.atlasIndex + 1);
  };
  render();
}

function showUpgrades() {
  G.screen = 'upgrade';
  $('overlay-title').textContent = 'CARTOGRAPHER’S OUTFITTER';
  const cards = UPGRADES.map((u) => {
    const lvl = upgradeLevel(u.id);
    const maxed = lvl >= u.max;
    const cost = maxed ? null : u.costs[lvl];
    const afford = !maxed && save.bank >= cost;
    return `<div class="upgrade-card ${maxed ? 'maxed' : afford ? '' : 'cant'}">
      <div class="upgrade-icon">${u.icon}</div>
      <div class="upgrade-name">${u.name}</div>
      <div class="upgrade-level">${'●'.repeat(lvl)}${'○'.repeat(u.max - lvl)} Lv ${lvl}/${u.max}</div>
      <div class="upgrade-desc">${u.desc}</div>
      <button class="upgrade-buy" data-upgrade="${u.id}" ${maxed || !afford ? 'disabled' : ''}>
        ${maxed ? 'MAX' : `Buy · 💎 ${cost}`}</button>
    </div>`;
  }).join('');
  const featGrid = FEATS.map((f) => {
    const got = save.feats.includes(f.id);
    return `<div class="feat-cell ${got ? 'got' : ''}" title="${f.desc}">${f.icon}<span>${f.name}</span></div>`;
  }).join('');
  $('overlay-body').innerHTML =
    `<div class="bank-line">💎 Relic bank: <b>${save.bank}</b> · ⭐ ${totalStars()}/${ATLASES.length * 3} stars · ` +
    `🏅 Feats ${save.feats.length}/${FEATS.length}</div>` +
    `<div class="upgrade-grid">${cards}</div>` +
    `<div class="feats-title">Feats</div><div class="feats-grid">${featGrid}</div>`;
  const last = G.atlasIndex >= ATLASES.length - 1;
  $('overlay-buttons').innerHTML =
    `<button id="ov-next2" class="big-btn">${last ? '↺ Replay Atlas I' : 'Next atlas →'}</button>`;
  $('overlay').style.display = 'flex';
  document.querySelectorAll('.upgrade-buy').forEach((btn) => {
    btn.onclick = () => buyUpgrade(btn.dataset.upgrade);
  });
  $('ov-next2').onclick = () => {
    $('overlay').style.display = 'none';
    startAtlas(last ? 0 : G.atlasIndex + 1);
  };
  render();
}

function buyUpgrade(id) {
  const u = UPGRADES.find((x) => x.id === id);
  const lvl = upgradeLevel(id);
  if (!u || lvl >= u.max || save.bank < u.costs[lvl]) return;
  save.bank -= u.costs[lvl];
  save.upgrades[id] = lvl + 1;
  persist();
  sfx.upgrade();
  unlockFeat('upgrade');
  if (UPGRADES.every((x) => upgradeLevel(x.id) > 0)) unlockFeat('full-kit');
  showUpgrades();
}

// One step. Returns true when the player actually moved.
export function step(dirIndex) {
  if (G.screen !== 'play' || G.paused) return false;
  const m = G.m;
  const d = DIRS[dirIndex];
  if (m.walls[G.player] & d.bit) {
    sfx.bump();
    setMessage('Ink wall. The chart says no passage that way.');
    render();
    return false;
  }
  const p = xy(m, G.player);
  const target = idx(m, p.x + d.dx, p.y + d.dy);
  return enterCell(target);
}

function enterCell(target) {
  const m = G.m;
  const gateIndex = m.gates.indexOf(target);
  if (gateIndex !== -1 && !G.gatesOpen.has(gateIndex)) {
    if (G.keysHeld <= 0) {
      sfx.bump();
      setMessage('Sealed gate. It needs an ink key — there is no way around it.');
      render();
      return false;
    }
    G.keysHeld -= 1;
    G.gatesOpen.add(gateIndex);
    addScore('gates', 200);
    unlockFeat('first-gate');
    sfx.gate();
    setMessage(`Seal broken. Gates open ${G.gatesOpen.size}/${m.gates.length}.`);
  }
  if (target === m.exit && G.gatesOpen.size < m.gates.length) {
    sfx.bump();
    setMessage('The Dawn Gate is sealed until every gate is open.');
    render();
    return false;
  }
  G.player = target;
  G.moves += 1;
  G.oil -= 0.22 * diff().oilDrain * 2;
  G.hintPath = [];
  sfx.step();

  const keyIndex = m.keys.indexOf(target);
  if (keyIndex !== -1 && !G.keysTaken.has(keyIndex)) {
    G.keysTaken.add(keyIndex);
    G.keysHeld += 1;
    addScore('keys', 150);
    unlockFeat('first-key');
    sfx.key();
    setMessage('Ink key in hand — the sealed gate is ahead, and there is no way around it.');
  }
  const relicIndex = m.relics.indexOf(target);
  if (relicIndex !== -1 && !G.relicsTaken.has(relicIndex)) {
    G.relicsTaken.add(relicIndex);
    addScore('relics', 100);
    sfx.relic();
    setMessage(`Relic charted (${G.relicsTaken.size}/${m.relics.length}). Relics buy upgrades between atlases.`);
  }
  const flaskIndex = m.flasks.indexOf(target);
  if (flaskIndex !== -1 && !G.flasksTaken.has(flaskIndex)) {
    G.flasksTaken.add(flaskIndex);
    G.oil = Math.min(oilMax(), G.oil + 30);
    addScore('oil', 40);
    unlockFeat('flask');
    sfx.flask();
    setMessage('Oil flask. The lantern burns brighter.');
  }
  if (m.checkpoints.includes(target) && !G.checkpointsHit.has(target)) {
    G.checkpointsHit.add(target);
    G.checkpoint = target;
    addScore('checkpoints', 50);
    unlockFeat('checkpoint');
    setMessage('Checkpoint flag lit. Wardens send you back here, not to the start.');
  }
  if (m.traps.includes(target)) {
    G.oil -= 6;
    sfx.trap();
    setMessage('Ink pool! It drinks lantern oil as you wade out.');
  }
  if (m.portals.includes(target)) {
    const other = m.portals[0] === target ? m.portals[1] : m.portals[0];
    G.player = other;
    unlockFeat('portal');
    sfx.portal();
    setMessage('Ink current! The portal carries you across this region — never past a seal.');
  }
  computeLit();
  if (G.player === m.exit) {
    clearAtlas();
    return true;
  }
  if (G.oil <= 0) {
    G.oil = 0;
    gameOver('The lantern died in the fog.');
    return true;
  }
  checkCatch();
  render();
  return true;
}

function wardenSees(w) {
  const m = G.m;
  const a = xy(m, w.cell), b = xy(m, G.player);
  const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  if (w.type === 'sentry') {
    if (dist > 4 || !lineOfSight(m, w.cell, G.player)) return false;
    const d = DIRS[w.facing];
    return Math.sign(b.x - a.x) === d.dx && Math.sign(b.y - a.y) === d.dy ||
      (dist <= 1);
  }
  if (dist <= 2) return true;
  return dist <= 5 && lineOfSight(m, w.cell, G.player);
}

function wardenStepToward(w, target) {
  const m = G.m;
  const blocked = (i) => {
    const g = m.gates.indexOf(i);
    return g !== -1 && !G.gatesOpen.has(g);
  };
  const { prev, dist } = bfs(m, w.cell, blocked);
  if (dist[target] <= 0) return;
  const path = pathFrom(prev, target);
  if (path.length > 1) w.cell = path[1];
}

function tickWardens() {
  if (G.screen !== 'play' || G.paused || G.shotMode) return;
  let anyAlert = false;
  for (const w of G.wardens) {
    const sees = wardenSees(w);
    if (sees && !w.alert) sfx.danger();
    w.alert = sees || (w.alert && w.cooldown > 0);
    if (sees) w.cooldown = 3; else if (w.cooldown > 0) w.cooldown -= 1;
    if (w.alert) anyAlert = true;
    if (w.type === 'sentry') {
      w.facing = (w.facing + 1) % 4;
      if (w.alert) wardenStepToward(w, G.player);
    } else if (w.alert) {
      wardenStepToward(w, G.player);
    } else if (w.type === 'patrol') {
      if (w.patrolTarget === null || w.cell === w.patrolTarget) {
        const m = G.m;
        const { dist } = bfs(m, w.cell, () => false);
        const pool = [];
        for (let i = 0; i < dist.length; i++) if (dist[i] >= 4 && dist[i] <= 9) pool.push(i);
        w.patrolTarget = pool.length ? pool[Math.floor(Math.random() * pool.length)] : w.home;
      }
      wardenStepToward(w, w.patrolTarget);
    }
    // chasers idle at their post until they see you
  }
  G.wasDanger = G.danger;
  G.danger = anyAlert;
  if (G.wasDanger && !G.danger && G.screen === 'play') unlockFeat('escape');
  if (G.danger) setMessage('An ink warden has your scent — break its line of sight!');
  checkCatch();
  render();
}

function checkCatch() {
  if (G.screen !== 'play') return;
  if (performance.now() < G.graceUntil) return;
  const caught = G.wardens.some((w) => w.cell === G.player);
  if (!caught) return;
  G.hearts -= 1;
  G.damageTaken += 1;
  sfx.hurt();
  if (G.hearts <= 0) {
    gameOver('The wardens took the last of your hearts.');
    return;
  }
  G.player = G.checkpoint;
  G.graceUntil = performance.now() + 2500 + upgradeLevel('charm') * 1500;
  G.danger = false;
  computeLit();
  setMessage(`Caught! Back to the checkpoint flag. Hearts ${G.hearts}/${diff().hearts}.`);
}

function useHint() {
  if (G.screen !== 'play' || G.paused) return;
  if (G.oil <= 8) {
    setMessage('Not enough oil for a hint thread.');
    render();
    return;
  }
  // Thread to the next objective: nearest untaken key, else sealed gate,
  // else the Dawn Gate, routed through passages open right now.
  const m = G.m;
  const blocked = (i) => {
    const g = m.gates.indexOf(i);
    return g !== -1 && !G.gatesOpen.has(g);
  };
  const { prev, dist } = bfs(m, G.player, blocked);
  let target = null;
  if (G.keysHeld > 0) {
    target = m.gates.find((g, gi) => !G.gatesOpen.has(gi) && dist[g] === -1) ?? null;
    // gate cell itself is blocked in BFS; thread to its nearest neighbour
    if (target !== null) {
      const gp = xy(m, target);
      let best = null;
      for (const d of DIRS) {
        if (m.walls[target] & d.opp) continue;
        const n = idx(m, gp.x + d.dx, gp.y + d.dy);
        if (dist[n] !== -1 && (best === null || dist[n] < dist[best])) best = n;
      }
      target = best;
    }
  }
  if (target === null) {
    const untaken = m.keys.filter((k, ki) => !G.keysTaken.has(ki) && dist[k] !== -1);
    if (untaken.length) target = untaken.sort((a, b) => dist[a] - dist[b])[0];
  }
  if (target === null && dist[m.exit] !== -1) target = m.exit;
  if (target === null) {
    setMessage('The thread finds no open route yet — chart more fog.');
    render();
    return;
  }
  G.oil -= 8;
  G.hintsUsed += 1;
  G.hintPath = pathFrom(prev, target);
  setMessage('A thread of red ink runs toward your next objective (−8 oil).');
  render();
}

// ---- input ---------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3,
};
document.addEventListener('keydown', (e) => {
  if (e.code in KEY_DIRS) {
    e.preventDefault();
    step(KEY_DIRS[e.code]);
  } else if (e.code === 'KeyH') useHint();
  else if (e.code === 'KeyR') {
    $('overlay').style.display = 'none';
    startAtlas(G.atlasIndex);
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (G.screen === 'play') {
      G.paused = !G.paused;
      setMessage(G.paused ? 'Paused. Space to resume.' : 'Charting again.');
      render();
    }
  } else if (e.code === 'KeyM') {
    setMuted(!isMuted());
    setMessage(isMuted() ? 'Muted.' : 'Sound on.');
    render();
  } else if (e.code === 'KeyN') {
    if (G.screen === 'cleared' || G.screen === 'upgrade') {
      $('overlay').style.display = 'none';
      startAtlas(G.atlasIndex >= ATLASES.length - 1 ? 0 : G.atlasIndex + 1);
    }
  } else if (e.code === 'KeyF') {
    if (G.screen === 'play') showFeats();
    else if (G.screen === 'feats') { $('overlay').style.display = 'none'; G.screen = 'play'; render(); }
  }
});

function showFeats() {
  G.screen = 'feats';
  $('overlay-title').textContent = `FEATS ${save.feats.length}/${FEATS.length}`;
  $('overlay-body').innerHTML = '<div class="feats-grid">' + FEATS.map((f) => {
    const got = save.feats.includes(f.id);
    return `<div class="feat-cell ${got ? 'got' : ''}">${f.icon}<span>${f.name}</span><small>${f.desc}</small></div>`;
  }).join('') + '</div>';
  $('overlay-buttons').innerHTML = '<button id="ov-close" class="big-btn">Back to the chart (F)</button>';
  $('overlay').style.display = 'flex';
  $('ov-close').onclick = () => { $('overlay').style.display = 'none'; G.screen = 'play'; render(); };
}

board.addEventListener('click', (e) => {
  if (G.screen !== 'play' || G.paused) return;
  const rect = board.getBoundingClientRect();
  const scaleX = board.width / rect.width;
  const scaleY = board.height / rect.height;
  const mx = (e.clientX - rect.left) * scaleX;
  const my = (e.clientY - rect.top) * scaleY;
  const s = cellSize(board, G.m);
  const ox = (board.width - s * G.m.w) / 2;
  const oy = (board.height - s * G.m.h) / 2;
  const cx = Math.floor((mx - ox) / s);
  const cy = Math.floor((my - oy) / s);
  if (cx < 0 || cy < 0 || cx >= G.m.w || cy >= G.m.h) return;
  const p = xy(G.m, G.player);
  const dx = cx - p.x, dy = cy - p.y;
  if (Math.abs(dx) + Math.abs(dy) !== 1) {
    setMessage('Step by step, cartographer — click a neighbouring cell. No auto-pathfind.');
    render();
    return;
  }
  const dir = DIRS.findIndex((d) => d.dx === dx && d.dy === dy);
  step(dir);
});

$('btn-hint').onclick = useHint;
$('btn-restart').onclick = () => { $('overlay').style.display = 'none'; startAtlas(G.atlasIndex); };
$('btn-feats').onclick = () => { if (G.screen === 'play') showFeats(); };
$('btn-next').onclick = () => {
  if (G.screen === 'cleared' || G.screen === 'upgrade') {
    $('overlay').style.display = 'none';
    startAtlas(G.atlasIndex >= ATLASES.length - 1 ? 0 : G.atlasIndex + 1);
  } else {
    setMessage('Clear this atlas to chart the next one.');
    render();
  }
};
document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.onclick = () => {
    G.difficulty = btn.dataset.diff;
    save.difficulty = G.difficulty;
    persist();
    startAtlas(G.atlasIndex);
  };
});

// ---- clocks --------------------------------------------------------------
setInterval(() => {
  if (G.screen !== 'play' || G.paused || G.shotMode) return;
  G.seconds += 1;
  G.oil -= diff().oilDrain;
  if (G.oil <= 0) {
    G.oil = 0;
    gameOver('The lantern died in the fog.');
    return;
  }
  render();
}, 1000);

let wardenTimer = null;
function armWardenClock() {
  clearInterval(wardenTimer);
  wardenTimer = setInterval(tickWardens, diff().wardenTickMs);
}
armWardenClock();
setInterval(() => { if (G.screen === 'play' && !G.paused) render(); }, 900);

// ---- screenshot staging: real walks along the solver's route -------------
function walkSolution(fraction) {
  const total = solve(G.m).moves;
  const steps = fraction >= 1 ? total * 2 : Math.floor(total * fraction);
  for (let i = 0; i < steps; i++) {
    // Re-solve from the live state each step: an incidental portal ride
    // mid-route then just becomes the new starting point.
    let km = 0, gm = 0;
    G.keysTaken.forEach((k) => { km |= 1 << k; });
    G.gatesOpen.forEach((g) => { gm |= 1 << g; });
    const { path } = solve(G.m, {
      start: { cell: G.player, km, gm, held: G.keysHeld },
    });
    if (path.length < 2) break;
    const a = xy(G.m, G.player);
    const b = xy(G.m, path[1]);
    if (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) !== 1) {
      // solver's next hop is the portal pair
      if (G.m.portals.includes(G.player)) {
        // standing on a portal: step off and back on to ride it again
        const off = DIRS.findIndex((d) => !(G.m.walls[G.player] & d.bit));
        if (off === -1) break;
        G.seconds = Math.round((G.moves + 1) * 0.85);
        step(off);
        const back = xy(G.m, G.player);
        G.seconds = Math.round((G.moves + 1) * 0.85);
        step(DIRS.findIndex((d) => d.dx === a.x - back.x && d.dy === a.y - back.y));
      } else {
        const portal = G.m.portals.find((pCell) => {
          const pp = xy(G.m, pCell);
          return Math.abs(pp.x - a.x) + Math.abs(pp.y - a.y) === 1;
        });
        if (portal === undefined) break;
        const pp = xy(G.m, portal);
        G.seconds = Math.round((G.moves + 1) * 0.85);
        step(DIRS.findIndex((d) => d.dx === pp.x - a.x && d.dy === pp.y - a.y));
      }
    } else {
      G.seconds = Math.round((G.moves + 1) * 0.85);
      step(DIRS.findIndex((d) => d.dx === b.x - a.x && d.dy === b.y - a.y));
    }
    if (G.screen !== 'play') break;
  }
  G.seconds = Math.round(G.moves * 0.85);
}

function stageShot(n) {
  G.shotMode = true;
  G.difficulty = 'standard';
  if (n === 1) {
    save.upgrades = { lantern: 2, chartink: 1, boots: 1 };
    save.feats = ['first-key', 'first-gate', 'portal', 'checkpoint', 'flask', 'upgrade'];
    save.stars = { 0: 3, 1: 2, 2: 2, 3: 1 };
    startAtlas(4);
    walkSolution(0.8);
    useHint();
    setMessage('Every seal is open — a thread of red ink runs to the Dawn Gate (−8 oil).');
  } else if (n === 2) {
    save.bank = Math.max(save.bank, 14);
    save.upgrades = { lantern: 1, boots: 1 };
    save.feats = ['first-key', 'first-gate', 'first-clear', 'portal', 'checkpoint', 'flask', 'escape', 'upgrade'];
    save.stars = { 0: 3, 1: 2, 2: 2 };
    startAtlas(2);
    walkSolution(1);
    showUpgrades();
  } else if (n === 3) {
    save.upgrades = { lantern: 2, chartink: 1 };
    save.feats = ['first-key', 'first-gate', 'first-clear', 'portal', 'escape', 'upgrade'];
    save.stars = { 0: 3, 1: 2, 2: 2 };
    startAtlas(3);
    walkSolution(0.72);
    // stage the three warden kinds around the player, all alert
    const p = xy(G.m, G.player);
    const spots = [[2, 0], [-3, 1], [-1, -2]];
    const types = ['chaser', 'patrol', 'sentry'];
    G.wardens = spots.map(([dx, dy], i) => {
      let cell = G.player;
      for (let r = 1; r <= 4; r++) {
        const cx = Math.min(G.m.w - 1, Math.max(0, p.x + Math.round(dx * r / 2)));
        const cy = Math.min(G.m.h - 1, Math.max(0, p.y + Math.round(dy * r / 2)));
        cell = idx(G.m, cx, cy);
        G.explored.add(cell);
        G.lit.add(cell);
      }
      return { cell, type: types[i], home: cell, alert: true, patrolTarget: null, facing: 2, cooldown: 3 };
    });
    G.danger = true;
    setMessage('Ink wardens have your scent — break their line of sight!');
  } else if (n === 4) {
    startAtlas(2);
    walkSolution(1);
  }
  render();
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(Number(shot));
else startAtlas(G.atlasIndex);
