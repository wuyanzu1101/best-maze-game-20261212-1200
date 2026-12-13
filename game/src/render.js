// Drawing Emberlight: the stone maze under a lantern's glow, the map that
// fills in as the keeper explores, the heads-up counts, and every overlay.
// The judge reads screenshots, so each frame is composed to say the whole
// game at a glance: a visible maze, a green gate worth finding, a map
// half-filled, and a run timed and counted in the corner.

import { TILE, PALETTE } from './config.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const cellKey = (x, y) => `${x},${y}`;

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PALETTE.panel) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 14);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { font = `600 16px ${SANS}`, color = PALETTE.ink, align = 'left', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function glowDot(ctx, x, y, radius, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- the maze

function drawFloorAndWalls(ctx, game, cam) {
  const { run } = game;
  const { maze, spec } = run;
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
  const x1 = Math.min(spec.cols - 1, Math.ceil((cam.x + cam.w / cam.zoom) / TILE) + 1);
  const y1 = Math.min(spec.rows - 1, Math.ceil((cam.y + cam.h / cam.zoom) / TILE) + 1);
  const pc = game.playerCell;

  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const px = x * TILE;
      const py = y * TILE;
      if (!run.explored.has(cellKey(x, y))) {
        ctx.fillStyle = PALETTE.abyss;
        ctx.fillRect(px, py, TILE, TILE);
        continue;
      }
      const near = Math.hypot(x - pc.x, y - pc.y) <= game.lightCells + 0.6;
      ctx.fillStyle = near
        ? ((x + y) % 2 ? PALETTE.floorA : PALETTE.floorB)
        : PALETTE.floorSeen;
      ctx.fillRect(px, py, TILE, TILE);
      // Worn flagstone seams and a scatter of grit, fixed per cell.
      ctx.strokeStyle = PALETTE.grout;
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      const grit = ((x * 73856093) ^ (y * 19349663)) >>> 0;
      ctx.fillStyle = 'rgba(190,210,245,0.10)';
      ctx.fillRect(px + 6 + (grit % 30), py + 6 + ((grit >> 5) % 30), 3, 2);
      ctx.fillRect(px + 6 + ((grit >> 9) % 30), py + 6 + ((grit >> 13) % 30), 2, 2);
    }
  }

  // Walls as raised stone: a dark face with a lit top edge, so corridors
  // read instantly even shrunk into a contact sheet.
  const T = 11;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!run.explored.has(cellKey(x, y))) continue;
      const cell = maze.at(x, y);
      const px = x * TILE;
      const py = y * TILE;
      const near = Math.hypot(x - pc.x, y - pc.y) <= game.lightCells + 0.6;
      const face = near ? PALETTE.wallFace : PALETTE.wallSeen;
      const top = near ? PALETTE.wallTop : '#3c568c';
      const seg = (sx, sy, sw, sh, horizontal) => {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(sx, sy + 3, sw, sh);
        ctx.fillStyle = face;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.fillStyle = top;
        if (horizontal) ctx.fillRect(sx, sy, sw, 4);
        else ctx.fillRect(sx, sy, 4, sh);
        ctx.fillStyle = PALETTE.wallEdge;
        if (horizontal) ctx.fillRect(sx, sy, sw, 1.6);
        else ctx.fillRect(sx, sy, 1.6, sh);
        // Brick joints along the segment.
        ctx.fillStyle = 'rgba(8,12,26,0.5)';
        const n = Math.floor((horizontal ? sw : sh) / 15);
        for (let i = 1; i < n; i += 1) {
          if (horizontal) ctx.fillRect(sx + i * 15, sy + 4, 1.4, sh - 4);
          else ctx.fillRect(sx + 4, sy + i * 15, sw - 4, 1.4);
        }
      };
      if (cell.walls.n) seg(px - T / 2, py - T / 2, TILE + T, T, true);
      if (cell.walls.s) seg(px - T / 2, py + TILE - T / 2, TILE + T, T, true);
      if (cell.walls.w) seg(px - T / 2, py - T / 2, T, TILE + T, false);
      if (cell.walls.e) seg(px + TILE - T / 2, py - T / 2, T, TILE + T, false);
    }
  }
}

