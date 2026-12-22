// プレイヤー：自由移動＋操作反転（20秒タイマー）＋封印（移動不能）＋第2形態重力モード対応（ジャンプなし）

const MOVE_SPEED = 260;
const MAX_HP = 10;
const GRAVITY_ACCEL = 9000;
const GRAVITY_MAX_SPEED = 3000;
const GRAVITY_FLIP_BOOST = 1200;
const GRAVITY_ENTRY_DROP_SPEED = 640;

const player = {
  x: 80,
  y: 120,
  w: 32,
  h: 32,
  vx: 0,
  vy: 0,
  state: "idle",
  facing: 1,
  hp: MAX_HP,
  hitTimer: 0,
  aim: 0,
  sealTimer: 0,
  controlsInverted: false,
  invertTimer: 0,
  invertBannerTimer: 0,
  gravityMode: false,
  gravityDir: 1,
  gravityEntryDropPending: false,
  onGround: false,
  continuousMoveTime: 0,
  isMovingNow: false,
  watchInvincible: false,
  watchGraceActive: false,
  watchAlertActive: false
};

let prevGravityMode = false;

function triggerGravityEntryDrop() {
  player.gravityMode = true;
  player.gravityDir = 1;
  player.vy = GRAVITY_ENTRY_DROP_SPEED;
  player.onGround = false;
  player.gravityEntryDropPending = false;
}

function resetPlayer() {
  player.x = 80;
  player.y = 120;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.hp = MAX_HP;
  player.hitTimer = 0;
  player.sealTimer = 0;
  player.controlsInverted = false;
  player.invertTimer = 0;
  player.invertBannerTimer = 0;
  player.gravityMode = false;
  player.gravityDir = 1;
  player.gravityEntryDropPending = false;
  player.onGround = false;
  player.continuousMoveTime = 0;
  player.isMovingNow = false;
  player.watchInvincible = false;
  player.watchGraceActive = false;
  player.watchAlertActive = false;
  prevGravityMode = false;
}

const playerImg = new Image();
playerImg.src = "player.png";

const keys = {};
document.addEventListener("keydown", (e) => {
  keys[e.code] = true;
});
document.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

function decideState() {
  if (Math.abs(player.vx) > 1 || Math.abs(player.vy) > 1) {
    return "move";
  }
  return "idle";
}

