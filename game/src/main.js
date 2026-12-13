// Tidebound main loop: movement, flood clock, HUD, overlays and shot scenes.
// Keyboard steers cell by cell; clicking a corridor routes the keeper along
// the shortest dry path. The flood advances one ring at a time behind you.
import { LEVELS, PLAYER_STEP_MS, FLOOD_GRACE_MS } from './config.js';
import { createRun, tryMove, dropSandbag, advanceFlood, pearlsLeft, chartPercent, starRating, floodedSet } from './world.js';
import { shortestPath, key, isOpen } from './maze.js';
import { drawMaze, drawMinimap, mazeGeometry, cellAtPoint } from './render.js';
import { createInput } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';

const params = new URLSearchParams(location.search);
const seedBase = params.get('seed') || 'tidebound-' + Math.floor(Math.random() * 1e9);
const shot = params.get('shot');

const mazeCanvas = document.getElementById('maze');
const minimapCanvas = document.getElementById('minimap');
const overlay = document.getElementById('overlay');
const banner = document.getElementById('banner');
const el = (id) => document.getElementById(id);

let levelIndex = 0;
let attempt = 0;
let run = createRun(levelIndex, seedBase);
let route = [];
let stepAcc = 0;
let floodAcc = -FLOOD_GRACE_MS;
let bannerUntil = 0;
let lastFrame = performance.now();
let bestTimes = {};

function fmtTime(ms) {
  const total = Math.max(0, ms) / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function showBanner(text, ms = 2200) {
  banner.textContent = text;
  banner.classList.remove('hidden');
  bannerUntil = performance.now() + ms;
}

function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    run.particles.push({
      x: x + (Math.random() - 0.5) * 0.7,
      y: y + (Math.random() - 0.5) * 0.7,
      vx: (Math.random() - 0.5) * 0.03,
      vy: -Math.random() * 0.035,
      life: 1, size: 0.05 + Math.random() * 0.07, color,
    });
  }
}

function updateHud() {
  el('hud-level').textContent = (levelIndex + 1) + ' · ' + run.level.name;
  el('hud-time').textContent = fmtTime(run.elapsedMs);
  el('hud-moves').textContent = String(run.moves);
  el('hud-pearls').textContent = run.pearls.map((p) => (p.taken ? '●' : '○')).join(' ');
  el('hud-bags').textContent = run.bagsLeft > 0 ? '▦'.repeat(run.bagsLeft) : '—';
  el('chart-pct').textContent = chartPercent(run) + '%';
  const flooded = floodedSet(run).size;
  const total = run.floodDist.size;
  const pct = Math.min(100, Math.round((flooded / total) * 100));
  el('tide-fill').style.width = pct + '%';
  const playerDist = run.floodDist.get(key(run.player.x, run.player.y)) ?? 0;
  const keeperPct = Math.min(100, Math.round((playerDist / Math.max(1, run.solution + 14)) * 100));
  el('tide-keeper').style.left = keeperPct + '%';
  const gap = playerDist - run.floodRadius;
  el('tide-label').textContent =
    run.state !== 'playing' ? 'waiting' :
    gap <= 0 ? '⚠ wading — move!' :
    gap <= 4 ? '⚠ ' + gap + ' cells behind you' :
    pct + '% flooded';
  el('tide-label').style.color = gap <= 4 && run.state === 'playing' ? '#ff9d9d' : '';
}

function showOverlay({ kicker, title, html, button, foot }) {
  overlay.querySelector('.card-kicker').textContent = kicker;
  el('overlay-keys').style.display = run.state === 'ready' ? '' : 'none';
  el('overlay-title').textContent = title;
  el('overlay-text').innerHTML = html;
  el('overlay-btn').textContent = button;
  el('overlay-foot').textContent = foot || '';
  overlay.classList.remove('hidden');
}
function hideOverlay() { overlay.classList.add('hidden'); }

function startLevel(index, freshAttempt = false) {
  levelIndex = index;
  if (freshAttempt) attempt += 1;
  run = createRun(levelIndex, seedBase + ':try:' + attempt);
  route = [];
  stepAcc = 0;
  floodAcc = -FLOOD_GRACE_MS;
  run.state = 'playing';
  hideOverlay();
  showBanner('Level ' + (index + 1) + ' — ' + run.level.name + ': find ' + run.pearls.length + ' pearls!', 2600);
  updateHud();
}

