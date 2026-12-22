// ステージ5 敵攻撃パターン（敵本体画像は背景一体化のため描画しない）
// 第1形態: 1.封印攻撃 / 2.弾幕攻撃(中央1個) / 3.操作反転（20秒継続・重複なし）
// 第2形態: 上記3種（弾幕攻撃は5個＋個別タイミングで強化）＋ 4.重力壁（一定速度・高密度・上下反転回避） / 5.移動切り替え

const ENEMY_HP_CONFIG = {
  phase1: 100,
  phase2: 300
};

const GRAVITY_WALL_SPEED = -560;

const NOTICE_FONT = '"Zen Kaku Gothic New", "Jost", "Josefin Sans", "Orbitron", "Hiragino Kaku Gothic ProN", sans-serif';
let noticeFontsReady = false;
if (typeof document !== "undefined" && document.fonts && document.fonts.load) {
  Promise.all([
    document.fonts.load('900 22px "Zen Kaku Gothic New"'),
    document.fonts.load('700 22px "Jost"')
  ]).then(() => {
    noticeFontsReady = true;
  }).catch(() => {});
}

function getEnemyMaxHp(phase) {
  return phase === 2 ? ENEMY_HP_CONFIG.phase2 : ENEMY_HP_CONFIG.phase1;
}

function applyEnemyHpForPhase(phase, fullHeal = true) {
  if (typeof enemy === "undefined") return;
  enemy.maxHp = getEnemyMaxHp(phase);
  if (fullHeal) {
    enemy.hp = enemy.maxHp;
  } else {
    enemy.hp = Math.min(enemy.hp, enemy.maxHp);
  }
}

const watchImg = new Image();
watchImg.src = "sekaieye.png";
let isWatchImgLoaded = false;
watchImg.onload = () => { isWatchImgLoaded = true; };
watchImg.onerror = () => { isWatchImgLoaded = false; };

let subAttackTimer = 1.0;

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

const danmakuState = {
  active: false,
  elapsed: 0,
  maxDuration: 15.0,
  destroyedCount: 0,
  maxDestroy: 5,
  cubeAngle: 0,
  emitters: [],
  bullets: []
};

const gravityWallState = {
  active: false,
  elapsed: 0,
  duration: 12.0,
  spawnTimer: 0,
  walls: []
};

const orangeState = {
  active: false,
  timer: 0,
  duration: 8.0,
  graceTimer: 0,
  graceDuration: 1.0
};

function isPlayerInvincibleForSeal() {
  return (player.hitTimer && player.hitTimer > 0) || Boolean(player.watchInvincible);
}

function resetEnemyAttacks() {
  subAttackTimer = 1.0;
  sealState.active = false;
  sealState.phase = "tracking";
  danmakuState.active = false;
  danmakuState.emitters.length = 0;
  danmakuState.bullets.length = 0;
  gravityWallState.active = false;
  gravityWallState.walls.length = 0;
  orangeState.active = false;
  orangeState.graceTimer = 0;
  isOrangeMoveArea = false;
  player.gravityMode = false;
  player.watchGraceActive = false;
  player.watchAlertActive = false;
}

function handleEnemy5KeyDown(_e) {}

function tryHitDanmakuCubeBullet(b) {
  if (!danmakuState.active) return false;
  for (let i = danmakuState.bullets.length - 1; i >= 0; i--) {
    const db = danmakuState.bullets[i];
    if (
      b.x + b.r > db.x &&
      b.x - b.r < db.x + db.size &&
      b.y + b.r > db.y &&
      b.y - b.r < db.y + db.size
    ) {
      danmakuState.bullets.splice(i, 1);
      danmakuState.destroyedCount += 1;
      if (danmakuState.destroyedCount >= danmakuState.maxDestroy) {
        danmakuState.active = false;
        danmakuState.emitters.length = 0;
        danmakuState.bullets.length = 0;
      }
      return true;
    }
  }
  return false;
}

