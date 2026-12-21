// ステージ3：5秒後の暗転＆BGM/背景切替・HPバー・移動範囲・弾判定・ポーズ・クリア/ゲームオーバー

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const mouse = { x: 0, y: 0 };

// ▼ このバトル画面のステージ番号（1〜5：battle3なので 3）
const CURRENT_STAGE_ID = 4;

// クリア記録保存用キー（stage_2.js 側と共通）
const SESSION_CLEAR_KEY = "witch_game_session_cleared_stage";
const LOCAL_BLACK_COUNT_KEY = "witch_game_black_box_count";
const LOCAL_PERMANENT_KEY = "witch_game_permanent_cleared";

// -----------------------------
// 1. BGM・背景画像設定
// ※ ファイル名は実際の素材に合わせて変更してください
// -----------------------------
const BATTLE_BGM_SRC = "ziko.mp3";
const PRE_BG_SRC = "zikohaikei.png";     // 開始〜5秒後までの背景画像
const MAIN_BG_SRC = "zikohaikeihenka.png";   // 5秒後の暗転後に切り替わる背景画像

const battleBgm = new Audio(BATTLE_BGM_SRC);
battleBgm.loop = true;
battleBgm.volume = 0.5;
let bgmStarted = false;

function startBattleBgm() {
  if (bgmStarted) return;
  battleBgm.play().then(() => {
    bgmStarted = true;
  }).catch(() => {
    // 自動再生制限時は再試行可能にしておく
  });
}

function stopBattleBgm() {
  battleBgm.pause();
  battleBgm.currentTime = 0;
  bgmStarted = false;
}

const preBgImg = new Image();
preBgImg.src = PRE_BG_SRC;
let isPreBgLoaded = false;
preBgImg.onload = () => { isPreBgLoaded = true; };

const mainBgImg = new Image();
mainBgImg.src = MAIN_BG_SRC;
let isMainBgLoaded = false;
mainBgImg.onload = () => { isMainBgLoaded = true; };

// -----------------------------
// 2. ステージ状態・敵・移動範囲・5秒暗転演出
// -----------------------------
let isPaused = false;
let isCleared = false;
let isGameOver = false;
let clearTimer = 0;

// 画面移行直後に表示する演出（「自己の魔女」「おのれに、抗え。」）
let introTimer = 2.2;
const INTRO_DURATION = 2.2;

const AWAKEN_DELAY = 5.0; // 開始5秒後に暗転＆BGM＆敵出現
let battleElapsed = 0;
let isAwakened = false;
let blackoutTimer = 0;
const BLACKOUT_DURATION = 0.45; // 一瞬の暗転時間

// プレイヤー移動範囲（画面下部の枠エリア）
const moveArea = {
  x: 0,
  y: 0,
  w: 0,
  h: 0
};

// 敵データ（moveArea 内をAIで追尾・回避する）
const enemy = {
  x: 0,
  y: 0,
  w: 76,
  h: 76,
  hp: 60,
  maxHp: 60,
  vx: 0,
  vy: 0,
  hitCooldown: 0
};

// プレイヤーの弾データ（player.js / bullet.js と同系統の見た目・サイズ）
const bullets = [];
let playerShootCooldown = 0;
const PLAYER_BULLET_SPEED = 500;
const PLAYER_BULLET_SIZE = 8;
const PLAYER_SHOOT_INTERVAL = 0.25;
const PLAYER_BULLET_DAMAGE = 2;

function layoutStage() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const marginX = Math.max(40, canvas.width * 0.08);
  moveArea.x = marginX;
  moveArea.w = canvas.width - marginX * 2;
  moveArea.y = Math.max(220, canvas.height * 0.26);
  moveArea.h = Math.max(240, canvas.height - moveArea.y - 28);

  enemy.x = Math.min(Math.max(enemy.x, moveArea.x + 20), moveArea.x + moveArea.w - enemy.w - 20);
  enemy.y = Math.min(Math.max(enemy.y, moveArea.y + 20), moveArea.y + moveArea.h - enemy.h - 20);
}

function resetStage() {
  isPaused = false;
  isCleared = false;
  isGameOver = false;
  clearTimer = 0;
  introTimer = INTRO_DURATION;
  battleElapsed = 0;
  isAwakened = false;
  blackoutTimer = 0;
  stopBattleBgm();

  bullets.length = 0;
  playerShootCooldown = 0;

  enemy.hp = enemy.maxHp;
  enemy.vx = 0;
  enemy.vy = 0;
  enemy.hitCooldown = 0;

  layoutStage();

  // 初期配置：プレイヤーは左側、敵は右側（5秒後に本格行動開始）
  player.x = moveArea.x + 48;
  player.y = moveArea.y + moveArea.h / 2 - player.h / 2;
  enemy.x = moveArea.x + moveArea.w - enemy.w - 48;
  enemy.y = moveArea.y + moveArea.h / 2 - enemy.h / 2;

  if (typeof resetEnemyAttacks === "function") {
    resetEnemyAttacks();
  }
}

