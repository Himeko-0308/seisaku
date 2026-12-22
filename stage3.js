// ステージ3（道化の魔女）：背景動画（ループ）・BGM・HPバー・移動範囲・形態変化・ポーズ・クリア・ゲームオーバー遷移

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const mouse = { x: 0, y: 0 };

// ▼ このバトル画面のステージ番号（1〜5：battle3なので 3）
const CURRENT_STAGE_ID = 3;

// クリア記録保存用キー（stage_2.js 側と共通）
const SESSION_CLEAR_KEY = "witch_game_session_cleared_stage";
const LOCAL_BLACK_COUNT_KEY = "witch_game_black_box_count";
const LOCAL_PERMANENT_KEY = "witch_game_permanent_cleared";

// =========================================================
// ▼ ここを変えればBGM・背景動画（ループ再生）を簡単に差し替えられます
// =========================================================
const NORMAL_BGM_SRC = "douke.mp3";
const PHASE2_BGM_SRC = "doukekai.mp3";

const NORMAL_BG_VIDEO_SRC = "douke.mp4";
const PHASE2_BG_VIDEO_SRC = "doukekai.mp4";
// =========================================================

// -----------------------------
// 1. ステージ状態・敵・移動範囲・開始演出（TDZ回避のため先頭に配置）
// -----------------------------
let isPaused = false;
let isCleared = false;
let isGameOver = false;
let clearTimer = 0;

// 画面移行直後に表示する演出（「道化の魔女」「てじなに、抗え。」）
let introTimer = 2.2;
const INTRO_DURATION = 2.2;

let isPhase2 = false;
let pendingPhase2 = false; // 現在の攻撃が終わってから形態変化するための予約フラグ

// プレイヤー移動範囲（画面下部の青い枠エリア）
const moveArea = {
  x: 0,
  y: 0,
  w: 0,
  h: 0
};

// 敵データ
const enemy = {
  x: 0,
  y: 0,
  w: 460,
  h: 420,
  hp: 100,
  maxHp: 100
};

// 弾データ
const bullets = [];

// -----------------------------
// 2. BGM・背景動画設定（形態変化前 / 後）
// -----------------------------
const battleBgm = new Audio(NORMAL_BGM_SRC);
battleBgm.loop = true;
battleBgm.volume = 0.5;
let currentBgmSrc = NORMAL_BGM_SRC;
let hasUserInteracted = false;

function startBattleBgm() {
  battleBgm.play().catch(() => {
    // ブラウザの自動再生制限時は初回操作で再生
  });
}

function stopBattleBgm() {
  battleBgm.pause();
  battleBgm.currentTime = 0;
}

const bgVideo = document.createElement("video");
bgVideo.loop = true;
bgVideo.muted = true; // 自動再生を許可させるためミュート
bgVideo.playsInline = true;
bgVideo.preload = "auto";

let isBgVideoReady = false;
let currentBgVideoSrc = "";

bgVideo.addEventListener("canplay", () => {
  isBgVideoReady = true;
});

function startBgVideo() {
  if (!bgVideo.src) return;
  bgVideo.play().catch(() => {
    // ブラウザの自動再生制限時は初回操作で再生
  });
}

function stopBgVideo() {
  bgVideo.pause();
}

function applyPhaseTheme(phase2Active) {
  const targetVideo = phase2Active ? PHASE2_BG_VIDEO_SRC : NORMAL_BG_VIDEO_SRC;
  if (currentBgVideoSrc !== targetVideo) {
    currentBgVideoSrc = targetVideo;
    isBgVideoReady = false;
    bgVideo.pause();
    bgVideo.src = targetVideo;
    bgVideo.currentTime = 0;
    bgVideo.load();
    if (!isPaused && !isCleared && !isGameOver) {
      startBgVideo();
    }
  }

  const targetBgm = phase2Active ? PHASE2_BGM_SRC : NORMAL_BGM_SRC;
  if (currentBgmSrc !== targetBgm) {
    currentBgmSrc = targetBgm;
    const wasPlaying = !battleBgm.paused;
    battleBgm.pause();
    battleBgm.src = targetBgm;
    battleBgm.currentTime = 0;
    battleBgm.load();
    if (wasPlaying || hasUserInteracted) {
      startBattleBgm();
    }
  }
}

applyPhaseTheme(false);
startBattleBgm();
window.addEventListener("pointerdown", () => {
  hasUserInteracted = true;
  startBattleBgm();
  startBgVideo();
}, { once: true });
window.addEventListener("keydown", () => {
  hasUserInteracted = true;
  startBattleBgm();
  startBgVideo();
}, { once: true });

// -----------------------------
// 3. レイアウト・リセット・HP操作・クリア記録
// -----------------------------
function layoutStage() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const marginX = Math.max(40, canvas.width * 0.08);
  moveArea.x = marginX;
  moveArea.w = canvas.width - marginX * 2;
  moveArea.y = Math.max(360, canvas.height * 0.52);
  moveArea.h = Math.max(160, canvas.height - moveArea.y - 24);

  const topOverlapStart = 32;
  const availableHeight = Math.max(180, moveArea.y - topOverlapStart - 4);
  enemy.h = Math.min(440, availableHeight);
  enemy.w = Math.min(540, enemy.h * 1.25);
  enemy.x = canvas.width / 2 - enemy.w / 2;
  enemy.y = topOverlapStart;
}

