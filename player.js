// プレイヤー：決まった数・今の値・キー・動き・描き方（自由移動版）

const MOVE_SPEED = 260;
const MAX_HP = 10;             // HP の最大
//const HIT_TIME = 1.5;           // 当たってから、当たらない時間（秒）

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
  aim: 0
};

// 最初の値に戻す（★ main.js の resetGame から呼ばれる）
function resetPlayer() {
  player.x = 80;
  player.y = 120;
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.hp = MAX_HP;
  player.hitTimer = 0;
}

// プレイヤー画像（1枚の画像）
const playerImg = new Image();
playerImg.src = "player.png";

const keys = {};
document.addEventListener("keydown", (e) => {
  keys[e.code] = true;
});
document.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

// 状態を決める関数
function decideState() {
  if (player.vx !== 0 || player.vy !== 0) {
    return "move";
  }
  return "idle";
}

// プレイヤーを動かす（★ main.js の update から呼ばれる）
function updatePlayer(dt) {
  player.vx = 0;
  player.vy = 0;

  if (keys["ArrowRight"] || keys["KeyD"]) {
    player.vx = MOVE_SPEED;
  }
  if (keys["ArrowLeft"] || keys["KeyA"]) {
    player.vx = -MOVE_SPEED;
  }
  if (keys["ArrowDown"] || keys["KeyS"]) {
    player.vy = MOVE_SPEED;
  }
  if (keys["ArrowUp"] || keys["KeyW"]) {
    player.vy = -MOVE_SPEED;
  }

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // 向き：横に動いているときだけ変える
  if (player.vx > 0) {
    player.facing = 1;    // 右
  }
  if (player.vx < 0) {
    player.facing = -1;   // 左
  }

  player.state = decideState();

  // 当たらない時間：残っている間は、dt だけ減らす
  if (player.hitTimer > 0) {
    player.hitTimer = Math.max(0, player.hitTimer - dt);
  }

  // 照準の向き：プレイヤーの中心から見たマウスの角度
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  player.aim = Math.atan2(mouse.y - pcy, mouse.x - pcx);

  // 画面外に出ないように位置を戻す
  if (player.x < 0) {
    player.x = 0;
  }
  if (player.x + player.w > canvas.width) {
    player.x = canvas.width - player.w;
  }
  if (player.y < 0) {
    player.y = 0;
  }
  if (player.y + player.h > canvas.height) {
    player.y = canvas.height - player.h;
  }
}

// プレイヤーを描く（★ main.js の draw から呼ばれる）
function drawPlayer() {
  if (player.hitTimer > 0) {
    ctx.globalAlpha = 0.4;
  }

  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
  ctx.scale(player.facing, 1);
  ctx.drawImage(playerImg, -player.w / 2, -player.h / 2, player.w, player.h);
  ctx.restore();
  ctx.globalAlpha = 1;

  ctx.fillStyle = "#e8eeff";
  ctx.font = "14px monospace";
  
}

// 砲身を描く：照準の向きに回して描く（★ main.js の draw から呼ばれる）
function drawCannon() {
  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
  ctx.rotate(player.aim);
  ctx.fillStyle = "#ffd166";
  ctx.fillRect(0, -3, 28, 6);
  ctx.restore();
}