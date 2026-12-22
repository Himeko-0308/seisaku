// ステージ：黒背景・背景動画（ループ再生）・HPバー・敵・移動範囲・BGM・ポーズ画面・クリア・ゲームオーバー遷移

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const mouse = { x: 0, y: 0 };

// ▼ このバトル画面のステージ番号（1〜5：battle2なので 2）
const CURRENT_STAGE_ID = 2;

// クリア記録保存用キー（stage_2.js 側と共通）
const SESSION_CLEAR_KEY = "witch_game_session_cleared_stage";
const LOCAL_BLACK_COUNT_KEY = "witch_game_black_box_count";
const LOCAL_PERMANENT_KEY = "witch_game_permanent_cleared";

// -----------------------------
// 1. BGM設定（ファイルパスを変更してください）
// ※ まだ音源ファイルがない場合は battleBgm.play() をコメントアウトしてください
// -----------------------------
const battleBgm = new Audio("girei.mp3");
battleBgm.loop = true;
battleBgm.volume = 0.5;

function startBattleBgm() {
  battleBgm.play().catch(() => {
    // ブラウザの自動再生制限時は初回操作で再生
  });
}

function stopBattleBgm() {
  battleBgm.pause();
  battleBgm.currentTime = 0;
}

startBattleBgm();
window.addEventListener("pointerdown", startBattleBgm, { once: true });
window.addEventListener("keydown", startBattleBgm, { once: true });

// -----------------------------
// 2. 背景動画設定（ループ再生）
// -----------------------------
const BG_VIDEO_SRC = "girei.mp4"; // 実際の動画ファイル名に変更してください

const bgVideo = document.createElement("video");
bgVideo.src = BG_VIDEO_SRC;
bgVideo.loop = true;
bgVideo.muted = true;      // 自動再生を許可させるためミュート
bgVideo.playsInline = true;
bgVideo.preload = "auto";

let isBgVideoReady = false;
bgVideo.addEventListener("canplay", () => {
  isBgVideoReady = true;
});

function startBgVideo() {
  bgVideo.play().catch(() => {
    // ブラウザの自動再生制限時は初回操作で再生
  });
}

function stopBgVideo() {
  bgVideo.pause();
}

startBgVideo();
window.addEventListener("pointerdown", startBgVideo, { once: true });
window.addEventListener("keydown", startBgVideo, { once: true });

// -----------------------------
// 3. ステージ状態・敵・移動範囲・開始演出
// -----------------------------
let isPaused = false;
let isCleared = false;
let isGameOver = false;
let clearTimer = 0;

// 画面移行直後に表示する演出（「儀礼の魔女」「しきたりに、抗え。」）
let introTimer = 2.2;
const INTRO_DURATION = 2.2;

// プレイヤー移動範囲（画面下部の青い枠エリア）
const moveArea = {
  x: 0,
  y: 0,
  w: 0,
  h: 0
};

// 敵データ（中央固定・左右移動なし・超拡大表示）
const enemy = {
  x: 0,
  y: 0,
  w: 460,
  h: 420,
  hp: 30,
  maxHp: 30
};

// 弾データ（クリックで発射・敵にヒットでダメージ）
const bullets = [];

function layoutStage() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  // 移動範囲（画像の下部エリアを基準に配置）
  const marginX = Math.max(40, canvas.width * 0.08);
  moveArea.x = marginX;
  moveArea.w = canvas.width - marginX * 2;
  moveArea.y = Math.max(360, canvas.height * 0.52);
  moveArea.h = Math.max(160, canvas.height - moveArea.y - 24);

  // 敵位置：HPバーに少し重なるくらい上まで伸ばし、青い枠の上端ギリギリまで大きく表示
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
  clearTimer = 0;
  introTimer = INTRO_DURATION;
  bullets.length = 0;
  enemy.hp = enemy.maxHp;
  layoutStage();

  startBgVideo();

  if (typeof resetEnemyAttacks === "function") {
    resetEnemyAttacks();
  }

  player.x = Math.min(Math.max(player.x, moveArea.x + 20), moveArea.x + moveArea.w - player.w - 20);
  player.y = Math.min(Math.max(player.y, moveArea.y + 20), moveArea.y + moveArea.h - player.h - 20);
}

// プレイヤーを移動範囲（青い枠）内に閉じ込める
function clampPlayerToMoveArea() {
  if (player.x < moveArea.x) player.x = moveArea.x;
  if (player.x + player.w > moveArea.x + moveArea.w) player.x = moveArea.x + moveArea.w - player.w;
  if (player.y < moveArea.y) player.y = moveArea.y;
  if (player.y + player.h > moveArea.y + moveArea.h) player.y = moveArea.y + moveArea.h - player.h;
}

// クリア記録を保存する関数（6回目の黒い四角出現以降は永続化）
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

// 外部からクリアを呼び出す関数
function triggerStageClear() {
  if (isCleared || isGameOver) return;
  isCleared = true;
  clearTimer = 1.2; // 1.2秒後に mainmenu.html へ移動
  stopBattleBgm();
  stopBgVideo();

  recordClearedStage(CURRENT_STAGE_ID);
}

