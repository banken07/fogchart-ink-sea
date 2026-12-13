// Canvas rendering: fog-of-war parchment board and the filling ink chart.
// Fog cells draw no walls at all, so the maze never leaks through the dark;
// explored cells stay as dim memory parchment, the lantern radius is lit.
import { DIRS, xy } from './maze.js';

const INK = '#26355e';
const PARCH = '#e8d5a8';
const PARCH_LIT = '#f7e9c3';
const FOG_A = '#101c3d';
const FOG_B = '#1b2c58';

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

export function cellSize(canvas, m) {
  return Math.min(canvas.width / m.w, canvas.height / m.h);
}

function drawStarfield(ctx, x, y, s, cx, cy) {
  const r = hash2(cx, cy);
  if (r > 0.45) {
    ctx.fillStyle = `rgba(255,244,200,${0.25 + r * 0.55})`;
    const sx = x + s * (0.15 + hash2(cy, cx) * 0.7);
    const sy = y + s * (0.15 + hash2(cx + 9, cy + 3) * 0.7);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(0.8, s * 0.035), 0, Math.PI * 2);
    ctx.fill();
  }
  if (r < 0.16) {
    ctx.fillStyle = 'rgba(160,190,255,0.5)';
    ctx.beginPath();
    ctx.arc(x + s * 0.7, y + s * 0.3, Math.max(0.6, s * 0.025), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGem(ctx, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(60,30,80,0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.34);
  ctx.lineTo(s * 0.24, -s * 0.05);
  ctx.lineTo(0, s * 0.38);
  ctx.lineTo(-s * 0.24, -s * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(-s * 0.07, -s * 0.12, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKey(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#b8860b';
  ctx.fillStyle = '#f2c14e';
  ctx.lineWidth = Math.max(2, s * 0.09);
  ctx.beginPath();
  ctx.arc(-s * 0.14, 0, s * 0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s * 0.04, 0);
  ctx.lineTo(s * 0.36, 0);
  ctx.moveTo(s * 0.24, 0);
  ctx.lineTo(s * 0.24, s * 0.18);
  ctx.moveTo(s * 0.36, 0);
  ctx.lineTo(s * 0.36, s * 0.24);
  ctx.stroke();
  ctx.restore();
}

function drawGate(ctx, x, y, s, open) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = open ? 'rgba(120,90,50,0.35)' : '#6d4a26';
  ctx.strokeStyle = '#3d2812';
  ctx.lineWidth = 1.5;
  const w = s * 0.72, h = s * 0.86;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, s * 0.16);
  ctx.fill();
  ctx.stroke();
  if (!open) {
    ctx.strokeStyle = 'rgba(40,24,8,0.8)';
    for (const fx of [-0.18, 0, 0.18]) {
      ctx.beginPath();
      ctx.moveTo(s * fx, -h / 2 + 2);
      ctx.lineTo(s * fx, h / 2 - 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(0, -s * 0.08, s * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-s * 0.045, -s * 0.02, s * 0.09, s * 0.22);
  }
  ctx.restore();
}

function drawPortal(ctx, x, y, s, t) {
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = ['#7ee0d2', '#4fb8c9', '#2e7fb8'][i];
    ctx.lineWidth = Math.max(1.6, s * 0.06);
    ctx.beginPath();
    ctx.arc(0, 0, s * (0.34 - i * 0.09), t * 0.002 + i * 2.1, t * 0.002 + i * 2.1 + 4.2);
    ctx.stroke();
  }
  ctx.fillStyle = '#d8fff6';
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawPlayer(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.95);
  glow.addColorStop(0, 'rgba(255,214,120,0.55)');
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff7dd';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(38,53,94,0.85)';
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.58, 0, Math.PI * 2);
  ctx.stroke();
  // cloak
  ctx.fillStyle = '#b23a48';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.18);
  ctx.quadraticCurveTo(s * 0.34, s * 0.05, s * 0.3, s * 0.42);
  ctx.lineTo(-s * 0.3, s * 0.42);
  ctx.quadraticCurveTo(-s * 0.34, s * 0.05, 0, -s * 0.18);
  ctx.fill();
  // scarf + face
  ctx.fillStyle = '#2e8b8b';
  ctx.fillRect(-s * 0.2, -s * 0.1, s * 0.4, s * 0.13);
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath();
  ctx.arc(0, -s * 0.24, s * 0.19, 0, Math.PI * 2);
  ctx.fill();
  // wide cartographer hat
  ctx.fillStyle = '#7a5230';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.36, s * 0.42, s * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#96683c';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.44, s * 0.24, s * 0.17, 0, Math.PI, 0);
  ctx.fill();
  // lantern in hand
  ctx.fillStyle = '#3d2812';
  ctx.fillRect(s * 0.3, s * 0.08, s * 0.2, s * 0.28);
  ctx.fillStyle = '#ffd873';
  ctx.fillRect(s * 0.34, s * 0.13, s * 0.12, s * 0.18);
  ctx.restore();
}

const WARDEN_STYLE = {
  patrol: { body: '#3b2d5e', eye: '#ff5d5d', horn: '#8f7bd8' },
  chaser: { body: '#5e1f2e', eye: '#ffd23e', horn: '#ff8a5c' },
  sentry: { body: '#173f3a', eye: '#7ee0d2', horn: '#d8b45a' },
};

export function drawWarden(ctx, x, y, s, type, alert) {
  const st = WARDEN_STYLE[type] || WARDEN_STYLE.patrol;
  ctx.save();
  ctx.translate(x, y);
  if (alert) {
    ctx.strokeStyle = 'rgba(255,70,70,0.9)';
    ctx.lineWidth = Math.max(2, s * 0.06);
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.56, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = st.body;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.44);
  ctx.quadraticCurveTo(s * 0.4, -s * 0.3, s * 0.36, s * 0.18);
  for (let i = 0; i < 4; i++) {
    const fx = s * (0.36 - i * 0.24);
    ctx.lineTo(fx - s * 0.12, s * 0.42);
    ctx.lineTo(fx - s * 0.24, s * 0.2);
  }
  ctx.quadraticCurveTo(-s * 0.4, -s * 0.3, 0, -s * 0.44);
  ctx.fill();
  ctx.strokeStyle = st.horn;
  ctx.lineWidth = Math.max(2, s * 0.07);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * s * 0.2, -s * 0.38);
    ctx.quadraticCurveTo(side * s * 0.42, -s * 0.52, side * s * 0.36, -s * 0.66);
    ctx.stroke();
  }
  ctx.fillStyle = st.eye;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * s * 0.15, -s * 0.14, s * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1.2, s * 0.04);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const fx = -s * 0.18 + i * s * 0.12;
    ctx.moveTo(fx, s * 0.08);
    ctx.lineTo(fx + s * 0.06, s * 0.2);
    ctx.lineTo(fx + s * 0.12, s * 0.08);
  }
  ctx.stroke();
  ctx.restore();
}