function updatePlayer(dt) {
  if (typeof isVideoPlaying === "function" && isVideoPlaying()) return;
  if (typeof isFinaleActive === "function" && isFinaleActive()) return;
  if (typeof isPaused !== "undefined" && isPaused) return;
  if (typeof isGameOver !== "undefined" && isGameOver) return;
  if (typeof isCleared !== "undefined" && isCleared) return;
  if (typeof isDialoguePhase !== "undefined" && isDialoguePhase) return;

  if (player.sealTimer > 0) {
    player.sealTimer = Math.max(0, player.sealTimer - dt);
  }
  if (player.hitTimer > 0) {
    player.hitTimer = Math.max(0, player.hitTimer - dt);
  }
  if (player.invertBannerTimer > 0) {
    player.invertBannerTimer = Math.max(0, player.invertBannerTimer - dt);
  }

  if (player.controlsInverted) {
    player.invertTimer -= dt;
    if (player.invertTimer <= 0) {
      player.invertTimer = 0;
      player.controlsInverted = false;
    }
  }

  let inputLeft = Boolean(keys["ArrowLeft"] || keys["KeyA"]);
  let inputRight = Boolean(keys["ArrowRight"] || keys["KeyD"]);
  let inputUp = Boolean(keys["ArrowUp"] || keys["KeyW"]);
  let inputDown = Boolean(keys["ArrowDown"] || keys["KeyS"]);

  if (player.controlsInverted) {
    const nextLeft = inputRight;
    const nextRight = inputLeft;
    const nextUp = inputDown;
    const nextDown = inputUp;
    inputLeft = nextLeft;
    inputRight = nextRight;
    inputUp = nextUp;
    inputDown = nextDown;
  }

  const canMove = player.sealTimer <= 0;

  if (player.gravityMode && !prevGravityMode) {
    player.gravityEntryDropPending = true;
  }
  prevGravityMode = player.gravityMode;

  if (!canMove) {
    player.vx = 0;
    player.vy = 0;
  } else if (player.gravityMode) {
    if (player.gravityEntryDropPending) {
      player.gravityDir = 1;
      player.vy = GRAVITY_ENTRY_DROP_SPEED;
      player.onGround = false;
      player.gravityEntryDropPending = false;
    }

    // 上下で重力向きを高速切り替え（開始時以外の強制下戻しはしない）
    if (inputUp && player.gravityDir !== -1) {
      player.gravityDir = -1;
      player.vy = -GRAVITY_FLIP_BOOST;
      player.onGround = false;
    } else if (inputDown && player.gravityDir !== 1) {
      player.gravityDir = 1;
      player.vy = GRAVITY_FLIP_BOOST;
      player.onGround = false;
    }

    player.vx = 0;
    if (inputRight) player.vx += MOVE_SPEED;
    if (inputLeft) player.vx -= MOVE_SPEED;

    player.vy = Math.max(
      -GRAVITY_MAX_SPEED,
      Math.min(GRAVITY_MAX_SPEED, player.vy + player.gravityDir * GRAVITY_ACCEL * dt)
    );
  } else {
    player.vx = 0;
    player.vy = 0;
    if (inputRight) player.vx += MOVE_SPEED;
    if (inputLeft) player.vx -= MOVE_SPEED;
    if (inputDown) player.vy += MOVE_SPEED;
    if (inputUp) player.vy -= MOVE_SPEED;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  if (typeof moveArea !== "undefined" && moveArea.w > 0 && moveArea.h > 0) {
    player.onGround = false;

    if (player.x < moveArea.x) {
      player.x = moveArea.x;
      player.vx = 0;
    }
    if (player.x + player.w > moveArea.x + moveArea.w) {
      player.x = moveArea.x + moveArea.w - player.w;
      player.vx = 0;
    }
    if (player.y <= moveArea.y) {
      player.y = moveArea.y;
      if (player.gravityMode && player.gravityDir === -1) {
        player.vy = 0;
        player.onGround = true;
      } else if (!player.gravityMode) {
        player.vy = 0;
      }
    }
    if (player.y + player.h >= moveArea.y + moveArea.h) {
      player.y = moveArea.y + moveArea.h - player.h;
      if (player.gravityMode && player.gravityDir === 1) {
        player.vy = 0;
        player.onGround = true;
      } else if (!player.gravityMode) {
        player.vy = 0;
      }
    }
  }

  const isFiringNow = typeof firingActiveTimer !== "undefined" && firingActiveTimer > 0;
  const isMovingNow = (canMove && (Math.abs(player.vx) > 5 || Math.abs(player.vy) > 5)) || isFiringNow;
  player.isMovingNow = isMovingNow;

  const isOrangeActive = typeof isOrangeMoveArea !== "undefined" && isOrangeMoveArea;
  const isGraceActive = isOrangeActive && typeof orangeState !== "undefined" && orangeState.graceTimer > 0;
  player.watchGraceActive = isGraceActive;
  player.watchAlertActive = isOrangeActive && !isGraceActive && isMovingNow;
  player.watchInvincible = isOrangeActive && !isGraceActive && !isMovingNow;

  if (isOrangeActive && !isGraceActive && isMovingNow) {
    player.continuousMoveTime += dt;
    if (player.continuousMoveTime >= 1.0) {
      const stacks = Math.floor(player.continuousMoveTime);
      player.continuousMoveTime -= stacks;
      if (typeof damagePlayer === "function") {
        damagePlayer(stacks, true);
      }
    }
  } else {
    player.continuousMoveTime = 0;
  }

  if (player.vx > 0) player.facing = 1;
  if (player.vx < 0) player.facing = -1;
  player.state = decideState();

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  player.aim = Math.atan2(mouse.y - pcy, mouse.x - pcx);
}

function drawPlayer() {
  if (typeof isVideoPlaying === "function" && isVideoPlaying()) return;
  if (typeof isFinaleActive === "function" && isFinaleActive()) return;

  if (player.watchAlertActive) {
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.018);

    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 38);
    grad.addColorStop(0, `rgba(255, 45, 75, ${0.42 * pulse})`);
    grad.addColorStop(1, "rgba(255, 45, 75, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 60, 85, ${0.92 * pulse})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(player.x - 6, player.y - 6, player.w + 12, player.h + 12);
    ctx.restore();
  }

  if (player.hitTimer > 0 || player.watchInvincible) {
    ctx.globalAlpha = 0.55;
  }

  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
  ctx.scale(player.facing, player.gravityMode ? player.gravityDir : 1);
  if (playerImg.complete && playerImg.naturalWidth > 0) {
    ctx.drawImage(playerImg, -player.w / 2, -player.h / 2, player.w, player.h);
  } else {
    ctx.fillStyle = "#4ea8de";
    ctx.fillRect(-player.w / 2, -player.h / 2, player.w, player.h);
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  if (player.sealTimer > 0) {
    const pad = 7;
    const x = player.x - pad;
    const y = player.y - pad;
    const w = player.w + pad * 2;
    const h = player.h + pad * 2;
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.012);

    ctx.save();
    ctx.fillStyle = `rgba(255, 209, 102, ${0.18 * pulse})`;
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = "rgba(255, 215, 0, 0.95)";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.moveTo(x + w, y);
    ctx.lineTo(x, y + h);
    ctx.stroke();
    ctx.restore();
  }
}

function drawCannon() {
  if (typeof isVideoPlaying === "function" && isVideoPlaying()) return;
  if (typeof isFinaleActive === "function" && isFinaleActive()) return;

  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
  ctx.rotate(player.aim);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(0, -3, 28, 6);
  ctx.restore();
}