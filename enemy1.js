// ステージ1 敵＆チュートリアル進行管理

const CUTE_ROUND_FONT = '"Zen Maru Gothic", "M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Rounded Mplus 1c", sans-serif';

// 追尾敵の基準最大高さ（px）：全身が切れない範囲で大きめに表示
const CHASER_MAX_HEIGHT = 84;

// 進行フェーズ：
// "move_prompt"     : 「WASDで移動」
// "move_praised"    : 「OK！すばらしいね。」
// "shoot_chasing"   : 「左クリックで射撃」（移動範囲内に追尾する敵が出現）
// "hit_praised"     : 「OK！いいうでまえだね。」
// "line_sonochoushi": 「そのちょうし。」
// "line_role"       : 「キミのやくめはわるいまじょをたおすこと。」
// "line_ganbatte"   : 「がんばってくれ。」
// "fading_out"      : メインの敵が徐々に半透明になって消え、ステージクリアへ
// "done"            : クリア遷移待ち
const tutorialState = {
  phase: "move_prompt",
  dialogue: "WASDで移動",
  movedDistance: 0,
  lastPlayerX: 0,
  lastPlayerY: 0,
  hasInitializedPos: false,
  stateTimer: 0,
  chaser: null // { x, y, w, h, speed }
};

function getChaserMaxHeight() {
  const areaLimit = typeof moveArea !== "undefined" && moveArea.h > 0
    ? Math.max(48, moveArea.h * 0.42)
    : CHASER_MAX_HEIGHT;
  return Math.min(CHASER_MAX_HEIGHT, areaLimit);
}

function resetEnemyAttacks() {
  tutorialState.phase = "move_prompt";
  tutorialState.dialogue = "WASDで移動";
  tutorialState.movedDistance = 0;
  tutorialState.hasInitializedPos = false;
  tutorialState.stateTimer = 0;
  tutorialState.chaser = null;

  enemy.alpha = 1;
  enemy.visible = true;
}

function spawnTutorialChaser() {
  const maxHeight = getChaserMaxHeight();
  const metrics = typeof getEnemySpriteMetrics === "function"
    ? getEnemySpriteMetrics(maxHeight)
    : { hasImage: false, drawW: maxHeight, drawH: maxHeight };
  const w = metrics.drawW;
  const h = metrics.drawH;

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;

  let x = moveArea.x + moveArea.w * 0.75 - w / 2;
  let y = moveArea.y + moveArea.h * 0.35 - h / 2;

  if (Math.hypot(x + w / 2 - pcx, y + h / 2 - pcy) < 120) {
    x = moveArea.x + moveArea.w * 0.2 - w / 2;
    y = moveArea.y + moveArea.h * 0.65 - h / 2;
  }

  x = Math.max(moveArea.x + 8, Math.min(moveArea.x + moveArea.w - w - 8, x));
  y = Math.max(moveArea.y + 8, Math.min(moveArea.y + moveArea.h - h - 8, y));

  tutorialState.chaser = {
    x,
    y,
    w,
    h,
    speed: 120
  };
}

// stage1_2.js の弾判定から呼ばれる（追尾敵に当たったら true を返す）
function onBulletHitTutorialChaser(bullet) {
  const c = tutorialState.chaser;
  if (!c) return false;

  const hit =
    bullet.x + bullet.r > c.x &&
    bullet.x - bullet.r < c.x + c.w &&
    bullet.y + bullet.r > c.y &&
    bullet.y - bullet.r < c.y + c.h;

  if (!hit) return false;

  // 移動範囲内の敵を消す
  tutorialState.chaser = null;

  // メインの敵にダメージを1与える
  enemy.hp = Math.max(0, enemy.hp - 1);

  // セリフを「OK！いいうでまえだね。」に変更
  tutorialState.phase = "hit_praised";
  tutorialState.dialogue = "OK！いいうでまえだね。";
  tutorialState.stateTimer = 1.8;

  return true;
}

