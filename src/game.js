import {
  bfsDistances,
  bfsFlood,
  createMaze,
  denCenter,
  gatePoint,
  GRID_H,
  GRID_W,
  FOG,
  GATE,
  FLOOR,
  isDenTile,
  isGateTile,
  isOpenCell,
  MAZE_X,
  MAZE_Y,
  pointAtTile,
  spawnPoint,
  tileAtPoint,
  TILE,
  validateMaze,
} from './maze.js';

const BG = '#03060c';
const OPEN = '#0a1422';
const WALL = '#16293d';
const RIM = '#24506b';
const PLAYER = '#46f0e0';
const PLANKTON = '#b8f5c8';
const SONAR = '#5ef2ff';
const LURE = '#ffd166';
const LISTENER = '#c46bff';
const FLARE = '#ff7a59';
const INK = '#0b0a1f';
const TEXT = '#e6edf3';
const SUBTEXT = '#8a94a6';

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
const ORDER = ['up', 'left', 'down', 'right'];
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
const KEY_TO_DIR = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

const TILE_CENTER = TILE / 2;
const STAGE_W = 1280;
const STAGE_H = 720;
const SONAR_COOLDOWN = 3.5;
const INK_COOLDOWN = 8;
const INK_RADIUS = 80;
const INK_DURATION = 3;
const SONAR_MARK_DURATION = 1.5;
const COUNTDOWN_TIME = 2.0;
const CLEAR_TIME = 1.6;
const PULSE_VISIBLE_TIME = 0.9;
const DRIFTER_SPAWN = 25;
const DRIFTER_LIFE = 12;
const LURE_LINGER = 2;
const LISTENER_LINGER = 5;
const FLARE_LINGER = 4;
const SONAR_RANGE_BASE = 9;
const LURE_BASE = 128;
const LURE_RANGE = 192;
const FLARE_RADIUS = 192;
const SPEED_PLAYER = 128;
const SPEED_LURE = 116;
const SPEED_LISTENER = 120;
const SPEED_LISTENER_MAX = 184;
const SPEED_LISTENER_ACCEL = 50;
const LISTENER_TURN_THRESHOLD = 130;
const SPEED_FLARE = 116;
const SPEED_DRIFTER = 64;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function normalizeDir(dir) {
  return dir && DIRS[dir] ? dir : null;
}

function tileCenter(tx, ty) {
  return pointAtTile(tx, ty);
}

function dirVec(dir) {
  return DIRS[dir] || DIRS.up;
}

function dirList() {
  return ['up', 'right', 'down', 'left'];
}

function isAtCenter(entity) {
  return Math.abs(entity.x - tileCenter(entity.tx, entity.ty).x) < 0.6
    && Math.abs(entity.y - tileCenter(entity.tx, entity.ty).y) < 0.6;
}

function makeSpriteCycle(mapping, direction, moving, frameTime, alt = true) {
  const frames = mapping[direction];
  if (!frames) return 0;
  if (!moving) return frames[0];
  return frames[Math.floor(frameTime * 8) % frames.length];
}

function makeOffscreen(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function tintFrames(images, color) {
  return images.map((img) => {
    const c = makeOffscreen(img.width);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  });
}

function worldToScreen(x, y) {
  return { x, y };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawLabel(ctx, text, x, y, opts = {}) {
  const {
    size = 24,
    color = TEXT,
    alpha = 1,
    letterSpacing = 0,
    align = 'left',
    shadow = 0,
  } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = `${size}px SFMono-Regular, Consolas, "Liberation Mono", Menlo, monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = shadow ? color : 'transparent';
  ctx.shadowBlur = shadow;
  if (letterSpacing === 0) {
    ctx.fillText(text, x, y);
  } else {
    let cursor = x;
    const chars = text.split('');
    const width = chars.reduce((acc) => acc + size * 0.56 + letterSpacing, 0);
    if (align === 'center') cursor -= width / 2;
    if (align === 'right') cursor -= width;
    for (const ch of chars) {
      ctx.fillText(ch, cursor, y);
      cursor += size * 0.56 + letterSpacing;
    }
  }
  ctx.restore();
}

function drawParagraph(ctx, lines, x, y, opts = {}) {
  const { size = 22, color = TEXT, alpha = 1, lineHeight = 1.5, align = 'left' } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = `${size}px SFMono-Regular, Consolas, "Liberation Mono", Menlo, monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * size * lineHeight));
  ctx.restore();
}

function drawIcon(ctx, img, x, y, size = TILE) {
  ctx.drawImage(img, x, y, size, size);
}

function openOrWrapNeighbor(grid, tx, ty, dir, allowGate = false, allowDen = false) {
  let nx = tx + dir.x;
  let ny = ty + dir.y;
  if (ty === 12 && nx < 0) nx = GRID_W - 1;
  if (ty === 12 && nx >= GRID_W) nx = 0;
  if (!isOpenCell(grid, nx, ny, allowGate, allowDen)) return null;
  return { tx: nx, ty: ny };
}

function bfsPathDistance(grid, fromTx, fromTy, toTx, toTy, allowGate = false, allowDen = false) {
  if (fromTx === toTx && fromTy === toTy) return 0;
  const map = bfsDistances(grid, toTx, toTy, { allowGate, allowDen });
  const key = `${fromTx},${fromTy}`;
  return map.has(key) ? map.get(key) : Infinity;
}

function lineOfSight(grid, ax, ay, bx, by, opts = {}) {
  const { allowGate = false, allowDen = false } = opts;
  const steps = Math.max(1, Math.ceil(dist(ax, ay, bx, by) / 6));
  for (let i = 1; i < steps; i += 1) {
    const x = lerp(ax, bx, i / steps);
    const y = lerp(ay, by, i / steps);
    const { tx, ty } = tileAtPoint(x, y);
    if (!isOpenCell(grid, tx, ty, allowGate, allowDen)) return false;
  }
  return true;
}

function wrapAwarePoint(ax, ay, bx, by, wrapRow) {
  const candidates = [{ x: bx, y: by }];
  const dx = bx - ax;
  if (Math.abs(dx) > 576) {
    candidates.push({ x: bx - Math.sign(dx) * 1152, y: by });
  }
  return candidates;
}

function tileKey(tx, ty) {
  return `${tx},${ty}`;
}

function createPlankton(grid) {
  const set = new Set();
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      if (grid[y][x] === 1) {
        if (y === 12 && (x === 0 || x === 35)) continue;
        set.add(tileKey(x, y));
      }
    }
  }
  return set;
}

function makePredator(kind, tx, ty, dir = 'left') {
  const base = {
    kind,
    tx,
    ty,
    x: tileCenter(tx, ty).x,
    y: tileCenter(tx, ty).y,
    dir,
    speed: 0,
    targetDir: dir,
    state: 'patrol',
    huntTimer: 0,
    linger: 0,
    frameTime: 0,
    progress: 0,
    nextTx: tx,
    nextTy: ty,
    markTimer: 0,
    pulseTimer: 0,
    flareTimer: 7,
    flarePhase: 'idle',
    flarePhaseTime: 0,
    speedNow: 0,
    blotted: false,
    fix: { tx, ty },
  };
  if (kind === 'lure') {
    base.speed = SPEED_LURE;
    base.speedNow = SPEED_LURE;
  }
  if (kind === 'listener') {
    base.speed = SPEED_LISTENER;
    base.speedNow = SPEED_LISTENER;
  }
  if (kind === 'flarefish') {
    base.speed = SPEED_FLARE;
    base.speedNow = SPEED_FLARE;
  }
  return base;
}

