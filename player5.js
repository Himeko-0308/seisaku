// プレイヤー：自由移動＋操作反転（20秒タイマー）＋封印（移動不能）＋第2形態重力モード対応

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
  // 状態異常・第2形態用
  sealTimer: 0,          // 10秒間移動不能
  controlsInverted: false,
  invertTimer: 0,        // 操作反転の残り時間（20秒）
  invertBannerTimer: 0,  // 「改竄により操作が反転している…」表示時間（2秒）
  gravityMode: false,    // true のとき上下重力＋ジャンプ
  gravityDir: 1,         // 1: 下向き重力, -1: 上向き重力
  onGround: false,
  continuousMoveTime: 0, // オレンジ枠中の連続移動時間
  isMovingNow: false,    // 現在移動中か
  watchInvincible: false // 監視中に動いていない間の無敵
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

  // 操作反転の20秒カウントダウン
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

  // 操作反転（20秒間継続）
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

  if (!canMove) {
    player.vx = 0;
    player.vy = 0;
  } else if (player.gravityMode) {
    // 重力反転は明示的に押した瞬間だけ切り替え（ぴょんぴょん跳ね防止）
    if (inputUp && player.gravityDir !== -1) {
      player.gravityDir = -1;
      player.vy = 0;
      player.onGround = false;
    } else if (inputDown && player.gravityDir !== 1) {
      player.gravityDir = 1;
      player.vy = 0;
      player.onGround = false;
    }

    player.vx = 0;
    if (inputRight) player.vx += MOVE_SPEED;
    if (inputLeft) player.vx -= MOVE_SPEED;

    if (!player.onGround) {
      const gravityAccel = 950;
      player.vy = Math.max(-520, Math.min(520, player.vy + player.gravityDir * gravityAccel * dt));
    } else {
      player.vy = 0;
    }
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

  // 移動範囲クランプ＆接地判定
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

  const isMovingNow = canMove && (Math.abs(player.vx) > 5 || Math.abs(player.vy) > 5);
  player.isMovingNow = isMovingNow;

  const isOrangeActive = typeof isOrangeMoveArea !== "undefined" && isOrangeMoveArea;
  player.watchInvincible = isOrangeActive && !isMovingNow;

  // オレンジ枠（移動切り替え）中の連続移動ダメージ判定（1秒続くごとに1ダメ）
  if (isOrangeActive && isMovingNow) {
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

  // 封印中エフェクト（拘束枠＋交差ライン）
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