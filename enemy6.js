// ステージ6 敵攻撃パターン統合（全攻撃法・当たり判定・演出対応 / 2枠同時・矢印単独）

const ENEMY6_MAX_HP = 500;
const MAX_ACTIVE_SLOTS = 2;
const NOTICE_FONT = '"Zen Kaku Gothic New", "Jost", "Orbitron", "Hiragino Kaku Gothic ProN", sans-serif';
const ENEMY_HEAL_PROBS = [0.0001, 0.001, 0.01, 0.1, 1.0];

// 矢印4つまとめの制限時間（形態変化後・単独発火 1.5 秒）
const ARROW_GROUP_TIME_PHASE2 = 1.5;

// 重力壁パラメータ（上下接触・一定速度・高密度）
const GRAVITY_WALL_SPAWN_INTERVAL = 0.52;
const GRAVITY_WALL_BASE_SPEED = -560;
const GRAVITY_WALL_SPEED_JITTER = 0;
const GRAVITY_WALL_WIDTH = 54;

// アセット
const attackCommonImg = new Image();
attackCommonImg.src = "bagugirei.png";
let isAttackCommonLoaded = false;
attackCommonImg.onload = () => { isAttackCommonLoaded = true; };

const ofudaImg = new Image();
ofudaImg.src = "baguofuda.png";
let isOfudaLoaded = false;
ofudaImg.onload = () => { isOfudaLoaded = true; };

const arrowImages = {
  up: new Image(),
  down: new Image(),
  left: new Image(),
  right: new Image()
};
const arrowLoaded = { up: false, down: false, left: false, right: false };
arrowImages.up.src = "baguue.png";
arrowImages.down.src = "bagusita.png";
arrowImages.left.src = "baguhidari.png";
arrowImages.right.src = "bagumigi.png";
for (const d of ["up", "down", "left", "right"]) {
  arrowImages[d].onload = () => { arrowLoaded[d] = true; };
}

const enemy4Img = new Image();
enemy4Img.src = "baguziko.png";
let isEnemy4ImgLoaded = false;
enemy4Img.onload = () => { isEnemy4ImgLoaded = true; };

const watchImg = new Image();
watchImg.src = "sekaieye.png";
let isWatchImgLoaded = false;
watchImg.onload = () => { isWatchImgLoaded = true; };

const ATTACK_POOL = [
  "laser",
  "chaser",
  "ofuda",
  "arrow_p2",
  "dice_p2",
  "enemy4",
  "seal",
  "danmaku_p2",
  "invert",
  "gravity",
  "orange"
];

const DIRS = ["up", "down", "left", "right"];
const OPPOSITE_DIR = { up: "down", down: "up", left: "right", right: "left" };
const DIR_SYMBOL = { up: "↑", down: "↓", left: "←", right: "→" };

let activeSlots = [];
let lastAttackType = null;
let slotCooldown = 0.6;

// 1. レーザー
const laserState = {
  active: false,
  phase: "wait",
  waitTimer: 0,
  fireTimer: 0,
  waitDuration: 1.15,
  fireDuration: 1.15,
  hitCooldown: 0,
  hitInterval: 0.8,
  units: []
};

// 2. 追尾敵
const chaserState = {
  active: false,
  elapsed: 0,
  duration: 12.0,
  spawnTimer: 3.0,
  spawnInterval: 3.0,
  hitCooldown: 0,
  hitInterval: 0.8,
  enemies: []
};

// 3. お札弾幕（6本回転棒）
const ofudaState = {
  active: false,
  elapsed: 0,
  duration: 15.0,
  warmupDuration: 1.0,
  baseAngle: 0,
  angularSpeed: 0.85,
  barCount: 6,
  barThickness: 12,
  boxSize: 136,
  touching: []
};

// 4. 矢印除け（4つまとめ・1.5秒・単独）
const arrowState = {
  active: false,
  arrows: [],
  index: 0,
  timer: ARROW_GROUP_TIME_PHASE2,
  timeLimit: ARROW_GROUP_TIME_PHASE2,
  missCount: 0,
  feedback: "",
  feedbackColor: "#ffffff",
  feedbackTimer: 0,
  isFinishing: false,
  doneTimer: 0
};

// 5. サイコロ（2個・黒地に白目）
const diceState = {
  active: false,
  targets: [],
  rolls: [],
  phase: "reveal",
  timer: 0,
  animElapsed: 0,
  animDuration: 1.25,
  spinVal: 1,
  spinTimer: 0,
  resultText: "",
  resultSubText: "",
  resultColor: "#ffffff"
};

// 6. 自己AI敵（30秒で消滅）
const enemy4State = {
  active: false,
  elapsed: 0,
  duration: 30.0,
  x: 0,
  y: 0,
  w: 68,
  h: 68,
  vx: 0,
  vy: 0,
  aim: Math.PI,
  shootTimer: 0.85,
  hitCooldown: 0,
  strafeSign: 1,
  strafeTimer: 1.1,
  bullets: []
};

// 7. 封印
const sealState = {
  active: false,
  phase: "tracking",
  timer: 0,
  trackDuration: 4.0,
  lockDuration: 1.0,
  angle: 0,
  radius: 150,
  anchorX: 0,
  anchorY: 0
};

// 8. 弾幕（三角形3エミッタ）
const danmakuState = {
  active: false,
  elapsed: 0,
  duration: 15.0,
  destroyed: 0,
  maxDestroy: 8,
  cubeAngle: 0,
  emitters: [],
  bullets: []
};

// 9. 重力壁
const gravityState = {
  active: false,
  elapsed: 0,
  duration: 12.0,
  spawnTimer: 0.1,
  walls: []
};