function clampPlayerToMoveArea() {
  if (player.x < moveArea.x) player.x = moveArea.x;
  if (player.x + player.w > moveArea.x + moveArea.w) player.x = moveArea.x + moveArea.w - player.w;
  if (player.y < moveArea.y) player.y = moveArea.y;
  if (player.y + player.h > moveArea.y + moveArea.h) player.y = moveArea.y + moveArea.h - player.h;
}

function recordClearedStage(stageId) {
  if (localStorage.getItem(LOCAL_PERMANENT_KEY) === "true") {
    return;
  }

  const prevCleared = parseInt(sessionStorage.getItem(SESSION_CLEAR_KEY) || "0", 10) || 0;
  if (stageId > prevCleared) {
    const nextCleared = Math.min(5, stageId);
    sessionStorage.setItem(SESSION_CLEAR_KEY, String(nextCleared));

    if (nextCleared === 5) {
      const prevBlackCount = parseInt(localStorage.getItem(LOCAL_BLACK_COUNT_KEY) || "0", 10) || 0;
      const nextBlackCount = prevBlackCount + 1;
      localStorage.setItem(LOCAL_BLACK_COUNT_KEY, String(nextBlackCount));
      sessionStorage.setItem("witch_game_black_counted_this_session", "true");

      if (nextBlackCount >= 6) {
        localStorage.setItem(LOCAL_PERMANENT_KEY, "true");
      }
    }
  }
}

function triggerStageClear() {
  if (isCleared || isGameOver) return;
  isCleared = true;
  clearTimer = 1.2;
  stopBattleBgm();
  recordClearedStage(CURRENT_STAGE_ID);
}

function triggerGameOver() {
  if (isGameOver || isCleared) return;
  isGameOver = true;
  isPaused = false;
  stopBattleBgm();
}

// キー入力（Escでポーズ切り替え、ゲームオーバー中にEnterでmainmenu.htmlへ戻る）
document.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && !isCleared && !isGameOver) {
    isPaused = !isPaused;
  }

  if (isGameOver && (e.code === "Enter" || e.code === "NumpadEnter")) {
    stopBattleBgm();
    window.location.href = "mainmenu.html";
  }
});

// マウス座標更新
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

// 左クリックで弾を発射（player.js / bullet.js と同じ仕様）
canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || isPaused || isCleared || isGameOver) return;
  if (playerShootCooldown > 0) return;

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const tipX = pcx + Math.cos(player.aim) * 28;
  const tipY = pcy + Math.sin(player.aim) * 28;

  bullets.push({
    x: tipX - PLAYER_BULLET_SIZE / 2,
    y: tipY - PLAYER_BULLET_SIZE / 2,
    w: PLAYER_BULLET_SIZE,
    h: PLAYER_BULLET_SIZE,
    vx: Math.cos(player.aim) * PLAYER_BULLET_SPEED,
    vy: Math.sin(player.aim) * PLAYER_BULLET_SPEED,
    alive: true
  });
  playerShootCooldown = PLAYER_SHOOT_INTERVAL;

  if (isAwakened && typeof recordPlayerShotForAI === "function") {
    recordPlayerShotForAI(player.aim);
  }
});

window.addEventListener("resize", layoutStage);

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

// ステージ更新処理
function updateStage(dt) {
  if (isPaused || isGameOver) return;

  if (introTimer > 0) {
    introTimer = Math.max(0, introTimer - dt);
  }

  if (isCleared) {
    clearTimer -= dt;
    if (clearTimer <= 0) {
      stopBattleBgm();
      window.location.href = "mainmenu.html";
    }
    return;
  }

  if (playerShootCooldown > 0) {
    playerShootCooldown = Math.max(0, playerShootCooldown - dt);
  }

  // 5秒カウントダウン＆暗転→覚醒（背景変更・BGM再生・敵出現）
  if (!isAwakened) {
    battleElapsed += dt;
    if (battleElapsed >= AWAKEN_DELAY) {
      isAwakened = true;
      blackoutTimer = BLACKOUT_DURATION;
      startBattleBgm();
    }
  } else if (blackoutTimer > 0) {
    blackoutTimer = Math.max(0, blackoutTimer - dt);
  }

  // プレイヤーを移動範囲内に制限
  clampPlayerToMoveArea();

  // 覚醒後のみ敵AI・敵弾を更新
  if (isAwakened && typeof updateEnemyAttacks === "function") {
    updateEnemyAttacks(dt);
  }

  // プレイヤーの弾移動＆敵ヒット判定（2ダメージ）
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const outOfArea =
      b.x + b.w < moveArea.x ||
      b.x > moveArea.x + moveArea.w ||
      b.y + b.h < moveArea.y ||
      b.y > moveArea.y + moveArea.h;

    if (outOfArea) {
      bullets.splice(i, 1);
      continue;
    }

    if (isAwakened && rectsOverlap(b, enemy)) {
      bullets.splice(i, 1);
      enemy.hp = Math.max(0, enemy.hp - PLAYER_BULLET_DAMAGE);
      if (enemy.hp <= 0) {
        triggerStageClear();
        break;
      }
    }
  }

  if (player.hp <= 0) {
    player.hp = 0;
    triggerGameOver();
  }
}