function resetPredator(pred, spawn) {
  pred.tx = spawn.tx;
  pred.ty = spawn.ty;
  pred.x = tileCenter(spawn.tx, spawn.ty).x;
  pred.y = tileCenter(spawn.tx, spawn.ty).y;
  pred.dir = spawn.dir || pred.dir;
  pred.targetDir = pred.dir;
  pred.state = 'patrol';
  pred.huntTimer = 0;
  pred.linger = 0;
  pred.frameTime = 0;
  pred.progress = 0;
  pred.nextTx = pred.tx;
  pred.nextTy = pred.ty;
  pred.markTimer = 0;
  pred.pulseTimer = 0;
  pred.flareTimer = 7;
  pred.flarePhase = 'idle';
  pred.flarePhaseTime = 0;
  pred.speedNow = pred.speed;
  pred.fix = { tx: pred.tx, ty: pred.ty };
}

export class Game {
  constructor(canvas, images) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.images = images;
    this.sonarTint = tintFrames(images['sonar-pulse'], SONAR);
    this.listenerTint = tintFrames(images['sonar-pulse'], LISTENER);
    this.wrapRow = 12;
    this.uiScale = 1;
    this.pixelRatio = Math.max(1, window.devicePixelRatio || 1);
    this.keysDown = new Set();
    this.heldDirs = new Map();
    this.justPressed = new Set();
    this.menuIndex = 0;
    this.pauseIndex = 0;
    this.gameOverIndex = 0;
    this.titlePulse = 0;
    this.time = 0;
    this.accumulator = 0;
    this.lastNow = performance.now();
    this.activePointer = null;
    this.state = 'title';
    this.depth = 1;
    this.score = 0;
    this.lives = 3;
    this.message = '';
    this.messageTimer = 0;
    this.countdown = 0;
    this.clearedTimer = 0;
    this.sonarCooldown = 0;
    this.inkCooldown = 0;
    this.sonarPulse = null;
    this.inkClouds = [];
    this.drifter = null;
    this.drifterTimer = DRIFTER_SPAWN;
    this.sonarWaveTimer = 0;
    this.sonarWaveDuration = 0.9;
    this.startState = null;
    this.lastSeen = null;
    this.resize();
    this.setupInput();
    this.beginRun();
    this.state = 'title';
  }

  resize() {
    const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    this.uiScale = scale;
    const width = Math.floor(STAGE_W * this.pixelRatio);
    const height = Math.floor(STAGE_H * this.pixelRatio);
    this.canvas.width = width;
    this.canvas.height = height;
    this.canvas.style.width = `${Math.floor(STAGE_W * scale)}px`;
    this.canvas.style.height = `${Math.floor(STAGE_H * scale)}px`;
    this.canvas.style.left = `${Math.floor((window.innerWidth - STAGE_W * scale) / 2)}px`;
    this.canvas.style.top = `${Math.floor((window.innerHeight - STAGE_H * scale) / 2)}px`;
    this.canvas.style.position = 'absolute';
    this.ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  setupInput() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const dir = KEY_TO_DIR[e.code];
      if (dir) {
        this.keysDown.add(e.code);
        this.heldDirs.set(e.code, this.time);
        this.justPressed.add(e.code);
        this.onDirection(dir);
        e.preventDefault();
        return;
      }
      if (e.code === 'Space') {
        this.justPressed.add(e.code);
        this.onAction('space');
        e.preventDefault();
        return;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.justPressed.add(e.code);
        this.onAction('shift');
        e.preventDefault();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        this.justPressed.add(e.code);
        this.onAction('escape');
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => {
      const dir = KEY_TO_DIR[e.code];
      if (dir) {
        this.keysDown.delete(e.code);
        this.heldDirs.delete(e.code);
      }
    });

    window.addEventListener('resize', () => this.resize());
  }

  beginRun() {
    this.depth = 1;
    this.score = 0;
    this.lives = 3;
    this.beginTrench(true);
    this.state = 'countdown';
    this.countdown = COUNTDOWN_TIME;
    this.menuIndex = 0;
    this.pauseIndex = 0;
    this.gameOverIndex = 0;
  }

  beginTrench(first = false) {
    this.grid = createMaze();
    const validation = validateMaze(this.grid);
    if (validation.issues.length && !this.validationWarned) {
      console.warn('Maze validation issues:', validation.issues);
      this.validationWarned = true;
    }
    this.seen = Array.from({ length: GRID_H }, () => Array(GRID_W).fill(false));
    this.plankton = createPlankton(this.grid);
    this.player = {
      tx: spawnPoint().tx,
      ty: spawnPoint().ty,
      x: tileCenter(spawnPoint().tx, spawnPoint().ty).x,
      y: tileCenter(spawnPoint().tx, spawnPoint().ty).y,
      dir: 'left',
      desired: 'left',
      frameTime: 0,
      moving: false,
      progress: 0,
      nextTx: spawnPoint().tx,
      nextTy: spawnPoint().ty,
      brightness: 0,
      sonarTimer: 0,
      inkTimer: 0,
      dead: false,
    };
    const gate = { tx: 17, ty: 6 };
    this.predators = [
      makePredator('lure', gate.tx, gate.ty, 'down'),
      makePredator('listener', gate.tx, gate.ty, 'down'),
      makePredator('flarefish', gate.tx, gate.ty, 'down'),
    ];
    this.predators.forEach((pred) => resetPredator(pred, gate));
    this.drifter = null;
    this.drifterTimer = DRIFTER_SPAWN;
    this.sonarCooldown = 0;
    this.inkCooldown = 0;
    this.sonarPulse = null;
    this.sonarWaveTimer = 0;
    this.inkClouds = [];
    this.countdown = COUNTDOWN_TIME;
    this.clearedTimer = 0;
    this.message = first ? '' : 'DIVE';
    this.messageTimer = 1.2;
    this.state = 'countdown';
    this.lastSeen = null;
    this.revealAround(this.player.tx, this.player.ty, 0, true);
    this.revealTile(this.player.tx, this.player.ty);
  }

  onDirection(dir) {
    if (this.state === 'title') {
      if (dir === 'up') this.menuIndex = Math.max(0, this.menuIndex - 1);
      if (dir === 'down') this.menuIndex = Math.min(1, this.menuIndex + 1);
      return;
    }
    if (this.state === 'howto') return;
    if (this.state === 'paused') {
      if (dir === 'up') this.pauseIndex = Math.max(0, this.pauseIndex - 1);
      if (dir === 'down') this.pauseIndex = Math.min(2, this.pauseIndex + 1);
      return;
    }
    if (this.state === 'gameover') {
      if (dir === 'up') this.gameOverIndex = Math.max(0, this.gameOverIndex - 1);
      if (dir === 'down') this.gameOverIndex = Math.min(1, this.gameOverIndex + 1);
      return;
    }
    if (this.state === 'playing' || this.state === 'countdown') {
      this.player.desired = dir;
    }
  }

  onAction(type) {
    if (this.state === 'title') {
      if (type === 'space') {
        if (this.menuIndex === 0) {
          this.beginRun();
        } else {
          this.state = 'howto';
        }
      }
      if (type === 'escape') {
        this.menuIndex = 0;
      }
      return;
    }
    if (this.state === 'howto') {
      if (type === 'space' || type === 'escape') this.state = 'title';
      return;
    }
    if (this.state === 'countdown') {
      if (type === 'escape') {
        this.state = 'paused';
        this.pauseIndex = 0;
      }
      return;
    }
    if (this.state === 'playing') {
      if (type === 'space') this.trySonar();
      if (type === 'shift') this.tryInk();
      if (type === 'escape') {
        this.state = 'paused';
        this.pauseIndex = 0;
      }
      return;
    }
    if (this.state === 'paused') {
      if (type === 'space' || type === 'escape') {
        if (this.pauseIndex === 0) {
          this.state = 'playing';
        } else if (this.pauseIndex === 1) {
          this.beginRun();
        } else {
          this.state = 'title';
        }
      }
      return;
    }
    if (this.state === 'gameover') {
      if (type === 'space' || type === 'escape') {
        if (this.gameOverIndex === 0) {
          this.beginRun();
        } else {
          this.state = 'title';
          this.menuIndex = 0;
        }
      }
    }
  }

  trySonar() {
    if (this.sonarCooldown > 0 || this.state !== 'playing') return;
    this.sonarCooldown = SONAR_COOLDOWN;
    this.sonarPulse = {
      timer: 0,
      duration: this.sonarWaveDuration,
      fromX: this.player.x,
      fromY: this.player.y,
      range: Math.max(5, SONAR_RANGE_BASE - (this.depth - 1)),
      flood: null,
      endFlash: 0,
    };
    this.sonarWaveTimer = this.sonarPulse.duration;
    const flood = bfsFlood(this.grid, this.player.tx, this.player.ty, this.sonarPulse.range, {
      allowGate: false,
      allowDen: false,
    });
    this.sonarPulse.flood = flood;
    for (const [key, distance] of flood.entries()) {
      const [tx, ty] = key.split(',').map(Number);
      this.revealTile(tx, ty);
      if (distance <= this.sonarPulse.range) {
        this.revealTile(tx, ty);
      }
    }
    this.predators.forEach((pred) => {
      const key = tileKey(pred.tx, pred.ty);
      if (flood.has(key)) {
        pred.markTimer = SONAR_MARK_DURATION;
      }
      if (pred.kind === 'listener') {
        pred.state = 'hunt';
        pred.huntTimer = 5;
        pred.fix = { tx: this.player.tx, ty: this.player.ty };
      }
    });
    if (this.drifter && flood.has(tileKey(this.drifter.tx, this.drifter.ty))) {
      this.drifter.markTimer = SONAR_MARK_DURATION;
    }
    this.message = 'SONAR';
    this.messageTimer = 0.6;
  }

  tryInk() {
    if (this.inkCooldown > 0 || this.state !== 'playing') return;
    this.inkCooldown = INK_COOLDOWN;
    this.player.inkTimer = INK_DURATION;
    this.inkClouds.push({
      x: this.player.x,
      y: this.player.y,
      timer: INK_DURATION,
      radius: INK_RADIUS,
    });
    this.predators.forEach((pred) => {
      if (pred.kind === 'listener') return;
      if (dist(pred.x, pred.y, this.player.x, this.player.y) <= INK_RADIUS * 1.1) {
        pred.state = 'patrol';
        pred.huntTimer = 0;
        pred.linger = 0;
      }
    });
    this.message = 'INK';
    this.messageTimer = 0.45;
  }

  currentHeldDirection() {
    const held = [];
    for (const [code, time] of this.heldDirs.entries()) {
      const dir = KEY_TO_DIR[code];
      if (dir) held.push({ dir, time });
    }
    held.sort((a, b) => b.time - a.time);
    return held[0]?.dir || null;
  }

  canPlayerEnter(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= GRID_W || ty >= GRID_H) return false;
    if (isDenTile(tx, ty) || isGateTile(tx, ty)) return false;
    return isOpenCell(this.grid, tx, ty, false, false);
  }

  canPredatorEnter(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= GRID_W || ty >= GRID_H) return false;
    return isOpenCell(this.grid, tx, ty, true, true);
  }

  neighborForDir(tx, ty, dir, forPredator = false) {
    const v = dirVec(dir);
    let nx = tx + v.x;
    const ny = ty + v.y;
    if (ty === this.wrapRow) {
      if (nx < 0) nx = GRID_W - 1;
      if (nx >= GRID_W) nx = 0;
    }
    const canEnter = forPredator ? this.canPredatorEnter.bind(this) : this.canPlayerEnter.bind(this);
    if (!canEnter(nx, ny)) return null;
    return { tx: nx, ty: ny };
  }

  startMovement(entity, dir, forPredator = false) {
    const next = this.neighborForDir(entity.tx, entity.ty, dir, forPredator);
    if (!next) return false;
    entity.dir = dir;
    entity.targetDir = dir;
    entity.nextTx = next.tx;
    entity.nextTy = next.ty;
    entity.progress = 0;
    entity.moving = true;
    return true;
  }

  swapReverse(entity, forPredator = false) {
    const dir = OPPOSITE[entity.dir];
    const next = this.neighborForDir(entity.tx, entity.ty, dir, forPredator);
    if (!next) return false;
    entity.dir = dir;
    entity.nextTx = next.tx;
    entity.nextTy = next.ty;
    entity.progress = 0;
    return true;
  }

  stepEntity(entity, dt, speed, forPredator = false) {
    if (!entity.moving) {
      if (isAtCenter(entity)) {
        const desired = entity.desired || entity.targetDir || entity.dir;
        if (desired) {
          const started = this.startMovement(entity, desired, forPredator);
          if (!started) {
            const straight = this.neighborForDir(entity.tx, entity.ty, entity.dir, forPredator);
            if (!straight) return;
            this.startMovement(entity, entity.dir, forPredator);
          }
        }
      }
    }

    if (!entity.moving) return;

    if (entity.desired && OPPOSITE[entity.desired] === entity.dir) {
      this.swapReverse(entity, forPredator);
    }

    const start = tileCenter(entity.tx, entity.ty);
    const target = tileCenter(entity.nextTx, entity.nextTy);
    const travel = speed * dt / TILE;
    entity.progress += travel;
    if (entity.progress >= 1) {
      entity.tx = entity.nextTx;
      entity.ty = entity.nextTy;
      entity.x = target.x;
      entity.y = target.y;
      entity.progress = 0;
      const desired = entity.desired || entity.targetDir || entity.dir;
      const nextDir = desired && this.neighborForDir(entity.tx, entity.ty, desired, forPredator)
        ? desired
        : this.neighborForDir(entity.tx, entity.ty, entity.dir, forPredator)
          ? entity.dir
          : null;
      if (nextDir) {
        this.startMovement(entity, nextDir, forPredator);
      } else {
        entity.moving = false;
      }
    } else {
      entity.x = lerp(start.x, target.x, entity.progress);
      entity.y = lerp(start.y, target.y, entity.progress);
    }
  }

  updatePlayer(dt) {
    const targetDir = this.currentHeldDirection() || this.player.desired;
    if (targetDir) this.player.desired = targetDir;
    if (!this.player.moving && isAtCenter(this.player)) {
      const d = this.player.desired;
      if (d) this.startMovement(this.player, d, false);
    }
    if (this.player.moving && this.player.desired && OPPOSITE[this.player.desired] === this.player.dir) {
      this.swapReverse(this.player, false);
    }

    const speed = SPEED_PLAYER;
    this.stepEntity(this.player, dt, speed, false);
  }

  updateBrightness(dt) {
    this.player.brightness = clamp(this.player.brightness * Math.pow(0.5, dt / 0.9), 0, 1);
    this.player.sonarTimer = Math.max(0, this.player.sonarTimer - dt);
    this.player.inkTimer = Math.max(0, this.player.inkTimer - dt);
  }

  updateCooldowns(dt) {
    this.sonarCooldown = Math.max(0, this.sonarCooldown - dt);
    this.inkCooldown = Math.max(0, this.inkCooldown - dt);
    this.messageTimer = Math.max(0, this.messageTimer - dt);
  }

  revealTile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= GRID_W || ty >= GRID_H) return;
    this.seen[ty][tx] = true;
  }

  revealAround(tx, ty, radius, includeDen = false) {
    const px = MAZE_X + tx * TILE + TILE / 2;
    const py = MAZE_Y + ty * TILE + TILE / 2;
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const tile = this.grid[y][x];
        if (tile === 0) continue;
        if (tile === 2 && !includeDen) continue;
        const p = tileCenter(x, y);
        if (dist(px, py, p.x, p.y) <= radius) this.seen[y][x] = true;
      }
    }
  }

  updateVision() {
    const radius = 96 + 64 * this.player.brightness;
    const px = this.player.x;
    const py = this.player.y;
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const tile = this.grid[y][x];
        if (tile === 0) continue;
        const p = tileCenter(x, y);
        const d = dist(px, py, p.x, p.y);
        let lit = false;
        if (d <= radius) {
          const candidates = wrapAwarePoint(px, py, p.x, p.y, this.wrapRow);
          for (const candidate of candidates) {
            if (lineOfSight(this.grid, px, py, candidate.x, candidate.y, { allowGate: false, allowDen: false })) {
              lit = true;
              break;
            }
          }
        }
        if (lit) this.seen[y][x] = true;
      }
    }

    this.visibleTiles = new Set();
    for (let y = 0; y < GRID_H; y += 1) {
      for (let x = 0; x < GRID_W; x += 1) {
        const tile = this.grid[y][x];
        if (tile === 0) continue;
        const p = tileCenter(x, y);
        const d = dist(px, py, p.x, p.y);
        if (d <= radius) {
          const candidates = wrapAwarePoint(px, py, p.x, p.y, this.wrapRow);
          let lit = false;
          for (const candidate of candidates) {
            if (lineOfSight(this.grid, px, py, candidate.x, candidate.y, { allowGate: false, allowDen: false })) {
              lit = true;
              break;
            }
          }
          if (lit) this.visibleTiles.add(tileKey(x, y));
        }
      }
    }
  }

  isTileVisible(tx, ty) {
    return this.visibleTiles?.has(tileKey(tx, ty));
  }

  addPlanktonIfEaten() {
    const key = tileKey(this.player.tx, this.player.ty);
    if (this.plankton.has(key) && !isDenTile(this.player.tx, this.player.ty)) {
      this.plankton.delete(key);
      this.score += 10;
      this.player.brightness = clamp(this.player.brightness + 0.34, 0, 1);
      this.message = 'PLANKTON';
      this.messageTimer = 0.35;
    }
  }

  updateSonar(dt) {
    if (!this.sonarPulse) return;
    this.sonarPulse.timer += dt;
    if (this.sonarPulse.timer >= this.sonarPulse.duration) {
      this.sonarPulse = null;
    }
  }

  updateInk(dt) {
    this.inkClouds.forEach((cloud) => {
      cloud.timer -= dt;
    });
    this.inkClouds = this.inkClouds.filter((c) => c.timer > 0);
  }

  positionInInk(x, y) {
    return this.inkClouds.some((cloud) => dist(x, y, cloud.x, cloud.y) <= cloud.radius);
  }

  predatorInInk(pred) {
    if (!this.inkClouds.length) return false;
    if (this.positionInInk(pred.x, pred.y)) return true;
    return this.inkClouds.some((cloud) => lineOfSight(this.grid, pred.x, pred.y, this.player.x, this.player.y, { allowGate: true, allowDen: true })
      ? false
      : dist(pred.x, pred.y, cloud.x, cloud.y) <= cloud.radius);
  }

  choosePatrolDir(pred, allowPredator = true) {
    const choices = [];
    const neighbors = this.predNeighbors(pred.tx, pred.ty, allowPredator);
    for (const n of neighbors) {
      if (OPPOSITE[pred.dir] === n.dir && neighbors.length > 1) continue;
      choices.push(n.dir);
    }
    if (!choices.length && neighbors.length) choices.push(neighbors[0].dir);
    if (!choices.length) return pred.dir;
    return choices[Math.floor(Math.random() * choices.length)];
  }

  predNeighbors(tx, ty, allowPredator = true) {
    const out = [];
    const pass = (x, y) => {
      if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return false;
      return isOpenCell(this.grid, x, y, true, true);
    };
    for (const [dir, v] of Object.entries(DIRS)) {
      let nx = tx + v.x;
      const ny = ty + v.y;
      if (ty === this.wrapRow) {
        if (nx < 0) nx = GRID_W - 1;
        if (nx >= GRID_W) nx = 0;
      }
      if (pass(nx, ny)) out.push({ dir, tx: nx, ty: ny });
    }
    return out;
  }

  chooseHuntDir(pred, targetTx, targetTy) {
    const distMap = bfsDistances(this.grid, targetTx, targetTy, { allowGate: true, allowDen: true });
    const neighbors = this.predNeighbors(pred.tx, pred.ty, true);
    let best = null;
    for (const n of neighbors) {
      const d = distMap.get(tileKey(n.tx, n.ty));
      if (d === undefined) continue;
      if (!best || d < best.d || (d === best.d && OPPOSITE[pred.dir] !== n.dir)) {
        best = { ...n, d };
      }
    }
    if (best) return best.dir;
    return this.choosePatrolDir(pred);
  }

  updatePredatorVis(pred) {
    const key = tileKey(pred.tx, pred.ty);
    if (pred.markTimer > 0) return true;
    if (this.visibleTiles?.has(key)) return true;
    if (pred.kind === 'lure') {
      const p = tileCenter(pred.tx, pred.ty);
      const candidates = wrapAwarePoint(this.player.x, this.player.y, p.x, p.y, this.wrapRow);
      for (const candidate of candidates) {
        if (dist(this.player.x, this.player.y, candidate.x, candidate.y) <= 96
          && lineOfSight(this.grid, this.player.x, this.player.y, candidate.x, candidate.y, { allowGate: false, allowDen: false })) {
          return true;
        }
      }
    }
    if (pred.kind === 'listener' && pred.pulseTimer > 0) return true;
    if (pred.kind === 'flarefish' && pred.flarePhase !== 'idle') return true;
    return false;
  }

  updatePredators(dt) {
    const speedScale = Math.min(1.4, 1 + 0.08 * (this.depth - 1));
    const playerTile = { tx: this.player.tx, ty: this.player.ty };
    const playerInk = this.inkClouds.length > 0;
    const playerInInk = this.positionInInk(this.player.x, this.player.y);

    for (const pred of this.predators) {
      pred.frameTime += dt;
      pred.markTimer = Math.max(0, pred.markTimer - dt);
      pred.pulseTimer = Math.max(0, pred.pulseTimer - dt);
      if (pred.kind === 'lure') {
        const p = tileCenter(pred.tx, pred.ty);
        const inInk = this.predatorInInk(pred) || playerInInk;
        let sensed = false;
        if (!inInk) {
          const range = LURE_BASE + LURE_RANGE * this.player.brightness;
          const candidates = wrapAwarePoint(pred.x, pred.y, this.player.x, this.player.y, this.wrapRow);
          for (const candidate of candidates) {
            if (dist(pred.x, pred.y, candidate.x, candidate.y) <= range
              && lineOfSight(this.grid, pred.x, pred.y, candidate.x, candidate.y, { allowGate: false, allowDen: false })) {
              sensed = true;
              pred.fix = { tx: this.player.tx, ty: this.player.ty };
              pred.huntTimer = LURE_LINGER;
              pred.state = 'hunt';
              break;
            }
          }
        }
        if (!sensed) {
          pred.huntTimer = Math.max(0, pred.huntTimer - dt);
          if (pred.huntTimer <= 0) pred.state = 'patrol';
        }
        if (inInk) {
          pred.state = 'patrol';
          pred.huntTimer = 0;
        }
        if (pred.state === 'hunt') {
          pred.targetDir = this.chooseHuntDir(pred, pred.fix.tx, pred.fix.ty);
        } else {
          pred.targetDir = this.choosePatrolDir(pred);
        }
        this.stepPredator(pred, dt, pred.speed * speedScale, true, pred.kind === 'listener' ? LISTENER_TURN_THRESHOLD * speedScale : Infinity);
      }

      if (pred.kind === 'listener') {
        pred.pulseTimer += dt;
        if (pred.pulseTimer >= 3) {
          pred.pulseTimer = 0.95;
          pred.markTimer = 1.2;
          pred.state = 'hunt';
          pred.huntTimer = Math.max(pred.huntTimer, 5);
          pred.fix = { tx: this.player.tx, ty: this.player.ty };
          this.message = 'LISTEN';
          this.messageTimer = 0.4;
        }
        const closeRange = dist(pred.x, pred.y, this.player.x, this.player.y) <= TILE * 2;
        if (closeRange) {
          pred.state = 'hunt';
          pred.huntTimer = 5;
          pred.fix = { tx: this.player.tx, ty: this.player.ty };
        }
        if (pred.state === 'hunt') {
          pred.speedNow = clamp(pred.speedNow + SPEED_LISTENER_ACCEL * dt * speedScale, pred.speed, SPEED_LISTENER_MAX * speedScale);
        } else {
          pred.speedNow = pred.speed;
        }
      }

      if (pred.kind === 'flarefish') {
        pred.flareTimer -= dt;
        pred.flarePhaseTime += dt;
        if (pred.flareTimer <= 0) {
          pred.flareTimer = 7;
          pred.flarePhase = 'charge';
          pred.flarePhaseTime = 0;
        }
        const phase = pred.flarePhase;
        if (phase === 'charge' && pred.flarePhaseTime >= 0.5) {
          pred.flarePhase = 'bloom';
          pred.flarePhaseTime = 0;
          const inFlare = dist(pred.x, pred.y, this.player.x, this.player.y) <= FLARE_RADIUS;
          if (inFlare && !playerInInk) {
            pred.state = 'hunt';
            pred.huntTimer = FLARE_LINGER;
            pred.fix = { tx: this.player.tx, ty: this.player.ty };
          }
          this.revealRadius(pred.x, pred.y, FLARE_RADIUS);
        } else if (phase === 'bloom' && pred.flarePhaseTime >= 1.0) {
          pred.flarePhase = 'fade';
          pred.flarePhaseTime = 0;
        } else if (phase === 'fade' && pred.flarePhaseTime >= 0.5) {
          pred.flarePhase = 'idle';
          pred.flarePhaseTime = 0;
        }

        if (pred.state === 'hunt') {
          pred.targetDir = this.chooseHuntDir(pred, pred.fix.tx, pred.fix.ty);
        } else {
          pred.targetDir = this.choosePatrolDir(pred);
        }
        this.stepPredator(pred, dt, pred.speed * speedScale, true, Infinity);
      }

      if (pred.kind === 'listener' && pred.state !== 'hunt') {
        pred.huntTimer = Math.max(0, pred.huntTimer - dt);
        if (pred.huntTimer <= 0) pred.state = 'patrol';
      }
      if (pred.kind === 'flarefish' && pred.state !== 'hunt') {
        pred.huntTimer = Math.max(0, pred.huntTimer - dt);
        if (pred.huntTimer <= 0) pred.state = 'patrol';
      }
      if (pred.kind === 'lure' && pred.state !== 'hunt') {
        pred.huntTimer = Math.max(0, pred.huntTimer - dt);
      }
    }
  }

  stepPredator(pred, dt, speed, allowPredator, turnThreshold = Infinity) {
    if (!pred.moving) {
      if (isAtCenter(pred)) {
        const desired = pred.targetDir || pred.dir;
        if (desired) this.startMovement(pred, desired, allowPredator);
      }
    }
    if (!pred.moving) return;

    if (pred.kind === 'listener' && pred.state === 'hunt' && pred.speedNow > turnThreshold) {
      pred.targetDir = pred.dir;
    }
    if (pred.kind === 'listener' && pred.state === 'hunt') {
      speed = pred.speedNow;
    }

    const start = tileCenter(pred.tx, pred.ty);
    const target = tileCenter(pred.nextTx, pred.nextTy);
    pred.progress += (speed * dt) / TILE;
    if (pred.progress >= 1) {
      pred.tx = pred.nextTx;
      pred.ty = pred.nextTy;
      pred.x = target.x;
      pred.y = target.y;
      pred.progress = 0;
      const canTurn = pred.kind !== 'listener' || pred.state !== 'hunt' || pred.speedNow <= turnThreshold;
      const desired = canTurn ? pred.targetDir : pred.dir;
      const next = desired && this.neighborForDir(pred.tx, pred.ty, desired, allowPredator);
      if (next) {
        pred.dir = desired;
        pred.nextTx = next.tx;
        pred.nextTy = next.ty;
        pred.moving = true;
      } else {
        pred.moving = false;
      }
    } else {
      pred.x = lerp(start.x, target.x, pred.progress);
      pred.y = lerp(start.y, target.y, pred.progress);
    }
  }

  updateDrifter(dt) {
    if (this.plankton.size === 0) {
      this.drifter = null;
      return;
    }
    this.drifterTimer -= dt;
    if (!this.drifter && this.drifterTimer <= 0) {
      const spawn = gatePoint();
      this.drifter = {
        tx: 17,
        ty: 6,
        x: spawn.x,
        y: spawn.y,
        dir: 'down',
        targetDir: 'down',
        moving: false,
        nextTx: 17,
        nextTy: 6,
        progress: 0,
        frameTime: 0,
        markTimer: 0,
        lifeTimer: DRIFTER_LIFE,
      };
      this.drifterTimer = DRIFTER_SPAWN;
    }
    if (!this.drifter) return;
    const d = this.drifter;
    d.frameTime += dt;
    d.markTimer = Math.max(0, d.markTimer - dt);
    d.lifeTimer -= dt;
    if (d.lifeTimer <= 0) {
      this.drifter = null;
      return;
    }
    if (!d.moving && isAtCenter(d)) {
      const neighbors = this.predNeighbors(d.tx, d.ty, true).filter((n) => n.dir !== OPPOSITE[d.dir] || this.predNeighbors(d.tx, d.ty, true).length === 1);
      if (neighbors.length) {
        const choice = neighbors[Math.floor(Math.random() * neighbors.length)];
        d.targetDir = choice.dir;
        this.startMovement(d, choice.dir, true);
      }
    }
    this.stepEntity(d, dt, SPEED_DRIFTER, true);
  }

  revealRadius(x, y, radius) {
    for (let ty = 0; ty < GRID_H; ty += 1) {
      for (let tx = 0; tx < GRID_W; tx += 1) {
        if (this.grid[ty][tx] === 0) continue;
        const p = tileCenter(tx, ty);
        if (dist(x, y, p.x, p.y) <= radius) this.seen[ty][tx] = true;
      }
    }
  }

  checkEat() {
    this.addPlanktonIfEaten();
    if (this.drifter && dist(this.player.x, this.player.y, this.drifter.x, this.drifter.y) < 18) {
      this.score += 200;
      this.drifter = null;
      this.message = 'BONUS';
      this.messageTimer = 0.45;
    }
    if (this.plankton.size === 0) {
      this.score += 500;
      this.clearedTimer = CLEAR_TIME;
      this.state = 'cleared';
      this.message = `DEPTH ${this.depth} CLEARED`;
      this.messageTimer = 1.4;
    }
  }

  handleContacts() {
    for (const pred of this.predators) {
      if (dist(this.player.x, this.player.y, pred.x, pred.y) < 18) {
        this.loseLife();
        return;
      }
    }
  }

  loseLife() {
    this.lives -= 1;
    if (this.lives <= 0) {
      this.state = 'gameover';
      this.gameOverIndex = 0;
      return;
    }
    this.beginTrench(false);
    this.countdown = COUNTDOWN_TIME;
    this.state = 'countdown';
  }

  advanceDepth() {
    this.depth += 1;
    this.beginTrench(false);
    this.countdown = COUNTDOWN_TIME;
    this.state = 'countdown';
  }

  update(dt) {
    this.time += dt;
    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.state = 'playing';
      }
    }
    if (this.state === 'cleared') {
      this.clearedTimer -= dt;
      if (this.clearedTimer <= 0) this.advanceDepth();
    }
    if (this.state === 'playing') {
      this.updateCooldowns(dt);
      this.updateBrightness(dt);
      this.updatePlayer(dt);
      this.updateSonar(dt);
      this.updateInk(dt);
      this.updateDrifter(dt);
      this.updatePredators(dt);
      this.updateVision();
      this.checkEat();
      this.handleContacts();
      this.autoRevealPlayer();
    } else {
      this.updateCooldowns(dt * 0.5);
      this.updateBrightness(dt * 0.25);
      this.updateSonar(dt);
      this.updateInk(dt);
      this.updateVision();
    }
    if (this.messageTimer <= 0) this.message = '';
  }

  autoRevealPlayer() {
    this.revealRadius(this.player.x, this.player.y, 130);
    this.revealTile(this.player.tx, this.player.ty);
  }

  drawFrame(img, x, y, w = TILE, h = TILE, alpha = 1) {
    if (alpha <= 0) return;
    this.ctx.save();
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(img, x, y, w, h);
    this.ctx.restore();
  }

  drawTileSet() {
    const ctx = this.ctx;
    for (let ty = 0; ty < GRID_H; ty += 1) {
      for (let tx = 0; tx < GRID_W; tx += 1) {
        const tile = this.grid[ty][tx];
        const seen = this.seen[ty][tx];
        const lit = this.visibleTiles?.has(tileKey(tx, ty));
        const x = MAZE_X + tx * TILE;
        const y = MAZE_Y + ty * TILE;
        if (!seen && tile !== 3) {
          ctx.drawImage(this.images['trench-walls'][FOG], x, y, TILE, TILE);
          continue;
        }
        if (tile === 3) {
          ctx.globalAlpha = lit ? 1 : 0.7;
          ctx.drawImage(this.images['trench-walls'][GATE], x, y, TILE, TILE);
          ctx.globalAlpha = 1;
          continue;
        }
        if (tile === 2) {
          ctx.save();
          ctx.globalAlpha = lit ? 0.95 : 0.6;
          ctx.drawImage(this.images['trench-walls'][FLOOR], x, y, TILE, TILE);
          ctx.restore();
          continue;
        }
        if (tile === 1) {
          const mask = this.wallMask(tx, ty);
          const img = this.images['trench-walls'][mask];
          ctx.save();
          ctx.globalAlpha = lit ? 1 : 0.45;
          ctx.drawImage(this.images['trench-walls'][FLOOR], x, y, TILE, TILE);
          ctx.drawImage(img, x, y, TILE, TILE);
          ctx.restore();
          if (this.plankton.has(tileKey(tx, ty))) {
            ctx.save();
            ctx.globalAlpha = lit ? 1 : 0.35;
            ctx.fillStyle = PLANKTON;
            ctx.shadowColor = PLANKTON;
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(x + TILE / 2, y + TILE / 2, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          continue;
        }
      }
    }
  }

  wallMask(tx, ty) {
    let mask = 0;
    if (this.isWallSolid(tx, ty - 1)) mask |= 1;
    if (this.isWallSolid(tx + 1, ty)) mask |= 2;
    if (this.isWallSolid(tx, ty + 1)) mask |= 4;
    if (this.isWallSolid(tx - 1, ty)) mask |= 8;
    return mask;
  }

  isWallSolid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= GRID_W || ty >= GRID_H) return true;
    return this.grid[ty][tx] === 0;
  }

  drawGlow(x, y, radius, color, alpha = 0.3) {
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, `${color}ff`);
    grad.addColorStop(0.35, `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`);
    grad.addColorStop(1, `${color}00`);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPlayer() {
    const p = this.player;
    const facing = p.dir;
    const moving = p.moving;
    const frameMap = {
      down: [0, 1],
      up: [2, 3],
      left: [4, 5],
      right: [6, 7],
    };
    const frame = makeSpriteCycle(frameMap, facing, moving, p.frameTime || this.time);
    const img = this.images.glimmerfin[frame];
    this.drawGlow(p.x, p.y, 96 + 64 * p.brightness, PLAYER, 0.26);
    this.ctx.drawImage(img, p.x - 16, p.y - 16, 32, 32);
  }

  drawPredator(pred) {
    const visible = this.updatePredatorVis(pred);
    if (!visible) return;
    const dir = pred.dir;
    const tint = pred.kind === 'lure' ? LURE : pred.kind === 'listener' ? LISTENER : FLARE;
    if (pred.kind === 'lure') {
      this.drawGlow(pred.x, pred.y, 42, tint, 0.18);
    }
    if (pred.kind === 'listener') {
      this.drawGlow(pred.x, pred.y, 36, tint, 0.14);
    }
    if (pred.kind === 'flarefish') {
      this.drawGlow(pred.x, pred.y, 38, tint, 0.14);
    }
    let frame = 0;
    if (pred.kind === 'lure') {
      if (pred.state === 'patrol' || pred.state === 'idle') {
        frame = 8 + (Math.floor(pred.frameTime * 8) % 6);
      } else if (pred.state === 'hunt') {
        const map = { down: [0, 1], up: [2, 3], left: [4, 5], right: [6, 7] };
        frame = makeSpriteCycle(map, dir, true, pred.frameTime);
      } else {
        frame = 14 + (Math.floor(pred.frameTime * 4) % 2);
      }
    } else {
      const map = { down: [0, 1], up: [2, 3], left: [4, 5], right: [6, 7] };
      frame = makeSpriteCycle(map, dir, true, pred.frameTime);
    }
    const img = pred.kind === 'lure'
      ? this.images.lanternjaw[frame]
      : pred.kind === 'listener'
        ? this.images.gloamfin[frame]
        : this.images.flarefish[frame];
    this.ctx.save();
    this.ctx.globalAlpha = pred.markTimer > 0 ? 1 : 0.96;
    this.ctx.drawImage(img, pred.x - 16, pred.y - 16, 32, 32);
    this.ctx.restore();
  }

  drawDrifter() {
    if (!this.drifter) return;
    const d = this.drifter;
    const visible = d.markTimer > 0 || this.visibleTiles?.has(tileKey(d.tx, d.ty));
    if (!visible) return;
    this.drawGlow(d.x, d.y, 30, PLANKTON, 0.14);
    this.ctx.save();
    this.ctx.globalAlpha = d.markTimer > 0 ? 1 : 0.9;
    this.ctx.fillStyle = PLANKTON;
    this.ctx.beginPath();
    this.ctx.arc(d.x, d.y, 9, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.restore();
  }

  drawSonarPulse(pulse, color, tintFramesSet) {
    if (!pulse) return;
    const t = clamp(pulse.timer / pulse.duration, 0, 1);
    const frame = Math.min(7, Math.floor(t * 8));
    const size = lerp(100, pulse.range * TILE * 2, t);
    const img = tintFramesSet[frame];
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'screen';
    this.ctx.globalAlpha = 0.85;
    this.ctx.drawImage(img, pulse.fromX - size / 2, pulse.fromY - size / 2, size, size);
    this.ctx.restore();
  }

  drawFlare(pred) {
    if (pred.flarePhase === 'idle') return;
    const phase = pred.flarePhase;
    const t = pred.flarePhaseTime;
    let frame = 0;
    let size = 128;
    if (phase === 'charge') {
      frame = Math.min(2, Math.floor(t / 0.16));
      size = 120 + t * 18;
    } else if (phase === 'bloom') {
      frame = 3 + Math.min(2, Math.floor(t / 0.34));
      size = 256 + t * 12;
    } else if (phase === 'fade') {
      frame = 6 + Math.min(1, Math.floor(t / 0.25));
      size = 236 - t * 20;
    }
    const img = this.images['flare-bloom'][frame];
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'screen';
    this.ctx.globalAlpha = phase === 'fade' ? 0.65 : 0.9;
    this.ctx.drawImage(img, pred.x - size / 2, pred.y - size / 2, size, size);
    this.ctx.restore();
  }

  drawInk() {
    for (const cloud of this.inkClouds) {
      const alpha = clamp(cloud.timer / INK_DURATION, 0, 1) * 0.65;
      const grad = this.ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.radius);
      grad.addColorStop(0, `rgba(11,10,31,${alpha})`);
      grad.addColorStop(1, 'rgba(11,10,31,0)');
      this.ctx.save();
      this.ctx.fillStyle = grad;
      this.ctx.globalCompositeOperation = 'source-over';
      this.ctx.beginPath();
      this.ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.restore();
    }
  }

  drawHUD() {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(3,6,12,0.22)';
    ctx.fillRect(0, 0, STAGE_W, 80);
    ctx.fillRect(0, 656, STAGE_W, 64);
    ctx.strokeStyle = 'rgba(36,80,107,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 80, STAGE_W, 0);
    ctx.strokeRect(0, 656, STAGE_W, 0);
    ctx.restore();
    drawLabel(ctx, String(this.score).padStart(5, '0'), 40, 62, { size: 48, color: TEXT, shadow: 0, letterSpacing: 1 });
    drawLabel(ctx, this.state === 'title' ? 'TITLE' : this.state === 'gameover' ? 'VOID' : 'TRENCH', 1220, 44, {
      size: 18,
      color: SUBTEXT,
      align: 'right',
      letterSpacing: 4,
    });
    for (let i = 0; i < this.lives; i += 1) {
      const sprite = this.images.glimmerfin[6];
      ctx.drawImage(sprite, 32 + i * 34, 664, 26, 26);
      ctx.fillStyle = PLAYER;
      ctx.shadowColor = PLAYER;
      ctx.shadowBlur = 10;
      ctx.fillRect(34 + i * 34, 690, 6, 6);
    }
    drawLabel(ctx, `DEPTH ${this.depth}`, 1230, 701, { size: 18, color: SUBTEXT, align: 'right', letterSpacing: 4 });
    this.drawGauge(530, 688, 100, 8, clamp(1 - this.sonarCooldown / SONAR_COOLDOWN, 0, 1), 'SONAR', SONAR);
    this.drawGauge(690, 688, 100, 8, clamp(1 - this.inkCooldown / INK_COOLDOWN, 0, 1), 'INK', '#9f9eff');
    if (this.message) {
      drawLabel(ctx, this.message, 640, 118, { size: 28, color: TEXT, align: 'center', letterSpacing: 3, shadow: 8, alpha: 0.9 });
    }
  }

  drawGauge(x, y, w, h, value, label, color) {
    const ctx = this.ctx;
    drawLabel(ctx, label, x - 30, y + 4, { size: 14, color: SUBTEXT, align: 'right', letterSpacing: 2 });
    ctx.save();
    ctx.fillStyle = 'rgba(20,36,54,0.9)';
    roundRectPath(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = color;
    roundRectPath(ctx, x, y, w * value, h, 4);
    ctx.fill();
    ctx.restore();
  }

  drawMazeBackdrop(alpha = 1) {
    this.ctx.save();
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = BG;
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.drawTileSet();
    this.drawInk();
    this.predators.forEach((pred) => this.drawFlare(pred));
    this.drawDrifter();
    this.drawPlayer();
    this.predators.forEach((pred) => this.drawPredator(pred));
    if (this.sonarPulse) this.drawSonarPulse(this.sonarPulse, SONAR, this.sonarTint);
    this.ctx.restore();
  }

  renderTitle() {
    this.ctx.fillStyle = BG;
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.drawMazeBackdrop(0.38);
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(3,6,12,0.52)';
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.ctx.restore();
    this.ctx.save();
    this.ctx.globalCompositeOperation = 'screen';
    this.drawGlow(390, 550, 155, '#355a76', 0.14);
    this.drawGlow(1100, 272, 160, '#355a76', 0.12);
    this.ctx.restore();
    drawLabel(this.ctx, 'FATHOM', 640, 304, {
      size: 92,
      color: PLAYER,
      align: 'center',
      letterSpacing: 7,
      shadow: 22,
    });
    drawLabel(this.ctx, 'HUNT IN THE DARK', 640, 372, {
      size: 22,
      color: SUBTEXT,
      align: 'center',
      letterSpacing: 10,
    });

    const entries = ['DIVE', 'HOW TO PLAY'];
    entries.forEach((entry, i) => {
      const y = 462 + i * 56;
      const active = this.menuIndex === i;
      if (active) {
        drawLabel(this.ctx, '◂', 545, y, { size: 26, color: PLAYER, align: 'right' });
        drawLabel(this.ctx, '▸', 735, y, { size: 26, color: PLAYER, align: 'left' });
      }
      drawLabel(this.ctx, entry, 640, y, {
        size: active ? 26 : 24,
        color: active ? TEXT : SUBTEXT,
        align: 'center',
        letterSpacing: 8,
      });
    });
    drawLabel(this.ctx, '▲  ▼   MOVE      ENTER  SELECT', 640, 692, {
      size: 14,
      color: SUBTEXT,
      align: 'center',
      letterSpacing: 4,
    });
  }

  renderHowTo() {
    this.ctx.fillStyle = BG;
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.drawMazeBackdrop(0.32);
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(4,10,16,0.76)';
    roundRectPath(this.ctx, 126, 86, 1028, 548, 24);
    this.ctx.fill();
    this.ctx.strokeStyle = 'rgba(36,80,107,0.35)';
    this.ctx.lineWidth = 1.5;
    this.ctx.stroke();
    this.ctx.restore();
    drawLabel(this.ctx, 'HOW TO PLAY', 640, 150, {
      size: 34,
      color: PLAYER,
      align: 'center',
      letterSpacing: 9,
      shadow: 10,
    });
    drawParagraph(this.ctx, [
      'Arrow keys or WASD: move',
      'Space: sonar pulse',
      'Shift: ink cloud',
      'Esc or P: pause',
    ], 180, 215, { size: 24, color: TEXT, lineHeight: 1.55 });
    drawParagraph(this.ctx, [
      'Light sees straight. Sonar floods through corridors.',
      'Eat plankton to score, but glowing makes the Lure stronger.',
      'The Listener hears sonar and close movement.',
      'The Flarefish only finds you when its flare catches you.',
    ], 180, 370, { size: 22, color: SUBTEXT, lineHeight: 1.5 });
    drawParagraph(this.ctx, [
      'Keep moving, juke corners, and use ink to break sight.',
      'Clear every plankton to descend deeper.',
    ], 180, 520, { size: 22, color: TEXT, lineHeight: 1.5 });
    drawLabel(this.ctx, 'PRESS ESC TO RETURN', 640, 642, {
      size: 16,
      color: SUBTEXT,
      align: 'center',
      letterSpacing: 5,
    });
  }

  renderPaused() {
    this.drawMazeBackdrop(1);
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(3,6,12,0.54)';
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.ctx.restore();
    this.drawOverlayMenu('PAUSED', ['RESUME', 'RESTART', 'QUIT TO MENU'], this.pauseIndex);
  }

  renderCleared() {
    this.drawMazeBackdrop(1);
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(3,6,12,0.42)';
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.ctx.restore();
    drawLabel(this.ctx, this.message || `DEPTH ${this.depth} CLEARED`, 640, 350, {
      size: 34,
      color: PLAYER,
      align: 'center',
      letterSpacing: 10,
      shadow: 10,
    });
  }

  renderGameOver() {
    this.drawMazeBackdrop(0.3);
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(3,6,12,0.56)';
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.ctx.restore();
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(9,16,28,0.96)';
    roundRectPath(this.ctx, 360, 150, 560, 420, 18);
    this.ctx.fill();
    this.ctx.strokeStyle = 'rgba(36,80,107,0.55)';
    this.ctx.stroke();
    this.ctx.restore();
    drawLabel(this.ctx, 'LOST IN THE DARK', 640, 224, {
      size: 22,
      color: SUBTEXT,
      align: 'center',
      letterSpacing: 8,
    });
    drawLabel(this.ctx, 'GAME OVER', 640, 288, {
      size: 56,
      color: PLAYER,
      align: 'center',
      letterSpacing: 9,
      shadow: 18,
    });
    drawLabel(this.ctx, `SCORE ${String(this.score).padStart(5, '0')}`, 640, 352, {
      size: 34,
      color: TEXT,
      align: 'center',
      letterSpacing: 8,
    });
    drawLabel(this.ctx, `REACHED DEPTH ${this.depth}`, 640, 392, {
      size: 20,
      color: SUBTEXT,
      align: 'center',
      letterSpacing: 7,
    });
    this.drawOverlayMenu('', ['PLAY AGAIN', 'MENU'], this.gameOverIndex, 458);
  }

  drawOverlayMenu(title, items, index, startY = 0) {
    if (title) {
      drawLabel(this.ctx, title, 640, 214, {
        size: 32,
        color: PLAYER,
        align: 'center',
        letterSpacing: 8,
      });
    }
    items.forEach((item, i) => {
      const y = startY + i * 56;
      if (index === i) {
        drawLabel(this.ctx, '◂', 528, y, { size: 26, color: PLAYER, align: 'right' });
        drawLabel(this.ctx, '▸', 752, y, { size: 26, color: PLAYER, align: 'left' });
      }
      drawLabel(this.ctx, item, 640, y, {
        size: index === i ? 28 : 24,
        color: index === i ? TEXT : SUBTEXT,
        align: 'center',
        letterSpacing: 7,
      });
    });
  }

  renderCountdown() {
    this.drawMazeBackdrop(1);
    this.ctx.save();
    this.ctx.fillStyle = 'rgba(3,6,12,0.46)';
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.ctx.restore();
    drawLabel(this.ctx, 'DIVE', 640, 334, {
      size: 46,
      color: PLAYER,
      align: 'center',
      letterSpacing: 12,
      shadow: 16,
    });
    drawLabel(this.ctx, Math.ceil(this.countdown).toString(), 640, 388, {
      size: 28,
      color: TEXT,
      align: 'center',
      letterSpacing: 8,
    });
  }

  renderPlaying() {
    this.ctx.fillStyle = BG;
    this.ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    this.drawTileSet();
    this.drawInk();
    this.predators.forEach((pred) => this.drawFlare(pred));
    this.drawDrifter();
    this.drawGlow(this.player.x, this.player.y, 120 + 20 * this.player.brightness, PLAYER, 0.08);
    if (this.sonarPulse) this.drawSonarPulse(this.sonarPulse, SONAR, this.sonarTint);
    this.drawPlayer();
    this.predators.forEach((pred) => this.drawPredator(pred));
    this.drawHUD();
  }

  render() {
    this.ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    if (this.state === 'title') {
      this.renderTitle();
    } else if (this.state === 'howto') {
      this.renderHowTo();
    } else if (this.state === 'paused') {
      this.renderPaused();
    } else if (this.state === 'gameover') {
      this.renderGameOver();
    } else if (this.state === 'cleared') {
      this.renderCleared();
    } else if (this.state === 'countdown') {
      this.renderCountdown();
    } else {
      this.renderPlaying();
    }
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastNow) / 1000);
    this.lastNow = now;
    this.accumulator += dt;
    const step = 1 / 120;
    while (this.accumulator >= step) {
      this.update(step);
      this.accumulator -= step;
    }
    this.render();
  }
}
