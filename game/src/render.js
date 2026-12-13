// Canvas rendering for Tidebound: wet hedge-stone walls, dry sand corridors,
// animated flood water, a lantern keeper, tide pearls and the lighthouse.
// The minimap is the keeper's chart: blank sea until a corridor is explored.
import { COLORS } from './config.js';
import { key, isOpen } from './maze.js';
import { floodedSet, pearlsLeft } from './world.js';

export function mazeGeometry(canvas, run) {
  const cols = run.level.cols, rows = run.level.rows;
  const cell = Math.floor(Math.min(canvas.width / cols, canvas.height / rows));
  return {
    cell,
    ox: Math.floor((canvas.width - cell * cols) / 2),
    oy: Math.floor((canvas.height - cell * rows) / 2),
    cols, rows,
  };
}

export function cellAtPoint(geo, px, py) {
  const x = Math.floor((px - geo.ox) / geo.cell);
  const y = Math.floor((py - geo.oy) / geo.cell);
  if (x < 0 || y < 0 || x >= geo.cols || y >= geo.rows) return null;
  return { x, y };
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

function drawFloorAndWalls(ctx, run, geo, flooded) {
  const { cell, ox, oy } = geo;
  for (let y = 0; y < geo.rows; y++) {
    for (let x = 0; x < geo.cols; x++) {
      const px = ox + x * cell, py = oy + y * cell;
      if (run.grid[y][x] === 1) {
        // Pseudo-3D harbour wall: dark stone body, a lit top face set back
        // from the front edge, brick courses, and hedge tufts on top.
        const frontOpen = isOpen(run.grid, x, y + 1);
        ctx.fillStyle = '#102e21';
        ctx.fillRect(px, py, cell, cell);
        ctx.fillStyle = COLORS.wall;
        ctx.fillRect(px, py, cell, cell - (frontOpen ? cell * 0.22 : 0));
        // Lit top face with a bright rim where it meets the corridor.
        const topH = Math.max(6, cell * 0.36);
        const topGrad = ctx.createLinearGradient(px, py, px, py + topH);
        topGrad.addColorStop(0, '#3da06c');
        topGrad.addColorStop(1, COLORS.wallTop);
        ctx.fillStyle = topGrad;
        roundRect(ctx, px + 1, py + 1, cell - 2, topH, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(170,245,200,0.65)';
        ctx.fillRect(px + 3, py + 2, cell - 6, 2);
        // Hedge tufts on the wall top: harbour texture, kept subtle.
        for (let t = 0; t < 3; t++) {
          const seed = (x * 37 + y * 19 + t * 13) % 10;
          ctx.fillStyle = t === 1 ? 'rgba(110,220,160,0.75)' : 'rgba(64,170,115,0.75)';
          ctx.beginPath();
          ctx.arc(px + cell * (0.2 + t * 0.3), py + cell * (0.15 + (seed % 3) * 0.05),
            cell * (0.12 + (seed % 2) * 0.03), 0, Math.PI * 2);
          ctx.fill();
        }
        if (frontOpen) {
          // Shadow the wall casts onto the corridor below it.
          ctx.fillStyle = 'rgba(6,38,58,0.35)';
          ctx.fillRect(px, py + cell - cell * 0.22, cell, cell * 0.22);
        }
      } else {
        const seen = run.explored.has(key(x, y));
        ctx.fillStyle = flooded.has(key(x, y))
          ? COLORS.waterDeep
          : seen ? COLORS.explored : ((x + y) % 2 ? COLORS.floor : COLORS.floorAlt);
        ctx.fillRect(px, py, cell, cell);
        if (!flooded.has(key(x, y))) {
          // Cobble speckle + a soft inner edge so corridors feel paved.
          ctx.fillStyle = 'rgba(160,128,72,0.35)';
          const seed = (x * 23 + y * 41) % 7;
          ctx.beginPath();
          ctx.arc(px + cell * (0.24 + (seed % 3) * 0.24), py + cell * (0.3 + (seed % 2) * 0.34),
            cell * 0.07, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(150,118,64,0.25)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        }
      }
    }
  }
}

function drawTrail(ctx, run, geo, flooded) {
  const { cell, ox, oy } = geo;
  ctx.fillStyle = 'rgba(217,160,60,0.55)';
  const seenTrail = new Set();
  for (const k of run.trail) {
    if (seenTrail.has(k) || flooded.has(k)) continue;
    seenTrail.add(k);
    const [x, y] = k.split(',').map(Number);
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * cell, oy + (y + 0.5) * cell, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlood(ctx, run, geo, flooded, nowMs) {
  const { cell, ox, oy } = geo;
  for (const k of flooded) {
    const [x, y] = k.split(',').map(Number);
    const px = ox + x * cell, py = oy + y * cell;
    // Depth shading: old water is deep navy, the live wavefront (the last
    // two rings) is bright cyan, so the chase front reads at a glance.
    const depth = run.floodRadius - (run.floodDist.get(k) ?? run.floodRadius);
    const front = depth <= 1;
    const grad = ctx.createLinearGradient(px, py, px, py + cell);
    grad.addColorStop(0, front ? COLORS.waterFront : depth <= 4 ? COLORS.water : COLORS.waterDeep);
    grad.addColorStop(1, front ? COLORS.water : COLORS.waterDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, cell, cell);
    // Moving foam lines make the water read as water, not blue paint.
    ctx.strokeStyle = 'rgba(189,240,255,0.75)';
    ctx.lineWidth = Math.max(1.4, cell * 0.055);
    for (let i = 0; i < (front ? 2 : 1); i++) {
      const phase = ((nowMs / 620) + (x * 0.37 + y * 0.53) + i * 0.5) % 1;
      const wy = py + cell * (0.22 + phase * 0.56);
      ctx.beginPath();
      ctx.moveTo(px + cell * 0.12, wy);
      ctx.quadraticCurveTo(px + cell * 0.5, wy - cell * 0.13, px + cell * 0.88, wy);
      ctx.stroke();
    }
    // Thick white foam crest where the wavefront meets dry sand: the
    // single line a thumbnail reader must see to get the whole game.
    const crest = Math.max(5, cell * 0.16);
    ctx.fillStyle = '#ffffff';
    if (isOpen(run.grid, x, y - 1) && !flooded.has(key(x, y - 1))) ctx.fillRect(px, py, cell, crest);
    if (isOpen(run.grid, x, y + 1) && !flooded.has(key(x, y + 1))) ctx.fillRect(px, py + cell - crest, cell, crest);
    if (isOpen(run.grid, x - 1, y) && !flooded.has(key(x - 1, y))) ctx.fillRect(px, py, crest, cell);
    if (isOpen(run.grid, x + 1, y) && !flooded.has(key(x + 1, y))) ctx.fillRect(px + cell - crest, py, crest, cell);
  }
}

function drawPearls(ctx, run, geo, nowMs) {
  const { cell, ox, oy } = geo;
  for (const pearl of run.pearls) {
    if (pearl.taken) continue;
    const cx = ox + (pearl.x + 0.5) * cell;
    const cy = oy + (pearl.y + 0.5) * cell + Math.sin(nowMs / 380 + pearl.x) * cell * 0.05;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.85);
    glow.addColorStop(0, 'rgba(255,233,168,0.85)');
    glow.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cell, cy - cell, cell * 2, cell * 2);
    // Open shell with the pearl inside, oversized so it reads in a thumbnail.
    ctx.fillStyle = '#7c4a9e';
    ctx.beginPath(); ctx.ellipse(cx, cy + cell * 0.2, cell * 0.46, cell * 0.22, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#c79ae0';
    ctx.beginPath(); ctx.ellipse(cx, cy + cell * 0.17, cell * 0.41, cell * 0.27, 0, Math.PI, Math.PI * 2); ctx.fill();
    const orb = ctx.createRadialGradient(cx - cell * 0.09, cy - cell * 0.16, 1, cx, cy, cell * 0.32);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.55, COLORS.pearl);
    orb.addColorStop(1, '#e8b64c');
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(cx, cy - cell * 0.05, cell * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(146,96,20,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy - cell * 0.05, cell * 0.36, 0, Math.PI * 2); ctx.stroke();
    // Four-point sparkle, pulsing.
    const sp = cell * (0.2 + 0.07 * Math.sin(nowMs / 300 + pearl.y));
    ctx.fillStyle = 'rgba(255,244,190,0.95)';
    ctx.beginPath();
    ctx.moveTo(cx + cell * 0.3, cy - cell * 0.42 - sp);
    ctx.lineTo(cx + cell * 0.34, cy - cell * 0.42);
    ctx.lineTo(cx + cell * 0.3 + sp, cy - cell * 0.38);
    ctx.lineTo(cx + cell * 0.34, cy - cell * 0.34);
    ctx.lineTo(cx + cell * 0.3, cy - cell * 0.38 + sp);
    ctx.lineTo(cx + cell * 0.26, cy - cell * 0.34);
    ctx.lineTo(cx + cell * 0.3 - sp, cy - cell * 0.38);
    ctx.lineTo(cx + cell * 0.26, cy - cell * 0.42);
    ctx.closePath(); ctx.fill();
  }
}

function drawSandbags(ctx, run, geo) {
  const { cell, ox, oy } = geo;
  for (const bag of run.bags) {
    const px = ox + bag.x * cell, py = oy + bag.y * cell;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 2; col++) {
        const bx = px + cell * (0.08 + col * 0.44) + (row ? cell * 0.1 : 0);
        const by = py + cell * (0.5 - row * 0.3);
        ctx.fillStyle = row ? '#c9a35f' : '#b78f45';
        roundRect(ctx, bx, by, cell * 0.42, cell * 0.27, cell * 0.12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(90,60,20,0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }
}

function drawLighthouse(ctx, run, geo, nowMs) {
  const { cell, ox, oy } = geo;
  const cx = ox + (run.exit.x + 0.5) * cell;
  const baseY = oy + (run.exit.y + 1) * cell;
  const locked = pearlsLeft(run) > 0;
  // Gold ring on the exit cell so the goal survives thumbnail shrinking.
  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(cx, oy + (run.exit.y + 0.5) * cell, cell * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  // Rotating beam: the exit is findable from anywhere in the harbour.
  const angle = Math.sin(nowMs / 1600) * 0.85 - 0.4;
  ctx.save();
  ctx.translate(cx, baseY - cell * 1.5);
  ctx.rotate(angle);
  const beam = ctx.createLinearGradient(0, 0, cell * 5.2, 0);
  beam.addColorStop(0, 'rgba(255,233,168,0.72)');
  beam.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(cell * 5.2, -cell * 0.75);
  ctx.lineTo(cell * 5.2, cell * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // Tower, taller than one cell so it reads at thumbnail size.
  const w = cell * 0.8, h = cell * 1.34;
  ctx.fillStyle = '#f4f0e6';
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, baseY);
  ctx.lineTo(cx - w * 0.36, baseY - h);
  ctx.lineTo(cx + w * 0.36, baseY - h);
  ctx.lineTo(cx + w / 2, baseY);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d64541';
  for (const t of [0.24, 0.56]) {
    const y1 = baseY - h * t, y2 = baseY - h * (t + 0.17);
    const w1 = w * (0.5 - 0.14 * t), w2 = w * (0.5 - 0.14 * (t + 0.17));
    ctx.beginPath();
    ctx.moveTo(cx - w1, y1); ctx.lineTo(cx + w1, y1);
    ctx.lineTo(cx + w2, y2); ctx.lineTo(cx - w2, y2);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = COLORS.ink;
  roundRect(ctx, cx - w * 0.42, baseY - h - cell * 0.34, w * 0.84, cell * 0.36, 4); ctx.fill();
  const lamp = ctx.createRadialGradient(cx, baseY - h - cell * 0.16, 1, cx, baseY - h - cell * 0.16, cell * 0.55);
  lamp.addColorStop(0, '#fffbe8');
  lamp.addColorStop(0.4, '#ffe9a8');
  lamp.addColorStop(1, 'rgba(255,233,168,0)');
  ctx.fillStyle = lamp;
  ctx.beginPath(); ctx.arc(cx, baseY - h - cell * 0.16, cell * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(cx, baseY - h - cell * 0.16, cell * 0.16, 0, Math.PI * 2); ctx.fill();
  // Door: gold when open, barred while pearls are missing.
  ctx.fillStyle = locked ? '#5b4a2f' : COLORS.gold;
  roundRect(ctx, cx - cell * 0.15, baseY - cell * 0.42, cell * 0.3, cell * 0.42, cell * 0.14);
  ctx.fill();
  if (locked) {
    ctx.strokeStyle = '#2c2113'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.15, baseY - cell * 0.28); ctx.lineTo(cx + cell * 0.15, baseY - cell * 0.28);
    ctx.moveTo(cx, baseY - cell * 0.42); ctx.lineTo(cx, baseY);
    ctx.stroke();
  }
  // EXIT tag beside the tower: the way out is named, not just implied.
  const tag = locked ? 'EXIT · locked' : 'EXIT ★';
  ctx.font = `900 ${Math.max(14, cell * 0.55)}px system-ui, sans-serif`;
  const tagW = ctx.measureText(tag).width + 16;
  const tagX = Math.min(cx - tagW - cell * 0.55, geo.ox + geo.cols * cell - tagW - 4);
  const tagY = oy + (run.exit.y + 1.15) * cell;
  ctx.fillStyle = COLORS.gold;
  roundRect(ctx, Math.max(geo.ox + 4, tagX), tagY, tagW, cell * 0.68, cell * 0.34);
  ctx.fill();
  ctx.fillStyle = '#4a2f05';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(tag, Math.max(geo.ox + 4, tagX) + tagW / 2, tagY + cell * 0.36);
}

/** Tide compass: a needle ring around the keeper pointing at the next
 *  pearl (or the lighthouse once every pearl is banked), so a wrong turn
 *  is a choice, not a coin flip. The needle is the route tool. */
function drawTideCompass(ctx, run, geo, nowMs) {
  const { cell, ox, oy } = geo;
  const cx = ox + (run.player.px + 0.5) * cell;
  const cy = oy + (run.player.py + 0.5) * cell;
  const targets = run.pearls.filter((p) => !p.taken);
  const target = targets.length
    ? targets.reduce((a, b) =>
        (Math.abs(a.x - run.player.x) + Math.abs(a.y - run.player.y)) <=
        (Math.abs(b.x - run.player.x) + Math.abs(b.y - run.player.y)) ? a : b)
    : run.exit;
  const tx = ox + (target.x + 0.5) * cell, ty = oy + (target.y + 0.5) * cell;
  const ang = Math.atan2(ty - cy, tx - cx);
  const r = cell * 0.98;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Gold needle with a pearl-white tip.
  const nx = cx + Math.cos(ang) * r, ny = cy + Math.sin(ang) * r;
  ctx.fillStyle = COLORS.gold;
  ctx.save();
  ctx.translate(nx, ny); ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(cell * 0.52, 0); ctx.lineTo(-cell * 0.2, -cell * 0.3); ctx.lineTo(-cell * 0.2, cell * 0.3);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,5,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fffbe8';
  ctx.beginPath(); ctx.arc(nx, ny, cell * 0.09, 0, Math.PI * 2); ctx.fill();
}

function drawKeeper(ctx, run, geo, nowMs) {
  const { cell, ox, oy } = geo;
  const cx = ox + (run.player.px + 0.5) * cell;
  const bob = Math.sin(nowMs / 150) * cell * 0.03;
  const cy = oy + (run.player.py + 0.5) * cell + bob;
  // The keeper is drawn half again cell-size: a character, not a dot.
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(1.85, 1.85); ctx.translate(-cx, -cy);
  // Lantern light pool.
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.9);
  glow.addColorStop(0, 'rgba(255,214,110,0.5)');
  glow.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2, cy - cell * 2, cell * 4, cell * 4);
  // Shadow, cloak, head, hat.
  ctx.fillStyle = 'rgba(6,38,58,0.3)';
  ctx.beginPath(); ctx.ellipse(cx, cy + cell * 0.38, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c73e54';
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.34);
  ctx.quadraticCurveTo(cx + cell * 0.34, cy + cell * 0.05, cx + cell * 0.3, cy + cell * 0.4);
  ctx.lineTo(cx - cell * 0.3, cy + cell * 0.4);
  ctx.quadraticCurveTo(cx - cell * 0.34, cy + cell * 0.05, cx, cy - cell * 0.34);
  ctx.fill();
  ctx.fillStyle = '#ffd9b0';
  ctx.beginPath(); ctx.arc(cx, cy - cell * 0.3, cell * 0.19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f5b942';
  ctx.beginPath(); ctx.ellipse(cx, cy - cell * 0.42, cell * 0.3, cell * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  roundRect(ctx, cx - cell * 0.16, cy - cell * 0.62, cell * 0.32, cell * 0.22, 4); ctx.fill();
  // Lantern in the facing hand.
  const lx = cx + run.player.face * cell * 0.42, ly = cy + cell * 0.12;
  ctx.strokeStyle = '#7a4a12'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(cx + run.player.face * cell * 0.2, cy); ctx.lineTo(lx, ly - cell * 0.14); ctx.stroke();
  ctx.fillStyle = '#3a2c14';
  roundRect(ctx, lx - cell * 0.13, ly - cell * 0.14, cell * 0.26, cell * 0.34, 4); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  roundRect(ctx, lx - cell * 0.085, ly - cell * 0.08, cell * 0.17, cell * 0.22, 3); ctx.fill();
  // White ring so the keeper is findable in a thumbnail.
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.52, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // YOU tag above the hat.
  ctx.font = `900 ${Math.max(13, cell * 0.52)}px system-ui, sans-serif`;
  const youW = ctx.measureText('YOU').width + 14;
  ctx.fillStyle = '#c73e54';
  roundRect(ctx, cx - youW / 2, cy - cell * 1.62, youW, cell * 0.8, cell * 0.4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('YOU', cx, cy - cell * 1.21);
}

function drawParticles(ctx, run, geo) {
  const { cell, ox, oy } = geo;
  for (const p of run.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath();
    ctx.arc(ox + (p.x + 0.5) * cell, oy + (p.y + 0.5) * cell, cell * p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawMaze(canvas, run, nowMs) {
  const ctx = canvas.getContext('2d');
  const geo = mazeGeometry(canvas, run);
  ctx.save();
  if (run.shake > 0) {
    ctx.translate((Math.random() - 0.5) * run.shake, (Math.random() - 0.5) * run.shake);
  }
  ctx.fillStyle = '#0a2e26';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const flooded = floodedSet(run);
  drawFloorAndWalls(ctx, run, geo, flooded);
  drawTrail(ctx, run, geo, flooded);
  drawFlood(ctx, run, geo, flooded, nowMs);
  drawSandbags(ctx, run, geo);
  drawPearls(ctx, run, geo, nowMs);
  drawLighthouse(ctx, run, geo, nowMs);
  drawTideCompass(ctx, run, geo, nowMs);
  drawKeeper(ctx, run, geo, nowMs);
  drawParticles(ctx, run, geo);
  // Soft vignette so the harbour reads as a place, not a grid.
  const vig = ctx.createRadialGradient(
    canvas.width / 2, canvas.height / 2, canvas.height * 0.42,
    canvas.width / 2, canvas.height / 2, canvas.width * 0.72);
  vig.addColorStop(0, 'rgba(2,20,30,0)');
  vig.addColorStop(1, 'rgba(2,20,30,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Danger pulse: when the wavefront is within five cells the harbour
  // edges glow red, so pressure is felt before it is read in the HUD.
  const gap = (run.floodDist.get(key(run.player.x, run.player.y)) ?? 99) - run.floodRadius;
  if (run.state === 'playing' && gap <= 5) {
    const pulse = 0.16 + 0.1 * Math.sin(nowMs / 220);
    const danger = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, canvas.height * 0.34,
      canvas.width / 2, canvas.height / 2, canvas.width * 0.62);
    danger.addColorStop(0, 'rgba(214,48,49,0)');
    danger.addColorStop(1, `rgba(214,48,49,${pulse.toFixed(3)})`);
    ctx.fillStyle = danger;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = `rgba(255,90,90,${(pulse + 0.25).toFixed(3)})`;
    ctx.lineWidth = 7;
    ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
  }
  ctx.restore();
  return geo;
}

/** The chart: unexplored sea stays dark, explored corridors ink in. */
export function drawMinimap(canvas, run) {
  const ctx = canvas.getContext('2d');
  const cols = run.level.cols, rows = run.level.rows;
  const cell = Math.min(canvas.width / cols, canvas.height / rows);
  const ox = (canvas.width - cell * cols) / 2;
  const oy = (canvas.height - cell * rows) / 2;
  ctx.fillStyle = '#04182a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const flooded = floodedSet(run);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = key(x, y);
      // Faint harbour silhouette underneath; the chart inks bright only
      // what the keeper has actually explored, so it still fills as you go.
      if (run.grid[y][x] === 1) {
        ctx.fillStyle = '#0d2c3e';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.6, cell + 0.6);
        continue;
      }
      if (!run.explored.has(k)) {
        ctx.fillStyle = '#123a52';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.6, cell + 0.6);
        continue;
      }
      ctx.fillStyle = flooded.has(k) ? '#1b9fd8' : '#e9dcc0';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.6, cell + 0.6);
    }
  }
  for (const pearl of run.pearls) {
    if (pearl.taken) continue;
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(ox + (pearl.x + 0.5) * cell, oy + (pearl.y + 0.5) * cell, Math.max(2.6, cell * 0.42), 0, Math.PI * 2);
    ctx.fill();
  }
  // Lighthouse star and keeper dot, ringed so both survive shrinking.
  const ex = ox + (run.exit.x + 0.5) * cell, ey = oy + (run.exit.y + 0.5) * cell;
  ctx.fillStyle = COLORS.gold;
  ctx.save();
  ctx.translate(ex, ey);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? cell * 0.34 : cell * 0.78;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
  const px = ox + (run.player.px + 0.5) * cell, py = oy + (run.player.py + 0.5) * cell;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#c73e54';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.4, cell * 0.52), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}
