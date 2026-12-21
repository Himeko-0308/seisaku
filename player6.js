// プレイヤー：自由移動・操作反転・封印・重力モード・監視無敵・砲身描画

const MOVE_SPEED = 260;
const MAX_HP = 10;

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
  onGround: false,
  continuousMoveTime: 0,
  isMovingNow: false,
  watchInvincible: false
};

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
  player.onGround = false;
  player.continuousMoveTime = 0;
  player.isMovingNow = false;
  player.watchInvincible = false;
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
  if (typeof isStage6EndingSequence === "function" && isStage6EndingSequence()) return;
  if (typeof isPaused !== "undefined" && isPaused) return;
  if (typeof isGameOver !== "undefined" && isGameOver) return;
  if (typeof isCleared !== "undefined" && isCleared) return;

  if (player.sealTimer > 0) player.sealTimer = Math.max(0, player.sealTimer - dt);
  if (player.hitTimer > 0) player.hitTimer = Math.max(0, player.hitTimer - dt);
  if (player.invertBannerTimer > 0) player.invertBannerTimer = Math.max(0, player.invertBannerTimer - dt);

  if (player.controlsInverted) {
    player.invertTimer -= dt;
    if (player.invertTimer <= 0) {
      player.invertTimer = 0;
      player.controlsInverted = false;
    }
  }

  let left = Boolean(keys["ArrowLeft"] || keys["KeyA"]);
  let right = Boolean(keys["ArrowRight"] || keys["KeyD"]);
  let up = Boolean(keys["ArrowUp"] || keys["KeyW"]);
  let down = Boolean(keys["ArrowDown"] || keys["KeyS"]);

  if (player.controlsInverted) {
    [left, right] = [right, left];
    [up, down] = [down, up];
  }

  const canMove = player.sealTimer <= 0;

  if (!canMove) {
    player.vx = 0;
    player.vy = 0;
  } else if (player.gravityMode) {
    if (up && player.gravityDir !== -1) {
      player.gravityDir = -1;
      player.vy = 0;
      player.onGround = false;
    } else if (down && player.gravityDir !== 1) {
      player.gravityDir = 1;
      player.vy = 0;
      player.onGround = false;
    }

    player.vx = (right ? MOVE_SPEED : 0) - (left ? MOVE_SPEED : 0);
    if (!player.onGround) {
      player.vy = Math.max(-520, Math.min(520, player.vy + player.gravityDir * 950 * dt));
    } else {
      player.vy = 0;
    }
  } else {
    player.vx = (right ? MOVE_SPEED : 0) - (left ? MOVE_SPEED : 0);
    player.vy = (down ? MOVE_SPEED : 0) - (up ? MOVE_SPEED : 0);
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  if (typeof moveArea !== "undefined" && moveArea.w > 0 && moveArea.h > 0) {
    player.onGround = false;
    if (player.x < moveArea.x) { player.x = moveArea.x; player.vx = 0; }
    if (player.x + player.w > moveArea.x + moveArea.w) { player.x = moveArea.x + moveArea.w - player.w; player.vx = 0; }
    if (player.y <= moveArea.y) {
      player.y = moveArea.y;
      if (player.gravityMode && player.gravityDir === -1) { player.vy = 0; player.onGround = true; }
      else if (!player.gravityMode) { player.vy = 0; }
    }
    if (player.y + player.h >= moveArea.y + moveArea.h) {
      player.y = moveArea.y + moveArea.h - player.h;
      if (player.gravityMode && player.gravityDir === 1) { player.vy = 0; player.onGround = true; }
      else if (!player.gravityMode) { player.vy = 0; }
    }
  }

  const isMovingNow = canMove && (Math.abs(player.vx) > 5 || Math.abs(player.vy) > 5);
  player.isMovingNow = isMovingNow;

  const isOrangeActive = typeof isOrangeMoveArea !== "undefined" && isOrangeMoveArea;
  player.watchInvincible = isOrangeActive && !isMovingNow;

  if (isOrangeActive && isMovingNow) {
    player.continuousMoveTime += dt;
    if (player.continuousMoveTime >= 1.0) {
      const stacks = Math.floor(player.continuousMoveTime);
      player.continuousMoveTime -= stacks;
      if (typeof damagePlayer === "function") damagePlayer(stacks, true);
    }
  } else {
    player.continuousMoveTime = 0;
  }

  if (player.vx > 0) player.facing = 1;
  if (player.vx < 0) player.facing = -1;
  player.state = decideState();

  if (typeof mouse !== "undefined") {
    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    player.aim = Math.atan2(mouse.y - pcy, mouse.x - pcx);
  }
}

function drawPlayer() {
  if (typeof isStage6EndingSequence === "function" && isStage6EndingSequence()) return;

  if (player.hitTimer > 0 || player.watchInvincible) {
    ctx.globalAlpha = 0.55;
  }

  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
  ctx.scale(player.facing, 1);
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
  if (typeof isStage6EndingSequence === "function" && isStage6EndingSequence()) return;

  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
  ctx.rotate(player.aim);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(0, -3, 28, 6);
  ctx.restore();
}