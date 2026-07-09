export const GRID_W = 36;
export const GRID_H = 18;
export const TILE = 32;
export const MAZE_X = 64;
export const MAZE_Y = 80;
export const FLOOR = 16;
export const FOG = 17;
export const GATE = 18;

const DIRS = [
  { dx: 0, dy: -1, key: 'n' },
  { dx: 1, dy: 0, key: 'e' },
  { dx: 0, dy: 1, key: 's' },
  { dx: -1, dy: 0, key: 'w' },
];

const wrapRow = 12;
const den = {
  left: 15,
  top: 7,
  right: 20,
  bottom: 9,
};

function makeGrid(fill = 0) {
  return Array.from({ length: GRID_H }, () => Array(GRID_W).fill(fill));
}

function openRectBorder(grid, left, top, right, bottom) {
  for (let x = left; x <= right; x += 1) {
    grid[top][x] = 1;
    grid[bottom][x] = 1;
  }
  for (let y = top; y <= bottom; y += 1) {
    grid[y][left] = 1;
    grid[y][right] = 1;
  }
}

function openColumn(grid, x, top, bottom) {
  for (let y = top; y <= bottom; y += 1) grid[y][x] = 1;
}

function openRow(grid, y, left, right) {
  for (let x = left; x <= right; x += 1) grid[y][x] = 1;
}

function setDen(grid) {
  for (let y = den.top; y <= den.bottom; y += 1) {
    for (let x = den.left; x <= den.right; x += 1) {
      grid[y][x] = 2;
    }
  }
  grid[6][17] = 3;
}

export function createMaze() {
  const grid = makeGrid(0);

  openRectBorder(grid, 1, 1, 34, 16);
  openRectBorder(grid, 5, 4, 30, 13);
  openRectBorder(grid, 10, 6, 25, 11);

  openColumn(grid, 5, 1, 13);
  openColumn(grid, 30, 1, 13);
  openColumn(grid, 10, 4, 11);
  openColumn(grid, 25, 4, 11);
  openColumn(grid, 17, 11, 16);

  openRow(grid, wrapRow, 1, 34);
  grid[wrapRow][0] = 1;
  grid[wrapRow][35] = 1;

  setDen(grid);

  // Ensure the gate is visually present but only usable by predators.
  grid[6][17] = 3;

  return grid;
}

export function isDenTile(x, y) {
  return x >= den.left && x <= den.right && y >= den.top && y <= den.bottom;
}

export function isGateTile(x, y) {
  return x === 17 && y === 6;
}

export function isOpenCell(grid, x, y, allowGate = false, allowDen = false) {
  if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return false;
  const tile = grid[y][x];
  if (tile === 1) return true;
  if (allowGate && tile === 3) return true;
  if (allowDen && tile === 2) return true;
  return false;
}

export function tileAtPoint(x, y) {
  return {
    tx: Math.floor((x - MAZE_X) / TILE),
    ty: Math.floor((y - MAZE_Y) / TILE),
  };
}

export function pointAtTile(tx, ty) {
  return {
    x: MAZE_X + tx * TILE + TILE / 2,
    y: MAZE_Y + ty * TILE + TILE / 2,
  };
}

export function inBounds(tx, ty) {
  return tx >= 0 && ty >= 0 && tx < GRID_W && ty < GRID_H;
}

export function tileKey(tx, ty) {
  return `${tx},${ty}`;
}

export function neighborsFor(grid, tx, ty, opts = {}) {
  const { allowGate = false, allowDen = false, wrap = true } = opts;
  const out = [];
  for (const dir of DIRS) {
    let nx = tx + dir.dx;
    let ny = ty + dir.dy;
    if (wrap && ty === wrapRow) {
      if (nx < 0) nx = GRID_W - 1;
      if (nx >= GRID_W) nx = 0;
    }
    if (isOpenCell(grid, nx, ny, allowGate, allowDen)) {
      out.push({ x: nx, y: ny, dir: dir.key });
    }
  }
  return out;
}

export function bfsFlood(grid, startTx, startTy, maxSteps, opts = {}) {
  const { allowGate = false, allowDen = false } = opts;
  const queue = [{ x: startTx, y: startTy, d: 0 }];
  const seen = new Map([[tileKey(startTx, startTy), 0]]);
  while (queue.length) {
    const cur = queue.shift();
    for (const next of neighborsFor(grid, cur.x, cur.y, { allowGate, allowDen })) {
      const nd = cur.d + 1;
      const key = tileKey(next.x, next.y);
      if (nd > maxSteps || seen.has(key)) continue;
      seen.set(key, nd);
      queue.push({ x: next.x, y: next.y, d: nd });
    }
  }
  return seen;
}

export function bfsDistances(grid, startTx, startTy, opts = {}) {
  const { allowGate = false, allowDen = false } = opts;
  const queue = [{ x: startTx, y: startTy, d: 0 }];
  const seen = new Map([[tileKey(startTx, startTy), 0]]);
  while (queue.length) {
    const cur = queue.shift();
    for (const next of neighborsFor(grid, cur.x, cur.y, { allowGate, allowDen })) {
      const nd = cur.d + 1;
      const key = tileKey(next.x, next.y);
      if (seen.has(key)) continue;
      seen.set(key, nd);
      queue.push({ x: next.x, y: next.y, d: nd });
    }
  }
  return seen;
}

export function validateMaze(grid) {
  const issues = [];
  let openCount = 0;
  let gateCount = 0;
  let denCount = 0;
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      if (grid[y][x] === 0) continue;
      if (grid[y][x] === 3) gateCount += 1;
      if (grid[y][x] === 2) denCount += 1;
      openCount += 1;
    }
  }
  if (gateCount !== 1) issues.push(`expected exactly one gate, found ${gateCount}`);
  if (denCount === 0) issues.push('expected a den chamber');

  const passable = (x, y) => {
    if (!inBounds(x, y)) return false;
    const tile = grid[y][x];
    return tile === 1 || tile === 2 || tile === 3;
  };

  const start = { x: 1, y: 1 };
  const q = [start];
  const seen = new Set([tileKey(start.x, start.y)]);
  while (q.length) {
    const cur = q.shift();
    for (const dir of DIRS) {
      let nx = cur.x + dir.dx;
      let ny = cur.y + dir.dy;
      if (cur.y === wrapRow) {
        if (nx < 0) nx = GRID_W - 1;
        if (nx >= GRID_W) nx = 0;
      }
      if (!passable(nx, ny)) continue;
      const key = tileKey(nx, ny);
      if (seen.has(key)) continue;
      seen.add(key);
      q.push({ x: nx, y: ny });
    }
  }

  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      if (!passable(x, y)) continue;
      if (!seen.has(tileKey(x, y)) && !isDenTile(x, y)) {
        issues.push(`unreachable tile ${x},${y}`);
      }
      if (grid[y][x] === 1) {
        const deg = neighborsFor(grid, x, y, { allowGate: false, allowDen: false }).length;
        if (deg < 2 && !(x === 0 || x === 35)) {
          issues.push(`dead end at ${x},${y} degree ${deg}`);
        }
      }
    }
  }

  return { issues, openCount };
}

export function spawnPoint() {
  return { tx: 17, ty: 14 };
}

export function gatePoint() {
  return pointAtTile(17, 6);
}

export function denCenter() {
  return pointAtTile(17, 8);
}