// state: {m, explored:Set, lit:Set, player, keysHeld, gatesOpen:Set,
// keysTaken:Set, relicsTaken:Set, flasksTaken:Set, checkpointsHit:Set,
// wardens:[{cell,type,alert}], hintPath:[], t}
export function drawBoard(canvas, state) {
  const ctx = canvas.getContext('2d');
  const m = state.m;
  const s = cellSize(canvas, m);
  const ox = (canvas.width - s * m.w) / 2;
  const oy = (canvas.height - s * m.h) / 2;
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, FOG_B);
  bg.addColorStop(1, FOG_A);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const center = (i) => {
    const { x, y } = xy(m, i);
    return [ox + (x + 0.5) * s, oy + (y + 0.5) * s, x, y];
  };

  // floors
  for (let i = 0; i < m.w * m.h; i++) {
    const [cx, cy, x, y] = center(i);
    const px = ox + x * s, py = oy + y * s;
    if (state.lit.has(i)) {
      ctx.fillStyle = PARCH_LIT;
      ctx.fillRect(px, py, s + 0.5, s + 0.5);
    } else if (state.explored.has(i)) {
      ctx.fillStyle = PARCH;
      ctx.fillRect(px, py, s + 0.5, s + 0.5);
      ctx.fillStyle = 'rgba(38,53,94,0.16)';
      ctx.fillRect(px, py, s + 0.5, s + 0.5);
    } else {
      ctx.fillStyle = hash2(x, y) > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(px, py, s + 0.5, s + 0.5);
      drawStarfield(ctx, px, py, s, x, y);
      continue;
    }
    // parchment texture: survey dot + occasional age stain
    ctx.fillStyle = 'rgba(122,90,50,0.35)';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(0.8, s * 0.03), 0, Math.PI * 2);
    ctx.fill();
    if (hash2(x * 3, y * 7) > 0.82) {
      ctx.fillStyle = 'rgba(160,120,60,0.13)';
      ctx.beginPath();
      ctx.ellipse(px + s * 0.7, py + s * 0.3, s * 0.24, s * 0.13, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Dawn Gate beacon glows through fog even before it is charted
  {
    const [ex, ey] = center(m.exit);
    const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, s * 2.6);
    glow.addColorStop(0, 'rgba(255,196,80,0.75)');
    glow.addColorStop(1, 'rgba(255,196,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ex, ey, s * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffcf5e';
    ctx.beginPath();
    ctx.arc(ex, ey, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = Math.max(2, s * 0.06);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + state.t * 0.0004;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(a) * s * 0.38, ey + Math.sin(a) * s * 0.38);
      ctx.lineTo(ex + Math.cos(a) * s * 0.52, ey + Math.sin(a) * s * 0.52);
      ctx.stroke();
    }
  }

  // items on charted cells
  const item = (i, fn) => { if (state.explored.has(i)) { const [x, y] = center(i); fn(x, y); } };
  m.traps.forEach((i) => item(i, (x, y) => {
    ctx.fillStyle = 'rgba(30,30,70,0.75)';
    ctx.beginPath();
    ctx.ellipse(x, y, s * 0.36, s * 0.24, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(126,224,210,0.5)';
    ctx.beginPath();
    ctx.ellipse(x - s * 0.1, y - s * 0.05, s * 0.12, s * 0.06, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }));
  m.portals.forEach((i) => item(i, (x, y) => drawPortal(ctx, x, y, s, state.t)));
  m.checkpoints.forEach((i) => item(i, (x, y) => {
    const hit = state.checkpointsHit.has(i);
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.1, y + s * 0.34);
    ctx.lineTo(x - s * 0.1, y - s * 0.36);
    ctx.stroke();
    ctx.fillStyle = hit ? '#2e8b8b' : '#9aa5b1';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.1, y - s * 0.36);
    ctx.lineTo(x + s * 0.3, y - s * 0.24);
    ctx.lineTo(x - s * 0.1, y - s * 0.12);
    ctx.closePath();
    ctx.fill();
  }));
  m.relics.forEach((i) => {
    if (!state.relicsTaken.has(i)) item(i, (x, y) => drawGem(ctx, x, y, s, '#e35d9e'));
  });
  m.flasks.forEach((i) => {
    if (!state.flasksTaken.has(i)) item(i, (x, y) => {
      ctx.fillStyle = '#e07b2a';
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.36);
      ctx.quadraticCurveTo(x + s * 0.26, y + s * 0.05, x + s * 0.2, y + s * 0.3);
      ctx.quadraticCurveTo(x, y + s * 0.44, x - s * 0.2, y + s * 0.3);
      ctx.quadraticCurveTo(x - s * 0.26, y + s * 0.05, x, y - s * 0.36);
      ctx.fill();
    });
  });
  m.keys.forEach((i, k) => {
    if (!state.keysTaken.has(k)) item(i, (x, y) => drawKey(ctx, x, y, s));
  });
  m.gates.forEach((i, g) => item(i, (x, y) => drawGate(ctx, x, y, s, state.gatesOpen.has(g))));

  // hint thread of red ink
  if (state.hintPath && state.hintPath.length > 1) {
    ctx.strokeStyle = 'rgba(200,40,50,0.85)';
    ctx.lineWidth = Math.max(2, s * 0.07);
    ctx.setLineDash([s * 0.22, s * 0.16]);
    ctx.beginPath();
    state.hintPath.forEach((i, k) => {
      const [x, y] = center(i);
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // walls, charted cells only
  ctx.lineCap = 'round';
  for (let i = 0; i < m.w * m.h; i++) {
    if (!state.explored.has(i)) continue;
    const { x, y } = xy(m, i);
    const px = ox + x * s, py = oy + y * s;
    for (const d of DIRS) {
      if (!(m.walls[i] & d.bit)) continue;
      const x1 = d.dx === 1 ? px + s : px;
      const y1 = d.dy === 1 ? py + s : py;
      const x2 = d.dx === -1 ? px : d.dx === 1 ? px + s : px + s;
      const y2 = d.dy === -1 ? py : d.dy === 1 ? py + s : py + s;
      ctx.strokeStyle = 'rgba(90,70,40,0.45)';
      ctx.lineWidth = Math.max(3, s * 0.17);
      ctx.beginPath(); ctx.moveTo(x1, y1 + 1.5); ctx.lineTo(x2, y2 + 1.5); ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(2.4, s * 0.13);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
  }

  // wardens only where the lantern actually reaches
  for (const w of state.wardens) {
    if (!state.lit.has(w.cell) && !w.alert) continue;
    const [x, y] = center(w.cell);
    drawWarden(ctx, x, y, s * 1.08, w.type, w.alert);
  }

  const [pxx, pyy] = center(state.player);
  drawPlayer(ctx, pxx, pyy, s * 1.12);

  // START / EXIT chips
  const chip = (i, text, above) => {
    const [x, y] = center(i);
    ctx.font = `700 ${Math.max(10, s * 0.34)}px Georgia, serif`;
    const tw = ctx.measureText(text).width + 14;
    const bx = Math.min(Math.max(x - tw / 2, 4), canvas.width - tw - 4);
    const by = above ? Math.max(y - s * 0.95, 4) : Math.min(y + s * 0.55, canvas.height - 24);
    ctx.fillStyle = 'rgba(16,24,48,0.88)';
    ctx.strokeStyle = '#d8b45a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, tw, 20, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + tw / 2, by + 11);
  };
  chip(m.start, 'START', false);
  chip(m.exit, 'EXIT · DAWN GATE', true);
}

// The chart: parchment minimap that inks in as the lantern explores.
export function drawChart(canvas, state) {
  const ctx = canvas.getContext('2d');
  const m = state.m;
  const s = Math.min(canvas.width / m.w, canvas.height / m.h);
  const ox = (canvas.width - s * m.w) / 2;
  const oy = (canvas.height - s * m.h) / 2;
  ctx.fillStyle = '#efe0b8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(140,110,60,0.25)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= m.w; gx += 4) {
    ctx.beginPath(); ctx.moveTo(ox + gx * s, oy); ctx.lineTo(ox + gx * s, oy + m.h * s); ctx.stroke();
  }
  for (let gy = 0; gy <= m.h; gy += 4) {
    ctx.beginPath(); ctx.moveTo(ox, oy + gy * s); ctx.lineTo(ox + m.w * s, oy + gy * s); ctx.stroke();
  }
  for (let i = 0; i < m.w * m.h; i++) {
    if (!state.explored.has(i)) continue;
    const { x, y } = xy(m, i);
    ctx.fillStyle = state.lit.has(i) ? '#fff3cf' : '#e2cd96';
    ctx.fillRect(ox + x * s, oy + y * s, s + 0.5, s + 0.5);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, s * 0.16);
  ctx.lineCap = 'round';
  for (let i = 0; i < m.w * m.h; i++) {
    if (!state.explored.has(i)) continue;
    const { x, y } = xy(m, i);
    const px = ox + x * s, py = oy + y * s;
    for (const d of DIRS) {
      if (!(m.walls[i] & d.bit)) continue;
      ctx.beginPath();
      ctx.moveTo(d.dx === 1 ? px + s : px, d.dy === 1 ? py + s : py);
      ctx.lineTo(d.dx === -1 ? px : px + s, d.dy === -1 ? py : py + s);
      ctx.stroke();
    }
  }
  const dot = (i, color, r) => {
    const { x, y } = xy(m, i);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * s, oy + (y + 0.5) * s, r, 0, Math.PI * 2);
    ctx.fill();
  };
  m.gates.forEach((i, g) => { if (state.explored.has(i)) dot(i, state.gatesOpen.has(g) ? '#8a9a5b' : '#8a5a2b', s * 0.32); });
  m.keys.forEach((i, k) => { if (state.explored.has(i) && !state.keysTaken.has(k)) dot(i, '#d99a16', s * 0.3); });
  dot(m.start, '#2e8b8b', s * 0.34);
  // Dawn Gate sun is charted from the start: the way out is worth finding
  const e = xy(m, m.exit);
  ctx.fillStyle = '#e8a020';
  ctx.beginPath();
  ctx.arc(ox + (e.x + 0.5) * s, oy + (e.y + 0.5) * s, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(ox + (e.x + 0.5) * s + Math.cos(a) * s * 0.5, oy + (e.y + 0.5) * s + Math.sin(a) * s * 0.5);
    ctx.lineTo(ox + (e.x + 0.5) * s + Math.cos(a) * s * 0.72, oy + (e.y + 0.5) * s + Math.sin(a) * s * 0.72);
    ctx.stroke();
  }
  dot(state.player, '#b23a48', s * 0.4);
  ctx.strokeStyle = '#fff7dd';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const p = xy(m, state.player);
  ctx.arc(ox + (p.x + 0.5) * s, oy + (p.y + 0.5) * s, s * 0.52, 0, Math.PI * 2);
  ctx.stroke();
}
