// ステージ6：全攻撃連携・背景動画ループ・当たり判定・状態異常管理・撃破後グリッチ演出 → finmenu/titlebagu

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const videoEl = document.getElementById("fullscreenVideo");

const mouse = { x: 0, y: 0 };

const SESSION_CLEAR_KEY = "witch_game_session_cleared_stage";
const LOCAL_BLACK_COUNT_KEY = "witch_game_black_box_count";
const LOCAL_PERMANENT_KEY = "witch_game_permanent_cleared";
const SESSION_BLACK_COUNTED_KEY = "witch_game_black_counted_this_session";

const TITLE_SCREEN_URL = "title.html";
const MAIN_MENU_URL = "mainmenu.html";

const GEO_FONT = '"Zen Kaku Gothic New", "Jost", "Orbitron", "Hiragino Kaku Gothic ProN", sans-serif';
if (typeof document !== "undefined" && document.fonts && document.fonts.load) {
  document.fonts.load('700 28px "Zen Kaku Gothic New"', "おめでとう。ひーろーがいるように、").catch(() => {});
}

function setGeoFont(sizePx, weight = 700) {
  ctx.font = `${weight} ${sizePx}px ${GEO_FONT}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0.06em";
}

// 背景動画（stage3.js と同様のループ再生）
const BG_VIDEO_BEFORE_SRC = "sakugo.mp4";
const BG_VIDEO_AFTER_SRC = "bagu.mp4";
const BG_FALLBACK_IMG_BEFORE = "sakugohaikei.png";
const BG_FALLBACK_IMG_AFTER = "bagu.png";
const AFTER_ENEMY_SRC = "siren.png";

const bgVideo = document.createElement("video");
bgVideo.loop = true;
bgVideo.muted = true;
bgVideo.playsInline = true;
bgVideo.preload = "auto";
let isBgVideoReady = false;
let currentBgVideoSrc = "";

bgVideo.addEventListener("canplay", () => {
  isBgVideoReady = true;
});
bgVideo.addEventListener("loadeddata", () => {
  isBgVideoReady = true;
});
bgVideo.addEventListener("error", () => {
  isBgVideoReady = false;
});

function startBgVideo() {
  if (!bgVideo.src) return;
  bgVideo.play().catch(() => {});
}

function stopBgVideo() {
  bgVideo.pause();
}

const bgFallbackImg = new Image();
let isBgFallbackLoaded = false;
bgFallbackImg.onload = () => { isBgFallbackLoaded = true; };
bgFallbackImg.onerror = () => { isBgFallbackLoaded = false; };

function applyStage6Background(afterGlitch) {
  const targetVideo = afterGlitch ? BG_VIDEO_AFTER_SRC : BG_VIDEO_BEFORE_SRC;
  const targetImg = afterGlitch ? BG_FALLBACK_IMG_AFTER : BG_FALLBACK_IMG_BEFORE;

  isBgFallbackLoaded = false;
  bgFallbackImg.src = targetImg;

  if (currentBgVideoSrc !== targetVideo) {
    currentBgVideoSrc = targetVideo;
    isBgVideoReady = false;
    bgVideo.pause();
    bgVideo.src = targetVideo;
    bgVideo.currentTime = 0;
    bgVideo.load();
    if (!isPaused && !isGameOver && !isCleared) {
      startBgVideo();
    }
  }
}

const afterEnemyImg = new Image();
afterEnemyImg.src = AFTER_ENEMY_SRC;
let isAfterEnemyLoaded = false;
afterEnemyImg.onload = () => { isAfterEnemyLoaded = true; };

const BGM_SRC = "sakugo.mp3";
const bgmAudio = new Audio(BGM_SRC);
bgmAudio.loop = true;
bgmAudio.volume = 0.5;
bgmAudio.preload = "auto";
let bgmPendingUnlock = false;
let bgmStoppedByUser = false;

bgmAudio.addEventListener("error", () => {
  console.warn("[stage6] BGM読み込みエラー:", BGM_SRC, bgmAudio.error);
});

function playBgm(forceRestart = false) {
  bgmStoppedByUser = false;
  if (forceRestart) {
    bgmAudio.pause();
    bgmAudio.currentTime = 0;
  }
  bgmAudio.play().then(() => {
    bgmPendingUnlock = false;
  }).catch((err) => {
    bgmPendingUnlock = true;
    console.warn("[stage6] BGM再生待機（ユーザー操作で再開）:", err);
  });
}

function stopBgm() {
  bgmStoppedByUser = true;
  bgmAudio.pause();
  bgmAudio.currentTime = 0;
  bgmPendingUnlock = false;
}

function unlockStage6BgmAndVideo() {
  if (!isPaused && !isGameOver && !isCleared) {
    startBgVideo();
  }
  if (bgmStoppedByUser || isGameOver || isCleared) return;
  if (bgmPendingUnlock || bgmAudio.paused) {
    playBgm(false);
  }
}

window.addEventListener("pointerdown", unlockStage6BgmAndVideo, { passive: true });
window.addEventListener("keydown", unlockStage6BgmAndVideo, { passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !bgmStoppedByUser && !isPaused && !isGameOver && !isCleared) {
    startBgVideo();
    if (bgmPendingUnlock || bgmAudio.paused) {
      playBgm(false);
    }
  }
});

const INTRO_BANNER_DURATION = 2.4;
let introBannerTimer = INTRO_BANNER_DURATION;

let isPaused = false;
let isGameOver = false;
let isCleared = false;
let isOrangeMoveArea = false;
let firingActiveTimer = 0;

const STAGE6_MAX_HP = typeof ENEMY6_MAX_HP === "number" ? ENEMY6_MAX_HP : 200;
const moveArea = { x: 0, y: 0, w: 0, h: 0 };
const enemy = { x: 0, y: 0, w: 380, h: 200, hp: STAGE6_MAX_HP, maxHp: STAGE6_MAX_HP };
const bullets = [];

const DIALOGUES_BEFORE_GLITCH = [
  "おめでとう。",
  "キミのおかげで あんねいは いじされた。",
  "これでへいわだ。",
  "だけれども、ここはげぇむのせかい。"
];

const DIALOGUES_AFTER_GLITCH = [
  "ヒーローがいるように、",
  "ヴィランもいる。",
  "つぎはキミがまちがいだ。"
];

const ERROR_LOG_TEMPLATES = [
  "ERR_OVERRIDE_0x666 : MEMORY_CORRUPTION AT 0x00FF8A",
  "FATAL: SAVE_STATE_INTEGRITY_FAILED [STAGE_6]",
  "EXCEPTION: REALITY_ANCHOR_LOST (PLAYER_HP == 0)",
  "PANIC: KERNEL_PARADOX // SAKUGO_OVERFLOW",
  "WARN: UNHANDLED_ENTITY_REJECTION @ bagu.mp4",
  "ERR_0xDEAD: POINTER_DESYNC in stage6.js",
  "CRITICAL: WORLD_FLAG_RESET_QUEUE_TRIGGERED",
  "SEGMENTATION_FAULT: WITCH_OVERRIDE_EXCEPTION",
  "SYS_HALT: CANNOT_RECOVER_TIMELINE_NODE_06",
  "ERROR: CHECKSUM_MISMATCH [0xFF-ERR-06]"
];

const endingSeq = {
  active: false,
  step: "idle",
  timer: 0,
  lineIndex: 0,
  enemyAlpha: 0,
  glitchIntensity: 0
};

const gameOverSeq = {
  active: false,
  step: "idle",
  timer: 0,
  shouldResetProgress: false,
  redirectUrl: MAIN_MENU_URL,
  logs: [],
  logSpawnTimer: 0,
  glitchTickTimer: 0,
  jitterX: 0,
  jitterY: 0,
  sliceSeed: 0
};

function isStage6EndingSequence() {
  return endingSeq.active || gameOverSeq.active;
}

function isSixthOrLaterClear() {
  if (localStorage.getItem(LOCAL_PERMANENT_KEY) === "true") return true;
  const blackCount = parseInt(localStorage.getItem(LOCAL_BLACK_COUNT_KEY) || "0", 10) || 0;
  return blackCount >= 6;
}

function resetAllClearProgressForStage6Defeat() {
  sessionStorage.removeItem(SESSION_CLEAR_KEY);
  sessionStorage.removeItem(SESSION_BLACK_COUNTED_KEY);
  localStorage.setItem(LOCAL_BLACK_COUNT_KEY, "0");
  localStorage.removeItem(LOCAL_PERMANENT_KEY);
}

function startStage6GameOverSequence() {
  if (gameOverSeq.active || endingSeq.active) return;
  isGameOver = true;
  isPaused = false;
  firingActiveTimer = 0;
  bullets.length = 0;
  if (typeof resetEnemyAttacks === "function") resetEnemyAttacks();
  stopBgVideo();
  stopBgm();

  const keepProgress = isSixthOrLaterClear();
  gameOverSeq.shouldResetProgress = !keepProgress;
  gameOverSeq.redirectUrl = keepProgress ? MAIN_MENU_URL : TITLE_SCREEN_URL;

  if (gameOverSeq.shouldResetProgress) {
    resetAllClearProgressForStage6Defeat();
  }

  gameOverSeq.active = true;
  gameOverSeq.step = "flood";
  gameOverSeq.timer = 2.2;
  gameOverSeq.logs = [];
  gameOverSeq.logSpawnTimer = 0;
  gameOverSeq.glitchTickTimer = 0;
  gameOverSeq.jitterX = 0;
  gameOverSeq.jitterY = 0;
  gameOverSeq.sliceSeed = 0;
}

function layoutStage() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const marginX = Math.max(24, Math.min(80, canvas.width * 0.08));
  moveArea.x = marginX;
  moveArea.w = Math.max(240, canvas.width - marginX * 2);

  const desiredY = Math.max(220, canvas.height * 0.44);
  moveArea.y = Math.min(desiredY, Math.max(120, canvas.height - 180));
  moveArea.h = Math.max(160, canvas.height - moveArea.y - 28);

  enemy.w = Math.min(420, moveArea.w * 0.5);
  enemy.h = Math.min(200, Math.max(90, moveArea.y - 84));
  enemy.x = canvas.width / 2 - enemy.w / 2;
  enemy.y = 56;

  if (typeof player !== "undefined") clampPlayerToMoveArea();
}

function clampPlayerToMoveArea() {
  if (typeof player === "undefined" || moveArea.w <= 0 || moveArea.h <= 0) return;
  if (player.x < moveArea.x) { player.x = moveArea.x; player.vx = 0; }
  if (player.x + player.w > moveArea.x + moveArea.w) { player.x = moveArea.x + moveArea.w - player.w; player.vx = 0; }
  if (player.y < moveArea.y) {
    player.y = moveArea.y;
    if (player.gravityMode && player.gravityDir === -1) { player.vy = 0; player.onGround = true; }
    else player.vy = 0;
  }
  if (player.y + player.h > moveArea.y + moveArea.h) {
    player.y = moveArea.y + moveArea.h - player.h;
    if (player.gravityMode && player.gravityDir === 1) { player.vy = 0; player.onGround = true; }
    else player.vy = 0;
  }
}

function healPlayer(amount) {
  player.hp = Math.min(MAX_HP, player.hp + amount);
}

function damagePlayer(amount, bypassWatchInvincible = false) {
  if (!bypassWatchInvincible && player.watchInvincible) return;
  player.hp = Math.max(0, player.hp - amount);
  player.hitTimer = 0.35;
}

function drawSparkleStar(cx, cy, outerR, innerR, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGoldSparkleBorder(x, y, w, h) {
  const now = performance.now() * 0.001;
  const perimeter = (w + h) * 2;
  const count = 64;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 223, 70, ${0.75 + 0.25 * Math.sin(now * 12)})`;
  ctx.lineWidth = 4;
  ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  for (let i = 0; i < count; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const speed = i % 2 === 0 ? 0.14 : 0.09;
    const t = (((i / count) + now * speed * dir) % 1 + 1) % 1;
    let dist = t * perimeter, px = x, py = y;
    if (dist <= w) { px = x + dist; py = y; }
    else if (dist <= w + h) { px = x + w; py = y + (dist - w); }
    else if (dist <= w * 2 + h) { px = x + w - (dist - (w + h)); py = y + h; }
    else { px = x; py = y + h - (dist - (w * 2 + h)); }
    const pulse = 0.5 + 0.5 * Math.sin(now * 14 + i * 2.1);
    const alpha = Math.min(1, 0.35 + pulse * 0.75);
    const color = i % 4 === 0 ? "#ffffff" : (i % 2 === 0 ? "#ffd700" : "#ff9f1c");
    if (i % 4 === 0) drawSparkleStar(px, py, 6 + pulse * 7, 1.5, color, alpha);
    else {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + pulse * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function startEndingSequence() {
  if (endingSeq.active || gameOverSeq.active) return;
  endingSeq.active = true;
  endingSeq.step = "bg_glitch";
  endingSeq.timer = 1.6;
  endingSeq.lineIndex = 0;
  endingSeq.enemyAlpha = 0;
  endingSeq.glitchIntensity = 0;
  firingActiveTimer = 0;
  bullets.length = 0;
  if (typeof resetEnemyAttacks === "function") resetEnemyAttacks();
}

function resetStage() {
  isPaused = false;
  isGameOver = false;
  isCleared = false;
  isOrangeMoveArea = false;
  firingActiveTimer = 0;
  introBannerTimer = INTRO_BANNER_DURATION;
  endingSeq.active = false;
  endingSeq.step = "idle";
  endingSeq.enemyAlpha = 0;
  endingSeq.glitchIntensity = 0;
  gameOverSeq.active = false;
  gameOverSeq.step = "idle";
  gameOverSeq.logs = [];

  bullets.length = 0;
  currentBgVideoSrc = "";
  applyStage6Background(false);

  const maxHp = typeof ENEMY6_MAX_HP === "number" ? ENEMY6_MAX_HP : STAGE6_MAX_HP;
  enemy.maxHp = maxHp;
  enemy.hp = maxHp;
  layoutStage();

  if (typeof resetPlayer === "function") resetPlayer();
  if (typeof player !== "undefined") {
    player.x = moveArea.x + moveArea.w * 0.25;
    player.y = moveArea.y + moveArea.h * 0.5;
  }
  if (typeof resetEnemyAttacks === "function") resetEnemyAttacks();
  playBgm(true);
}

document.addEventListener("keydown", (e) => {
  if (gameOverSeq.active) {
    if (e.code === "Enter" || e.code === "NumpadEnter") {
      window.location.href = gameOverSeq.redirectUrl;
    }
    return;
  }
  if (endingSeq.active) return;
  if (e.code === "Escape" && !isGameOver && !isCleared) {
    isPaused = !isPaused;
    if (isPaused) {
      stopBgVideo();
      bgmAudio.pause();
    } else {
      startBgVideo();
      if (!bgmStoppedByUser) playBgm(false);
    }
    return;
  }
  if (isGameOver && (e.code === "Enter" || e.code === "NumpadEnter")) {
    stopBgVideo();
    stopBgm();
    window.location.href = gameOverSeq.redirectUrl || MAIN_MENU_URL;
    return;
  }
  if (!isPaused && !isGameOver && !isCleared && typeof handleEnemy6KeyDown === "function") {
    handleEnemy6KeyDown(e);
  }
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || isPaused || isGameOver || isCleared || endingSeq.active || gameOverSeq.active) return;
  // 封印中は弾を撃てない
  if ((player.sealTimer || 0) > 0) return;

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;
  const speed = 620;
  bullets.push({
    x: pcx,
    y: pcy,
    vx: Math.cos(player.aim) * speed,
    vy: Math.sin(player.aim) * speed,
    r: 6
  });

  // 「監視されている…」中の射撃も「動いた判定」にする
  firingActiveTimer = Math.max(firingActiveTimer, 0.25);
  player.isMovingNow = true;
  if (isOrangeMoveArea && !((typeof orangeState !== "undefined" && (orangeState.graceTimer || 0) > 0))) {
    player.watchAlertActive = true;
    player.watchInvincible = false;
  }
});

window.addEventListener("resize", layoutStage);

function updateGameOverSequence(dt) {
  gameOverSeq.timer -= dt;
  gameOverSeq.glitchTickTimer -= dt;
  if (gameOverSeq.glitchTickTimer <= 0) {
    gameOverSeq.glitchTickTimer = 0.055;
    gameOverSeq.jitterX = (Math.random() - 0.5) * 26;
    gameOverSeq.jitterY = (Math.random() - 0.5) * 12;
    gameOverSeq.sliceSeed = Math.random();
  }

  if (gameOverSeq.step === "flood") {
    gameOverSeq.logSpawnTimer -= dt;
    while (gameOverSeq.logSpawnTimer <= 0) {
      gameOverSeq.logSpawnTimer = 0.045;
      const tpl = ERROR_LOG_TEMPLATES[Math.floor(Math.random() * ERROR_LOG_TEMPLATES.length)];
      const addr = "0x" + Math.floor(Math.random() * 0xfffff).toString(16).toUpperCase().padStart(5, "0");
      gameOverSeq.logs.push({
        text: `[${addr}] ${tpl}`,
        x: Math.random() * Math.max(40, canvas.width - 420),
        y: Math.random() * Math.max(30, canvas.height - 24),
        color: Math.random() < 0.72 ? "#ff2a5f" : (Math.random() < 0.5 ? "#00f5d4" : "#ffffff"),
        size: 14 + Math.floor(Math.random() * 10)
      });
      if (gameOverSeq.logs.length > 160) {
        gameOverSeq.logs.shift();
      }
    }
    if (gameOverSeq.timer <= 0) {
      gameOverSeq.step = "glitch_msg";
      gameOverSeq.timer = 3.2;
    }
  } else if (gameOverSeq.step === "glitch_msg") {
    if (gameOverSeq.timer <= 0) {
      gameOverSeq.step = "done";
      window.location.href = gameOverSeq.redirectUrl;
    }
  }
}

function updateEndingSequence(dt) {
  endingSeq.timer -= dt;
  if (endingSeq.step === "bg_glitch") {
    if (endingSeq.timer <= 0) { endingSeq.step = "blackout_switch"; endingSeq.timer = 0.45; }
  } else if (endingSeq.step === "blackout_switch") {
    if (endingSeq.timer <= 0) {
      applyStage6Background(true);
      endingSeq.step = "enemy_fadein";
      endingSeq.timer = 2.6;
    }
  } else if (endingSeq.step === "enemy_fadein") {
    endingSeq.enemyAlpha = Math.min(1, endingSeq.enemyAlpha + dt * 0.42);
    if (endingSeq.timer <= 0) {
      endingSeq.enemyAlpha = 1;
      endingSeq.step = "line_before";
      endingSeq.lineIndex = 0;
      endingSeq.timer = 2.8;
    }
  } else if (endingSeq.step === "line_before") {
    if (endingSeq.timer <= 0) {
      endingSeq.lineIndex += 1;
      if (endingSeq.lineIndex >= DIALOGUES_BEFORE_GLITCH.length) {
        endingSeq.step = "full_glitch_lines";
        endingSeq.lineIndex = 0;
        endingSeq.timer = 2.8;
        endingSeq.glitchIntensity = 1;
      } else {
        endingSeq.timer = 2.8;
      }
    }
  } else if (endingSeq.step === "full_glitch_lines") {
    endingSeq.glitchIntensity = Math.min(1, endingSeq.glitchIntensity + dt * 0.5);
    if (endingSeq.timer <= 0) {
      endingSeq.lineIndex += 1;
      if (endingSeq.lineIndex >= DIALOGUES_AFTER_GLITCH.length) {
        endingSeq.step = "final_blackout";
        endingSeq.timer = 1.4;
      } else {
        endingSeq.timer = 2.8;
      }
    }
  } else if (endingSeq.step === "final_blackout") {
    if (endingSeq.timer <= 0) {
      stopBgVideo();
      stopBgm();
      window.location.href = "titlebagu.html";
    }
  }
}

function updateStage(dt) {
  if (introBannerTimer > 0) introBannerTimer = Math.max(0, introBannerTimer - dt);
  if (isPaused) return;

  if (gameOverSeq.active) {
    updateGameOverSequence(dt);
    return;
  }

  if (isGameOver) return;

  if (endingSeq.active) {
    updateEndingSequence(dt);
    return;
  }

  if (firingActiveTimer > 0) firingActiveTimer = Math.max(0, firingActiveTimer - dt);
  if (player.hitTimer > 0) player.hitTimer = Math.max(0, player.hitTimer - dt);
  if (player.sealTimer > 0) player.sealTimer = Math.max(0, player.sealTimer - dt);
  if (player.invertBannerTimer > 0) player.invertBannerTimer = Math.max(0, player.invertBannerTimer - dt);
  if (player.controlsInverted) {
    player.invertTimer -= dt;
    if (player.invertTimer <= 0) {
      player.invertTimer = 0;
      player.controlsInverted = false;
    }
  }

  if (player.hp <= 0) {
    player.hp = 0;
    startStage6GameOverSequence();
    return;
  }

  clampPlayerToMoveArea();

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (
      b.x - b.r < moveArea.x || b.x + b.r > moveArea.x + moveArea.w ||
      b.y - b.r < moveArea.y || b.y + b.r > moveArea.y + moveArea.h
    ) {
      bullets.splice(i, 1);
    }
  }

  if (typeof handleEnemy6BulletHits === "function") {
    handleEnemy6BulletHits(bullets);
  }

  if (typeof updateEnemyAttacks === "function") {
    updateEnemyAttacks(dt);
  }

  if (player.hp <= 0) {
    player.hp = 0;
    startStage6GameOverSequence();
    return;
  }

  if (enemy.hp <= 0) {
    enemy.hp = 0;
    startEndingSequence();
  }
}

function drawGlitchSlices(intensity = 1, onlyBackground = false) {
  const count = Math.floor(14 * intensity);
  const maxY = onlyBackground ? moveArea.y : canvas.height;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const sy = Math.random() * Math.max(40, maxY);
    const sh = 6 + Math.random() * 28;
    const dx = (Math.random() - 0.5) * 70 * intensity;
    ctx.drawImage(canvas, 0, sy, canvas.width, sh, dx, sy, canvas.width, sh);
    if (i % 3 === 0) {
      ctx.fillStyle = i % 6 === 0 ? "rgba(255, 0, 90, 0.22)" : "rgba(0, 255, 255, 0.22)";
      ctx.fillRect(0, sy, canvas.width, sh);
    }
  }
  ctx.restore();
}

