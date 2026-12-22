// ステージ3 敵攻撃パターン（1. 矢印除けゲーム / 2. サイコロ攻撃 / 3. 形態変化）

// -----------------------------
// 1. 矢印画像（向きごとに4種類）
// -----------------------------
const arrowImages = {
  up: new Image(),
  down: new Image(),
  left: new Image(),
  right: new Image()
};
const arrowLoaded = {
  up: false,
  down: false,
  left: false,
  right: false
};

arrowImages.up.src = "ue.png";
arrowImages.down.src = "sita.png";
arrowImages.left.src = "hidari.png";
arrowImages.right.src = "migi.png";

for (const dir of ["up", "down", "left", "right"]) {
  arrowImages[dir].onload = () => { arrowLoaded[dir] = true; };
  arrowImages[dir].onerror = () => { arrowLoaded[dir] = false; };
}

const DIRS = ["up", "down", "left", "right"];
const OPPOSITE_DIR = {
  up: "down",
  down: "up",
  left: "right",
  right: "left"
};
const DIR_SYMBOL = {
  up: "↑",
  down: "↓",
  left: "←",
  right: "→"
};

// 敵回復確率テーブル（ミス0:0.01%, 1:0.1%, 2:1%, 3:10%, 4以上:100%）
const ENEMY_HEAL_PROBS = [0.0001, 0.001, 0.01, 0.1, 1.0];

// =========================================================
// ▼ ここを変えれば「矢印4つまとめの制限時間（秒）」を調整できます
// =========================================================
const ARROW_GROUP_TIME_NORMAL = 4.0; // 通常時：4つ合計の制限時間
const ARROW_GROUP_TIME_PHASE2 = 2.0; // 形態変化後：4つ合計の制限時間
// =========================================================

// -----------------------------
// 2. 攻撃状態管理
// -----------------------------
const ATTACK_TYPES = ["arrow", "dice"];
let currentAttack = null; // "arrow" | "dice"
let lastAttack = null;
let betweenAttackTimer = 0.8;
let phase2BannerTimer = 0;
let hasEnteredPhase2 = false;

// 矢印除けゲーム状態（1ターン4つ・まとめて1つの制限時間）
const arrowState = {
  arrows: [],          // [{ dir, status: "pending" | "ok" | "miss" }]
  currentIndex: 0,
  timeLimit: ARROW_GROUP_TIME_NORMAL,
  timer: ARROW_GROUP_TIME_NORMAL,
  missCount: 0,
  feedbackText: "",
  feedbackColor: "#ffffff",
  feedbackTimer: 0,
  doneTimer: 0,
  isFinishing: false
};

// サイコロ攻撃状態（おしゃれな数字提示＋投げアニメーション）
const diceState = {
  targets: [],          // 通常: 1個 / 形態変化後: 2個
  rolls: [],            // 出目配列
  phase: "reveal",      // "reveal" | "throw_anim" | "result"
  phaseTimer: 0,
  animElapsed: 0,
  animDuration: 1.15,
  spinValue: 1,
  spinTimer: 0,
  resultText: "",
  resultSubText: "",
  resultColor: "#ffffff",
  sparkleSeed: 0
};

function getCurrentHealProbability() {
  const idx = Math.min(arrowState.missCount, ENEMY_HEAL_PROBS.length - 1);
  return ENEMY_HEAL_PROBS[idx];
}

function getCurrentHealPercentLabel() {
  return `${getCurrentHealProbability() * 100}%`;
}

function getArrowTimeLimit() {
  return isPhase2 ? ARROW_GROUP_TIME_PHASE2 : ARROW_GROUP_TIME_NORMAL;
}

function resetEnemyAttacks() {
  currentAttack = null;
  lastAttack = null;
  betweenAttackTimer = 0.8;
  phase2BannerTimer = 0;
  hasEnteredPhase2 = false;

  arrowState.arrows = [];
  arrowState.currentIndex = 0;
  arrowState.timeLimit = ARROW_GROUP_TIME_NORMAL;
  arrowState.timer = ARROW_GROUP_TIME_NORMAL;
  arrowState.missCount = 0;
  arrowState.feedbackText = "";
  arrowState.feedbackTimer = 0;
  arrowState.isFinishing = false;

  diceState.targets = [];
  diceState.rolls = [];
  diceState.phase = "reveal";
  diceState.resultText = "";
  diceState.resultSubText = "";
}

function onEnterPhase2() {
  if (hasEnteredPhase2) return;
  hasEnteredPhase2 = true;
  phase2BannerTimer = 2.1;
}