function resetStage() {
  isPaused = false;
  isCleared = false;
  isGameOver = false;
  isPhase2 = false;
  pendingPhase2 = false;
  clearTimer = 0;
  introTimer = INTRO_DURATION;
  bullets.length = 0;
  enemy.hp = enemy.maxHp;
  currentBgVideoSrc = "";
  applyPhaseTheme(false);
  layoutStage();

  if (typeof resetEnemyAttacks === "function") {
    resetEnemyAttacks();
  }

  player.x = Math.min(Math.max(player.x, moveArea.x + 20), moveArea.x + moveArea.w - player.w - 20);
  player.y = Math.min(Math.max(player.y, moveArea.y + 20), moveArea.y + moveArea.h - player.h - 20);
}

function clampPlayerToMoveArea() {
  if (player.x < moveArea.x) player.x = moveArea.x;
  if (player.x + player.w > moveArea.x + moveArea.w) player.x = moveArea.x + moveArea.w - player.w;
  if (player.y < moveArea.y) player.y = moveArea.y;
  if (player.y + player.h > moveArea.y + moveArea.h) player.y = moveArea.y + moveArea.h - player.h;
}

function healPlayer(amount) {
  player.hp = Math.min(MAX_HP, player.hp + amount);
}

function damagePlayer(amount) {
  player.hp = Math.max(0, player.hp - amount);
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
  stopBgVideo();
  recordClearedStage(CURRENT_STAGE_ID);
}

function triggerGameOver() {
  if (isGameOver || isCleared) return;
  isGameOver = true;
  isPaused = false;
  stopBgVideo();
}

// -----------------------------
// 4. 入力イベント
// -----------------------------
document.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && !isCleared && !isGameOver) {
    isPaused = !isPaused;
    if (isPaused) {
      stopBgVideo();
    } else {
      startBgVideo();
    }
    return;
  }

  if (isGameOver && (e.code === "Enter" || e.code === "NumpadEnter")) {
    stopBattleBgm();
    stopBgVideo();
    window.location.href = "mainmenu.html";
    return;
  }

  if (!isPaused && !isCleared && !isGameOver && introTimer <= 0) {
    if (typeof handleEnemy3KeyDown === "function") {
      handleEnemy3KeyDown(e);
    }
  }
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || isPaused || isCleared || isGameOver) return;
  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const speed = 600;
  bullets.push({
    x: pcx,
    y: pcy,
    vx: Math.cos(player.aim) * speed,
    vy: Math.sin(player.aim) * speed,
    r: 6
  });
});

window.addEventListener("resize", layoutStage);

// -----------------------------
// 5. 更新・描画処理
// -----------------------------
function updateStage(dt) {
  if (isPaused || isGameOver) return;

  if (introTimer > 0) {
    introTimer = Math.max(0, introTimer - dt);
  }

  if (isCleared) {
    clearTimer -= dt;
    if (clearTimer <= 0) {
      stopBattleBgm();
      stopBgVideo();
      window.location.href = "mainmenu.html";
    }
    return;
  }

  if (player.hp <= 0) {
    player.hp = 0;
    triggerGameOver();
    return;
  }

  if (!isPhase2 && enemy.hp <= enemy.maxHp / 2) {
    pendingPhase2 = true;
  }

  clampPlayerToMoveArea();

  if (introTimer <= 0 && typeof updateEnemyAttacks === "function") {
    updateEnemyAttacks(dt);
  }

  const attackInProgress = typeof currentAttack !== "undefined" && currentAttack !== null;
  if (!isPhase2 && pendingPhase2 && !attackInProgress) {
    isPhase2 = true;
    pendingPhase2 = false;
    applyPhaseTheme(true);
    if (typeof onEnterPhase2 === "function") {
      onEnterPhase2();
    }
  }

  if (enemy.hp <= 0) {
    enemy.hp = 0;
    triggerStageClear();
    return;
  }

  if (player.hp <= 0) {
    player.hp = 0;
    triggerGameOver();
    return;
  }

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const outOfMoveArea =
      b.x - b.r < moveArea.x ||
      b.x + b.r > moveArea.x + moveArea.w ||
      b.y - b.r < moveArea.y ||
      b.y + b.r > moveArea.y + moveArea.h;

    if (outOfMoveArea) {
      bullets.splice(i, 1);
      continue;
    }

    if (
      b.x + b.r > enemy.x &&
      b.x - b.r < enemy.x + enemy.w &&
      b.y + b.r > enemy.y &&
      b.y - b.r < enemy.y + enemy.h
    ) {
      bullets.splice(i, 1);
      enemy.hp = Math.max(0, enemy.hp - 10);
      if (enemy.hp <= 0) {
        triggerStageClear();
        break;
      }
    }
  }
}

function drawStage() {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (isBgVideoReady && bgVideo.readyState >= 2) {
    ctx.drawImage(bgVideo, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = isPhase2 ? "rgba(90, 20, 60, 0.35)" : "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(isPhase2 ? "形態変化後 背景動画読み込み中..." : "通常 背景動画読み込み中...", 36, 70);
  }

  ctx.fillStyle = isPhase2 ? "#24132b" : "#101622";
  ctx.fillRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
  ctx.strokeStyle = isPhase2 ? "#ff4d6d" : "#1da1f2";
  ctx.lineWidth = 3;
  ctx.strokeRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);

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
  ctx.fillStyle = isPhase2 ? "#9b59b6" : "#e74c3c";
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

  for (const b of bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd166";
    ctx.fill();
  }
}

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
    ctx.fillText("道化の魔女", canvas.width / 2, canvas.height / 2 - 22);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("てじなに、抗え。", canvas.width / 2, canvas.height / 2 + 24);

    ctx.restore();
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
    ctx.fillText("ゲームオーバー", canvas.width / 2, canvas.height / 2 - 20);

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