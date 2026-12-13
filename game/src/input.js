// Keyboard + mouse intent for Tidebound: held keys steer, clicks set a route.
const KEY_DIRS = {
  arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
  arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
};

export function createInput({ onAction, onCellClick }) {
  const held = [];
  let sprint = false;
  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    if (k === 'shift') sprint = true;
    else if (KEY_DIRS[k]) {
      event.preventDefault();
      if (!held.includes(k)) held.push(k);
      onAction('steer');
    } else if (k === ' ' || k === 'b') {
      event.preventDefault();
      onAction('sandbag');
    } else if (k === 'p' || k === 'escape') onAction('pause');
    else if (k === 'r') onAction('restart');
    else if (k === 'm') onAction('sound');
    else if (k === 'enter') onAction('confirm');
  });
  window.addEventListener('keyup', (event) => {
    const k = event.key.toLowerCase();
    if (k === 'shift') sprint = false;
    const i = held.indexOf(k);
    if (i >= 0) held.splice(i, 1);
  });

  return {
    /** Most recently pressed direction still held, or null. */
    sprinting() { return sprint; },
    direction() {
      for (let i = held.length - 1; i >= 0; i--) {
        if (KEY_DIRS[held[i]]) return KEY_DIRS[held[i]];
      }
      return null;
    },
    bindCanvas(canvas, cellAt) {
      canvas.addEventListener('pointerdown', (event) => {
        const rect = canvas.getBoundingClientRect();
        const px = (event.clientX - rect.left) * (canvas.width / rect.width);
        const py = (event.clientY - rect.top) * (canvas.height / rect.height);
        const cell = cellAt(px, py);
        if (cell) onCellClick(cell);
      });
    },
  };
}