function pickNextAttack() {
  const candidates = ATTACK_TYPES.filter((t) => t !== lastAttack);
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  lastAttack = chosen;
  return chosen;
}

// -----------------------------
// 3. 攻撃1：矢印除けゲーム（移動範囲のすぐ上に4つ並べる）
// -----------------------------
function setupArrowAttack() {
  currentAttack = "arrow";
  arrowState.arrows = Array.from({ length: 4 }, () => ({
    dir: DIRS[Math.floor(Math.random() * DIRS.length)],
    status: "pending"
  }));
  arrowState.currentIndex = 0;
  arrowState.timeLimit = getArrowTimeLimit();
  arrowState.timer = arrowState.timeLimit;
  arrowState.isFinishing = false;
  arrowState.doneTimer = 0;
  arrowState.feedbackText = isPhase2
    ? `反転！${arrowState.timeLimit.toFixed(1)}秒以内に4つ逆方向を押せ！`
    : `${arrowState.timeLimit.toFixed(1)}秒以内に4つ左から順に入力！`;
  arrowState.feedbackColor = isPhase2 ? "#ff758f" : "#ffd166";
  arrowState.feedbackTimer = 1.1;
}

function finishArrowGroup() {
  arrowState.isFinishing = true;
  arrowState.doneTimer = 0.65;
}

function resolveArrowStep(isSuccess, reasonText = "") {
  const item = arrowState.arrows[arrowState.currentIndex];
  if (!item || item.status !== "pending") return;

  if (isSuccess) {
    item.status = "ok";
    enemy.hp = Math.max(0, enemy.hp - 2);
    arrowState.feedbackText = `GOOD! ${reasonText} (敵 -2HP)`;
    arrowState.feedbackColor = "#2ecc71";
  } else {
    item.status = "miss";
    arrowState.missCount = Math.min(arrowState.missCount + 1, ENEMY_HEAL_PROBS.length - 1);
    damagePlayer(1);

    const healProb = getCurrentHealProbability();
    let healedMsg = "";
    if (Math.random() < healProb) {
      enemy.hp = enemy.maxHp;
      healedMsg = " / 敵HPがMAX回復！";
    }
    const label = reasonText ? `${reasonText} ` : "";
    arrowState.feedbackText = `${label}MISS! -1HP (回復確率:${getCurrentHealPercentLabel()})${healedMsg}`;
    arrowState.feedbackColor = "#ff5a5f";
  }

  arrowState.feedbackTimer = 0.9;
  arrowState.currentIndex += 1;

  if (arrowState.currentIndex >= arrowState.arrows.length) {
    finishArrowGroup();
  }
}

function resolveArrowGroupTimeout() {
  let remainingMiss = 0;
  for (let i = arrowState.currentIndex; i < arrowState.arrows.length; i++) {
    if (arrowState.arrows[i].status === "pending") {
      arrowState.arrows[i].status = "miss";
      remainingMiss += 1;
    }
  }

  if (remainingMiss > 0) {
    arrowState.missCount = Math.min(arrowState.missCount + remainingMiss, ENEMY_HEAL_PROBS.length - 1);
    damagePlayer(remainingMiss);

    const healProb = getCurrentHealProbability();
    let healedMsg = "";
    if (Math.random() < healProb) {
      enemy.hp = enemy.maxHp;
      healedMsg = " / 敵HPがMAX回復！";
    }
    arrowState.feedbackText = `時間切れ！残り${remainingMiss}個MISS (-${remainingMiss}HP / 回復確率:${getCurrentHealPercentLabel()})${healedMsg}`;
    arrowState.feedbackColor = "#ff5a5f";
    arrowState.feedbackTimer = 1.2;
  }

  arrowState.currentIndex = arrowState.arrows.length;
  finishArrowGroup();
}

function mapKeyEventToDir(e) {
  if (e.code === "ArrowUp" || e.code === "KeyW") return "up";
  if (e.code === "ArrowDown" || e.code === "KeyS") return "down";
  if (e.code === "ArrowLeft" || e.code === "KeyA") return "left";
  if (e.code === "ArrowRight" || e.code === "KeyD") return "right";
  return null;
}

function handleEnemy3KeyDown(e) {
  if (currentAttack !== "arrow" || arrowState.isFinishing) return;
  const pressedDir = mapKeyEventToDir(e);
  if (!pressedDir) return;

  const item = arrowState.arrows[arrowState.currentIndex];
  if (!item) return;

  const expectedDir = isPhase2 ? OPPOSITE_DIR[item.dir] : item.dir;
  if (pressedDir === expectedDir) {
    resolveArrowStep(true, DIR_SYMBOL[pressedDir]);
  } else {
    resolveArrowStep(false);
  }
}