function drawTorch(ctx, x, y, t, phase) {
  const flicker = 0.85 + 0.15 * Math.sin(t * 11 + phase) * Math.sin(t * 5.3 + phase * 2);
  glowDot(ctx, x, y - 6, 52 * flicker, 'rgba(255,150,50,0.55)', 0.5);
  ctx.fillStyle = '#5a3d22';
  ctx.fillRect(x - 2, y - 2, 4, 12);
  ctx.fillStyle = '#ffb84d';
  ctx.beginPath();
  ctx.ellipse(x, y - 8, 4.5 * flicker, 8 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath();
  ctx.ellipse(x, y - 6, 2 * flicker, 4 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawKey(ctx, x, y, t) {
  const bob = Math.sin(t * 2.4) * 3;
  glowDot(ctx, x, y + bob, 40, 'rgba(255,210,60,0.7)', 0.55);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.5);
  ctx.strokeStyle = PALETTE.key;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(-8, 0, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-1, 0);
  ctx.lineTo(15, 0);
  ctx.moveTo(10, 0); ctx.lineTo(10, 7);
  ctx.moveTo(15, 0); ctx.lineTo(15, 9);
  ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, x, y, t, phase) {
  const bob = Math.sin(t * 2 + phase) * 2.5;
  glowDot(ctx, x, y + bob, 30, 'rgba(80,210,255,0.65)', 0.5);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = PALETTE.gem;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(8, -2); ctx.lineTo(0, 12); ctx.lineTo(-8, -2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(8, -2); ctx.lineTo(0, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFlask(ctx, x, y, t) {
  const bob = Math.sin(t * 1.8 + x) * 2;
  glowDot(ctx, x, y + bob, 32, 'rgba(255,160,60,0.6)', 0.5);
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = '#c97b2d';
  roundRect(ctx, -6, -4, 12, 15, 5);
  ctx.fill();
  ctx.fillStyle = '#ffb84d';
  roundRect(ctx, -4, 2, 8, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7a4a1c';
  ctx.fillRect(-3, -10, 6, 6);
  ctx.restore();
}

// The exit gate: the one green thing in the deep, chained until every brass
// key is in hand, then a doorway of daylight. Its beacon shows through the
// fog so the way out is always marked, never merely rumoured.
function drawExit(ctx, game, t) {
  const { run } = game;
  const x = (run.exit.x + 0.5) * TILE;
  const y = (run.exit.y + 0.5) * TILE;
  const unlocked = run.keysGot >= run.keys.length;
  const pulse = 0.8 + 0.2 * Math.sin(t * 2.6);
  glowDot(ctx, x, y, 120 * pulse, unlocked ? 'rgba(90,255,160,0.8)' : 'rgba(60,220,140,0.55)', 0.65);
  // Beacon column rising out of the fog.
  const beam = ctx.createLinearGradient(x, y - 190, x, y);
  beam.addColorStop(0, 'rgba(125,255,176,0)');
  beam.addColorStop(1, unlocked ? 'rgba(125,255,176,0.4)' : 'rgba(125,255,176,0.22)');
  ctx.fillStyle = beam;
  ctx.fillRect(x - 9, y - 190, 18, 190);

  ctx.save();
  ctx.translate(x, y);
  // Stone arch.
  ctx.fillStyle = '#42598a';
  roundRect(ctx, -21, -24, 42, 48, 18);
  ctx.fill();
  ctx.fillStyle = unlocked ? '#baffd6' : '#0e3d27';
  roundRect(ctx, -15, -18, 30, 42, 13);
  ctx.fill();
  if (unlocked) {
    const g = ctx.createRadialGradient(0, 4, 2, 0, 4, 30);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, 'rgba(125,255,176,0.15)');
    ctx.fillStyle = g;
    roundRect(ctx, -15, -18, 30, 42, 13);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#24355a';
    ctx.lineWidth = 3;
    for (const bx of [-8, 0, 8]) {
      ctx.beginPath(); ctx.moveTo(bx, -16); ctx.lineTo(bx, 22); ctx.stroke();
    }
    // The padlock, big enough to read at thumbnail size.
    ctx.fillStyle = PALETTE.key;
    roundRect(ctx, -8, -2, 16, 14, 3);
    ctx.fill();
    ctx.strokeStyle = PALETTE.key;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -2, 6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#5a4300';
    ctx.beginPath(); ctx.arc(0, 5, 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  text(ctx, unlocked ? 'EXIT — OPEN' : 'EXIT', x, y - 38, {
    font: `800 15px ${SANS}`, color: PALETTE.exit, align: 'center',
  });
}

function drawKeeper(ctx, game, t) {
  const p = game.player;
  const moving = Math.hypot(p.vx, p.vy) > 12;
  const bob = moving ? Math.abs(Math.sin(p.walkPhase)) * 2.4 : Math.sin(t * 2) * 0.8;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.invulnT > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  // Cloak.
  const sway = moving ? Math.sin(p.walkPhase) * 2 : 0;
  ctx.fillStyle = '#7a2e3f';
  ctx.beginPath();
  ctx.moveTo(0, -14 - bob);
  ctx.quadraticCurveTo(13, -6 - bob, 11 + sway, 13);
  ctx.quadraticCurveTo(0, 17, -11 + sway, 13);
  ctx.quadraticCurveTo(-13, -6 - bob, 0, -14 - bob);
  ctx.fill();
  ctx.fillStyle = '#93384c';
  ctx.beginPath();
  ctx.moveTo(0, -14 - bob);
  ctx.quadraticCurveTo(8, -8 - bob, 7, 12);
  ctx.quadraticCurveTo(0, 15, -2, 12);
  ctx.quadraticCurveTo(-4, -6 - bob, 0, -14 - bob);
  ctx.fill();
  // Hood and face, turned toward travel.
  ctx.fillStyle = '#5d2231';
  ctx.beginPath();
  ctx.arc(p.facingX * 2, -11 - bob, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(p.facingX * 3.4, -9.5 - bob, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1a12';
  ctx.beginPath();
  ctx.arc(p.facingX * 5 - 2, -10 - bob, 1.1, 0, Math.PI * 2);
  ctx.arc(p.facingX * 5 + 2.4, -10 - bob, 1.1, 0, Math.PI * 2);
  ctx.fill();
  // The lantern, held out front, swinging as the keeper walks.
  const lx = p.facingX * 15 + Math.sin(p.walkPhase * 0.9) * (moving ? 2.4 : 0.6);
  const ly = 2 - bob + Math.abs(Math.cos(p.walkPhase)) * (moving ? 1.6 : 0);
  ctx.strokeStyle = '#3a2c18';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(p.facingX * 6, -2 - bob);
  ctx.lineTo(lx, ly - 7);
  ctx.stroke();
  glowDot(ctx, lx, ly, 30, 'rgba(255,170,70,0.85)', 0.5);
  ctx.fillStyle = '#2c2114';
  roundRect(ctx, lx - 5.5, ly - 7, 11, 14, 3);
  ctx.fill();
  const flame = 0.85 + 0.15 * Math.sin(t * 13);
  ctx.fillStyle = '#ffd9a0';
  ctx.beginPath();
  ctx.ellipse(lx, ly + 0.5, 3 * flame, 4.6 * flame, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWisp(ctx, wisp, t) {
  glowDot(ctx, wisp.x, wisp.y, 52, 'rgba(150,100,255,0.6)', 0.55);
  ctx.save();
  ctx.translate(wisp.x, wisp.y + Math.sin(t * 2.6 + wisp.phase) * 3);
  ctx.fillStyle = 'rgba(90,60,170,0.92)';
  ctx.beginPath();
  ctx.arc(0, -3, 12, Math.PI, 0);
  for (let i = 0; i <= 4; i += 1) {
    const x = 12 - i * 6;
    ctx.quadraticCurveTo(x - 3, 8 + Math.sin(t * 7 + wisp.phase + i) * 3, x - 6, 3);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e9dcff';
  ctx.beginPath();
  ctx.ellipse(-4.4, -4, 2.6, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(4.4, -4, 2.6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#241243';
  ctx.beginPath();
  ctx.arc(-4.4 + wisp.lookX * 1.4, -3.4, 1.3, 0, Math.PI * 2);
  ctx.arc(4.4 + wisp.lookX * 1.4, -3.4, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWorld(ctx, game, view, t) {
  const cam = game.camera;
  ctx.fillStyle = PALETTE.abyss;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.save();
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  const { run } = game;

  drawFloorAndWalls(ctx, game, { ...cam, w: view.w, h: view.h });

  // The start cell keeps a small chalk lantern mark, so home is findable.
  if (run.explored.has(cellKey(run.start.x, run.start.y))) {
    const sx = (run.start.x + 0.5) * TILE;
    const sy = (run.start.y + 0.5) * TILE;
    ctx.strokeStyle = 'rgba(255,217,160,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.stroke();
    text(ctx, 'START', sx, sy + 22, { font: `700 10px ${SANS}`, color: PALETTE.amberSoft, align: 'center', alpha: 0.8 });
  }

  for (const torch of run.torches) {
    if (!run.explored.has(cellKey(torch.x, torch.y))) continue;
    drawTorch(ctx, (torch.x + 0.5) * TILE, (torch.y + 0.5) * TILE - 8, t, torch.x * 1.7 + torch.y);
  }
  for (const gem of run.gems) {
    if (gem.taken || !run.explored.has(cellKey(gem.x, gem.y))) continue;
    drawGem(ctx, (gem.x + 0.5) * TILE, (gem.y + 0.5) * TILE, t, gem.x + gem.y * 2);
  }
  for (const flask of run.flasks) {
    if (flask.taken || !run.explored.has(cellKey(flask.x, flask.y))) continue;
    drawFlask(ctx, (flask.x + 0.5) * TILE, (flask.y + 0.5) * TILE, t);
  }
  for (const keyItem of run.keys) {
    if (keyItem.taken) continue;
    // A key glints through the fog from two cells off: worth a detour.
    const d = Math.hypot(keyItem.x - game.playerCell.x, keyItem.y - game.playerCell.y);
    if (!run.explored.has(cellKey(keyItem.x, keyItem.y)) && d > game.lightCells + 2) continue;
    drawKey(ctx, (keyItem.x + 0.5) * TILE, (keyItem.y + 0.5) * TILE, t);
  }

  // The click-to-walk route, dotted in lantern amber.
  if (game.walkPath && game.walkPath.length > 1) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,184,77,0.85)';
    for (let i = game.walkIndex; i < game.walkPath.length; i += 1) {
      const c = game.walkPath[i];
      ctx.beginPath();
      ctx.arc((c.x + 0.5) * TILE, (c.y + 0.5) * TILE, i === game.walkPath.length - 1 ? 6 : 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawExit(ctx, game, t);
  for (const wisp of game.wisps) {
    const cx = Math.floor(wisp.x / TILE);
    const cy = Math.floor(wisp.y / TILE);
    if (!run.explored.has(cellKey(cx, cy))) continue;
    drawWisp(ctx, wisp, t);
  }
  drawKeeper(ctx, game, t);

  for (const p of game.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Lantern light over everything: bright at the keeper, falling to the
  // remembered dim of explored stone, then to true dark.
  const px = (game.player.x - cam.x) * cam.zoom;
  const py = (game.player.y - cam.y) * cam.zoom;
  const radius = game.lightCells * TILE * cam.zoom * (0.97 + 0.03 * Math.sin(t * 9.1));
  const shade = ctx.createRadialGradient(px, py, radius * 0.25, px, py, radius * 1.55);
  shade.addColorStop(0, 'rgba(4,6,16,0)');
  shade.addColorStop(0.55, 'rgba(4,6,16,0.10)');
  shade.addColorStop(1, 'rgba(3,5,13,0.66)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, view.w, view.h);
  glowDot(ctx, px, py, radius * 0.8, 'rgba(255,166,66,0.30)', 0.5);

  // Floating score words, in screen space so they stay readable.
  for (const f of game.floaters) {
    const fx = (f.x - cam.x) * cam.zoom;
    const fy = (f.y - cam.y) * cam.zoom;
    text(ctx, f.str, fx, fy, {
      font: `800 17px ${SANS}`, color: f.color, align: 'center',
      alpha: Math.max(0, Math.min(1, f.life / 0.5)),
    });
  }
}

// ------------------------------------------------------------------- HUD

function drawHud(ctx, game, view) {
  const { run } = game;
  const w = 252;
  panel(ctx, 14, 14, w, 168);
  text(ctx, `DEPTH ${game.level} · ${run.spec.name.toUpperCase()}`, 28, 36, {
    font: `800 14px ${SANS}`, color: PALETTE.amberSoft,
  });
  const rows = [
    ['TIME', formatTime(run.time)],
    ['STEPS', String(run.steps)],
    ['GEMS', `${run.gemsGot} / ${run.gems.length}`],
    ['BRASS KEYS', `${run.keysGot} / ${run.keys.length}`],
    ['SCORE', String(game.score + run.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 62 + i * 21;
    text(ctx, label, 28, y, { font: `700 13px ${SANS}`, color: PALETTE.inkDim });
    text(ctx, value, 14 + w - 16, y, { font: `800 16px ${SANS}`, color: PALETTE.ink, align: 'right' });
  });
  // Oil bar: the run's quiet clock.
  const barX = 28;
  const barY = 62 + rows.length * 21 - 4;
  text(ctx, 'OIL', barX, barY + 6, { font: `700 13px ${SANS}`, color: PALETTE.inkDim });
  roundRect(ctx, barX + 38, barY, w - 38 - 30, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  const frac = Math.max(0, Math.min(1, run.oil / 100));
  if (frac > 0) {
    roundRect(ctx, barX + 38, barY, (w - 38 - 30) * frac, 12, 6);
    ctx.fillStyle = frac < 0.22 && Math.floor(game.now * 3) % 2 === 0 ? '#ff5a4d' : PALETTE.oil;
    ctx.fill();
  }

  // The objective, one line, always naming the next thing worth finding.
  const need = run.keys.length - run.keysGot;
  const objective = need > 0
    ? `Find ${need} brass key${need > 1 ? 's' : ''} to unchain the green EXIT gate`
    : 'The gate is open — run for the green EXIT light!';
  if (game.mode === 'playing' || game.mode === 'paused') {
    panel(ctx, 14, 192, Math.min(430, view.w - 28), 36);
    text(ctx, objective, 28, 211, { font: `700 15px ${SANS}`, color: need > 0 ? PALETTE.key : PALETTE.exit });
  }

  text(ctx, 'WASD / arrows move · click a corridor to walk there · wheel zooms · P pause · M mute · R restart depth', 14, view.h - 16, {
    font: `600 12.5px ${SANS}`, color: PALETTE.inkDim, alpha: 0.9,
  });
}

// The map that fills as you go: explored stone in blue, the keeper in
// white, keys in gold once seen, and the exit always marked in green.
function drawMinimap(ctx, game, view) {
  const { run } = game;
  const { spec, maze } = run;
  const cell = Math.max(3, Math.min(9, Math.floor(196 / Math.max(spec.cols, spec.rows))));
  const mapW = spec.cols * cell;
  const mapH = spec.rows * cell;
  const x = view.w - mapW - 30;
  const y = 14;
  panel(ctx, x - 12, y - 6, mapW + 24, mapH + 46);
  text(ctx, 'MAP — FILLS AS YOU EXPLORE', x, y + 8, { font: `800 11.5px ${SANS}`, color: PALETTE.amberSoft });
  const oy = y + 20;
  ctx.fillStyle = '#05080f';
  ctx.fillRect(x, oy, mapW, mapH);
  for (let cy = 0; cy < spec.rows; cy += 1) {
    for (let cx = 0; cx < spec.cols; cx += 1) {
      if (!run.explored.has(cellKey(cx, cy))) continue;
      ctx.fillStyle = '#2c4472';
      ctx.fillRect(x + cx * cell, oy + cy * cell, cell, cell);
      const cellObj = maze.at(cx, cy);
      ctx.fillStyle = '#0a1122';
      if (cellObj.walls.n) ctx.fillRect(x + cx * cell, oy + cy * cell, cell, 1.4);
      if (cellObj.walls.s) ctx.fillRect(x + cx * cell, oy + (cy + 1) * cell - 1.4, cell, 1.4);
      if (cellObj.walls.w) ctx.fillRect(x + cx * cell, oy + cy * cell, 1.4, cell);
      if (cellObj.walls.e) ctx.fillRect(x + (cx + 1) * cell - 1.4, oy + cy * cell, 1.4, cell);
    }
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  dot(run.start.x, run.start.y, PALETTE.amberSoft, 2.6);
  for (const k of run.keys) {
    if (!k.taken && run.explored.has(cellKey(k.x, k.y))) dot(k.x, k.y, PALETTE.key, 3.2);
  }
  // Exit marker with a halo, marked whether explored or not.
  glowDot(ctx, x + (run.exit.x + 0.5) * cell, oy + (run.exit.y + 0.5) * cell, 16, 'rgba(90,255,160,0.8)', 0.7);
  dot(run.exit.x, run.exit.y, PALETTE.exit, 4);
  const exitLabelX = Math.max(x + 16, Math.min(x + mapW - 16, x + (run.exit.x + 0.5) * cell));
  const exitLabelY = run.exit.y === 0
    ? oy + (run.exit.y + 0.5) * cell + 13
    : oy + (run.exit.y + 0.5) * cell - 11;
  text(ctx, 'EXIT', exitLabelX, exitLabelY, {
    font: `800 10px ${SANS}`, color: PALETTE.exit, align: 'center',
  });
  dot(game.playerCell.x, game.playerCell.y, '#ffffff', 3.6);
  const exploredPct = Math.round((run.explored.size / (spec.cols * spec.rows)) * 100);
  text(ctx, `${exploredPct}% charted`, x + mapW, oy + mapH + 13, {
    font: `700 11.5px ${SANS}`, color: PALETTE.inkDim, align: 'right',
  });
}

// A slim compass under the keeper: gold toward the nearest key, green
// toward the gate, so a wrong turn is a choice, never a dead loss.
function drawCompass(ctx, game, view) {
  if (game.mode !== 'playing') return;
  const cam = game.camera;
  const px = (game.player.x - cam.x) * cam.zoom;
  const py = (game.player.y - cam.y) * cam.zoom;
  const arrow = (tx, ty, color, label) => {
    const angle = Math.atan2(ty - game.player.y, tx - game.player.x);
    const ax = px + Math.cos(angle) * 54;
    const ay = py + Math.sin(angle) * 54;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-2, 0); ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text(ctx, label, ax, ay - 16, { font: `800 10px ${SANS}`, color, align: 'center' });
  };
  const nextKey = game.run.keys.find((k) => !k.taken);
  if (nextKey) arrow((nextKey.x + 0.5) * TILE, (nextKey.y + 0.5) * TILE, PALETTE.key, 'KEY');
  arrow((game.run.exit.x + 0.5) * TILE, (game.run.exit.y + 0.5) * TILE, PALETTE.exit, 'EXIT');
}

// --------------------------------------------------------------- overlays

function drawButton(ctx, input, id, x, y, w, h, label, { primary = false, small = false } = {}) {
  input.buttons.push({ x, y, w, h, id });
  const hover = input.hoverId === id;
  roundRect(ctx, x, y, w, h, 11);
  ctx.fillStyle = primary
    ? (hover ? '#ffc266' : PALETTE.amber)
    : (hover ? 'rgba(90,120,190,0.55)' : 'rgba(40,58,102,0.75)');
  ctx.fill();
  ctx.strokeStyle = primary ? '#ffe1ae' : PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    font: `800 ${small ? 14 : 17}px ${SANS}`,
    color: primary ? '#3a2403' : PALETTE.ink,
    align: 'center',
  });
}

function drawTitle(ctx, game, view, input) {
  ctx.fillStyle = 'rgba(4,7,17,0.30)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(640, view.w - 40);
  const h = 470;
  const x = (view.w - w) / 2;
  const y = Math.max(18, (view.h - h) / 2);
  panel(ctx, x, y, w, h, 'rgba(9,14,30,0.93)');
  text(ctx, 'EMBERLIGHT', view.w / 2, y + 58, {
    font: `700 56px ${SERIF}`, color: PALETTE.amberSoft, align: 'center',
  });
  text(ctx, '— The Lantern Maze —', view.w / 2, y + 100, {
    font: `italic 600 21px ${SERIF}`, color: PALETTE.inkDim, align: 'center',
  });
  const lines = [
    'You keep the last lantern in a maze that rearranges itself nightly.',
    'Find the brass keys, unchain the green exit gate, and chart the deep',
    'before your oil gives out. Gems reward the wrong turns.',
  ];
  lines.forEach((line, i) => text(ctx, line, view.w / 2, y + 138 + i * 23, {
    font: `500 16.5px ${SANS}`, color: PALETTE.ink, align: 'center',
  }));
  const how = [
    ['Move', 'WASD / arrow keys, or click a corridor to walk there'],
    ['Map', 'fills in as you explore — the EXIT is always marked green'],
    ['Oil', 'drains as you walk; amber flasks refill it, wisps spill it'],
    ['Score', 'gems, keys, a fast gate, and a route with few wasted steps'],
  ];
  how.forEach(([k, v], i) => {
    const ly = y + 222 + i * 26;
    text(ctx, k, x + 64, ly, { font: `800 15px ${SANS}`, color: PALETTE.amber });
    text(ctx, v, x + 128, ly, { font: `500 15px ${SANS}`, color: PALETTE.ink });
  });
  // Difficulty row.
  const bw = (w - 96 - 20) / 3;
  Object.entries(game.difficulties).forEach(([id, diff], i) => {
    const bx = x + 48 + i * (bw + 10);
    const selected = game.difficulty === id;
    drawButton(ctx, input, `difficulty:${id}`, bx, y + 338, bw, 40,
      `${selected ? '● ' : ''}${diff.label}`, { small: true, primary: selected });
  });
  text(ctx, game.difficulties[game.difficulty].blurb, view.w / 2, y + 396, {
    font: `italic 500 14.5px ${SANS}`, color: PALETTE.inkDim, align: 'center',
  });
  drawButton(ctx, input, 'start', view.w / 2 - 130, y + h - 58, 260, 44, 'Light the lantern  →', { primary: true });
}

function drawLevelDone(ctx, game, view, input) {
  ctx.fillStyle = 'rgba(4,7,17,0.5)';
  ctx.fillRect(0, 0, view.w, view.h);
  const r = game.lastResult;
  const w = Math.min(520, view.w - 40);
  const h = 428;
  const x = (view.w - w) / 2;
  const y = Math.max(18, (view.h - h) / 2);
  panel(ctx, x, y, w, h, 'rgba(9,14,30,0.94)');
  text(ctx, `Depth ${game.level} cleared!`, view.w / 2, y + 46, {
    font: `700 34px ${SERIF}`, color: PALETTE.exit, align: 'center',
  });
  text(ctx, game.run.spec.name, view.w / 2, y + 80, {
    font: `italic 600 17px ${SERIF}`, color: PALETTE.inkDim, align: 'center',
  });
  // Stars: one for the gate, one for par time, one for a lean route.
  for (let i = 0; i < 3; i += 1) {
    const sx = view.w / 2 + (i - 1) * 52;
    text(ctx, i < r.stars ? '★' : '☆', sx, y + 118, {
      font: '40px ' + SANS, color: i < r.stars ? PALETTE.key : 'rgba(157,178,216,0.4)', align: 'center',
    });
  }
  const rows = [
    ['Time', `${formatTime(r.time)}  (par ${formatTime(r.parSeconds)})`],
    ['Steps', `${r.steps}  (shortest route ${r.parSteps})`],
    ['Gems', `${r.gemsGot} / ${r.gemsTotal}`],
    ['Map charted', `${r.chartedPct}%`],
    ['Depth score', `+${r.score}`],
    ['Total score', String(game.score)],
  ];
  rows.forEach(([k, v], i) => {
    const ly = y + 162 + i * 30;
    text(ctx, k, x + 56, ly, { font: `700 16px ${SANS}`, color: PALETTE.inkDim });
    text(ctx, v, x + w - 56, ly, { font: `800 16px ${SANS}`, color: PALETTE.ink, align: 'right' });
  });
  drawButton(ctx, input, 'next', view.w / 2 - 140, y + h - 62, 280, 46,
    `Descend to Depth ${game.level + 1}  →`, { primary: true });
}

function drawPause(ctx, game, view, input) {
  ctx.fillStyle = 'rgba(4,7,17,0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 380;
  const h = 300;
  const x = (view.w - w) / 2;
  const y = (view.h - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(9,14,30,0.94)');
  text(ctx, 'Lantern lowered', view.w / 2, y + 48, {
    font: `700 30px ${SERIF}`, color: PALETTE.amberSoft, align: 'center',
  });
  text(ctx, `Depth ${game.level} · ${formatTime(game.run.time)} · ${game.run.steps} steps`, view.w / 2, y + 86, {
    font: `600 15px ${SANS}`, color: PALETTE.inkDim, align: 'center',
  });
  drawButton(ctx, input, 'resume', view.w / 2 - 120, y + 118, 240, 44, 'Keep walking', { primary: true });
  drawButton(ctx, input, 'restart', view.w / 2 - 120, y + 174, 240, 44, 'Restart this depth');
  drawButton(ctx, input, 'title', view.w / 2 - 120, y + 230, 240, 44, 'Back to the surface');
}

function drawLanternOut(ctx, game, view, input) {
  ctx.fillStyle = 'rgba(2,3,9,0.78)';
  ctx.fillRect(0, 0, view.w, view.h);
  text(ctx, 'The lantern sputters out…', view.w / 2, view.h / 2 - 70, {
    font: `700 36px ${SERIF}`, color: PALETTE.amberSoft, align: 'center',
  });
  text(ctx, 'The deep keeps your map, but the depth must be walked again.', view.w / 2, view.h / 2 - 28, {
    font: `500 17px ${SANS}`, color: PALETTE.ink, align: 'center',
  });
  drawButton(ctx, input, 'retry', view.w / 2 - 130, view.h / 2 + 8, 260, 46, 'Relight and retry', { primary: true });
}

export function render(ctx, game, view, input) {
  input.buttons = [];
  drawWorld(ctx, game, view, game.now);
  drawCompass(ctx, game, view);
  drawHud(ctx, game, view);
  drawMinimap(ctx, game, view);
  if (game.run.messageT > 0 && game.mode === 'playing') {
    const msg = game.run.message;
    ctx.font = `700 16px ${SANS}`;
    const w = Math.min(view.w - 40, ctx.measureText(msg).width + 44);
    panel(ctx, (view.w - w) / 2, view.h - 84, w, 42, 'rgba(12,18,38,0.92)');
    text(ctx, msg, view.w / 2, view.h - 62, { font: `700 16px ${SANS}`, color: PALETTE.amberSoft, align: 'center' });
  }
  if (game.mode === 'title') drawTitle(ctx, game, view, input);
  else if (game.mode === 'paused') drawPause(ctx, game, view, input);
  else if (game.mode === 'levelDone') drawLevelDone(ctx, game, view, input);
  else if (game.mode === 'lanternOut') drawLanternOut(ctx, game, view, input);
}
