// FOGCHART II — Atlas of the Ink Sea: seeded perfect-maze generation,
// sequential ink keys and sealed gates, and the state-space solver that
// proves every atlas solvable and the Dawn Gate unreachable without keys.
// Pure module: the game, the screenshot staging and the audit sim all run
// this exact code.

export const DIRS = [
  { dx: 0, dy: -1, bit: 1, opp: 4, name: 'north' },
  { dx: 1, dy: 0, bit: 2, opp: 8, name: 'east' },
  { dx: 0, dy: 1, bit: 4, opp: 1, name: 'south' },
  { dx: -1, dy: 0, bit: 8, opp: 2, name: 'west' },
];

// The eight shipped atlases. Par is calibrated from the solver's optimal
// route on the shipped seed (see parFor), never guessed.
export const ATLASES = [
  { name: 'Atlas I · First Ink', w: 15, h: 10, gates: 1, wardens: 1, relics: 8, seed: 2644946 },
  { name: 'Atlas II · The Sealed Stacks', w: 17, h: 11, gates: 1, wardens: 1, relics: 10, seed: 112648 },
  { name: 'Atlas III · Atlas of Embers', w: 19, h: 12, gates: 2, wardens: 2, relics: 12, seed: 462866 },
  { name: "Atlas IV · Warden's Margin", w: 21, h: 13, gates: 2, wardens: 2, relics: 13, seed: 464648 },
  { name: 'Atlas V · The Portal Reefs', w: 23, h: 14, gates: 2, wardens: 3, relics: 14, seed: 1020760 },
  { name: 'Atlas VI · Three Seals Deep', w: 25, h: 15, gates: 3, wardens: 3, relics: 15, seed: 2036174 },
  { name: 'Atlas VII · The Tempest Chart', w: 26, h: 16, gates: 3, wardens: 4, relics: 16, seed: 2639800 },
  { name: 'Atlas VIII · Heart of the Ink Sea', w: 27, h: 18, gates: 3, wardens: 5, relics: 18, seed: 970673 },
];

export const DIFFICULTIES = {
  calm: { label: 'Calm', fog: 4.2, wardenTickMs: 620, wardenBonus: -1, oilDrain: 0.55, hearts: 4 },
  standard: { label: 'Standard', fog: 3.5, wardenTickMs: 470, wardenBonus: 0, oilDrain: 0.8, hearts: 3 },
  tempest: { label: 'Tempest', fog: 2.9, wardenTickMs: 360, wardenBonus: 1, oilDrain: 1.05, hearts: 3 },
};

// Deterministic PRNG so a seed always charts the same atlas.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const idx = (m, x, y) => y * m.w + x;
export const xy = (m, i) => ({ x: i % m.w, y: Math.floor(i / m.w) });

// Perfect maze by recursive backtracker: exactly one route between any two
// cells, so a sealed gate placed on the solution route cannot be looped
// around. walls[i] is a bitmask of standing walls (1 N, 2 E, 4 S, 8 W).
export function carveMaze(w, h, rng) {
  const walls = new Array(w * h).fill(15);
  const seen = new Array(w * h).fill(false);
  const stack = [0];
  seen[0] = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const cx = cur % w, cy = Math.floor(cur / w);
    const options = [];
    for (const d of DIRS) {
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (!seen[ni]) options.push({ d, ni });
    }
    if (!options.length) { stack.pop(); continue; }
    const { d, ni } = options[Math.floor(rng() * options.length)];
    walls[cur] &= ~d.bit;
    walls[ni] &= ~d.opp;
    seen[ni] = true;
    stack.push(ni);
  }
  return walls;
}

