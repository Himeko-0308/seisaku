// ステージ3 敵AI＆弾管理（衝突回避重視・常時移動攻撃・候補方向スコアリング・学習・先読み射撃）

// -----------------------------
// 1. 敵画像設定
// -----------------------------
const enemyImg = new Image();
enemyImg.src = "zikoteki.png";
let isEnemyImgLoaded = false;
enemyImg.onload = () => { isEnemyImgLoaded = true; };

// -----------------------------
// 2. 敵弾・体当たり・AI学習データ
// -----------------------------
const enemyBullets = [];
const ENEMY_BULLET_SPEED = 500; // プレイヤーと同じ弾速
const ENEMY_BULLET_SIZE = 8;    // プレイヤーと同じ弾サイズ
const ENEMY_SHOOT_INTERVAL = 0.95;
const CONTACT_DAMAGE = 5;       // 接触時：プレイヤー・敵の双方に5ダメージ
const CONTACT_COOLDOWN = 0.85;

function getEnemyMoveSpeed() {
  return typeof MOVE_SPEED === "number" ? MOVE_SPEED : 260;
}

let enemyShootTimer = 0.6;
let enemyAimAngle = Math.PI;
let strafeSign = 1;
let strafeSwitchTimer = 1.1;

// 軽量オンライン学習（プレイヤーの移動傾向・射撃頻度・狙い角度を学習）
const playerAIModel = {
  avgVx: 0,
  avgVy: 0,
  shotCount: 0,
  shotRateEma: 0,
  aimCosEma: 1,
  aimSinEma: 0,
  lastShotTime: 0,
  shotIntervalEma: 0.6
};

function recordPlayerShotForAI(aimAngle) {
  const now = performance.now() / 1000;
  if (playerAIModel.lastShotTime > 0) {
    const dtShot = Math.max(0.15, Math.min(2.5, now - playerAIModel.lastShotTime));
    playerAIModel.shotIntervalEma = playerAIModel.shotIntervalEma * 0.7 + dtShot * 0.3;
  }
  playerAIModel.lastShotTime = now;
  playerAIModel.shotCount += 1;
  playerAIModel.shotRateEma = Math.min(1, playerAIModel.shotRateEma * 0.7 + 0.35);
  playerAIModel.aimCosEma = playerAIModel.aimCosEma * 0.7 + Math.cos(aimAngle) * 0.3;
  playerAIModel.aimSinEma = playerAIModel.aimSinEma * 0.7 + Math.sin(aimAngle) * 0.3;
}

function resetEnemyAttacks() {
  enemyBullets.length = 0;
  enemyShootTimer = 0.6;
  enemyAimAngle = Math.PI;
  enemy.hitCooldown = 0;
  strafeSign = 1;
  strafeSwitchTimer = 1.1;

  playerAIModel.avgVx = 0;
  playerAIModel.avgVy = 0;
  playerAIModel.shotCount = 0;
  playerAIModel.shotRateEma = 0;
  playerAIModel.aimCosEma = 1;
  playerAIModel.aimSinEma = 0;
  playerAIModel.lastShotTime = 0;
  playerAIModel.shotIntervalEma = 0.6;
}

function updatePlayerLearning(dt) {
  const alpha = Math.min(1, dt * 3.5);
  playerAIModel.avgVx += (player.vx - playerAIModel.avgVx) * alpha;
  playerAIModel.avgVy += (player.vy - playerAIModel.avgVy) * alpha;
  playerAIModel.shotRateEma = Math.max(0, playerAIModel.shotRateEma - dt * 0.14);
}

function clampEnemyToMoveArea() {
  if (enemy.x < moveArea.x) enemy.x = moveArea.x;
  if (enemy.x + enemy.w > moveArea.x + moveArea.w) enemy.x = moveArea.x + moveArea.w - enemy.w;
  if (enemy.y < moveArea.y) enemy.y = moveArea.y;
  if (enemy.y + enemy.h > moveArea.y + moveArea.h) enemy.y = moveArea.y + moveArea.h - enemy.h;
}