function winRun() {
  run.state = 'won';
  sfx.win();
  burst(run.exit.x, run.exit.y, '#ffe9a8', 42);
  burst(run.exit.x, run.exit.y, '#7de8fa', 26);
  const stars = starRating(run);
  const prevBest = bestTimes[levelIndex];
  if (!prevBest || run.elapsedMs < prevBest) bestTimes[levelIndex] = run.elapsedMs;
  const last = levelIndex >= LEVELS.length - 1;
  showOverlay({
    kicker: 'THE LAMP IS LIT',
    title: last ? 'King Tide beaten!' : 'Harbour saved!',
    html: '<span class="stars">' + '★'.repeat(stars) + '☆'.repeat(3 - stars) + '</span>' +
      '<span class="result-grid">' +
      '<span class="stat"><span>TIME</span><strong>' + fmtTime(run.elapsedMs) + '</strong></span>' +
      '<span class="stat"><span>MOVES</span><strong>' + run.moves + '</strong></span>' +
      '<span class="stat"><span>CHART</span><strong>' + chartPercent(run) + '%</strong></span>' +
      '</span>The flood took the lower harbour, but the light is on and the boats can see home.',
    button: last ? '↻  Play again from Low Tide' : '▶  Next harbour: ' + LEVELS[levelIndex + 1].name,
    foot: 'Best time here: ' + fmtTime(bestTimes[levelIndex]),
  });
}

function drownRun() {
  run.state = 'drowned';
  run.shake = 9;
  sfx.drown();
  burst(run.player.x, run.player.y, '#7de8fa', 34);
  showOverlay({
    kicker: 'THE TIDE CAUGHT THE LANTERN',
    title: 'Swept away…',
    html: 'You charted <b>' + chartPercent(run) + '%</b> of ' + run.level.name +
      ' in <b>' + fmtTime(run.elapsedMs) + '</b> and <b>' + run.moves + ' moves</b>. ' +
      'Drop a sandbag behind you at a choke point, and never trust a dead end.',
    button: '↻  Try ' + run.level.name + ' again',
    foot: 'The harbour reshapes itself every attempt.',
  });
}

function handleMoveResult(result) {
  if (result === 'wall') { sfx.bump(); route = []; return; }
  if (result === 'pearl') {
    sfx.pearl();
    burst(run.player.x, run.player.y, '#ffe9a8', 22);
    const left = pearlsLeft(run);
    if (left === 0) { sfx.unlock(); showBanner('✦ All pearls! The lighthouse door is open — run!'); }
    else showBanner('✦ Tide pearl! ' + left + ' still out there.');
  } else if (result === 'locked') {
    sfx.locked();
    showBanner('🔒 Barred — ' + pearlsLeft(run) + ' pearl(s) still missing.');
  } else if (result === 'exit') {
    winRun();
  } else if (result === 'water') {
    sfx.splash();
    burst(run.player.x, run.player.y, '#7de8fa', 10);
  } else {
    sfx.step();
  }
  updateHud();
}

function stepOnce(dir) {
  handleMoveResult(tryMove(run, dir.x, dir.y));
}

function doSandbag() {
  if (run.state !== 'playing') return;
  const result = dropSandbag(run, performance.now());
  if (result === 'dropped') {
    sfx.bag();
    burst(run.prevCell.x, run.prevCell.y, '#e6c887', 12);
    showBanner('▦ Sandbag down — the flood is dammed there. (' + run.bagsLeft + ' left)', 1800);
  } else if (result === 'none') showBanner('No sandbags left!');
  else showBanner('Move first — the bag goes behind you.', 1600);
  updateHud();
}

function togglePause() {
  if (run.state === 'playing') {
    run.state = 'paused';
    showOverlay({
      kicker: 'PAUSED', title: 'Holding breath',
      html: 'The tide waits for no one — except now. Press <b>P</b> or the button to run again.',
      button: '▶  Keep running', foot: '',
    });
  } else if (run.state === 'paused') {
    run.state = 'playing';
    hideOverlay();
  }
  updateHud();
}

