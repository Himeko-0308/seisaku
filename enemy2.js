// 敵の攻撃パターン管理（1. レーザー / 2. 追尾敵 / 3. お札弾幕・6本の回転棒）

// -----------------------------
// 1. 画像スロット（2種類）
// -----------------------------
// 攻撃1・攻撃2 共用画像
const attackCommonImg = new Image();
attackCommonImg.src = "gireikougeki1.png";
let isAttackCommonLoaded = false;
attackCommonImg.onload = () => {
  isAttackCommonLoaded = true;
};

// 攻撃3（お札弾幕）専用画像
const ofudaImg = new Image();
ofudaImg.src = "gireiofuda.png";
let isOfudaLoaded = false;
ofudaImg.onload = () => {
  isOfudaLoaded = true;
};

// 画像未読み込み時の仮描画（「画像」と書かれた四角）
function drawFallbackImageBox(x, y, w, h, angle = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(angle);
  ctx.fillStyle = "#d3d3d3";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = "#000000";
  ctx.font = "bold 20px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("画像", 0, 0);
  ctx.restore();
}

// 元画像の縦横比を維持したまま、指定の最大サイズ（maxW × maxH）内に収めて描画
function drawAspectFitImage(img, x, y, maxW, maxH, angle = 0) {
  const natW = img.naturalWidth || maxW;
  const natH = img.naturalHeight || maxH;
  const scale = Math.min(maxW / natW, maxH / natH);
  const drawW = natW * scale;
  const drawH = natH * scale;

  ctx.save();
  ctx.translate(x + maxW / 2, y + maxH / 2);
  ctx.rotate(angle);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawAttackCommonSprite(x, y, w, h, angle = 0) {
  if (isAttackCommonLoaded && attackCommonImg.naturalWidth > 0 && attackCommonImg.naturalHeight > 0) {
    drawAspectFitImage(attackCommonImg, x, y, w, h, angle);
  } else {
    drawFallbackImageBox(x, y, w, h, angle);
  }
}

function drawOfudaSprite(x, y, w, h, angle = 0) {
  if (isOfudaLoaded && ofudaImg.naturalWidth > 0 && ofudaImg.naturalHeight > 0) {
    drawAspectFitImage(ofudaImg, x, y, w, h, angle);
  } else {
    drawFallbackImageBox(x, y, w, h, angle);
  }
}

// -----------------------------
// 2. 攻撃状態管理
// -----------------------------
const ATTACK_TYPES = ["laser", "chaser", "ofuda"];

let currentAttack = null; // "laser" | "chaser" | "ofuda"
let lastAttack = null;
let betweenAttackTimer = 0.8; // 攻撃間の短い間隔（秒）

// 攻撃1：レーザー用データ
const laserState = {
  phase: "idle", // "wait" | "firing" | "done"
  waitTimer: 0,
  fireTimer: 0,
  waitDuration: 1.2, // 静止時間（1秒以上）
  fireDuration: 1.2, // レーザー照射時間（1秒以上）
  hitCooldown: 0, // 連続ヒット防止用クールダウン
  hitInterval: 0.8, // 次にダメージを受けるまでの間隔（秒）
  units: []
};

// 攻撃2：追尾敵用データ
const chaserState = {
  duration: 12.0, // 一定時間たったら次の攻撃へ移る
  elapsed: 0,
  spawnTimer: 0,
  spawnInterval: 3.0, // 3秒ごとに増える
  hitCooldown: 0, // 連続ヒット防止用クールダウン
  hitInterval: 0.8, // 次にダメージを受けるまでの間隔（秒）
  enemies: []
};

// 攻撃3：お札弾幕用データ（中央から伸びる6本の回転棒・約15秒）
const ofudaState = {
  duration: 15.0, // 約15秒で次の攻撃へ
  warmupDuration: 1.0, // 最初の1秒間は半透明・ダメージなし
  elapsed: 0,
  baseAngle: 0,
  angularSpeed: 0.85, // 右回り（時計回り）の回転速度（ゆっくりめ）
  barCount: 6, // 棒の本数：6本
  barThickness: 12, // 棒の太さ
  boxSize: 136, // 中央のお札画像最大サイズ（縦横比維持）
  touchingBars: [false, false, false, false, false, false]
};

function clearAllAttacks() {
  currentAttack = null;
  laserState.phase = "idle";
  laserState.units = [];
  laserState.hitCooldown = 0;
  chaserState.enemies = [];
  chaserState.elapsed = 0;
  chaserState.spawnTimer = 0;
  chaserState.hitCooldown = 0;
  ofudaState.elapsed = 0;
  ofudaState.baseAngle = 0;
  ofudaState.touchingBars = [false, false, false, false, false, false];
}

function resetEnemyAttacks() {
  clearAllAttacks();
  lastAttack = null;
  betweenAttackTimer = 0.8;
}

// 直前と被らないようにランダムで次の攻撃を選択
function pickNextAttack() {
  const candidates = ATTACK_TYPES.filter((t) => t !== lastAttack);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  lastAttack = chosen;
  return chosen;
}

// -----------------------------
// 3. 攻撃1：正面からレーザー発射（青い枠基準）
// ※ 画像の下側（+Y）が moveArea（プレイヤー移動範囲）を向くように回転
// -----------------------------
function setupLaserAttack() {
  currentAttack = "laser";
  laserState.phase = "wait";
  laserState.waitTimer = laserState.waitDuration;
  laserState.fireTimer = laserState.fireDuration;
  laserState.hitCooldown = 0;
  laserState.units = [];

  const size = 120;
  const sides = ["top", "bottom", "left", "right"];
  const chosenSides = [];

  while (chosenSides.length < 2) {
    const s = sides[Math.floor(Math.random() * sides.length)];
    if (!chosenSides.includes(s)) {
      chosenSides.push(s);
    }
  }

  const placedRects = [];

  for (const side of chosenSides) {
    let x = 0;
    let y = 0;
    let rotation = 0;
    let dirX = 0;
    let dirY = 1;

    for (let attempt = 0; attempt < 50; attempt++) {
      if (side === "top") {
        // 枠の上側外：下（+Y）を向くので回転 0
        x = moveArea.x + Math.random() * Math.max(10, moveArea.w - size);
        y = moveArea.y - size - 8;
        rotation = 0;
        dirX = 0;
        dirY = 1;
      } else if (side === "bottom") {
        // 枠の下側外：上（-Y）を向くので回転 Math.PI
        x = moveArea.x + Math.random() * Math.max(10, moveArea.w - size);
        y = moveArea.y + moveArea.h + 8;
        rotation = Math.PI;
        dirX = 0;
        dirY = -1;
      } else if (side === "left") {
        // 枠の左側外：下側（+Y）を右（+X）へ向けるには -Math.PI / 2 回転
        x = moveArea.x - size - 8;
        y = moveArea.y + Math.random() * Math.max(10, moveArea.h - size);
        rotation = -Math.PI / 2;
        dirX = 1;
        dirY = 0;
      } else {
        // right：枠の右側外：下側（+Y）を左（-X）へ向けるには +Math.PI / 2 回転
        x = moveArea.x + moveArea.w + 8;
        y = moveArea.y + Math.random() * Math.max(10, moveArea.h - size);
        rotation = Math.PI / 2;
        dirX = -1;
        dirY = 0;
      }

      const overlaps = placedRects.some(
        (r) =>
          Math.abs(r.x - x) < size + 24 &&
          Math.abs(r.y - y) < size + 24
      );
      if (!overlaps) break;
    }

    placedRects.push({ x, y });
    laserState.units.push({
      side,
      x,
      y,
      w: size,
      h: size,
      rotation,
      dirX,
      dirY
    });
  }
}

function getLaserBeamRect(unit) {
  const thickness = moveArea.h / 3;
  const cx = unit.x + unit.w / 2;
  const cy = unit.y + unit.h / 2;

  if (unit.side === "top" || unit.side === "bottom") {
    return {
      x: cx - thickness / 2,
      y: moveArea.y,
      w: thickness,
      h: moveArea.h
    };
  }
  return {
    x: moveArea.x,
    y: cy - thickness / 2,
    w: moveArea.w,
    h: thickness
  };
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function updateLaserAttack(dt) {
  if (laserState.hitCooldown > 0) {
    laserState.hitCooldown = Math.max(0, laserState.hitCooldown - dt);
  }

  if (laserState.phase === "wait") {
    laserState.waitTimer -= dt;
    if (laserState.waitTimer <= 0) {
      laserState.phase = "firing";
      laserState.fireTimer = laserState.fireDuration;
    }
    return;
  }

  if (laserState.phase === "firing") {
    laserState.fireTimer -= dt;

    if (laserState.hitCooldown <= 0) {
      const pRect = { x: player.x, y: player.y, w: player.w, h: player.h };
      let hitAnyBeam = false;
      for (const unit of laserState.units) {
        const beam = getLaserBeamRect(unit);
        if (rectsOverlap(beam, pRect)) {
          hitAnyBeam = true;
          break;
        }
      }
      if (hitAnyBeam) {
        player.hp = Math.max(0, player.hp - 2);
        laserState.hitCooldown = laserState.hitInterval;
      }
    }

    if (laserState.fireTimer <= 0) {
      laserState.phase = "done";
      laserState.units = [];
      laserState.hitCooldown = 0;
      currentAttack = null;
      betweenAttackTimer = 0.8;
    }
  }
}

function drawLaserAttack() {
  if (currentAttack !== "laser") return;

  for (const unit of laserState.units) {
    if (laserState.phase === "firing") {
      const beam = getLaserBeamRect(unit);
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
      ctx.fillRect(beam.x, beam.y, beam.w, beam.h);
      ctx.restore();
    } else if (laserState.phase === "wait") {
      const beam = getLaserBeamRect(unit);
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.fillRect(beam.x, beam.y, beam.w, beam.h);
      ctx.restore();
    }

    drawAttackCommonSprite(unit.x, unit.y, unit.w, unit.h, unit.rotation);
  }
}

// -----------------------------
// 4. 攻撃2：青い枠内で追尾する敵（3秒ごとに増加）
// -----------------------------
function spawnChaserEnemy() {
  const size = 84;
  let x = moveArea.x + Math.random() * Math.max(10, moveArea.w - size);
  let y = moveArea.y + Math.random() * Math.max(10, moveArea.h - size);

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  if (Math.hypot(x + size / 2 - pcx, y + size / 2 - pcy) < 100) {
    x = moveArea.x + moveArea.w - size - 16;
    y = moveArea.y + 16;
  }

  chaserState.enemies.push({
    x,
    y,
    w: size,
    h: size,
    speed: 135
  });
}

function setupChaserAttack() {
  currentAttack = "chaser";
  chaserState.elapsed = 0;
  chaserState.enemies = [];
  chaserState.spawnTimer = chaserState.spawnInterval;
  chaserState.hitCooldown = 0;
  spawnChaserEnemy();
}

function updateChaserAttack(dt) {
  if (currentAttack !== "chaser") return;

  chaserState.elapsed += dt;
  if (chaserState.hitCooldown > 0) {
    chaserState.hitCooldown = Math.max(0, chaserState.hitCooldown - dt);
  }

  chaserState.spawnTimer -= dt;
  if (chaserState.spawnTimer <= 0) {
    chaserState.spawnTimer = chaserState.spawnInterval;
    spawnChaserEnemy();
  }

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const pRect = { x: player.x, y: player.y, w: player.w, h: player.h };
  let hitPlayerThisFrame = false;

  for (let i = chaserState.enemies.length - 1; i >= 0; i--) {
    const e = chaserState.enemies[i];
    const ecx = e.x + e.w / 2;
    const ecy = e.y + e.h / 2;
    const dx = pcx - ecx;
    const dy = pcy - ecy;
    const dist = Math.hypot(dx, dy) || 1;

    e.x += (dx / dist) * e.speed * dt;
    e.y += (dy / dist) * e.speed * dt;

    const eRect = { x: e.x, y: e.y, w: e.w, h: e.h };
    if (rectsOverlap(eRect, pRect)) {
      hitPlayerThisFrame = true;
    }

    let hitByBullet = false;
    for (let j = bullets.length - 1; j >= 0; j--) {
      const b = bullets[j];
      const hit =
        b.x + b.r > e.x &&
        b.x - b.r < e.x + e.w &&
        b.y + b.r > e.y &&
        b.y - b.r < e.y + e.h;

      if (hit) {
        bullets.splice(j, 1);
        hitByBullet = true;
        enemy.hp = Math.max(0, enemy.hp - 2);
        if (enemy.hp <= 0 && typeof triggerStageClear === "function") {
          triggerStageClear();
        }
        break;
      }
    }

    if (hitByBullet) {
      chaserState.enemies.splice(i, 1);
    }
  }

  if (hitPlayerThisFrame && chaserState.hitCooldown <= 0) {
    player.hp = Math.max(0, player.hp - 1);
    chaserState.hitCooldown = chaserState.hitInterval;
  }

  if (chaserState.elapsed >= chaserState.duration) {
    chaserState.enemies = [];
    chaserState.hitCooldown = 0;
    currentAttack = null;
    betweenAttackTimer = 0.8;
  }
}

function drawChaserAttack() {
  if (currentAttack !== "chaser") return;

  for (const e of chaserState.enemies) {
    drawAttackCommonSprite(e.x, e.y, e.w, e.h, 0);
  }
}

// -----------------------------
// 5. 攻撃3：お札弾幕（青い枠中央から伸びる6本の棒・右回り回転・約15秒）
// -----------------------------
function getOfudaBarLength() {
  return Math.hypot(moveArea.w / 2, moveArea.h / 2) + 20;
}

function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;

  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) {
    return Math.hypot(px - x1, py - y1);
  }

  let t = (wx * vx + wy * vy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const closestX = x1 + t * vx;
  const closestY = y1 + t * vy;
  return Math.hypot(px - closestX, py - closestY);
}

function setupOfudaAttack() {
  currentAttack = "ofuda";
  ofudaState.elapsed = 0;
  ofudaState.baseAngle = 0;
  ofudaState.touchingBars = new Array(ofudaState.barCount).fill(false);
}

function updateOfudaAttack(dt) {
  if (currentAttack !== "ofuda") return;

  ofudaState.elapsed += dt;
  ofudaState.baseAngle += ofudaState.angularSpeed * dt;

  // 出現から1秒間はダメージなし
  if (ofudaState.elapsed < ofudaState.warmupDuration) {
    ofudaState.touchingBars.fill(false);
    return;
  }

  const centerX = moveArea.x + moveArea.w / 2;
  const centerY = moveArea.y + moveArea.h / 2;
  const barLength = getOfudaBarLength();

  const pCenterX = player.x + player.w / 2;
  const pCenterY = player.y + player.h / 2;
  const pRadius = Math.min(player.w, player.h) / 2;
  const hitThreshold = ofudaState.barThickness / 2 + pRadius;

  for (let i = 0; i < ofudaState.barCount; i++) {
    const angle = ofudaState.baseAngle + (i * Math.PI * 2) / ofudaState.barCount;
    const endX = centerX + Math.cos(angle) * barLength;
    const endY = centerY + Math.sin(angle) * barLength;

    const dist = pointToSegmentDistance(pCenterX, pCenterY, centerX, centerY, endX, endY);
    const isHittingNow = dist <= hitThreshold;

    if (isHittingNow) {
      if (!ofudaState.touchingBars[i]) {
        ofudaState.touchingBars[i] = true;
        player.hp = Math.max(0, player.hp - 1);
      }
    } else {
      ofudaState.touchingBars[i] = false;
    }
  }

  if (ofudaState.elapsed >= ofudaState.duration) {
    currentAttack = null;
    betweenAttackTimer = 0.8;
  }
}

function drawOfudaAttack() {
  if (currentAttack !== "ofuda") return;

  const isWarmup = ofudaState.elapsed < ofudaState.warmupDuration;
  const centerX = moveArea.x + moveArea.w / 2;
  const centerY = moveArea.y + moveArea.h / 2;
  const barLength = getOfudaBarLength();

  ctx.save();
  ctx.globalAlpha = isWarmup ? 0.45 : 1.0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
  ctx.clip();

  for (let i = 0; i < ofudaState.barCount; i++) {
    const angle = ofudaState.baseAngle + (i * Math.PI * 2) / ofudaState.barCount;
    const endX = centerX + Math.cos(angle) * barLength;
    const endY = centerY + Math.sin(angle) * barLength;

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = ofudaState.barThickness;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 220, 120, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.restore();

  drawOfudaSprite(
    centerX - ofudaState.boxSize / 2,
    centerY - ofudaState.boxSize / 2,
    ofudaState.boxSize,
    ofudaState.boxSize,
    ofudaState.baseAngle
  );

  ctx.restore();
}

// -----------------------------
// 6. メイン連携用関数（update / draw）
// -----------------------------
function updateEnemyAttacks(dt) {
  if (currentAttack === null) {
    betweenAttackTimer -= dt;
    if (betweenAttackTimer <= 0) {
      const next = pickNextAttack();
      if (next === "laser") setupLaserAttack();
      else if (next === "chaser") setupChaserAttack();
      else if (next === "ofuda") setupOfudaAttack();
    }
    return;
  }

  if (currentAttack === "laser") {
    updateLaserAttack(dt);
  } else if (currentAttack === "chaser") {
    updateChaserAttack(dt);
  } else if (currentAttack === "ofuda") {
    updateOfudaAttack(dt);
  }
}

function drawEnemyAttacks() {
  drawLaserAttack();
  drawChaserAttack();
  drawOfudaAttack();
}