// 候補位置に対する危険度・戦術スコアを計算（低いほど安全・優秀）
function scoreCandidatePosition(candX, candY, dt) {
  const cx = candX + enemy.w / 2;
  const cy = candY + enemy.h / 2;
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;

  let score = 0;

  // 1. プレイヤーとの衝突回避（最優先で距離を取る）
  const distToPlayer = Math.hypot(cx - pcx, cy - pcy);
  const collisionBuffer = enemy.w * 1.85;
  if (distToPlayer < collisionBuffer) {
    const ratio = (collisionBuffer - distToPlayer) / collisionBuffer;
    score += ratio * ratio * 750;
  }
  if (enemy.hitCooldown > 0 && distToPlayer < enemy.w * 2.3) {
    score += 420;
  }

  // 2. プレイヤーの弾との未来衝突・接近リスク
  const lookahead = 0.45;
  for (const b of bullets) {
    const bcx = b.x + b.w / 2;
    const bcy = b.y + b.h / 2;
    const speed = Math.hypot(b.vx, b.vy) || 1;
    const relX = cx - bcx;
    const relY = cy - bcy;
    const proj = Math.max(0, Math.min(lookahead * speed, (relX * b.vx + relY * b.vy) / speed));
    const closestX = bcx + (b.vx / speed) * proj;
    const closestY = bcy + (b.vy / speed) * proj;
    const dist = Math.hypot(cx - closestX, cy - closestY);
    const safeRadius = enemy.w * 1.0;

    if (dist < safeRadius) {
      const urgency = 1 - proj / (lookahead * speed + 1);
      score += ((safeRadius - dist) / safeRadius) * 320 * (0.55 + urgency);
    }

    const nowDist = Math.hypot(cx - bcx, cy - bcy);
    if (nowDist < enemy.w * 0.78) {
      score += (enemy.w * 0.78 - nowDist) * 4.0;
    }
  }

  // 3. 学習したプレイヤーの狙い線（射線）から外れる工夫
  const aimAngle = Math.atan2(playerAIModel.aimSinEma, playerAIModel.aimCosEma);
  const dirX = Math.cos(aimAngle);
  const dirY = Math.sin(aimAngle);
  const toEnemyX = cx - pcx;
  const toEnemyY = cy - pcy;
  const along = toEnemyX * dirX + toEnemyY * dirY;
  if (along > 0 && playerAIModel.shotCount >= 2) {
    const perpDist = Math.abs(toEnemyX * -dirY + toEnemyY * dirX);
    if (perpDist < enemy.w * 0.85) {
      score += (enemy.w * 0.85 - perpDist) * 1.1 * Math.min(1.6, playerAIModel.shotRateEma + 0.45);
    }
  }

  // 4. 壁際・角ペナルティ（追い詰められないように中央寄りを維持）
  const margin = 48;
  if (candX < moveArea.x + margin) score += (moveArea.x + margin - candX) * 2.4;
  if (candX + enemy.w > moveArea.x + moveArea.w - margin) {
    score += (candX + enemy.w - (moveArea.x + moveArea.w - margin)) * 2.4;
  }
  if (candY < moveArea.y + margin) score += (moveArea.y + margin - candY) * 2.4;
  if (candY + enemy.h > moveArea.y + moveArea.h - margin) {
    score += (candY + enemy.h - (moveArea.y + moveArea.h - margin)) * 2.4;
  }

  // 5. 交戦距離の維持（ぶつからない中〜遠距離をキープ）
  const idealDist = enemy.hp <= enemy.maxHp * 0.4 ? 310 : 250;
  score += Math.abs(distToPlayer - idealDist) * 0.35;

  // 6. 急な反転の慣性ペナルティ
  const curCx = enemy.x + enemy.w / 2;
  const curCy = enemy.y + enemy.h / 2;
  const moveVx = (cx - curCx) / Math.max(dt, 0.001);
  const moveVy = (cy - curCy) / Math.max(dt, 0.001);
  const dot = moveVx * enemy.vx + moveVy * enemy.vy;
  if (dot < 0) {
    score += 18;
  }

  return score;
}

function chooseAIDirection(dt) {
  const speed = getEnemyMoveSpeed();
  // 攻撃中は立ち止まらず、8方向へ動き続ける
  const candidates = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
    { x: 0.7071, y: 0.7071 },
    { x: 0.7071, y: -0.7071 },
    { x: -0.7071, y: 0.7071 },
    { x: -0.7071, y: -0.7071 }
  ];

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const ecx = enemy.x + enemy.w / 2;
  const ecy = enemy.y + enemy.h / 2;
  const toPlayerX = pcx - ecx;
  const toPlayerY = pcy - ecy;
  const dist = Math.hypot(toPlayerX, toPlayerY) || 1;
  const awayX = -toPlayerX / dist;
  const awayY = -toPlayerY / dist;
  const perpX = -(toPlayerY / dist) * strafeSign;
  const perpY = (toPlayerX / dist) * strafeSign;

  let bestVx = perpX * speed;
  let bestVy = perpY * speed;
  let bestScore = Infinity;

  for (const c of candidates) {
    const candX = Math.min(Math.max(enemy.x + c.x * speed * dt, moveArea.x), moveArea.x + moveArea.w - enemy.w);
    const candY = Math.min(Math.max(enemy.y + c.y * speed * dt, moveArea.y), moveArea.y + moveArea.h - enemy.h);

    let score = scoreCandidatePosition(candX, candY, dt);

    // 近すぎるときは離脱優先、それ以外は旋回（ストレイフ）しながら攻撃
    const awayWeight = dist < 210 ? 0.75 : -0.25;
    const prefX = awayX * awayWeight + perpX * 0.75;
    const prefY = awayY * awayWeight + perpY * 0.75;
    const align = c.x * prefX + c.y * prefY;
    score -= align * 36;

    if (score < bestScore) {
      bestScore = score;
      bestVx = c.x * speed;
      bestVy = c.y * speed;
    }
  }

  return { vx: bestVx, vy: bestVy };
}