function drawGlitchTextLine(text, cx, cy, sizePx, shiftX = 0, shiftY = 0) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  setGeoFont(sizePx, 900);

  ctx.fillStyle = "rgba(255, 0, 90, 0.85)";
  ctx.fillText(text, cx - 5 + shiftX, cy + shiftY);
  ctx.fillStyle = "rgba(0, 255, 255, 0.85)";
  ctx.fillText(text, cx + 5 - shiftX, cy - shiftY);

  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, cx + shiftX * 0.35, cy);

  const sliceCount = 7;
  const bandH = Math.max(4, Math.floor(sizePx / 6));
  for (let i = 0; i < sliceCount; i++) {
    const sy = cy - sizePx * 0.65 + ((i * 19 + gameOverSeq.sliceSeed * 100) % (sizePx * 1.3));
    const dx = (Math.sin(i * 13.7 + gameOverSeq.sliceSeed * 40) * 26);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, sy, canvas.width, bandH);
    ctx.clip();
    ctx.fillStyle = i % 2 === 0 ? "#ff2a5f" : "#ffffff";
    ctx.fillText(text, cx + dx, cy);
    ctx.restore();
  }
  ctx.restore();
}

function drawGameOverOverlay() {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (gameOverSeq.step === "flood") {
    for (const log of gameOverSeq.logs) {
      ctx.fillStyle = log.color;
      ctx.font = `700 ${log.size}px "Orbitron", monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(log.text, log.x, log.y);
    }
    for (let i = 0; i < 16; i++) {
      const bw = 50 + Math.random() * 240;
      const bh = 4 + Math.random() * 14;
      const bx = Math.random() * canvas.width;
      const by = Math.random() * canvas.height;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255, 0, 90, 0.45)" : "rgba(0, 255, 255, 0.35)";
      ctx.fillRect(bx, by, bw, bh);
    }
  } else {
    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    for (let y = 0; y < canvas.height; y += 6) {
      ctx.fillRect(0, y, canvas.width, 2);
    }

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    drawGlitchTextLine("ERROR", cx, cy - 56, 78, gameOverSeq.jitterX, gameOverSeq.jitterY);
    drawGlitchTextLine("あなたはさくごに敗北した。", cx, cy + 36, 36, -gameOverSeq.jitterX * 0.6, gameOverSeq.jitterY * 0.5);
  }
  ctx.restore();
}

function drawStage() {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (gameOverSeq.active) {
    drawGameOverOverlay();
    return;
  }

  if (isBgVideoReady && bgVideo.readyState >= 2) {
    ctx.drawImage(bgVideo, 0, 0, canvas.width, canvas.height);
  } else if (isBgFallbackLoaded && bgFallbackImg.naturalWidth > 0) {
    ctx.drawImage(bgFallbackImg, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = endingSeq.active && endingSeq.step !== "bg_glitch" ? "#09070d" : "#120d1d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (endingSeq.active && endingSeq.step === "bg_glitch") {
    drawGlitchSlices(1.0, true);
  }

  if (!endingSeq.active) {
    ctx.fillStyle = "rgba(10, 14, 24, 0.55)";
    ctx.fillRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
    ctx.strokeStyle = isOrangeMoveArea ? "#ff9f1c" : "#1da1f2";
    ctx.lineWidth = 4;
    ctx.strokeRect(moveArea.x, moveArea.y, moveArea.w, moveArea.h);

    if (player.controlsInverted) {
      drawGoldSparkleBorder(moveArea.x, moveArea.y, moveArea.w, moveArea.h);
    }

    const barWidth = Math.min(640, canvas.width * 0.65);
    const barHeight = 24;
    const barX = canvas.width / 2 - barWidth / 2;
    const barY = 18;
    ctx.fillStyle = "#dcdcdc";
    ctx.fillRect(barX, barY, barWidth, barHeight);
    ctx.fillStyle = "#2ecc71";
    ctx.fillRect(barX, barY, (barWidth / 2) * Math.max(0, player.hp / MAX_HP), barHeight);
    const eFill = (barWidth / 2) * Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = "#e056fd";
    ctx.fillRect(barX + barWidth - eFill, barY, eFill, barHeight);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(barX, barY, barWidth, barHeight);

    ctx.fillStyle = "#ffd166";
    for (const b of bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (player.invertBannerTimer > 0) {
      const bannerY = isOrangeMoveArea ? Math.max(46, moveArea.y - 104) : Math.max(52, moveArea.y - 54);
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.82)";
      ctx.fillRect(moveArea.x, bannerY, moveArea.w, 42);
      ctx.strokeStyle = "rgba(255, 215, 0, 0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(moveArea.x, bannerY, moveArea.w, 42);
      ctx.fillStyle = "#ffd700";
      setGeoFont(21, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("改竄により操作が反転している…", canvas.width / 2, bannerY + 21);
      ctx.restore();
    }
  } else if (
    endingSeq.step === "enemy_fadein" ||
    endingSeq.step === "line_before" ||
    endingSeq.step === "full_glitch_lines"
  ) {
    const ew = Math.min(360, canvas.width * 0.35);
    const eh = Math.min(360, canvas.height * 0.45);
    const ex = canvas.width / 2 - ew / 2;
    const ey = canvas.height * 0.22;

    ctx.save();
    ctx.globalAlpha = endingSeq.enemyAlpha;
    if (isAfterEnemyLoaded && afterEnemyImg.naturalWidth > 0) {
      ctx.drawImage(afterEnemyImg, ex, ey, ew, eh);
    } else {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.strokeRect(ex, ey, ew, eh);
    }
    ctx.restore();
  }
}

function drawStageOverlay() {
  if (gameOverSeq.active) {
    drawGameOverOverlay();
    return;
  }

  if (endingSeq.active) {
    if (endingSeq.step === "blackout_switch") {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let dialogueText = null;
    if (endingSeq.step === "line_before") {
      dialogueText = DIALOGUES_BEFORE_GLITCH[endingSeq.lineIndex] || "";
    } else if (endingSeq.step === "full_glitch_lines") {
      dialogueText = DIALOGUES_AFTER_GLITCH[endingSeq.lineIndex] || "";
      drawGlitchSlices(endingSeq.glitchIntensity, false);
    }

    if (dialogueText !== null) {
      const boxH = 74;
      const boxY = canvas.height - boxH - 48;
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.84)";
      ctx.fillRect(48, boxY, canvas.width - 96, boxH);
      ctx.strokeStyle = endingSeq.step === "full_glitch_lines" ? "#ff3864" : "#ffe66d";
      ctx.lineWidth = 2;
      ctx.strokeRect(48, boxY, canvas.width - 96, boxH);

      ctx.fillStyle = endingSeq.step === "full_glitch_lines" ? "#ffccd5" : "#ffffff";
      setGeoFont(28, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(dialogueText, canvas.width / 2, boxY + boxH / 2);
      ctx.restore();
    }

    if (endingSeq.step === "final_blackout") {
      const alpha = Math.min(1, 1 - endingSeq.timer / 1.4);
      ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    return;
  }

  if (introBannerTimer > 0 && !isPaused && !isGameOver && !isCleared) {
    const alpha = Math.min(1, introBannerTimer / 0.6);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.fillRect(0, canvas.height / 2 - 70, canvas.width, 140);
    ctx.fillStyle = "#ffffff";
    setGeoFont(36, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("錯誤の魔女", canvas.width / 2, canvas.height / 2 - 22);
    ctx.fillStyle = "#ffd166";
    setGeoFont(24, 700);
    ctx.fillText("えらーに、抗え。", canvas.width / 2, canvas.height / 2 + 24);
    ctx.restore();
  }

  if (isPaused && !isGameOver) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    setGeoFont(40, 700);
    ctx.textAlign = "center";
    ctx.fillText("PAUSE", canvas.width / 2, canvas.height / 2);
  }

  if (isGameOver) {
    drawGameOverOverlay();
  }
}

layoutStage();
applyStage6Background(false);
playBgm(false);