function drawWireCube(cx, cy, size, rotX, rotY, color = "#ffd166", lineWidth = 2.2) {
  const h = size / 2;
  const verts = [
    [-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h],
    [-h, -h, h],  [h, -h, h],  [h, h, h],  [-h, h, h]
  ];
  const edges = [
    [0,1],[1,2],[2,3],[3,0],
    [4,5],[5,6],[6,7],[7,4],
    [0,4],[1,5],[2,6],[3,7]
  ];

  const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
  const cosY = Math.cos(rotY), sinY = Math.sin(rotY);

  const projected = verts.map(([x, y, z]) => {
    const x1 = x * cosY - z * sinY;
    const z1 = x * sinY + z * cosY;
    const y2 = y * cosX - z1 * sxRSafe(sinX);
    const z2 = y * sxRSafe(sinX) + z1 * cosX;
    const fov = 260 / (260 + z2);
    return [cx + x1 * fov, cy + y2 * fov];
  });

  function sxRSafe(v) { return v; }

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(projected[a][0], projected[a][1]);
    ctx.lineTo(projected[b][0], projected[b][1]);
  }
  ctx.stroke();
  ctx.restore();
}

function setupDanmakuEmitters() {
  danmakuState.emitters.length = 0;
  if (battlePhase === 2) {
    const spreadX = Math.min(260, moveArea.w * 0.30);
    const spreadY = Math.min(95, moveArea.h * 0.25);
    danmakuState.emitters.push(
      { ox: -spreadX * 0.65, oy: -spreadY,       size: 92, spawnTimer: 0.15, interval: 0.60, angleOffset: 0.0 },
      { ox:  spreadX * 0.65, oy: -spreadY,       size: 92, spawnTimer: 0.35, interval: 0.68, angleOffset: 0.8 },
      { ox: 0,               oy: 0,              size: 96, spawnTimer: 0.55, interval: 0.62, angleOffset: 1.6 },
      { ox: -spreadX,        oy: spreadY * 0.78, size: 92, spawnTimer: 0.75, interval: 0.72, angleOffset: 2.4 },
      { ox:  spreadX,        oy: spreadY * 0.78, size: 92, spawnTimer: 0.95, interval: 0.66, angleOffset: 3.2 }
    );
    danmakuState.maxDestroy = 12;
  } else {
    danmakuState.emitters.push(
      { ox: 0, oy: 0, size: 130, spawnTimer: 0.25, interval: 0.85, angleOffset: 0.0 }
    );
    danmakuState.maxDestroy = 5;
  }
}

function pickAndStartSubAttack() {
  const pool = [];

  if (!sealState.active) pool.push("seal");
  if (!danmakuState.active) pool.push("danmaku");
  if (!player.controlsInverted) pool.push("invert");

  if (battlePhase === 2) {
    if (!gravityWallState.active) pool.push("gravity");
    if (!orangeState.active) pool.push("orange");
  }

  if (pool.length === 0) return;

  const chosen = pool[Math.floor(Math.random() * pool.length)];

  if (chosen === "invert") {
    player.controlsInverted = true;
    player.invertTimer = 20.0;
    player.invertBannerTimer = 2.0;
    return;
  }

  if (chosen === "seal") {
    sealState.active = true;
    sealState.phase = "tracking";
    sealState.timer = sealState.trackDuration;
    sealState.angle = 0;
    sealState.anchorX = player.x + player.w / 2;
    sealState.anchorY = player.y + player.h / 2;
  } else if (chosen === "danmaku") {
    danmakuState.active = true;
    danmakuState.elapsed = 0;
    danmakuState.destroyedCount = 0;
    danmakuState.bullets.length = 0;
    setupDanmakuEmitters();
  } else if (chosen === "gravity") {
    gravityWallState.active = true;
    gravityWallState.elapsed = 0;
    gravityWallState.spawnTimer = 0.1;
    gravityWallState.walls.length = 0;
    if (typeof triggerGravityEntryDrop === "function") {
      triggerGravityEntryDrop();
    } else {
      player.gravityMode = true;
      player.gravityDir = 1;
      player.vy = 0;
      player.onGround = false;
    }
  } else if (chosen === "orange") {
    orangeState.active = true;
    orangeState.timer = orangeState.duration;
    orangeState.graceTimer = orangeState.graceDuration;
    isOrangeMoveArea = true;
  }
}

