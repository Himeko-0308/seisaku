// ステージ：黒背景・背景画像・HPバー・敵・移動範囲・BGM・ポーズ画面・クリア・ゲームオーバー遷移

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const mouse = { x: 0, y: 0 };

// ▼ このバトル画面のステージ番号（1〜5：battle1なので 1）
const CURRENT_STAGE_ID = 1;

// クリア記録保存用キー（stage_2.js 側と共通）
const SESSION_CLEAR_KEY = "witch_game_session_cleared_stage";
const LOCAL_BLACK_COUNT_KEY = "witch_game_black_box_count";
const LOCAL_PERMANENT_KEY = "witch_game_permanent_cleared";

// -----------------------------
// 1. BGM設定（ファイルパスを変更してください）
// ※ まだ音源ファイルがない場合は battleBgm.play() をコメントアウトしてください
// -----------------------------
const battleBgm = new Audio("siren.mp3");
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
// 2. 画像設定（必要に応じてパスを指定）
// -----------------------------
const bgImg = new Image();
 bgImg.src = "sougen.png";
let isBgLoaded = false;
bgImg.onload = () => { isBgLoaded = true; };

const enemyImg = new Image();
enemyImg.src = "siren.png";
let isEnemyLoaded = false;
enemyImg.onload = () => { isEnemyLoaded = true; };

// -----------------------------
// 3. ステージ状態・敵・移動範囲・開始演出
// -----------------------------
let isPaused = false;
let isCleared = false;
let isGameOver = false;
let clearTimer = 0;

// 画面移行直後に表示する演出（「試練の魔女」「るーるに、従え。」）
let introTimer = 2.2;
const INTRO_DURATION = 2.2;

// プレイヤー移動範囲（画面下部の青い枠エリア）
const moveArea = {
  x: 0,
  y: 0,
  w: 0,
  h: 0
};

// 敵データ（全身が切れないサイズ・プレイヤー移動範囲の上に表示・フェードアウト対応）
const enemy = {
  x: 0,
  y: 0,
  w: 160,
  h: 160,
  hp: 100,
  maxHp: 100,
  alpha: 1,
  visible: true
};

// 弾データ（クリックで発射・敵にヒットでダメージ）
const bullets = [];

// 元画像全体を切らずに縦横比を維持したまま、指定した最大高さに収める計算
function getEnemySpriteMetrics(maxHeight = 180) {
  if (isEnemyLoaded && enemyImg.naturalWidth > 0 && enemyImg.naturalHeight > 0) {
    const sx = 0;
    const sy = 0;
    const sw = enemyImg.naturalWidth;
    const sh = enemyImg.naturalHeight;
    const scale = Math.min(1, maxHeight / sh);
    return {
      hasImage: true,
      sx,
      sy,
      sw,
      sh,
      drawW: Math.round(sw * scale),
      drawH: Math.round(sh * scale)
    };
  }
  const fallbackSize = Math.min(140, maxHeight);
  return {
    hasImage: false,
    sx: 0,
    sy: 0,
    sw: fallbackSize,
    sh: fallbackSize,
    drawW: fallbackSize,
    drawH: fallbackSize
  };
}

function layoutStage() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  // 移動範囲（画面下部エリアに配置）
  const marginX = Math.max(40, canvas.width * 0.08);
  moveArea.x = marginX;
  moveArea.w = canvas.width - marginX * 2;
  moveArea.y = Math.max(330, canvas.height * 0.48);
  moveArea.h = Math.max(160, canvas.height - moveArea.y - 24);

  // HPバー(y:18..42) と セリフ枠(y:50..106) の下から、moveArea.y の上までに全身を収める
  const dialogueBottom = 114;
  const availableHeight = Math.max(100, moveArea.y - dialogueBottom - 8);
  const metrics = getEnemySpriteMetrics(availableHeight);

  enemy.w = metrics.drawW;
  enemy.h = metrics.drawH;
  enemy.x = canvas.width / 2 - enemy.w / 2;
  enemy.y = moveArea.y - enemy.h - 6;
}

function resetStage() {
  isPaused = false;
  isCleared = false;
  isGameOver = false;
  clearTimer = 0;
  introTimer = INTRO_DURATION;
  bullets.length = 0;
  enemy.hp = enemy.maxHp;
  enemy.alpha = 1;
  enemy.visible = true;
  layoutStage();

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

  recordClearedStage(CURRENT_STAGE_ID);
}

// ゲームオーバー状態にする関数
function triggerGameOver() {
  if (isGameOver || isCleared) return;
  isGameOver = true;
  isPaused = false;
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

  // 敵の攻撃・会話イベント更新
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

    // 移動範囲内の追尾敵ヒット判定（当たったら移動範囲内の敵が消え、メインの敵にダメージ1）
    if (typeof onBulletHitTutorialChaser === "function") {
      const hitChaser = onBulletHitTutorialChaser(b);
      if (hitChaser) {
        bullets.splice(i, 1);
        continue;
      }
    }
  }
}

// ステージ描画処理
function drawStage() {
  // キャンバス背景は黒
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 背景画像（キャンバス全体に表示）
  if (isBgLoaded) {
    ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("背景画像", 36, 70);
  }

  // プレイヤー移動範囲（青い枠）
  ctx.fillStyle = "#708090";
  ctx.fillRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
  ctx.strokeStyle = "#1da1f2";
  ctx.lineWidth = 3;
  ctx.strokeRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);

  // メインの敵画像（プレイヤー移動範囲の上に全身が収まるサイズ・徐々に半透明になって消える）
  if (enemy.visible && enemy.alpha > 0) {
    const dialogueBottom = 114;
    const availableHeight = Math.max(100, moveArea.y - dialogueBottom - 8);
    const metrics = getEnemySpriteMetrics(availableHeight);

    enemy.w = metrics.drawW;
    enemy.h = metrics.drawH;
    enemy.x = canvas.width / 2 - enemy.w / 2;
    enemy.y = moveArea.y - enemy.h - 6;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, enemy.alpha));

    if (metrics.hasImage) {
      ctx.drawImage(
        enemyImg,
        metrics.sx,
        metrics.sy,
        metrics.sw,
        metrics.sh,
        enemy.x,
        enemy.y,
        enemy.w,
        enemy.h
      );
    } else {
      ctx.fillStyle = "#d3d3d3";
      ctx.fillRect(enemy.x, enemy.y, enemy.w, enemy.h);
      ctx.fillStyle = "#000000";
      ctx.font = "bold 28px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("敵画像", enemy.x + enemy.w / 2, enemy.y + enemy.h / 2);
    }

    ctx.restore();
  }

  // 上部HPバー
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
    ctx.fillText("試練の魔女", canvas.width / 2, canvas.height / 2 - 22);

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("るーるに、従え。", canvas.width / 2, canvas.height / 2 + 24);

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
    ctx.fillText("あなたはるーるに反した。", canvas.width / 2, canvas.height / 2 - 20);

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