const input = createInput({
  onAction(action) {
    if (action === 'steer') route = [];
    else if (action === 'sandbag') doSandbag();
    else if (action === 'pause') togglePause();
    else if (action === 'restart') { if (run.state !== 'ready') startLevel(levelIndex, true); }
    else if (action === 'sound') toggleSound();
    else if (action === 'confirm') overlayButton();
  },
  onCellClick(cell) {
    if (run.state !== 'playing') return;
    // Clicking a wall routes to the nearest corridor instead of doing nothing.
    if (!isOpen(run.grid, cell.x, cell.y)) {
      let best = null, bestD = 99;
      for (let y = 0; y < run.level.rows; y++)
        for (let x = 0; x < run.level.cols; x++) {
          if (!isOpen(run.grid, x, y)) continue;
          const d = Math.abs(x - cell.x) + Math.abs(y - cell.y);
          if (d < bestD) { bestD = d; best = { x, y }; }
        }
      if (!best) return;
      cell = best;
    }
    const path = shortestPath(run.grid, run.player, cell, floodedSet(run));
    if (path && path.length) {
      route = path;
      burst(cell.x, cell.y, '#ffffff', 6);
    }
  },
});
input.bindCanvas(mazeCanvas, (px, py) => cellAtPoint(mazeGeometry(mazeCanvas, run), px, py));

function toggleSound() {
  setMuted(!isMuted());
  el('btn-sound').textContent = isMuted() ? '♪ Sound off' : '♪ Sound on';
}

function overlayButton() {
  if (run.state === 'ready') startLevel(0);
  else if (run.state === 'paused') togglePause();
  else if (run.state === 'won') startLevel(levelIndex >= LEVELS.length - 1 ? 0 : levelIndex + 1);
  else if (run.state === 'drowned') startLevel(levelIndex, true);
}
el('overlay-btn').addEventListener('click', overlayButton);
el('btn-bag').addEventListener('click', doSandbag);
el('btn-pause').addEventListener('click', togglePause);
el('btn-restart').addEventListener('click', () => { if (run.state !== 'ready') startLevel(levelIndex, true); });
el('btn-sound').addEventListener('click', toggleSound);

/** Walk the keeper along a real route for deterministic screenshot scenes. */
function walkRouteTo(target, maxSteps = 400) {
  const path = shortestPath(run.grid, run.player, target) || [];
  for (const cell of path.slice(0, maxSteps)) {
    tryMove(run, cell.x - run.player.x, cell.y - run.player.y);
  }
  run.player.px = run.player.x;
  run.player.py = run.player.y;
}

function setupShotScene(name) {
  // A mid-run harbour: one pearl banked, flood eating the lower corridors,
  // chart half inked — every required element visible in one frame.
  levelIndex = name === 'win' ? 0 : 1;
  run = createRun(levelIndex, 'tidebound-cover');
  run.state = 'playing';
  hideOverlay();
  const firstPearl = [...run.pearls].sort((a, b) =>
    (run.floodDist.get(key(a.x, a.y)) || 0) - (run.floodDist.get(key(b.x, b.y)) || 0))[0];
  walkRouteTo(firstPearl);
  if (name === 'cover') {
    // Head on toward the lighthouse so the trail crosses the frame.
    const path = shortestPath(run.grid, run.player, run.exit) || [];
    const stop = path[Math.floor(path.length * 0.38)];
    if (stop) walkRouteTo(stop);
    dropSandbag(run, performance.now());
    run.elapsedMs = 47300;
    const pd = run.floodDist.get(key(run.player.x, run.player.y)) || 20;
    run.floodRadius = Math.max(6, pd - 3);
    showBanner('⚠ FLOOD 3 CELLS BEHIND YOU — RUN!', 60000);
  } else if (name === 'pearl') {
    run.elapsedMs = 28900;
    const pd = run.floodDist.get(key(run.player.x, run.player.y)) || 16;
    run.floodRadius = Math.max(4, pd - 7);
    burst(run.player.x, run.player.y, '#ffe9a8', 26);
    showBanner('✦ Tide pearl! ' + pearlsLeft(run) + ' still out there.', 60000);
  } else if (name === 'flood') {
    const path = shortestPath(run.grid, run.player, run.exit) || [];
    const stop = path[Math.floor(path.length * 0.2)];
    if (stop) walkRouteTo(stop);
    dropSandbag(run, performance.now());
    run.elapsedMs = 66400;
    const pd = run.floodDist.get(key(run.player.x, run.player.y)) || 20;
    run.floodRadius = Math.max(8, pd - 4);
    showBanner('▦ Sandbag holding — tide 4 cells behind!', 60000);
  } else if (name === 'win') {
    for (const pearl of run.pearls) walkRouteTo(pearl);
    walkRouteTo(run.exit);
    run.elapsedMs = 81200;
    const pd = run.floodDist.get(key(run.player.x, run.player.y)) || 30;
    run.floodRadius = Math.max(10, pd - 12);
    winRun();
  }
  run.player.px = run.player.x;
  run.player.py = run.player.y;
  updateHud();
}