function updateEnemyAttacks(dt) {
  const activeCount =
    (sealState.active ? 1 : 0) +
    (danmakuState.active ? 1 : 0) +
    (gravityWallState.active ? 1 : 0) +
    (orangeState.active ? 1 : 0);

  const maxConcurrent = orangeState.active ? 2 : 1;
  if (activeCount < maxConcurrent) {
    subAttackTimer -= dt;
    if (subAttackTimer <= 0) {
      pickAndStartSubAttack();
      subAttackTimer = 1.6;
    }
  }

  if (orangeState.active) {
    orangeState.timer -= dt;
    if (orangeState.graceTimer > 0) {
      orangeState.graceTimer = Math.max(0, orangeState.graceTimer - dt);
    }
    if (orangeState.timer <= 0) {
      orangeState.active = false;
      orangeState.graceTimer = 0;
      isOrangeMoveArea = false;
      player.watchInvincible = false;
      player.watchGraceActive = false;
      player.watchAlertActive = false;
    }
  }

  if (sealState.active) {
    sealState.timer -= dt;
    sealState.angle += dt * 4.8;

    if (sealState.phase === "tracking") {
      sealState.anchorX = player.x + player.w / 2;
      sealState.anchorY = player.y + player.h / 2;

      if (sealState.timer <= 0) {
        sealState.phase = "locked";
        sealState.timer = sealState.lockDuration;
      }
    } else if (sealState.phase === "locked") {
      if (sealState.timer <= 0) {
        const pcx = player.x + player.w / 2;
        const pcy = player.y + player.h / 2;
        const dist = Math.hypot(pcx - sealState.anchorX, pcy - sealState.anchorY);
        if (dist <= sealState.radius && !isPlayerInvincibleForSeal()) {
          damagePlayer(1);
          player.sealTimer = 10.0;
        }
        sealState.active = false;
        sealState.phase = "tracking";
      }
    }
  }

  if (danmakuState.active) {
    danmakuState.elapsed += dt;
    danmakuState.cubeAngle += dt * 1.4;

    const baseX = moveArea.x + moveArea.w / 2;
    const baseY = moveArea.y + moveArea.h / 2;

    for (const em of danmakuState.emitters) {
      em.spawnTimer -= dt;
      if (em.spawnTimer <= 0) {
        em.spawnTimer = em.interval + (Math.random() * 0.25 - 0.1);
        const ex = baseX + em.ox;
        const ey = baseY + em.oy;
        const ang = Math.random() * Math.PI * 2;
        const spd = 210 + Math.random() * 100;

        danmakuState.bullets.push({
          x: ex - 13,
          y: ey - 13,
          size: 26,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          rot: Math.random() * Math.PI
        });
      }
    }

    for (let i = danmakuState.bullets.length - 1; i >= 0; i--) {
      const db = danmakuState.bullets[i];
      db.x += db.vx * dt;
      db.y += db.vy * dt;
      db.rot += dt * 3.5;

      if (
        db.x + db.size < moveArea.x || db.x > moveArea.x + moveArea.w ||
        db.y + db.size < moveArea.y || db.y > moveArea.y + moveArea.h
      ) {
        danmakuState.bullets.splice(i, 1);
        continue;
      }

      if (
        player.x < db.x + db.size && player.x + player.w > db.x &&
        player.y < db.y + db.size && player.y + player.h > db.y
      ) {
        danmakuState.bullets.splice(i, 1);
        damagePlayer(2);
      }
    }

    if (danmakuState.elapsed >= danmakuState.maxDuration) {
      danmakuState.active = false;
      danmakuState.emitters.length = 0;
      danmakuState.bullets.length = 0;
    }
  }

  if (gravityWallState.active) {
    gravityWallState.elapsed += dt;
    gravityWallState.spawnTimer -= dt;

    if (gravityWallState.spawnTimer <= 0) {
      gravityWallState.spawnTimer = 0.52;
      const wallW = 54;
      const wallH = Math.max(20, moveArea.h - player.h);
      const placeTop = Math.random() < 0.5;
      const wallY = placeTop ? moveArea.y : moveArea.y + player.h;

      gravityWallState.walls.push({
        x: moveArea.x + moveArea.w,
        y: wallY,
        w: wallW,
        h: wallH,
        vx: GRAVITY_WALL_SPEED,
        side: placeTop ? "top" : "bottom",
        hit: false
      });
    }

    for (let i = gravityWallState.walls.length - 1; i >= 0; i--) {
      const w = gravityWallState.walls[i];
      w.x += w.vx * dt;

      if (!w.hit &&
        player.x < w.x + w.w && player.x + player.w > w.x &&
        player.y < w.y + w.h && player.y + player.h > w.y
      ) {
        w.hit = true;
        damagePlayer(1);
      }

      if (w.x + w.w < moveArea.x) {
        gravityWallState.walls.splice(i, 1);
      }
    }

    if (gravityWallState.elapsed >= gravityWallState.duration) {
      gravityWallState.active = false;
      gravityWallState.walls.length = 0;
      player.gravityMode = false;
      player.vy = 0;
    }
  }
}