function updateEnemyAttacks(dt) {
  if (introTimer > 0) return;

  if (!tutorialState.hasInitializedPos) {
    tutorialState.lastPlayerX = player.x;
    tutorialState.lastPlayerY = player.y;
    tutorialState.hasInitializedPos = true;
  }

  const dx = player.x - tutorialState.lastPlayerX;
  const dy = player.y - tutorialState.lastPlayerY;
  const stepDist = Math.hypot(dx, dy);
  tutorialState.lastPlayerX = player.x;
  tutorialState.lastPlayerY = player.y;

  if (tutorialState.phase === "move_prompt") {
    tutorialState.dialogue = "WASDで移動";
    if (stepDist > 0.1) {
      tutorialState.movedDistance += stepDist;
    }
    // ある程度WASDで動いたらセリフ変更
    if (tutorialState.movedDistance >= 140) {
      tutorialState.phase = "move_praised";
      tutorialState.dialogue = "OK！すばらしいね。";
      tutorialState.stateTimer = 1.6;
    }
    return;
  }

  if (tutorialState.phase === "move_praised") {
    tutorialState.dialogue = "OK！すばらしいね。";
    tutorialState.stateTimer -= dt;
    if (tutorialState.stateTimer <= 0) {
      tutorialState.phase = "shoot_chasing";
      tutorialState.dialogue = "左クリックで射撃";
      spawnTutorialChaser();
    }
    return;
  }

  if (tutorialState.phase === "shoot_chasing") {
    tutorialState.dialogue = "左クリックで射撃";
    const c = tutorialState.chaser;
    if (c) {
      const pcx = player.x + player.w / 2;
      const pcy = player.y + player.h / 2;
      const ccx = c.x + c.w / 2;
      const ccy = c.y + c.h / 2;
      const toPlayerX = pcx - ccx;
      const toPlayerY = pcy - ccy;
      const dist = Math.hypot(toPlayerX, toPlayerY) || 1;

      c.x += (toPlayerX / dist) * c.speed * dt;
      c.y += (toPlayerY / dist) * c.speed * dt;

      // 移動範囲内に収める
      c.x = Math.max(moveArea.x, Math.min(moveArea.x + moveArea.w - c.w, c.x));
      c.y = Math.max(moveArea.y, Math.min(moveArea.y + moveArea.h - c.h, c.y));

      // 敵に当たってもプレイヤーのHPは減らない
    }
    return;
  }

  if (tutorialState.phase === "hit_praised") {
    tutorialState.dialogue = "OK！いいうでまえだね。";
    tutorialState.stateTimer -= dt;
    if (tutorialState.stateTimer <= 0) {
      tutorialState.phase = "line_sonochoushi";
      tutorialState.dialogue = "そのちょうし。";
      tutorialState.stateTimer = 1.6;
    }
    return;
  }

  if (tutorialState.phase === "line_sonochoushi") {
    tutorialState.dialogue = "そのちょうし。";
    tutorialState.stateTimer -= dt;
    if (tutorialState.stateTimer <= 0) {
      tutorialState.phase = "line_role";
      tutorialState.dialogue = "キミのやくめはわるいまじょをたおすこと。";
      tutorialState.stateTimer = 2.4;
    }
    return;
  }

  if (tutorialState.phase === "line_role") {
    tutorialState.dialogue = "キミのやくめはわるいまじょをたおすこと。";
    tutorialState.stateTimer -= dt;
    if (tutorialState.stateTimer <= 0) {
      tutorialState.phase = "line_ganbatte";
      tutorialState.dialogue = "がんばってくれ。";
      tutorialState.stateTimer = 1.8;
    }
    return;
  }

  if (tutorialState.phase === "line_ganbatte") {
    tutorialState.dialogue = "がんばってくれ。";
    tutorialState.stateTimer -= dt;
    if (tutorialState.stateTimer <= 0) {
      tutorialState.phase = "fading_out";
    }
    return;
  }

  if (tutorialState.phase === "fading_out") {
    enemy.alpha -= 0.75 * dt;
    if (enemy.alpha <= 0) {
      enemy.alpha = 0;
      enemy.visible = false;
      tutorialState.phase = "done";
      if (typeof triggerStageClear === "function") {
        triggerStageClear();
      }
    }
  }
}

function drawEnemyAttacks() {
  // 移動範囲内に現れる追尾敵（大きめ・全身表示）
  const c = tutorialState.chaser;
  if (c) {
    const maxHeight = getChaserMaxHeight();
    const metrics = typeof getEnemySpriteMetrics === "function"
      ? getEnemySpriteMetrics(maxHeight)
      : { hasImage: false, sx: 0, sy: 0, sw: c.w, sh: c.h, drawW: c.w, drawH: c.h };

    c.w = metrics.drawW;
    c.h = metrics.drawH;

    if (metrics.hasImage) {
      ctx.drawImage(
        enemyImg,
        metrics.sx,
        metrics.sy,
        metrics.sw,
        metrics.sh,
        c.x,
        c.y,
        c.w,
        c.h
      );
    } else {
      ctx.fillStyle = "#d3d3d3";
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.fillStyle = "#000000";
      ctx.font = `800 14px ${CUTE_ROUND_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("敵", c.x + c.w / 2, c.y + c.h / 2);
    }
  }

  // 丸っこいかわいらしいフォントでセリフを表示（HPバーのすぐ下・敵の上）
  if (introTimer <= 0 && tutorialState.dialogue) {
    const boxW = Math.min(canvas.width * 0.86, 680);
    const boxH = 56;
    const boxX = canvas.width / 2 - boxW / 2;
    const boxY = 50;

    ctx.save();
    ctx.fillStyle = "rgba(25, 20, 38, 0.84)";
    ctx.strokeStyle = "#ffb3e6";
    ctx.lineWidth = 3;

    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 24);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeRect(boxX, boxY, boxW, boxH);
    }

    ctx.fillStyle = "#fff5fc";
    ctx.font = `800 24px ${CUTE_ROUND_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tutorialState.dialogue, canvas.width / 2, boxY + boxH / 2 + 1);
    ctx.restore();
  }
}