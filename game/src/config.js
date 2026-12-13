// Tidebound tuning: five harbours, each bigger, wetter and less forgiving.
// floodMs = milliseconds between flood steps (one corridor cell per step,
// spreading by shortest-path distance from the harbour mouth).
export const LEVELS = [
  { name: 'Low Tide',    cols: 21, rows: 13, pearls: 2, bags: 3, floodMs: 980, loops: 7 },
  { name: 'Harbour Wall', cols: 23, rows: 15, pearls: 3, bags: 3, floodMs: 900, loops: 8 },
  { name: 'The Narrows', cols: 25, rows: 15, pearls: 3, bags: 3, floodMs: 820,  loops: 9 },
  { name: 'Storm Surge', cols: 27, rows: 17, pearls: 4, bags: 4, floodMs: 740,  loops: 10 },
  { name: 'King Tide',   cols: 29, rows: 17, pearls: 4, bags: 4, floodMs: 670,  loops: 11 },
];

export const PLAYER_STEP_MS = 118;   // one cell of keeper movement
export const FLOOD_GRACE_MS = 2600;  // calm before the first water arrives
export const BAG_HOLD_MS = 5200;     // a sandbag dams its cell this long

export const COLORS = {
  floor: '#f2e3ba',       // dry harbour sand
  floorAlt: '#e2d2ae',
  explored: '#f4ead2',
  trail: '#d9b96a',
  wall: '#1c4d35',        // wet hedge-stone
  wallTop: '#22604a',
  wallEdge: '#0d2a1f',
  water: '#128fc4',
  waterDeep: '#0a6ea8',
  waterFront: '#2fd4f7',   // the live wavefront crest
  foam: '#bdf0ff',
  gold: '#f5b942',
  pearl: '#fff3c4',
  ink: '#06263a',
};