function updateArrowAttack(dt) {
  if (arrowState.feedbackTimer > 0) {
    arrowState.feedbackTimer = Math.max(0, arrowState.feedbackTimer - dt);
  }

  if (arrowState.isFinishing) {
    arrowState.doneTimer -= dt;
    if (arrowState.doneTimer <= 0) {
      currentAttack = null;
      betweenAttackTimer = 0.8;
    }
    return;
  }

  arrowState.timer -= dt;
  if (arrowState.timer <= 0) {
    arrowState.timer = 0;
    resolveArrowGroupTimeout();
  }
}

function drawArrowIcon(dir, cx, cy, size) {
  const img = arrowImages[dir];
  if (arrowLoaded[dir] && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${Math.round(size * 0.72)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(DIR_SYMBOL[dir], cx, cy + 2);
  }
}

function drawArrowAttack() {
  if (currentAttack !== "arrow") return;

  const count = arrowState.arrows.length;
  const slotSize = 72;
  const gap = 16;
  const padX = 24;
  const boxW = count * slotSize + (count - 1) * gap + padX * 2;
  const boxH = 116;
  const boxX = canvas.width / 2 - boxW / 2;
  const boxY = moveArea.y - boxH - 14;

  ctx.save();

  ctx.fillStyle = isPhase2 ? "rgba(42, 14, 46, 0.9)" : "rgba(14, 24, 42, 0.9)";
  ctx.strokeStyle = isPhase2 ? "#ff4d6d" : "#4ea8de";
  ctx.lineWidth = 3;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = isPhase2 ? "#ff8fa3" : "#ffd166";
  ctx.font = "bold 15px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  const modeLabel = isPhase2 ? "【反転＆加速】4つまとめて逆方向！" : "【矢印除け】4つまとめて左から順に入力";
  ctx.fillText(
    `${modeLabel}   残り:${arrowState.timer.toFixed(1)}s   敵回復確率: ${getCurrentHealPercentLabel()} (ミス:${arrowState.missCount})`,
    canvas.width / 2,
    boxY - 6
  );

  for (let i = 0; i < count; i++) {
    const item = arrowState.arrows[i];
    const sx = boxX + padX + i * (slotSize + gap);
    const sy = boxY + 14;
    const isCurrent = !arrowState.isFinishing && i === arrowState.currentIndex;

    ctx.fillStyle =
      item.status === "ok"
        ? "rgba(46, 204, 113, 0.28)"
        : item.status === "miss"
          ? "rgba(255, 90, 95, 0.30)"
          : isCurrent
            ? "rgba(255, 209, 102, 0.22)"
            : "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(sx, sy, slotSize, slotSize);

    ctx.strokeStyle =
      item.status === "ok"
        ? "#2ecc71"
        : item.status === "miss"
          ? "#ff5a5f"
          : isCurrent
            ? "#ffd166"
            : "rgba(255,255,255,0.35)";
    ctx.lineWidth = isCurrent ? 3.5 : 2;
    ctx.strokeRect(sx, sy, slotSize, slotSize);

    drawArrowIcon(item.dir, sx + slotSize / 2, sy + slotSize / 2, 46);
  }

  // 4つまとめの制限時間バー
  if (!arrowState.isFinishing) {
    const ratio = Math.max(0, arrowState.timer / arrowState.timeLimit);
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.fillRect(boxX + padX, boxY + boxH - 14, boxW - padX * 2, 6);
    ctx.fillStyle = ratio > 0.35 ? "#2ecc71" : "#ff5a5f";
    ctx.fillRect(boxX + padX, boxY + boxH - 14, (boxW - padX * 2) * ratio, 6);
  }

  if (arrowState.feedbackTimer > 0 && arrowState.feedbackText) {
    ctx.fillStyle = arrowState.feedbackColor;
    ctx.font = "bold 20px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(arrowState.feedbackText, canvas.width / 2, boxY - 30);
  }

  ctx.restore();
}

// -----------------------------
// 4. 攻撃2：サイコロ攻撃（敵ダメージなし・おしゃれ演出）
// -----------------------------
function setupDiceAttack() {
  currentAttack = "dice";
  const rollCount = isPhase2 ? 2 : 1;
  diceState.targets = [];
  diceState.rolls = [];
  diceState.phase = "reveal";
  diceState.phaseTimer = 1.25;
  diceState.animElapsed = 0;
  diceState.animDuration = isPhase2 ? 1.45 : 1.15;
  diceState.spinValue = 1;
  diceState.spinTimer = 0;
  diceState.resultText = "";
  diceState.resultSubText = "";
  diceState.resultColor = "#ffffff";
  diceState.sparkleSeed = Math.random() * 100;

  while (diceState.targets.length < 2) {
    const n = Math.floor(Math.random() * 6) + 1;
    if (!diceState.targets.includes(n)) {
      diceState.targets.push(n);
    }
  }

  for (let i = 0; i < rollCount; i++) {
    diceState.rolls.push(Math.floor(Math.random() * 6) + 1);
  }
}

function applyDiceOutcome() {
  const isPhase2Dice = isPhase2;
  const targetSet = isPhase2Dice ? diceState.targets : [diceState.targets[0]];
  let hitCount = 0;

  for (const r of diceState.rolls) {
    if (targetSet.includes(r)) {
      hitCount += 1;
    }
  }

  if (!isPhase2Dice) {
    if (hitCount >= 1) {
      damagePlayer(4);
      diceState.resultText = "命中！ プレイヤーに 4 ダメージ";
      diceState.resultSubText = `出目: ${diceState.rolls[0]} / ターゲット: ${targetSet[0]}`;
      diceState.resultColor = "#ff5a5f";
    } else {
      healPlayer(2);
      diceState.resultText = "回避成功！ プレイヤーが 2 回復";
      diceState.resultSubText = `出目: ${diceState.rolls[0]} / ターゲット: ${targetSet[0]}`;
      diceState.resultColor = "#2ecc71";
    }
  } else {
    if (hitCount === 0) {
      healPlayer(4);
      diceState.resultText = "完全回避！ プレイヤーが 4 回復";
      diceState.resultColor = "#2ecc71";
    } else if (hitCount === 1) {
      damagePlayer(4);
      healPlayer(4);
      diceState.resultText = "半々！ 4 ダメージ ＋ 4 回復";
      diceState.resultColor = "#ffd166";
    } else {
      damagePlayer(8);
      diceState.resultText = "ダブル命中！ プレイヤーに 8 ダメージ";
      diceState.resultColor = "#ff4d6d";
    }
    diceState.resultSubText = `出目: ${diceState.rolls.join(" , ")} / ターゲット: ${targetSet.join(" , ")}`;
  }
}

function updateDiceAttack(dt) {
  if (diceState.phase === "reveal") {
    diceState.phaseTimer -= dt;
    if (diceState.phaseTimer <= 0) {
      diceState.phase = "throw_anim";
      diceState.animElapsed = 0;
      diceState.spinTimer = 0;
    }
    return;
  }

  if (diceState.phase === "throw_anim") {
    diceState.animElapsed += dt;
    diceState.spinTimer -= dt;
    if (diceState.spinTimer <= 0) {
      diceState.spinTimer = 0.06;
      diceState.spinValue = Math.floor(Math.random() * 6) + 1;
    }

    if (diceState.animElapsed >= diceState.animDuration) {
      applyDiceOutcome();
      diceState.phase = "result";
      diceState.phaseTimer = 1.65;
    }
    return;
  }

  if (diceState.phase === "result") {
    diceState.phaseTimer -= dt;
    if (diceState.phaseTimer <= 0) {
      currentAttack = null;
      betweenAttackTimer = 0.8;
    }
  }
}

function drawFancyDice(value, cx, cy, size, rotation = 0, scale = 1, glowColor = "#ffd166") {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);

  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#fffaf0";
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 3;

  const half = size / 2;
  const r = 14;
  ctx.beginPath();
  ctx.moveTo(-half + r, -half);
  ctx.lineTo(half - r, -half);
  ctx.quadraticCurveTo(half, -half, half, -half + r);
  ctx.lineTo(half, half - r);
  ctx.quadraticCurveTo(half, half, half - r, half);
  ctx.lineTo(-half + r, half);
  ctx.quadraticCurveTo(-half, half, -half, half - r);
  ctx.lineTo(-half, -half + r);
  ctx.quadraticCurveTo(-half, -half, -half + r, -half);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  const offset = size * 0.24;
  const pipR = size * 0.085;
  const pips = {
    1: [[0, 0]],
    2: [[-offset, -offset], [offset, offset]],
    3: [[-offset, -offset], [0, 0], [offset, offset]],
    4: [[-offset, -offset], [offset, -offset], [-offset, offset], [offset, offset]],
    5: [[-offset, -offset], [offset, -offset], [0, 0], [-offset, offset], [offset, offset]],
    6: [[-offset, -offset], [offset, -offset], [-offset, 0], [offset, 0], [-offset, offset], [offset, offset]]
  };

  ctx.fillStyle = value === 1 ? "#e63946" : "#1d2d44";
  for (const [px, py] of pips[value] || pips[1]) {
    ctx.beginPath();
    ctx.arc(px, py, pipR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDiceAttack() {
  if (currentAttack !== "dice") return;

  const cx = canvas.width / 2;
  const cy = Math.max(210, moveArea.y * 0.54);
  const shownTargets = isPhase2 ? diceState.targets : [diceState.targets[0]];
  const glow = isPhase2 ? "#ff4d6d" : "#ffd166";

  ctx.save();

  const cardW = shownTargets.length === 2 ? 250 : 170;
  const cardH = 68;
  ctx.fillStyle = "rgba(18, 14, 34, 0.88)";
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2.5;
  ctx.fillRect(cx - cardW / 2, cy - 134, cardW, cardH);
  ctx.strokeRect(cx - cardW / 2, cy - 134, cardW, cardH);

  ctx.fillStyle = "#f8f9fa";
  ctx.font = "bold 14px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(isPhase2 ? "TARGET NUMBERS (x2)" : "TARGET NUMBER", cx, cy - 116);

  ctx.fillStyle = glow;
  ctx.font = "bold 30px Georgia, serif";
  ctx.fillText(shownTargets.join("   ✦   "), cx, cy - 86);

  if (diceState.phase === "reveal") {
    drawFancyDice(shownTargets[0], cx, cy - 4, 86, 0, 1, glow);
    ctx.fillStyle = "#e0fbfc";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("運命の数字を提示中...", cx, cy + 68);
  } else if (diceState.phase === "throw_anim") {
    const t = Math.min(1, diceState.animElapsed / diceState.animDuration);
    const arcY = -Math.sin(t * Math.PI) * 58;
    const rot = t * Math.PI * 4;
    const scale = 0.9 + Math.sin(t * Math.PI) * 0.25;

    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI * 2) / 8 + t * 5;
      const dist = 62 + Math.sin(t * Math.PI * 2 + i) * 14;
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + arcY + Math.sin(ang) * dist * 0.7;
      ctx.fillStyle = i % 2 === 0 ? "#ffffff" : glow;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (diceState.rolls.length === 2) {
      const spread = 66 * (0.5 + 0.5 * Math.sin(t * Math.PI));
      drawFancyDice(diceState.spinValue, cx - spread, cy + arcY, 74, rot, scale, glow);
      drawFancyDice(((diceState.spinValue + 2) % 6) + 1, cx + spread, cy + arcY, 74, -rot, scale, glow);
    } else {
      drawFancyDice(diceState.spinValue, cx, cy + arcY, 88, rot, scale, glow);
    }

    ctx.fillStyle = "#ffd166";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("サイコロを投げる演出中...", cx, cy + 72);
  } else {
    if (diceState.rolls.length === 2) {
      drawFancyDice(diceState.rolls[0], cx - 64, cy - 4, 78, 0, 1, glow);
      drawFancyDice(diceState.rolls[1], cx + 64, cy - 4, 78, 0, 1, glow);
    } else {
      drawFancyDice(diceState.rolls[0], cx, cy - 4, 90, 0, 1, glow);
    }

    ctx.fillStyle = diceState.resultColor;
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(diceState.resultText, cx, cy + 68);
    ctx.fillStyle = "#e9ecef";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(diceState.resultSubText, cx, cy + 96);
  }

  ctx.restore();
}

// -----------------------------
// 5. メイン連携用関数（update / draw）
// -----------------------------
function updateEnemyAttacks(dt) {
  if (phase2BannerTimer > 0) {
    phase2BannerTimer = Math.max(0, phase2BannerTimer - dt);
  }

  if (currentAttack === null) {
    betweenAttackTimer -= dt;
    if (betweenAttackTimer <= 0) {
      const next = pickNextAttack();
      if (next === "arrow") setupArrowAttack();
      else if (next === "dice") setupDiceAttack();
    }
    return;
  }

  if (currentAttack === "arrow") {
    updateArrowAttack(dt);
  } else if (currentAttack === "dice") {
    updateDiceAttack(dt);
  }
}

function drawEnemyAttacks() {
  drawArrowAttack();
  drawDiceAttack();

  if (phase2BannerTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, phase2BannerTimer / 0.5);
    ctx.fillStyle = "rgba(0, 0, 0, 0.76)";
    ctx.fillRect(0, canvas.height / 2 - 46, canvas.width, 92);
    ctx.fillStyle = "#ff4d6d";
    ctx.font = "bold 34px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("形態変化！矢印が反転＆加速！", canvas.width / 2, canvas.height / 2);
    ctx.restore();
  }
}