function shootEnemyBullet(angle) {
  const ecx = enemy.x + enemy.w / 2;
  const ecy = enemy.y + enemy.h / 2;
  const tipX = ecx + Math.cos(angle) * 34;
  const tipY = ecy + Math.sin(angle) * 34;

  enemyBullets.push({
    x: tipX - ENEMY_BULLET_SIZE / 2,
    y: tipY - ENEMY_BULLET_SIZE / 2,
    w: ENEMY_BULLET_SIZE,
    h: ENEMY_BULLET_SIZE,
    vx: Math.cos(angle) * ENEMY_BULLET_SPEED,
    vy: Math.sin(angle) * ENEMY_BULLET_SPEED
  });
}

function updateEnemyAttacks(dt) {
  updatePlayerLearning(dt);

  if (enemy.hitCooldown > 0) {
    enemy.hitCooldown = Math.max(0, enemy.hitCooldown - dt);
  }

  strafeSwitchTimer -= dt;
  if (strafeSwitchTimer <= 0) {
    strafeSign *= -1;
    strafeSwitchTimer = 0.95 + Math.random() * 1.0;
  }

  // AIによる移動決定（プレイヤーと同速・衝突回避＆常時移動）
  const move = chooseAIDirection(dt);
  enemy.vx = move.vx;
  enemy.vy = move.vy;
  enemy.x += enemy.vx * dt;
  enemy.y += enemy.vy * dt;
  clampEnemyToMoveArea();

  // 学習した移動傾向＋わずかな揺さぶりを加えた先読み照準
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const ecx = enemy.x + enemy.w / 2;
  const ecy = enemy.y + enemy.h / 2;
  const dist = Math.hypot(pcx - ecx, pcy - ecy) || 1;
  const leadTime = Math.min(0.45, dist / ENEMY_BULLET_SPEED);
  const predX = pcx + playerAIModel.avgVx * leadTime;
  const predY = pcy + playerAIModel.avgVy * leadTime;
  const jitter = (playerAIModel.shotRateEma > 0.3 ? 0.12 : 0.04) * strafeSign;
  enemyAimAngle = Math.atan2(predY - ecy, predX - ecx) + jitter;

  // 射撃更新
  enemyShootTimer -= dt;
  if (enemyShootTimer <= 0) {
    shootEnemyBullet(enemyAimAngle);
    enemyShootTimer = ENEMY_SHOOT_INTERVAL;
  }

  // 体当たり判定（プレイヤー・敵の双方に5ダメージ）
  const pRect = { x: player.x, y: player.y, w: player.w, h: player.h };
  if (enemy.hitCooldown <= 0 && rectsOverlap(pRect, enemy)) {
    player.hp = Math.max(0, player.hp - CONTACT_DAMAGE);
    enemy.hp = Math.max(0, enemy.hp - CONTACT_DAMAGE);
    player.hitTimer = CONTACT_COOLDOWN;
    enemy.hitCooldown = CONTACT_COOLDOWN;

    if (enemy.hp <= 0 && typeof triggerStageClear === "function") {
      triggerStageClear();
      return;
    }
  }

  // 敵弾の移動＆ヒット判定（1ダメージ）
  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const eb = enemyBullets[i];
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;

    const outOfArea =
      eb.x + eb.w < moveArea.x ||
      eb.x > moveArea.x + moveArea.w ||
      eb.y + eb.h < moveArea.y ||
      eb.y > moveArea.y + moveArea.h;

    if (outOfArea) {
      enemyBullets.splice(i, 1);
      continue;
    }

    if (rectsOverlap(eb, pRect)) {
      enemyBullets.splice(i, 1);
      player.hp = Math.max(0, player.hp - 1);
      player.hitTimer = 0.25;
    }
  }
}

function drawEnemyAttacks() {
  if (!isAwakened) return;

  // 敵本体の描画
  ctx.save();
  if (enemy.hitCooldown > 0) {
    ctx.globalAlpha = 0.55;
  }
  if (isEnemyImgLoaded && enemyImg.naturalWidth > 0 && enemyImg.naturalHeight > 0) {
    ctx.drawImage(enemyImg, enemy.x, enemy.y, enemy.w, enemy.h);
  } else {
    ctx.fillStyle = "#c0392b";
    ctx.fillRect(enemy.x, enemy.y, enemy.w, enemy.h);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(enemy.x, enemy.y, enemy.w, enemy.h);
  }

  // 敵の砲身
  ctx.translate(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2);
  ctx.rotate(enemyAimAngle);
  ctx.fillStyle = "#ff5a5f";
  ctx.fillRect(0, -3, 30, 6);
  ctx.restore();

  // 敵の弾描画
  ctx.fillStyle = "#ff5a5f";
  for (const eb of enemyBullets) {
    ctx.fillRect(eb.x, eb.y, eb.w, eb.h);
  }
}