// Plain BFS over open passages. blocked(i) marks cells that cannot be
// entered. Returns dist + prev arrays (-1 = unreachable).
export function bfs(m, from, blocked) {
  const dist = new Array(m.w * m.h).fill(-1);
  const prev = new Array(m.w * m.h).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const { x, y } = xy(m, cur);
    for (const d of DIRS) {
      if (m.walls[cur] & d.bit) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const ni = ny * m.w + nx;
      if (dist[ni] !== -1 || blocked(ni)) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

export function pathFrom(prev, to) {
  const path = [];
  for (let cur = to; cur !== -1; cur = prev[cur]) path.push(cur);
  return path.reverse();
}

function deadEnds(m) {
  const out = [];
  for (let i = 0; i < m.w * m.h; i++) {
    let open = 0;
    for (const d of DIRS) if (!(m.walls[i] & d.bit)) open++;
    if (open === 1) out.push(i);
  }
  return out;
}

// Build one atlas: maze, start bottom-left, Dawn Gate top-right, sealed
// gates on the unique solution route, one ink key per gate placed in the
// region reachable before that gate, a portal pair inside a single region
// (never a gate bypass), relics, oil flasks, ink-pool traps, checkpoints
// and warden posts.
export function buildAtlas(spec, seedOverride) {
  const seed = seedOverride ?? spec.seed;
  const rng = mulberry32(seed);
  const m = { w: spec.w, h: spec.h, walls: null, seed, spec };
  m.walls = carveMaze(m.w, m.h, rng);
  m.start = idx(m, 0, m.h - 1);
  m.exit = idx(m, m.w - 1, 0);

  const route = pathFrom(bfs(m, m.start, () => false).prev, m.exit);
  m.route = route;

  // Gates sit on the solution route, spread along it, never on start/exit.
  m.gates = [];
  for (let g = 0; g < spec.gates; g++) {
    const at = Math.floor(((g + 1) / (spec.gates + 1)) * (route.length - 2)) + 1;
    m.gates.push(route[Math.min(at, route.length - 2)]);
  }
  m.gates = [...new Set(m.gates)];
  const gateSet = new Set(m.gates);

  // Key g must be reachable with gates < g open and gates >= g sealed.
  const taken = new Set([m.start, m.exit, ...m.gates]);
  m.keys = [];
  const ends = deadEnds(m).filter((i) => !taken.has(i));
  for (let g = 0; g < m.gates.length; g++) {
    const sealed = new Set(m.gates.slice(g));
    const { dist } = bfs(m, m.start, (i) => sealed.has(i));
    let pool = ends.filter((i) => dist[i] > 4 && !taken.has(i));
    if (!pool.length) {
      pool = [];
      for (let i = 0; i < m.w * m.h; i++) {
        if (dist[i] > 4 && !taken.has(i) && !route.includes(i)) pool.push(i);
      }
    }
    if (!pool.length) {
      // tiny first region: any reachable cell past the start will do, the
      // key still sits before its gate and the seal still cannot be looped
      pool = [];
      for (let i = 0; i < m.w * m.h; i++) {
        if (dist[i] > 1 && !taken.has(i)) pool.push(i);
      }
    }
    pool.sort((a, b) => dist[b] - dist[a]);
    const pick = pool[Math.floor(rng() * Math.min(pool.length, 6))] ?? pool[0];
    m.keys.push(pick);
    taken.add(pick);
  }

  // Region id of a cell = how many gates the unique route crosses to it.
  const region = new Array(m.w * m.h).fill(0);
  {
    const seenR = new Array(m.w * m.h).fill(false);
    for (let g = 0; g <= m.gates.length; g++) {
      const sealed = new Set(m.gates.slice(g));
      const { dist } = bfs(m, m.start, (i) => sealed.has(i));
      for (let i = 0; i < dist.length; i++) {
        if (dist[i] !== -1 && !seenR[i]) { region[i] = g; seenR[i] = true; }
      }
    }
  }
  m.region = region;

  const freeCell = (minDist, regionWanted) => {
    const { dist } = bfs(m, m.start, () => false);
    const pool = [];
    for (let i = 0; i < m.w * m.h; i++) {
      if (taken.has(i) || dist[i] < minDist) continue;
      if (regionWanted !== undefined && region[i] !== regionWanted) continue;
      pool.push(i);
    }
    if (!pool.length) return null;
    const pick = pool[Math.floor(rng() * pool.length)];
    taken.add(pick);
    return pick;
  };

  // Portal pair: both ends in the same region, so it shortcuts exploration
  // but can never jump a sealed gate.
  const portalRegion = Math.floor(rng() * (m.gates.length + 1));
  const pA = freeCell(6, portalRegion);
  const pB = pA === null ? null : freeCell(6, portalRegion);
  m.portals = pA !== null && pB !== null && pA !== pB ? [pA, pB] : [];

  m.relics = [];
  for (let i = 0; i < spec.relics; i++) {
    const c = freeCell(3);
    if (c !== null) m.relics.push(c);
  }
  m.flasks = [freeCell(8), freeCell(8)].filter((c) => c !== null);
  m.traps = [freeCell(6), freeCell(6), freeCell(6)].filter((c) => c !== null);
  m.checkpoints = [];
  for (let g = 0; g < m.gates.length; g++) {
    const c = freeCell(5, g);
    if (c !== null) m.checkpoints.push(c);
  }

  // Warden posts away from start; types cycle patrol / chaser / sentry.
  const types = ['patrol', 'chaser', 'sentry'];
  m.wardenPosts = [];
  for (let i = 0; i < spec.wardens + 1; i++) {
    const c = freeCell(10);
    if (c !== null) m.wardenPosts.push({ cell: c, type: types[i % 3] });
  }
  return m;
}

// State-space solver: (cell, keysCollectedMask, gatesOpenMask, keysHeld).
// Stepping on a sealed gate with a key in hand opens it and spends the key.
// The Dawn Gate cell can only be entered once every gate is open.
// Portals teleport between their pair. With allowKeys=false no key is ever
// collected, which is the audit's exit-without-a-key proof.
export function solve(m, { allowKeys = true, start = null } = {}) {
  const keyAt = new Map(m.keys.map((c, i) => [c, i]));
  const gateAt = new Map(m.gates.map((c, i) => [c, i]));
  const portalAt = new Map();
  if (m.portals.length === 2) {
    portalAt.set(m.portals[0], m.portals[1]);
    portalAt.set(m.portals[1], m.portals[0]);
  }
  const allGates = (1 << m.gates.length) - 1;
  const keyOf = (cell, km, gm, held) => `${cell}|${km}|${gm}|${held}`;
  const startState = start
    ? { cell: start.cell, km: start.km, gm: start.gm, held: start.held, dist: 0, prev: null }
    : { cell: m.start, km: 0, gm: 0, held: 0, dist: 0, prev: null };
  const seen = new Map([[keyOf(startState.cell, startState.km, startState.gm, startState.held), startState]]);
  const queue = [startState];
  for (let head = 0; head < queue.length; head++) {
    const s = queue[head];
    if (s.cell === m.exit && s.gm === allGates) {
      const path = [];
      for (let cur = s; cur; cur = cur.prev) path.push(cur.cell);
      return { solvable: true, moves: s.dist, path: path.reverse() };
    }
    const { x, y } = xy(m, s.cell);
    const nextCells = [];
    for (const d of DIRS) {
      if (m.walls[s.cell] & d.bit) continue;
      const nx = x + d.dx, ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      nextCells.push(ny * m.w + nx);
    }
    if (portalAt.has(s.cell)) nextCells.push(portalAt.get(s.cell));
    for (const ni of nextCells) {
      let { km, gm, held } = s;
      if (ni === m.exit && gm !== allGates) continue;
      if (gateAt.has(ni)) {
        const g = gateAt.get(ni);
        if (!(gm & (1 << g))) {
          if (held <= 0) continue;
          held -= 1;
          gm |= 1 << g;
        }
      }
      if (allowKeys && keyAt.has(ni)) {
        const k = keyAt.get(ni);
        if (!(km & (1 << k))) { km |= 1 << k; held += 1; }
      }
      const id = keyOf(ni, km, gm, held);
      if (seen.has(id)) continue;
      const ns = { cell: ni, km, gm, held, dist: s.dist + 1, prev: s };
      seen.set(id, ns);
      queue.push(ns);
    }
  }
  return { solvable: false, moves: -1, path: [] };
}

// Par from the solver's optimal route on the shipped seed: moves x1.3 for a
// human charting through fog, time at 0.8s per par move.
export function parFor(m) {
  const { moves } = solve(m);
  const parMoves = Math.round(moves * 1.3);
  return { optimal: moves, parMoves, parSeconds: Math.round(parMoves * 0.8) };
}

// Line of sight along a straight row/column with no wall between.
export function lineOfSight(m, a, b) {
  const A = xy(m, a), B = xy(m, b);
  if (A.x !== B.x && A.y !== B.y) return false;
  const dx = Math.sign(B.x - A.x), dy = Math.sign(B.y - A.y);
  let cur = a;
  while (cur !== b) {
    const d = DIRS.find((dd) => dd.dx === dx && dd.dy === dy);
    if (m.walls[cur] & d.bit) return false;
    cur = idx(m, xy(m, cur).x + dx, xy(m, cur).y + dy);
  }
  return true;
}