// ステージ描画処理
function drawStage() {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 背景画像（5秒前：別画像 / 5秒後：本画像）
  const activeBg = isAwakened ? mainBgImg : preBgImg;
  const activeBgLoaded = isAwakened ? isMainBgLoaded : isPreBgLoaded;

  if (activeBgLoaded) {
    ctx.drawImage(activeBg, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = isAwakened ? "#180d24" : "#0b0f17";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // プレイヤー移動範囲（枠エリア）
  ctx.fillStyle = isAwakened ? "rgba(25, 16, 38, 0.72)" : "rgba(18, 24, 34, 0.65)";
  ctx.fillRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
  ctx.strokeStyle = isAwakened ? "#ff4d6d" : "#1da1f2";
  ctx.lineWidth = 3;
  ctx.strokeRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);

  // 上部HPバー
  const barWidth = Math.min(600, canvas.width * 0.6);
  const barHeight = 24;
  const barX = canvas.width / 2 - barWidth / 2;
  const barY = 18;

  ctx.fillStyle = "#dcdcdc";
  ctx.fillRect(barX, barY, barWidth, barHeight);

  const playerHpRatio = Math.max(0, player.hp / MAX_HP);
  ctx.fillStyle = "#2ecc71";
  ctx.fillRect(barX, barY, (barWidth / 2) * playerHpRatio, barHeight);

  const enemyHpRatio = Math.max(0, enemy.hp / enemy.maxHp);
  ctx.fillStyle = "#e74c3c";
  const enemyFillW = (barWidth / 2) * enemyHpRatio;
  ctx.fillRect(barX + barWidth - enemyFillW, barY, enemyFillW, barHeight);

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.strokeRect(barX, barY, barWidth, barHeight);

  ctx.fillStyle = "#111111";
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`HPバー (P:${player.hp}/${MAX_HP}  E:${enemy.hp}/${enemy.maxHp})`, barX + barWidth / 2, barY + barHeight / 2);

  // プレイヤーの弾描画
  ctx.fillStyle = "#ffd166";
  for (const b of bullets) {
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
}

// オーバーレイ描画
function drawStageOverlay() {
  if (introTimer > 0 && !isPaused && !isCleared && !isGameOver) {
    const alpha = Math.min(1, introTimer / 0.6);
    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.fillRect(0, canvas.height / 2 - 70, canvas.width, 140);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 36px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("自己の魔女", canvas.width / 2, canvas.height / 2 - 22);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("おのれに、抗え。", canvas.width / 2, canvas.height / 2 + 24);

    ctx.restore();
  }

  if (blackoutTimer > 0 && !isPaused && !isCleared && !isGameOver) {
    const alpha = Math.min(1, blackoutTimer / (BLACKOUT_DURATION * 0.65));
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (!isAwakened && !isPaused && !isCleared && !isGameOver) {
    const remain = Math.max(0, AWAKEN_DELAY - battleElapsed).toFixed(1);
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(`静寂... ${remain}s`, canvas.width / 2, moveArea.y - 34);
  }

  if (isPaused && !isGameOver && !isCleared) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 40px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("PAUSE（パース中）", canvas.width / 2, canvas.height / 2 - 20);

    ctx.font = "20px sans-serif";
    ctx.fillText("もう一度 Esc で再開", canvas.width / 2, canvas.height / 2 + 30);
  }

  if (isGameOver) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#ff5a5f";
    ctx.font = "bold 44px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("あなたはおのれに敗北した。", canvas.width / 2, canvas.height / 2 - 20);

    ctx.fillStyle = "#ffffff";
    ctx.font = "20px sans-serif";
    ctx.fillText("Enter キーで メインメニュー に戻ります", canvas.width / 2, canvas.height / 2 + 30);
  }

  if (isCleared) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#ffe66d";
    ctx.font = "bold 42px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("CLEAR!!", canvas.width / 2, canvas.height / 2 - 16);

    ctx.fillStyle = "#ffffff";
    ctx.font = "18px sans-serif";
    ctx.fillText("メインメニュー へ移動します...", canvas.width / 2, canvas.height / 2 + 30);
  }
}