// ゲームオーバー状態にする関数
function triggerGameOver() {
  if (isGameOver || isCleared) return;
  isGameOver = true;
  isPaused = false;
  stopBgVideo();
}

// キー入力（Escでポーズ切り替え、ゲームオーバー中にEnterでmainmenu.htmlへ戻る）
document.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && !isCleared && !isGameOver) {
    isPaused = !isPaused;
    if (isPaused) {
      stopBgVideo();
    } else {
      startBgVideo();
    }
  }

  if (isGameOver && (e.code === "Enter" || e.code === "NumpadEnter")) {
    stopBattleBgm();
    stopBgVideo();
    window.location.href = "mainmenu.html";
  }
});

// マウス座標更新
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

// 左クリックで弾を発射（ポーズ中・クリア中・ゲームオーバー中は不可）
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

// ステージ更新処理
function updateStage(dt) {
  if (isPaused || isGameOver) return;

  if (introTimer > 0) {
    introTimer = Math.max(0, introTimer - dt);
  }

  // クリア後の自動遷移カウントダウン
  if (isCleared) {
    clearTimer -= dt;
    if (clearTimer <= 0) {
      stopBattleBgm();
      stopBgVideo();
      window.location.href = "mainmenu.html";
    }
    return;
  }

  // プレイヤーHPが0になったらゲームオーバー
  if (player.hp <= 0) {
    player.hp = 0;
    triggerGameOver();
    return;
  }

  // 移動範囲内に制限
  clampPlayerToMoveArea();

  // 敵の攻撃パターン更新
  if (typeof updateEnemyAttacks === "function") {
    updateEnemyAttacks(dt);
  }

  // 攻撃処理でプレイヤーHPが0になった場合も即座にゲームオーバーへ
  if (player.hp <= 0) {
    player.hp = 0;
    triggerGameOver();
    return;
  }

  // 弾の移動と当たり判定
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    // プレイヤーの移動範囲（moveArea）の外に出たら消す（枠外に出ない）
    const outOfMoveArea =
      b.x - b.r < moveArea.x ||
      b.x + b.r > moveArea.x + moveArea.w ||
      b.y - b.r < moveArea.y ||
      b.y + b.r > moveArea.y + moveArea.h;

    if (outOfMoveArea) {
      bullets.splice(i, 1);
      continue;
    }

    // 攻撃2の追尾敵との当たり判定（当たったら追尾敵が消え、メインの敵のHPが2減る）
    let hitChaser = false;
    if (typeof chaserState !== "undefined" && Array.isArray(chaserState.enemies)) {
      for (let j = chaserState.enemies.length - 1; j >= 0; j--) {
        const ce = chaserState.enemies[j];
        const hit =
          b.x + b.r > ce.x &&
          b.x - b.r < ce.x + ce.w &&
          b.y + b.r > ce.y &&
          b.y - b.r < ce.y + ce.h;

        if (hit) {
          chaserState.enemies.splice(j, 1);
          hitChaser = true;
          enemy.hp = Math.max(0, enemy.hp - 2);
          if (enemy.hp <= 0) {
            triggerStageClear();
          }
          break;
        }
      }
    }

    if (hitChaser) {
      bullets.splice(i, 1);
      if (isCleared) break;
      continue;
    }

    // メインの敵ヒット判定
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

// ステージ描画処理
function drawStage() {
  // キャンバス背景は黒
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 背景動画（キャンバス全体に表示）
  if (isBgVideoReady && bgVideo.readyState >= 2) {
    ctx.drawImage(bgVideo, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("背景動画読み込み中...", 36, 70);
  }

  // プレイヤー移動範囲（青い枠）
  ctx.fillStyle = "#708090";
  ctx.fillRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
  ctx.strokeStyle = "#1da1f2";
  ctx.lineWidth = 3;
  ctx.strokeRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);

  // 上部HPバー（敵画像に少し重なっても手前にくっきり表示）
  const barWidth = Math.min(600, canvas.width * 0.6);
  const barHeight = 24;
  const barX = canvas.width / 2 - barWidth / 2;
  const barY = 18;

  ctx.fillStyle = "#dcdcdc";
  ctx.fillRect(barX, barY, barWidth, barHeight);

  // プレイヤーHPゲージ（左側：緑）
  const playerHpRatio = Math.max(0, player.hp / MAX_HP);
  ctx.fillStyle = "#2ecc71";
  ctx.fillRect(barX, barY, (barWidth / 2) * playerHpRatio, barHeight);

  // 敵HPゲージ（右側：赤）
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

  // 弾の描画
  for (const b of bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd166";
    ctx.fill();
  }
}

// ポーズ画面・開始演出・クリア・ゲームオーバー表示のオーバーレイ描画
function drawStageOverlay() {
  // 画面移行直後の演出表示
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
    ctx.fillText("儀礼の魔女", canvas.width / 2, canvas.height / 2 - 22);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("しきたりに、抗え。", canvas.width / 2, canvas.height / 2 + 24);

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
    ctx.fillText("あなたはしきたりに敗北した。", canvas.width / 2, canvas.height / 2 - 20);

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