function drawEnemyAttacks() {
  if (typeof isVideoPlaying === "function" && isVideoPlaying()) return;
  if (typeof isFinaleActive === "function" && isFinaleActive()) return;

  if (orangeState.active) {
    const cx = moveArea.x + moveArea.w / 2;
    const cy = moveArea.y + moveArea.h / 2;

    if (isWatchImgLoaded && watchImg.naturalWidth > 0) {
      const maxW = moveArea.w * 0.78;
      const maxH = moveArea.h * 0.82;
      const ratio = Math.min(maxW / watchImg.naturalWidth, maxH / watchImg.naturalHeight);
      const dw = watchImg.naturalWidth * ratio;
      const dh = watchImg.naturalHeight * ratio;
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.drawImage(watchImg, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
    } else {
      const rx = Math.min(moveArea.w * 0.36, 260);
      const ry = Math.min(moveArea.h * 0.32, 130);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 159, 28, 0.8)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(rx, ry) * 0.38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const watchBannerH = 42;
    const watchBannerY = Math.max(52, moveArea.y - 54);
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.82)";
    ctx.fillRect(moveArea.x, watchBannerY, moveArea.w, watchBannerH);
    ctx.strokeStyle = "rgba(255, 159, 28, 0.85)";
    ctx.lineWidth = 2;
    ctx.strokeRect(moveArea.x, watchBannerY, moveArea.w, watchBannerH);

    ctx.fillStyle = "#ff9f1c";
    ctx.font = `${noticeFontsReady ? 900 : 700} 21px ${NOTICE_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const noticeText = orangeState.graceTimer > 0
      ? `監視されている。動いてはいけない。（猶予 ${orangeState.graceTimer.toFixed(1)}s）`
      : "監視されている。動いてはいけない。";
    ctx.fillText(noticeText, moveArea.x + moveArea.w / 2, watchBannerY + watchBannerH / 2);
    ctx.restore();
  }

  if (sealState.active) {
    const centerX = sealState.anchorX;
    const centerY = sealState.anchorY;
    const orbitRadius = sealState.phase === "locked" ? sealState.radius : 44;

    if (sealState.phase === "locked") {
      ctx.save();
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, sealState.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < 4; i++) {
      const a = sealState.angle + (i * Math.PI) / 2;
      const cx = centerX + Math.cos(a) * orbitRadius;
      const cy = centerY + Math.sin(a) * orbitRadius;
      drawWireCube(cx, cy, 24, sealState.angle, a, "#ffd166", 2);
    }
  }

  if (danmakuState.active) {
    const baseX = moveArea.x + moveArea.w / 2;
    const baseY = moveArea.y + moveArea.h / 2;

    for (const em of danmakuState.emitters) {
      drawWireCube(
        baseX + em.ox,
        baseY + em.oy,
        em.size,
        (danmakuState.cubeAngle + em.angleOffset) * 0.7,
        danmakuState.cubeAngle + em.angleOffset,
        "#ffd166",
        3
      );
    }

    for (const db of danmakuState.bullets) {
      drawWireCube(db.x + db.size / 2, db.y + db.size / 2, db.size, db.rot, db.rot * 0.8, "#ffd166", 2);
    }
  }

  if (gravityWallState.active) {
    for (const w of gravityWallState.walls) {
      ctx.fillStyle = w.side === "top" ? "#ff5a5f" : "#c77dff";
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }
  }
}