// 10. 監視（オレンジ枠）
const orangeState = {
  active: false,
  timer: 0,
  duration: 8.0
};

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function drawAspectFit(img, x, y, maxW, maxH, angle = 0) {
  const nw = img.naturalWidth || maxW;
  const nh = img.naturalHeight || maxH;
  const s = Math.min(maxW / nw, maxH / nh);
  const dw = nw * s;
  const dh = nh * s;
  ctx.save();
  ctx.translate(x + maxW / 2, y + maxH / 2);
  ctx.rotate(angle);
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawWireCube(cx, cy, size, rotX, rotY, color = "#ffd166", lw = 2.2) {
  const h = size / 2;
  const verts = [
    [-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h],
    [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]
  ];
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  const cxR = Math.cos(rotX), sxR = Math.sin(rotX);
  const cyR = Math.cos(rotY), syR = Math.sin(rotY);
  const pts = verts.map(([x, y, z]) => {
    const x1 = x * cyR - z * syR;
    const z1 = x * syR + z * cyR;
    const y2 = y * cxR - z1 * sxR;
    const z2 = y * sxR + z1 * cxR;
    const f = 260 / (260 + z2);
    return [cx + x1 * f, cy + y2 * f];
  });
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(pts[a][0], pts[a][1]);
    ctx.lineTo(pts[b][0], pts[b][1]);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFancyDice(value, cx, cy, size, rotation = 0, scale = 1, glowColor = "#ff4d6d") {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#111116";
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 3;

  const half = size / 2;
  const r = Math.max(8, size * 0.16);
  ctx.beginPath();
  ctx.moveTo(-half + r, -half);
  ctx.lineTo(half - r, -half);
  ctx.quadraticCurveTo(half, -half, half, -half + r);
  ctx.lineTo(half, half - r);
  ctx.quadraticCurveTo(half, half, half - r, half);
  ctx.lineTo(-half + r, half);
  ctx.quadraticCurveTo(-half, half, -half, half - r);
  ctx.lineTo(-half, -half + r);
  ctx.quadraticCurveTo(-half, -half, -half + r, -half);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  const offset = size * 0.24;
  const pipR = size * 0.088;
  const pips = {
    1: [[0, 0]],
    2: [[-offset, -offset], [offset, offset]],
    3: [[-offset, -offset], [0, 0], [offset, offset]],
    4: [[-offset, -offset], [offset, -offset], [-offset, offset], [offset, offset]],
    5: [[-offset, -offset], [offset, -offset], [0, 0], [-offset, offset], [offset, offset]],
    6: [[-offset, -offset], [offset, -offset], [-offset, 0], [offset, 0], [-offset, offset], [offset, offset]]
  };

  ctx.fillStyle = value === 1 ? "#ff4d6d" : "#ffffff";
  for (const [px, py] of pips[value] || pips[1]) {
    ctx.beginPath();
    ctx.arc(px, py, pipR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function resetEnemyAttacks() {
  activeSlots = [];
  lastAttackType = null;
  slotCooldown = 0.6;

  laserState.active = false;
  laserState.units = [];
  laserState.hitCooldown = 0;

  chaserState.active = false;
  chaserState.enemies = [];
  chaserState.hitCooldown = 0;

  ofudaState.active = false;
  ofudaState.touching = [];

  arrowState.active = false;
  arrowState.arrows = [];
  arrowState.index = 0;
  arrowState.timer = ARROW_GROUP_TIME_PHASE2;
  arrowState.timeLimit = ARROW_GROUP_TIME_PHASE2;
  arrowState.feedbackTimer = 0;
  arrowState.isFinishing = false;
  arrowState.doneTimer = 0;

  diceState.active = false;

  enemy4State.active = false;
  enemy4State.elapsed = 0;
  enemy4State.bullets = [];
  enemy4State.hitCooldown = 0;

  sealState.active = false;

  danmakuState.active = false;
  danmakuState.emitters = [];
  danmakuState.bullets = [];

  gravityState.active = false;
  gravityState.walls = [];

  orangeState.active = false;
  if (typeof isOrangeMoveArea !== "undefined") isOrangeMoveArea = false;
  if (typeof firingActiveTimer !== "undefined") firingActiveTimer = 0;
  if (typeof resetPlayer === "function") {
    const savedHp = typeof player !== "undefined" ? player.hp : MAX_HP;
    resetPlayer();
    player.hp = savedHp;
  } else if (typeof player !== "undefined") {
    player.gravityMode = false;
    player.gravityDir = 1;
    player.gravityEntryDropPending = false;
    player.controlsInverted = false;
    player.invertTimer = 0;
    player.invertBannerTimer = 0;
    player.sealTimer = 0;
    player.watchInvincible = false;
    player.watchGraceActive = false;
    player.watchAlertActive = false;
  }
}

function finishSlot(type) {
  activeSlots = activeSlots.filter((t) => t !== type);
}

function getLaserBeamRect(unit) {
  const thickness = moveArea.h / 3;
  const cx = unit.x + unit.w / 2;
  const cy = unit.y + unit.h / 2;
  if (unit.side === "top" || unit.side === "bottom") {
    return { x: cx - thickness / 2, y: moveArea.y, w: thickness, h: moveArea.h };
  }
  return { x: moveArea.x, y: cy - thickness / 2, w: moveArea.w, h: thickness };
}

function spawnChaserEnemy() {
  const size = 76;
  let x = moveArea.x + Math.random() * Math.max(10, moveArea.w - size);
  let y = moveArea.y + Math.random() * Math.max(10, moveArea.h - size);
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  if (Math.hypot(x + size / 2 - pcx, y + size / 2 - pcy) < 110) {
    x = moveArea.x + moveArea.w - size - 16;
    y = moveArea.y + 16;
  }
  chaserState.enemies.push({ x, y, w: size, h: size, speed: 135 });
}

function startAttack(type) {
  if (type === "invert") {
    if (arrowState.active || activeSlots.includes("arrow_p2")) return false;
    if (player.controlsInverted) return false;
    player.controlsInverted = true;
    player.invertTimer = 20.0;
    player.invertBannerTimer = 2.0;
    lastAttackType = type;
    return true;
  }

  if (type === "arrow_p2") {
    if (activeSlots.length > 0 || arrowState.active) return false;
    arrowState.active = true;
    arrowState.arrows = Array.from({ length: 4 }, () => ({
      dir: DIRS[Math.floor(Math.random() * 4)],
      status: "pending"
    }));
    arrowState.index = 0;
    arrowState.timeLimit = ARROW_GROUP_TIME_PHASE2;
    arrowState.timer = ARROW_GROUP_TIME_PHASE2;
    arrowState.isFinishing = false;
    arrowState.doneTimer = 0;
    arrowState.feedback = `反転＆加速！${ARROW_GROUP_TIME_PHASE2.toFixed(1)}秒以内に4つ逆方向！`;
    arrowState.feedbackColor = "#ff758f";
    arrowState.feedbackTimer = 1.0;
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (arrowState.active || activeSlots.includes("arrow_p2")) return false;
  if (activeSlots.length >= MAX_ACTIVE_SLOTS || activeSlots.includes(type)) return false;

  if (type === "laser") {
    laserState.active = true;
    laserState.phase = "wait";
    laserState.waitTimer = laserState.waitDuration;
    laserState.fireTimer = laserState.fireDuration;
    laserState.hitCooldown = 0;
    laserState.units = [];

    const sides = ["top", "bottom", "left", "right"].sort(() => Math.random() - 0.5).slice(0, 2);
    const size = 110;
    const placed = [];

    for (const side of sides) {
      let x = moveArea.x, y = moveArea.y, rot = 0;
      for (let attempt = 0; attempt < 40; attempt++) {
        if (side === "top") {
          x = moveArea.x + Math.random() * Math.max(10, moveArea.w - size);
          y = moveArea.y - size - 8;
          rot = 0;
        } else if (side === "bottom") {
          x = moveArea.x + Math.random() * Math.max(10, moveArea.w - size);
          y = moveArea.y + moveArea.h + 8;
          rot = Math.PI;
        } else if (side === "left") {
          x = moveArea.x - size - 8;
          y = moveArea.y + Math.random() * Math.max(10, moveArea.h - size);
          rot = -Math.PI / 2;
        } else {
          x = moveArea.x + moveArea.w + 8;
          y = moveArea.y + Math.random() * Math.max(10, moveArea.h - size);
          rot = Math.PI / 2;
        }
        const overlap = placed.some((r) => Math.abs(r.x - x) < size + 24 && Math.abs(r.y - y) < size + 24);
        if (!overlap) break;
      }
      placed.push({ x, y });
      laserState.units.push({ side, x, y, w: size, h: size, rot });
    }
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "chaser") {
    chaserState.active = true;
    chaserState.elapsed = 0;
    chaserState.spawnTimer = chaserState.spawnInterval;
    chaserState.hitCooldown = 0;
    chaserState.enemies = [];
    spawnChaserEnemy();
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "ofuda") {
    ofudaState.active = true;
    ofudaState.elapsed = 0;
    ofudaState.baseAngle = 0;
    ofudaState.touching = new Array(ofudaState.barCount).fill(false);
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "dice_p2") {
    diceState.active = true;
    diceState.targets = [];
    while (diceState.targets.length < 2) {
      const n = Math.floor(Math.random() * 6) + 1;
      if (!diceState.targets.includes(n)) diceState.targets.push(n);
    }
    diceState.rolls = [Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1];
    diceState.phase = "reveal";
    diceState.timer = 1.15;
    diceState.animElapsed = 0;
    diceState.spinTimer = 0;
    diceState.resultText = "";
    diceState.resultSubText = "";
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "enemy4") {
    enemy4State.active = true;
    enemy4State.elapsed = 0;
    enemy4State.duration = 30.0;
    enemy4State.x = Math.min(moveArea.x + moveArea.w - enemy4State.w - 20, moveArea.x + moveArea.w * 0.72);
    enemy4State.y = moveArea.y + moveArea.h * 0.35;
    enemy4State.shootTimer = 0.85;
    enemy4State.hitCooldown = 0;
    enemy4State.bullets = [];
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "seal") {
    sealState.active = true;
    sealState.phase = "tracking";
    sealState.timer = sealState.trackDuration;
    sealState.angle = 0;
    sealState.anchorX = player.x + player.w / 2;
    sealState.anchorY = player.y + player.h / 2;
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "danmaku_p2") {
    danmakuState.active = true;
    danmakuState.elapsed = 0;
    danmakuState.destroyed = 0;
    danmakuState.cubeAngle = 0;
    danmakuState.bullets = [];
    const sx = Math.min(220, moveArea.w * 0.24);
    const sy = Math.min(95, moveArea.h * 0.25);
    danmakuState.emitters = [
      { ox: 0, oy: -sy, interval: 0.65, timer: 0.2, angle: 0.0 },
      { ox: -sx, oy: sy * 0.75, interval: 0.80, timer: 0.5, angle: 1.1 },
      { ox: sx, oy: sy * 0.75, interval: 0.72, timer: 0.8, angle: 2.3 }
    ];
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "gravity") {
    gravityState.active = true;
    gravityState.elapsed = 0;
    gravityState.spawnTimer = 0.1;
    gravityState.walls = [];
    if (typeof triggerGravityEntryDrop === "function") {
      triggerGravityEntryDrop();
    } else {
      player.gravityMode = true;
      player.gravityDir = 1;
      player.vy = 0;
      player.onGround = false;
    }
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  if (type === "orange") {
    orangeState.active = true;
    orangeState.timer = orangeState.duration;
    isOrangeMoveArea = true;
    activeSlots.push(type);
    lastAttackType = type;
    return true;
  }

  return false;
}

function finishArrowGroup() {
  arrowState.isFinishing = true;
  arrowState.doneTimer = 0.55;
}

function resolveArrowStep(isGood, reason = "") {
  const cur = arrowState.arrows[arrowState.index];
  if (!cur || cur.status !== "pending") return;

  if (isGood) {
    cur.status = "ok";
    enemy.hp = Math.max(0, enemy.hp - 2);
    arrowState.feedback = `GOOD ${reason} (敵-2HP)`;
    arrowState.feedbackColor = "#2ecc71";
  } else {
    cur.status = "miss";
    arrowState.missCount = Math.min(arrowState.missCount + 1, ENEMY_HEAL_PROBS.length - 1);
    damagePlayer(1);
    const healProb = ENEMY_HEAL_PROBS[arrowState.missCount];
    let healed = "";
    if (Math.random() < healProb) {
      enemy.hp = enemy.maxHp;
      healed = " / 敵HP MAX回復!";
    }
    arrowState.feedback = `${reason ? reason + " " : ""}MISS -1HP${healed}`;
    arrowState.feedbackColor = "#ff5a5f";
  }

  arrowState.feedbackTimer = 0.85;
  arrowState.index += 1;
  if (arrowState.index >= arrowState.arrows.length) {
    finishArrowGroup();
  }
}

function resolveArrowGroupTimeout() {
  let remainingMiss = 0;
  for (let i = arrowState.index; i < arrowState.arrows.length; i++) {
    if (arrowState.arrows[i].status === "pending") {
      arrowState.arrows[i].status = "miss";
      remainingMiss += 1;
    }
  }
  if (remainingMiss > 0) {
    arrowState.missCount = Math.min(arrowState.missCount + remainingMiss, ENEMY_HEAL_PROBS.length - 1);
    damagePlayer(remainingMiss);
    const healProb = ENEMY_HEAL_PROBS[arrowState.missCount];
    let healed = "";
    if (Math.random() < healProb) {
      enemy.hp = enemy.maxHp;
      healed = " / 敵HP MAX回復!";
    }
    arrowState.feedback = `時間切れ！残り${remainingMiss}個MISS (-${remainingMiss}HP)${healed}`;
    arrowState.feedbackColor = "#ff5a5f";
    arrowState.feedbackTimer = 1.0;
  }
  arrowState.index = arrowState.arrows.length;
  finishArrowGroup();
}

function handleEnemy6KeyDown(e) {
  if (!arrowState.active || arrowState.isFinishing) return;
  const map = {
    ArrowUp: "up", KeyW: "up",
    ArrowDown: "down", KeyS: "down",
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right"
  };
  const pressed = map[e.code];
  if (!pressed) return;
  const cur = arrowState.arrows[arrowState.index];
  if (!cur || cur.status !== "pending") return;
  const expected = OPPOSITE_DIR[cur.dir];
  if (pressed === expected) {
    resolveArrowStep(true, DIR_SYMBOL[pressed]);
  } else {
    resolveArrowStep(false);
  }
}

function handleEnemy6BulletHits(bulletsArr, onEnemyHpChanged) {
  let hitAny = false;

  for (let i = bulletsArr.length - 1; i >= 0; i--) {
    const b = bulletsArr[i];
    let consumed = false;

    if (danmakuState.active) {
      for (let j = danmakuState.bullets.length - 1; j >= 0; j--) {
        const db = danmakuState.bullets[j];
        if (
          b.x + b.r > db.x &&
          b.x - b.r < db.x + db.size &&
          b.y + b.r > db.y &&
          b.y - b.r < db.y + db.size
        ) {
          danmakuState.bullets.splice(j, 1);
          danmakuState.destroyed += 1;
          enemy.hp = Math.max(0, enemy.hp - 1);
          consumed = true;
          hitAny = true;
          if (danmakuState.destroyed >= danmakuState.maxDestroy) {
            danmakuState.active = false;
            danmakuState.bullets = [];
            finishSlot("danmaku_p2");
          }
          break;
        }
      }
    }

    if (!consumed && chaserState.active) {
      for (let j = chaserState.enemies.length - 1; j >= 0; j--) {
        const ce = chaserState.enemies[j];
        if (
          b.x + b.r > ce.x &&
          b.x - b.r < ce.x + ce.w &&
          b.y + b.r > ce.y &&
          b.y - b.r < ce.y + ce.h
        ) {
          chaserState.enemies.splice(j, 1);
          enemy.hp = Math.max(0, enemy.hp - 2);
          consumed = true;
          hitAny = true;
          break;
        }
      }
    }

    if (!consumed && enemy4State.active) {
      for (let j = enemy4State.bullets.length - 1; j >= 0; j--) {
        const eb = enemy4State.bullets[j];
        if (
          b.x + b.r > eb.x &&
          b.x - b.r < eb.x + eb.w &&
          b.y + b.r > eb.y &&
          b.y - b.r < eb.y + eb.h
        ) {
          enemy4State.bullets.splice(j, 1);
          consumed = true;
          hitAny = true;
          break;
        }
      }
    }

    if (!consumed && enemy4State.active) {
      if (
        b.x + b.r > enemy4State.x &&
        b.x - b.r < enemy4State.x + enemy4State.w &&
        b.y + b.r > enemy4State.y &&
        b.y - b.r < enemy4State.y + enemy4State.h
      ) {
        enemy.hp = Math.max(0, enemy.hp - 3);
        consumed = true;
        hitAny = true;
      }
    }

    if (!consumed) {
      if (
        b.x + b.r > enemy.x &&
        b.x - b.r < enemy.x + enemy.w &&
        b.y + b.r > enemy.y &&
        b.y - b.r < enemy.y + enemy.h
      ) {
        enemy.hp = Math.max(0, enemy.hp - 5);
        consumed = true;
        hitAny = true;
      }
    }

    if (consumed) {
      bulletsArr.splice(i, 1);
    }
  }

  if (hitAny && typeof onEnemyHpChanged === "function") {
    onEnemyHpChanged();
  }
}

function updateEnemyAttacks(dt) {
  const pRect = { x: player.x, y: player.y, w: player.w, h: player.h };

  if (!arrowState.active && activeSlots.length < MAX_ACTIVE_SLOTS) {
    slotCooldown -= dt;
    if (slotCooldown <= 0) {
      const candidates = ATTACK_POOL.filter((t) => {
        if (t === lastAttackType || activeSlots.includes(t)) return false;
        if (t === "arrow_p2" && activeSlots.length > 0) return false;
        return true;
      });
      const pool = candidates.length > 0 ? candidates : ATTACK_POOL.filter((t) => activeSlots.length === 0 || t !== "arrow_p2");
      const shuffled = pool.slice().sort(() => Math.random() - 0.5);
      for (const t of shuffled) {
        if (startAttack(t)) break;
      }
      slotCooldown = 1.05;
    }
  }

  // 1. レーザー
  if (laserState.active) {
    if (laserState.hitCooldown > 0) laserState.hitCooldown = Math.max(0, laserState.hitCooldown - dt);
    if (laserState.phase === "wait") {
      laserState.waitTimer -= dt;
      if (laserState.waitTimer <= 0) {
        laserState.phase = "firing";
        laserState.fireTimer = laserState.fireDuration;
      }
    } else {
      laserState.fireTimer -= dt;
      if (laserState.hitCooldown <= 0) {
        for (const u of laserState.units) {
          if (rectsOverlap(getLaserBeamRect(u), pRect)) {
            damagePlayer(2);
            laserState.hitCooldown = laserState.hitInterval;
            break;
          }
        }
      }
      if (laserState.fireTimer <= 0) {
        laserState.active = false;
        laserState.units = [];
        finishSlot("laser");
      }
    }
  }

  // 2. 追尾敵
  if (chaserState.active) {
    chaserState.elapsed += dt;
    chaserState.spawnTimer -= dt;
    if (chaserState.hitCooldown > 0) chaserState.hitCooldown = Math.max(0, chaserState.hitCooldown - dt);
    if (chaserState.spawnTimer <= 0) {
      chaserState.spawnTimer = chaserState.spawnInterval;
      spawnChaserEnemy();
    }
    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    let hit = false;
    for (const e of chaserState.enemies) {
      const dx = pcx - (e.x + e.w / 2);
      const dy = pcy - (e.y + e.h / 2);
      const d = Math.hypot(dx, dy) || 1;
      e.x += (dx / d) * e.speed * dt;
      e.y += (dy / d) * e.speed * dt;
      if (rectsOverlap(e, pRect)) hit = true;
    }
    if (hit && chaserState.hitCooldown <= 0) {
      damagePlayer(1);
      chaserState.hitCooldown = chaserState.hitInterval;
    }
    if (chaserState.elapsed >= chaserState.duration) {
      chaserState.active = false;
      chaserState.enemies = [];
      finishSlot("chaser");
    }
  }

  // 3. お札弾幕
  if (ofudaState.active) {
    ofudaState.elapsed += dt;
    ofudaState.baseAngle += ofudaState.angularSpeed * dt;
    if (ofudaState.elapsed >= ofudaState.warmupDuration) {
      const cx = moveArea.x + moveArea.w / 2;
      const cy = moveArea.y + moveArea.h / 2;
      const len = Math.hypot(moveArea.w / 2, moveArea.h / 2) + 20;
      const px = player.x + player.w / 2;
      const py = player.y + player.h / 2;
      const threshold = ofudaState.barThickness / 2 + Math.min(player.w, player.h) / 2;
      for (let i = 0; i < ofudaState.barCount; i++) {
        const a = ofudaState.baseAngle + (i * Math.PI * 2) / ofudaState.barCount;
        const ex = cx + Math.cos(a) * len;
        const ey = cy + Math.sin(a) * len;
        const dist = pointToSegmentDist(px, py, cx, cy, ex, ey);
        if (dist <= threshold) {
          if (!ofudaState.touching[i]) {
            ofudaState.touching[i] = true;
            damagePlayer(1);
          }
        } else {
          ofudaState.touching[i] = false;
        }
      }
    }
    if (ofudaState.elapsed >= ofudaState.duration) {
      ofudaState.active = false;
      finishSlot("ofuda");
    }
  }

  // 4. 矢印除け（4つまとめ 1.5秒・単独）
  if (arrowState.active) {
    if (arrowState.feedbackTimer > 0) arrowState.feedbackTimer = Math.max(0, arrowState.feedbackTimer - dt);
    if (arrowState.isFinishing) {
      arrowState.doneTimer -= dt;
      if (arrowState.doneTimer <= 0) {
        arrowState.active = false;
        arrowState.isFinishing = false;
        finishSlot("arrow_p2");
        slotCooldown = 0.65;
      }
    } else {
      arrowState.timer -= dt;
      if (arrowState.timer <= 0) {
        arrowState.timer = 0;
        resolveArrowGroupTimeout();
      }
    }
  }

  // 5. サイコロ
  if (diceState.active) {
    if (diceState.phase === "reveal") {
      diceState.timer -= dt;
      if (diceState.timer <= 0) {
        diceState.phase = "anim";
        diceState.animElapsed = 0;
        diceState.spinTimer = 0;
      }
    } else if (diceState.phase === "anim") {
      diceState.animElapsed += dt;
      diceState.spinTimer -= dt;
      if (diceState.spinTimer <= 0) {
        diceState.spinTimer = 0.06;
        diceState.spinVal = Math.floor(Math.random() * 6) + 1;
      }
      if (diceState.animElapsed >= diceState.animDuration) {
        let hits = 0;
        for (const r of diceState.rolls) {
          if (diceState.targets.includes(r)) hits += 1;
        }
        if (hits === 0) {
          healPlayer(4);
          diceState.resultText = "完全回避! 4回復";
          diceState.resultColor = "#2ecc71";
        } else if (hits === 1) {
          damagePlayer(4);
          healPlayer(4);
          diceState.resultText = "半々! 4ダメ + 4回復";
          diceState.resultColor = "#ffd166";
        } else {
          damagePlayer(8);
          diceState.resultText = "ダブル命中! 8ダメ";
          diceState.resultColor = "#ff4d6d";
        }
        diceState.resultSubText = `出目:${diceState.rolls.join(",")} / 標的:${diceState.targets.join(",")}`;
        diceState.phase = "result";
        diceState.timer = 1.4;
      }
    } else {
      diceState.timer -= dt;
      if (diceState.timer <= 0) {
        diceState.active = false;
        finishSlot("dice_p2");
      }
    }
  }

  // 6. 自己AI敵
  if (enemy4State.active) {
    enemy4State.elapsed += dt;
    if (enemy4State.hitCooldown > 0) enemy4State.hitCooldown = Math.max(0, enemy4State.hitCooldown - dt);
    enemy4State.strafeTimer -= dt;
    if (enemy4State.strafeTimer <= 0) {
      enemy4State.strafeSign *= -1;
      enemy4State.strafeTimer = 0.95 + Math.random();
    }

    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    const ecx = enemy4State.x + enemy4State.w / 2;
    const ecy = enemy4State.y + enemy4State.h / 2;
    const dx = pcx - ecx;
    const dy = pcy - ecy;
    const d = Math.hypot(dx, dy) || 1;
    const awayX = -dx / d, awayY = -dy / d;
    const perpX = -(dy / d) * enemy4State.strafeSign;
    const perpY = (dx / d) * enemy4State.strafeSign;
    const speed = typeof MOVE_SPEED === "number" ? MOVE_SPEED : 260;

    enemy4State.vx = (awayX * (d < 210 ? 0.75 : 0.25) + perpX * 0.8) * speed;
    enemy4State.vy = (awayY * (d < 210 ? 0.75 : 0.25) + perpY * 0.8) * speed;
    enemy4State.x = Math.max(moveArea.x, Math.min(moveArea.x + moveArea.w - enemy4State.w, enemy4State.x + enemy4State.vx * dt));
    enemy4State.y = Math.max(moveArea.y, Math.min(moveArea.y + moveArea.h - enemy4State.h, enemy4State.y + enemy4State.vy * dt));

    const lead = Math.min(0.45, d / 480);
    const predX = pcx + (player.vx || 0) * lead;
    const predY = pcy + (player.vy || 0) * lead;
    enemy4State.aim = Math.atan2(predY - ecy, predX - ecx);

    enemy4State.shootTimer -= dt;
    if (enemy4State.shootTimer <= 0) {
      enemy4State.shootTimer = 0.9;
      enemy4State.bullets.push({
        x: ecx - 4,
        y: ecy - 4,
        w: 8,
        h: 8,
        vx: Math.cos(enemy4State.aim) * 480,
        vy: Math.sin(enemy4State.aim) * 480
      });
    }

    if (enemy4State.hitCooldown <= 0 && rectsOverlap(enemy4State, pRect)) {
      damagePlayer(5);
      enemy.hp = Math.max(0, enemy.hp - 5);
      enemy4State.hitCooldown = 0.85;
    }

    for (let i = enemy4State.bullets.length - 1; i >= 0; i--) {
      const eb = enemy4State.bullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (rectsOverlap(eb, pRect)) {
        damagePlayer(1);
        enemy4State.bullets.splice(i, 1);
        continue;
      }
      if (
        eb.x + eb.w < moveArea.x || eb.x > moveArea.x + moveArea.w ||
        eb.y + eb.h < moveArea.y || eb.y > moveArea.y + moveArea.h
      ) {
        enemy4State.bullets.splice(i, 1);
      }
    }

    if (enemy4State.elapsed >= enemy4State.duration) {
      enemy4State.active = false;
      enemy4State.bullets = [];
      finishSlot("enemy4");
    }
  }

  // 7. 封印
  if (sealState.active) {
    sealState.timer -= dt;
    sealState.angle += 4.8 * dt;
    if (sealState.phase === "tracking") {
      sealState.anchorX = player.x + player.w / 2;
      sealState.anchorY = player.y + player.h / 2;
      if (sealState.timer <= 0) {
        sealState.phase = "locked";
        sealState.timer = sealState.lockDuration;
      }
    } else if (sealState.timer <= 0) {
      const dist = Math.hypot(
        player.x + player.w / 2 - sealState.anchorX,
        player.y + player.h / 2 - sealState.anchorY
      );
      if (dist <= sealState.radius && !player.watchInvincible) {
        damagePlayer(1);
        player.sealTimer = 10.0;
      }
      sealState.active = false;
      sealState.phase = "tracking";
      finishSlot("seal");
    }
  }

  // 8. 弾幕
  if (danmakuState.active) {
    danmakuState.elapsed += dt;
    danmakuState.cubeAngle += 1.4 * dt;
    const bx = moveArea.x + moveArea.w / 2;
    const by = moveArea.y + moveArea.h / 2;
    for (const em of danmakuState.emitters) {
      em.timer -= dt;
      if (em.timer <= 0) {
        em.timer = em.interval + (Math.random() * 0.2 - 0.1);
        const a = Math.random() * Math.PI * 2;
        const spd = 200 + Math.random() * 80;
        danmakuState.bullets.push({
          x: bx + em.ox - 13,
          y: by + em.oy - 13,
          size: 26,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          rot: Math.random() * Math.PI
        });
      }
    }
    for (let i = danmakuState.bullets.length - 1; i >= 0; i--) {
      const db = danmakuState.bullets[i];
      db.x += db.vx * dt;
      db.y += db.vy * dt;
      db.rot += 3.5 * dt;
      if (rectsOverlap({ x: db.x, y: db.y, w: db.size, h: db.size }, pRect)) {
        damagePlayer(2);
        danmakuState.bullets.splice(i, 1);
        continue;
      }
      if (
        db.x + db.size < moveArea.x || db.x > moveArea.x + moveArea.w ||
        db.y + db.size < moveArea.y || db.y > moveArea.y + moveArea.h
      ) {
        danmakuState.bullets.splice(i, 1);
      }
    }
    if (danmakuState.elapsed >= danmakuState.duration) {
      danmakuState.active = false;
      danmakuState.bullets = [];
      finishSlot("danmaku_p2");
    }
  }

  // 9. 重力壁（中央配置なし・上下接触・一定速度高密度）
  if (gravityState.active) {
    gravityState.elapsed += dt;
    gravityState.spawnTimer -= dt;
    if (gravityState.spawnTimer <= 0) {
      gravityState.spawnTimer = GRAVITY_WALL_SPAWN_INTERVAL;
      const wallH = Math.max(20, moveArea.h - player.h);
      const placeTop = Math.random() < 0.5;
      const wallY = placeTop ? moveArea.y : moveArea.y + player.h;
      const speed = GRAVITY_WALL_BASE_SPEED - Math.random() * GRAVITY_WALL_SPEED_JITTER;
      gravityState.walls.push({
        x: moveArea.x + moveArea.w,
        y: wallY,
        w: GRAVITY_WALL_WIDTH,
        h: wallH,
        vx: speed,
        side: placeTop ? "top" : "bottom",
        hit: false
      });
    }
    for (let i = gravityState.walls.length - 1; i >= 0; i--) {
      const wall = gravityState.walls[i];
      wall.x += wall.vx * dt;
      if (!wall.hit && rectsOverlap(wall, pRect)) {
        wall.hit = true;
        damagePlayer(1);
      }
      if (wall.x + wall.w < moveArea.x) {
        gravityState.walls.splice(i, 1);
      }
    }
    if (gravityState.elapsed >= gravityState.duration) {
      gravityState.active = false;
      gravityState.walls = [];
      player.gravityMode = false;
      player.gravityEntryDropPending = false;
      player.vy = 0;
      finishSlot("gravity");
    }
  }

  // 10. 監視（オレンジ枠）
  if (orangeState.active) {
    orangeState.timer -= dt;
    if (orangeState.timer <= 0) {
      orangeState.active = false;
      isOrangeMoveArea = false;
      player.watchInvincible = false;
      player.watchGraceActive = false;
      player.watchAlertActive = false;
      finishSlot("orange");
    }
  }
}

function drawEnemyAttacks() {
  if (typeof isStage6EndingSequence === "function" && isStage6EndingSequence()) return;

  if (orangeState.active) {
    if (isWatchImgLoaded && watchImg.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      drawAspectFit(watchImg, moveArea.x + moveArea.w * 0.1, moveArea.y + moveArea.h * 0.08, moveArea.w * 0.8, moveArea.h * 0.84, 0);
      ctx.restore();
    }
    const by = Math.max(52, moveArea.y - 54);
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.82)";
    ctx.fillRect(moveArea.x, by, moveArea.w, 42);
    ctx.strokeStyle = "#ff9f1c";
    ctx.lineWidth = 2;
    ctx.strokeRect(moveArea.x, by, moveArea.w, 42);
    ctx.fillStyle = "#ff9f1c";
    ctx.font = `700 21px ${NOTICE_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("監視されている。動いてはいけない。", moveArea.x + moveArea.w / 2, by + 21);
    ctx.restore();
  }

  if (laserState.active) {
    for (const u of laserState.units) {
      const beam = getLaserBeamRect(u);
      ctx.fillStyle = laserState.phase === "firing" ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.16)";
      ctx.fillRect(beam.x, beam.y, beam.w, beam.h);
      if (isAttackCommonLoaded) {
        drawAspectFit(attackCommonImg, u.x, u.y, u.w, u.h, u.rot);
      } else {
        ctx.fillStyle = "#d3d3d3";
        ctx.fillRect(u.x, u.y, u.w, u.h);
      }
    }
  }

  if (chaserState.active) {
    for (const e of chaserState.enemies) {
      if (isAttackCommonLoaded) drawAspectFit(attackCommonImg, e.x, e.y, e.w, e.h, 0);
      else {
        ctx.fillStyle = "#ff5a5f";
        ctx.fillRect(e.x, e.y, e.w, e.h);
      }
    }
  }

  if (ofudaState.active) {
    const cx = moveArea.x + moveArea.w / 2;
    const cy = moveArea.y + moveArea.h / 2;
    const len = Math.hypot(moveArea.w / 2, moveArea.h / 2) + 20;
    const warmup = ofudaState.elapsed < ofudaState.warmupDuration;
    ctx.save();
    ctx.globalAlpha = warmup ? 0.45 : 1.0;
    ctx.beginPath();
    ctx.rect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
    ctx.clip();
    for (let i = 0; i < ofudaState.barCount; i++) {
      const a = ofudaState.baseAngle + (i * Math.PI * 2) / ofudaState.barCount;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = ofudaState.barThickness;
      ctx.lineCap = "round";
      ctx.stroke();
    }
    ctx.restore();
    if (isOfudaLoaded) drawAspectFit(ofudaImg, cx - ofudaState.boxSize / 2, cy - ofudaState.boxSize / 2, ofudaState.boxSize, ofudaState.boxSize, ofudaState.baseAngle);
  }

  if (arrowState.active) {
    const boxW = 368, boxH = 104;
    const bx = canvas.width / 2 - boxW / 2;
    const by = moveArea.y - boxH - 14;
    ctx.save();
    ctx.fillStyle = "rgba(42,14,46,0.92)";
    ctx.strokeStyle = "#ff4d6d";
    ctx.lineWidth = 3;
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeRect(bx, by, boxW, boxH);

    arrowState.arrows.forEach((a, idx) => {
      const sx = bx + 20 + idx * 84;
      const sy = by + 12;
      ctx.fillStyle = a.status === "ok" ? "rgba(46,204,113,0.3)" : a.status === "miss" ? "rgba(255,90,95,0.3)" : "rgba(255,255,255,0.08)";
      ctx.fillRect(sx, sy, 64, 64);
      ctx.strokeStyle = !arrowState.isFinishing && idx === arrowState.index ? "#ffd166" : "rgba(255,255,255,0.35)";
      ctx.lineWidth = !arrowState.isFinishing && idx === arrowState.index ? 3 : 1.5;
      ctx.strokeRect(sx, sy, 64, 64);
      const img = arrowImages[a.dir];
      if (arrowLoaded[a.dir]) drawAspectFit(img, sx + 6, sy + 6, 52, 52, 0);
      else {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 28px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(DIR_SYMBOL[a.dir], sx + 32, sy + 42);
      }
    });

    const ratio = Math.max(0, arrowState.timer / arrowState.timeLimit);
    ctx.fillStyle = ratio > 0.35 ? "#2ecc71" : "#ff5a5f";
    ctx.fillRect(bx + 20, by + 84, (boxW - 40) * ratio, 8);

    if (arrowState.feedbackTimer > 0 && arrowState.feedback) {
      ctx.fillStyle = arrowState.feedbackColor;
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(arrowState.feedback, canvas.width / 2, by - 8);
    }
    ctx.restore();
  }

  if (diceState.active) {
    const cx = canvas.width / 2;
    const cy = Math.max(175, moveArea.y * 0.56);
    const glow = "#ff4d6d";
    ctx.save();
    ctx.fillStyle = "rgba(18,14,34,0.92)";
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2.5;
    ctx.fillRect(cx - 175, cy - 118, 350, 224);
    ctx.strokeRect(cx - 175, cy - 118, 350, 224);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`TARGET: ${diceState.targets.join(" ✦ ")}`, cx, cy - 84);

    if (diceState.phase === "reveal") {
      drawFancyDice(diceState.targets[0], cx - 64, cy - 14, 76, 0, 1, glow);
      drawFancyDice(diceState.targets[1], cx + 64, cy - 14, 76, 0, 1, glow);
      ctx.fillStyle = "#e0fbfc";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("運命の数字を提示中...", cx, cy + 52);
    } else if (diceState.phase === "anim") {
      const t = Math.min(1, diceState.animElapsed / diceState.animDuration);
      const arcY = -Math.sin(t * Math.PI) * 32;
      const rot = t * Math.PI * 4;
      const scale = 0.92 + Math.sin(t * Math.PI) * 0.18;
      drawFancyDice(diceState.spinVal, cx - 66, cy - 14 + arcY, 74, rot, scale, glow);
      drawFancyDice(((diceState.spinVal + 2) % 6) + 1, cx + 66, cy - 14 + arcY, 74, -rot, scale, glow);
      ctx.fillStyle = "#ffd166";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText("サイコロを投げる演出中...", cx, cy + 52);
    } else {
      drawFancyDice(diceState.rolls[0], cx - 66, cy - 14, 76, 0, 1, glow);
      drawFancyDice(diceState.rolls[1], cx + 66, cy - 14, 76, 0, 1, glow);
      ctx.fillStyle = diceState.resultColor;
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(diceState.resultText, cx, cy + 52);
      ctx.fillStyle = "#e9ecef";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(diceState.resultSubText, cx, cy + 82);
    }
    ctx.restore();
  }

  if (enemy4State.active) {
    ctx.save();
    if (enemy4State.hitCooldown > 0) ctx.globalAlpha = 0.55;
    if (isEnemy4ImgLoaded) drawAspectFit(enemy4Img, enemy4State.x, enemy4State.y, enemy4State.w, enemy4State.h, 0);
    else {
      ctx.fillStyle = "#c0392b";
      ctx.fillRect(enemy4State.x, enemy4State.y, enemy4State.w, enemy4State.h);
    }
    ctx.translate(enemy4State.x + enemy4State.w / 2, enemy4State.y + enemy4State.h / 2);
    ctx.rotate(enemy4State.aim);
    ctx.fillStyle = "#ff5a5f";
    ctx.fillRect(0, -3, 28, 6);
    ctx.restore();

    ctx.fillStyle = "#ff5a5f";
    for (const eb of enemy4State.bullets) ctx.fillRect(eb.x, eb.y, eb.w, eb.h);
  }

  if (sealState.active) {
    const r = sealState.phase === "locked" ? sealState.radius : 44;
    if (sealState.phase === "locked") {
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.arc(sealState.anchorX, sealState.anchorY, sealState.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 4; i++) {
      const a = sealState.angle + (i * Math.PI) / 2;
      drawWireCube(
        sealState.anchorX + Math.cos(a) * r,
        sealState.anchorY + Math.sin(a) * r,
        24,
        sealState.angle,
        a,
        "#ffd166",
        2
      );
    }
  }

  if (danmakuState.active) {
    const bx = moveArea.x + moveArea.w / 2;
    const by = moveArea.y + moveArea.h / 2;
    for (const em of danmakuState.emitters) {
      drawWireCube(bx + em.ox, by + em.oy, 96, danmakuState.cubeAngle, danmakuState.cubeAngle + em.angle, "#ffd166", 3);
    }
    for (const db of danmakuState.bullets) {
      drawWireCube(db.x + db.size / 2, db.y + db.size / 2, db.size, db.rot, db.rot, "#ffd166", 2);
    }
  }

  if (gravityState.active) {
    for (const w of gravityState.walls) {
      ctx.fillStyle = w.side === "top" ? "#ff5a5f" : "#c77dff";
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }
  }
}