function frame(now) {
  const dt = Math.min(80, now - lastFrame);
  lastFrame = now;
  if (bannerUntil && now > bannerUntil) { banner.classList.add('hidden'); bannerUntil = 0; }

  if (run.state === 'playing' && !shot) {
    run.elapsedMs += dt;
    // Movement: routed clicks first, held keys override.
    const heldDir = input.direction();
    const wading = floodedSet(run).has(key(run.player.x, run.player.y));
    stepAcc += dt;
    const stepMs = wading ? PLAYER_STEP_MS * 2.1 : input.sprinting() ? PLAYER_STEP_MS / 1.75 : PLAYER_STEP_MS;
    while (stepAcc >= stepMs && run.state === 'playing') {
      stepAcc -= stepMs;
      if (heldDir) stepOnce(heldDir);
      else if (route.length) {
        const next = route[0];
        const dx = next.x - run.player.x, dy = next.y - run.player.y;
        if (Math.abs(dx) + Math.abs(dy) === 1) { route.shift(); stepOnce({ x: dx, y: dy }); }
        else route = [];
      } else break;
    }
    // Flood clock.
    floodAcc += dt;
    while (floodAcc >= run.level.floodMs && run.state === 'playing') {
      floodAcc -= run.level.floodMs;
      advanceFlood(run, now);
      const pd = run.floodDist.get(key(run.player.x, run.player.y)) ?? 0;
      if (run.floodRadius - pd >= 3) { drownRun(); break; }
      if (pd - run.floodRadius === 3) showBanner('⚠ The tide is 3 cells behind you!', 1600);
      updateHud();
    }
    if (Math.floor(now / 100) !== Math.floor((now - dt) / 100)) updateHud();
  }

  // Smooth keeper glide toward its cell, particles, shake decay.
  run.player.px += (run.player.x - run.player.px) * Math.min(1, dt / 55);
  run.player.py += (run.player.y - run.player.py) * Math.min(1, dt / 55);
  for (const p of run.particles) { p.x += p.vx; p.y += p.vy; p.life -= dt / 750; }
  run.particles = run.particles.filter((p) => p.life > 0);
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt / 28);

  drawMaze(mazeCanvas, run, now);
  drawMinimap(minimapCanvas, run);
  requestAnimationFrame(frame);
}

if (shot) setupShotScene(shot);
updateHud();
requestAnimationFrame(frame);

// Small handle for automated playtests; harmless in normal play.
window.__tidebound = {
  state: () => ({
    state: run.state, level: levelIndex, moves: run.moves,
    player: { x: run.player.x, y: run.player.y }, exit: run.exit,
    pearlsLeft: pearlsLeft(run), pearls: run.pearls.map((p) => ({ x: p.x, y: p.y, taken: p.taken })),
    floodRadius: run.floodRadius,
    gap: (run.floodDist.get(key(run.player.x, run.player.y)) ?? 99) - run.floodRadius,
    bagsLeft: run.bagsLeft, chart: chartPercent(run),
  }),
};
