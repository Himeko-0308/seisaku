// ステージ5：背景動画(ループ)・動画＆BGM遷移・第1形態/セリフ24秒/第2形態(HP300)・連打フィナーレ

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const videoEl = document.getElementById("fullscreenVideo");

const mouse = { x: 0, y: 0 };

const CURRENT_STAGE_ID = 5;
const SESSION_CLEAR_KEY = "witch_game_session_cleared_stage";
const LOCAL_BLACK_COUNT_KEY = "witch_game_black_box_count";
const LOCAL_PERMANENT_KEY = "witch_game_permanent_cleared";

const STAGE5_CLEARED_ONCE_KEY = "witch_game_stage5_cleared_once";
const STAGE5_FINALE_ATTEMPTS_KEY = "witch_game_stage5_finale_attempts";
const STAGE5_FINALE_SESSION_SEEN_KEY = "witch_game_stage5_finale_session_seen";

const GEO_FONT = '"Zen Kaku Gothic New", "Jost", "Josefin Sans", "Orbitron", "Hiragino Kaku Gothic ProN", sans-serif';
let geoFontsLoaded = false;
if (typeof document !== "undefined" && document.fonts && document.fonts.load) {
  Promise.all([
    document.fonts.load('700 22px "Zen Kaku Gothic New"', "改竄により操作が反転している…"),
    document.fonts.load('700 32px "Jost"', "FINAL RUSH")
  ]).then(() => {
    geoFontsLoaded = true;
  }).catch(() => {});
}

function setGeoFont(sizePx, weight = 700) {
  const safeWeight = geoFontsLoaded ? Math.min(weight, 700) : Math.min(weight, 700);
  ctx.font = `${safeWeight} ${sizePx}px ${GEO_FONT}`;
  if ("letterSpacing" in ctx) {
    ctx.letterSpacing = "0.06em";
  }
}

// -----------------------------
// 1. BGM・動画・背景動画アセット設定
// -----------------------------
const BGM_SRCS = {
  bgm1: "sekai1.mp3",
  bgm2: "sekai2.mp3",
  bgm3: "sekai3.mp3",
  bgm4: "sekai4.mp3",
  bgm5: "sekai5.mp3",
  bgm6: "sekai6.mp3"
};

const VIDEO_SRCS = {
  intro: "sekai1.mp4",
  phase2: "sekai3.mp4",
  ending: "sekai6.mp4"
};

const BG_VIDEO_PHASE1_SRC = "sekaihito.mp4";
const BG_VIDEO_PHASE2_SRC = "sekai.mp4";

const bgVideo = document.createElement("video");
bgVideo.loop = true;
bgVideo.muted = true;
bgVideo.playsInline = true;
bgVideo.preload = "auto";
let isBgVideoReady = false;
let currentBgVideoSrc = "";
let bgVideoErrorMessage = "";

bgVideo.addEventListener("loadeddata", () => {
  isBgVideoReady = true;
  bgVideoErrorMessage = "";
});

bgVideo.addEventListener("canplay", () => {
  isBgVideoReady = true;
  bgVideoErrorMessage = "";
});

bgVideo.addEventListener("error", () => {
  isBgVideoReady = false;
  const code = bgVideo.error ? bgVideo.error.code : "unknown";
  bgVideoErrorMessage = `BG動画読込失敗 (code:${code}) : ${currentBgVideoSrc}`;
  console.error("BG video error:", currentBgVideoSrc, bgVideo.error);
});

function startBgVideo() {
  if (!bgVideo.src) return;
  bgVideo.play().catch(() => {});
}

function stopBgVideo() {
  bgVideo.pause();
}

function setStageBackgroundVideo(phase2) {
  const target = phase2 ? BG_VIDEO_PHASE2_SRC : BG_VIDEO_PHASE1_SRC;
  if (currentBgVideoSrc !== target) {
    currentBgVideoSrc = target;
    isBgVideoReady = false;
    bgVideoErrorMessage = "";
    bgVideo.pause();
    bgVideo.src = target;
    bgVideo.currentTime = 0;
    bgVideo.load();
    if (!isPaused && !isCleared && !isGameOver && !videoState.playing && !isRedirectingToMenu && !isEndingVideoFinishing) {
      startBgVideo();
    }
  }
}

const bgmAudio = new Audio();
bgmAudio.volume = 0.5;
let currentBgmKey = null;
let bgmLoopEnabled = false;
let pendingUserAudioStart = false;

function playBgm(key, loop = true, forceRestart = false) {
  const src = BGM_SRCS[key];
  if (!src) return;
  bgmLoopEnabled = loop;
  bgmAudio.loop = loop;

  const isSameKey = currentBgmKey === key && bgmAudio.src.indexOf(src) !== -1;
  if (!isSameKey || forceRestart || bgmAudio.paused) {
    currentBgmKey = key;
    bgmAudio.pause();
    bgmAudio.src = src;
    bgmAudio.currentTime = 0;
    bgmAudio.load();
  }

  bgmAudio.play().then(() => {
    pendingUserAudioStart = false;
  }).catch(() => {
    pendingUserAudioStart = true;
  });
}

function stopBgm() {
  bgmAudio.pause();
  bgmAudio.currentTime = 0;
  currentBgmKey = null;
}

function canSkipVideoWithEnter() {
  return (
    localStorage.getItem(STAGE5_CLEARED_ONCE_KEY) === "true" ||
    localStorage.getItem(LOCAL_PERMANENT_KEY) === "true" ||
    (parseInt(localStorage.getItem(LOCAL_BLACK_COUNT_KEY) || "0", 10) || 0) >= 6
  );
}

function unlockAudioOnInteraction() {
  if (pendingUserAudioStart && currentBgmKey) {
    playBgm(currentBgmKey, bgmLoopEnabled);
  }
  if (videoEl && videoEl.style.display === "block" && videoEl.paused) {
    videoEl.play().catch(() => {});
  }
  if (!isPaused && !isCleared && !isGameOver && !videoState.playing && !isRedirectingToMenu && !isEndingVideoFinishing) {
    startBgVideo();
  }
}
window.addEventListener("pointerdown", unlockAudioOnInteraction);
window.addEventListener("keydown", unlockAudioOnInteraction);

let videoState = {
  playing: false,
  mode: null,
  onEnded: null
};

function isVideoPlaying() {
  return videoState.playing;
}

function finishFullscreenVideo(expectedMode = null) {
  if (!videoState.playing) return;
  if (expectedMode && videoState.mode !== expectedMode) return;
  videoEl.onended = null;
  videoEl.onerror = null;
  videoEl.pause();
  videoEl.muted = false;
  videoEl.style.display = "none";
  videoState.playing = false;
  videoState.mode = null;
  const cb = videoState.onEnded;
  videoState.onEnded = null;
  if (typeof cb === "function") cb();
}

function playFullscreenVideo(mode, onEnded) {
  stopBgVideo();
  const src = VIDEO_SRCS[mode];
  videoState.playing = true;
  videoState.mode = mode;
  videoState.onEnded = onEnded;

  videoEl.style.display = "block";
  videoEl.loop = false;
  videoEl.muted = mode === "ending";
  videoEl.src = src;
  videoEl.currentTime = 0;

  videoEl.onended = () => finishFullscreenVideo(mode);
  videoEl.onerror = () => finishFullscreenVideo(mode);

  videoEl.play().catch(() => {});
}

// -----------------------------
// 2. ステージ状態・HP・セリフ・フィナーレ
// -----------------------------
const DIALOGUE_LINES = [
  "よくも、よくもやってくれたな",
  "許さない。お前のような凡人風情が、",
  "この私の計画を邪魔しようとは！",
  "お前のような世界の一端に過ぎぬ存在が、",
  "世界を超越するなどならない！ならないのだ！"
];
const DIALOGUE_TOTAL_DURATION = 24.0;

const TITLE_BANNER_DURATION = 2.4;
let introBannerTimer = 0;
let phase2BannerTimer = 0;

let isPaused = false;
let isCleared = false;
let isGameOver = false;
let clearTimer = 0;
let isRedirectingToMenu = false;
let isEndingVideoFinishing = false;

let battlePhase = 1;
let transitionLock = false;
let isDialoguePhase = false;
let dialogueTimer = 0;
let isOrangeMoveArea = false;

let firingActiveTimer = 0;
const FIRING_ACTIVE_HOLD = 0.25;

const WHITE_FADE_DURATION = 1.15;
let whiteFadeTimer = 0;

function triggerWhiteFadeIn(duration = WHITE_FADE_DURATION) {
  whiteFadeTimer = Math.max(whiteFadeTimer, duration);
}

const FINALE_TOTAL_DURATION = 5.0;
const FINALE_ROUND_DURATION = 5.0;
const FINALE_TARGET_HITS_NORMAL = 40;
const FINALE_TARGET_HITS_FIRST_TRY = 10000;
const FINALE_KEY_POOL = [
  { code: "KeyZ", label: "Z" },
  { code: "KeyX", label: "X" },
  { code: "KeyC", label: "C" },
  { code: "KeyJ", label: "J" },
  { code: "KeyK", label: "K" },
  { code: "KeyL", label: "L" },
  { code: "Space", label: "SPACE" },
  { code: "Enter", label: "ENTER" }
];

const finaleState = {
  active: false,
  totalTimer: FINALE_TOTAL_DURATION,
  roundIndex: 0,
  roundTimer: FINALE_ROUND_DURATION,
  hits: 0,
  targetHits: FINALE_TARGET_HITS_FIRST_TRY,
  pair: [],
  roundActive: false,
  betweenTimer: 0,
  blackoutTimer: 0,
  statusText: ""
};

function isFinaleActive() {
  return (
    finaleState.active &&
    !isCleared &&
    !isEndingVideoFinishing &&
    !isRedirectingToMenu &&
    !videoState.playing
  );
}

const moveArea = { x: 0, y: 0, w: 0, h: 0 };

const enemy = {
  x: 0,
  y: 0,
  w: 380,
  h: 220,
  hp: 100,
  maxHp: 100
};

const bullets = [];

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
  const glowPulse = 0.22 + 0.14 * Math.sin(now * 9);
  ctx.strokeStyle = `rgba(255, 223, 70, ${0.75 + 0.25 * Math.sin(now * 12)})`;
  ctx.lineWidth = 4;
  ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);

  ctx.strokeStyle = `rgba(255, 255, 220, ${glowPulse})`;
  ctx.lineWidth = 10;
  ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);

  for (let i = 0; i < count; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const speed = i % 2 === 0 ? 0.14 : 0.09;
    const t = (((i / count) + now * speed * dir) % 1 + 1) % 1;
    let dist = t * perimeter;
    let px = x;
    let py = y;

    if (dist <= w) {
      px = x + dist;
      py = y;
    } else if (dist <= w + h) {
      px = x + w;
      py = y + (dist - w);
    } else if (dist <= w * 2 + h) {
      px = x + w - (dist - (w + h));
      py = y + h;
    } else {
      px = x;
      py = y + h - (dist - (w * 2 + h));
    }

    const pulse = 0.5 + 0.5 * Math.sin(now * 14 + i * 2.1);
    const alpha = Math.min(1, 0.35 + pulse * 0.75);
    const color = i % 4 === 0 ? "#ffffff" : (i % 2 === 0 ? "#ffd700" : "#ff9f1c");

    if (i % 4 === 0) {
      drawSparkleStar(px, py, 6 + pulse * 7, 1.5, color, alpha);
    } else {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + pulse * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function layoutStage() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const marginX = Math.max(24, Math.min(80, canvas.width * 0.08));
  moveArea.x = marginX;
  moveArea.w = Math.max(240, canvas.width - marginX * 2);

  const desiredY = Math.max(220, canvas.height * 0.44);
  const maxAllowedY = Math.max(120, canvas.height - 180);
  moveArea.y = Math.min(desiredY, maxAllowedY);
  moveArea.h = Math.max(160, canvas.height - moveArea.y - 28);

  enemy.w = Math.min(420, moveArea.w * 0.5);
  enemy.h = Math.min(200, Math.max(90, moveArea.y - 84));
  enemy.x = canvas.width / 2 - enemy.w / 2;
  enemy.y = 56;

  if (typeof player !== "undefined") {
    clampPlayerToMoveArea();
  }
}

function clampPlayerToMoveArea() {
  if (typeof player === "undefined" || moveArea.w <= 0 || moveArea.h <= 0) return;

  if (player.x < moveArea.x) {
    player.x = moveArea.x;
    player.vx = 0;
  }
  if (player.x + player.w > moveArea.x + moveArea.w) {
    player.x = moveArea.x + moveArea.w - player.w;
    player.vx = 0;
  }
  if (player.y < moveArea.y) {
    player.y = moveArea.y;
    if (player.gravityMode && player.gravityDir === -1) {
      player.vy = 0;
      player.onGround = true;
    } else {
      player.vy = 0;
    }
  }
  if (player.y + player.h > moveArea.y + moveArea.h) {
    player.y = moveArea.y + moveArea.h - player.h;
    if (player.gravityMode && player.gravityDir === 1) {
      player.vy = 0;
      player.onGround = true;
    } else {
      player.vy = 0;
    }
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

function recordClearedStage(stageId) {
  localStorage.setItem(STAGE5_CLEARED_ONCE_KEY, "true");
  if (localStorage.getItem(LOCAL_PERMANENT_KEY) === "true") return;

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

function triggerGameOver() {
  if (isGameOver || isCleared || isRedirectingToMenu) return;
  isGameOver = true;
  isPaused = false;
  finaleState.active = false;
  finaleState.roundActive = false;
  stopBgVideo();
  stopBgm();
}

function triggerStageClear() {
  if (isCleared || isGameOver || isRedirectingToMenu) return;
  isCleared = true;
  isEndingVideoFinishing = true;
  finaleState.active = false;
  finaleState.roundActive = false;
  finaleState.betweenTimer = 0;
  isRedirectingToMenu = true;
  clearTimer = 0;
  recordClearedStage(CURRENT_STAGE_ID);
  stopBgVideo();
  stopBgm();
  window.location.href = "mainmenu.html";
}

function pickTwoRandomKeys() {
  const copy = FINALE_KEY_POOL.slice();
  const a = copy.splice(Math.floor(Math.random() * copy.length), 1)[0];
  const b = copy[Math.floor(Math.random() * copy.length)];
  return [a, b];
}

function startFinaleRound(index) {
  finaleState.roundIndex = index;
  finaleState.roundTimer = FINALE_ROUND_DURATION;
  finaleState.hits = 0;
  finaleState.pair = pickTwoRandomKeys();
  finaleState.roundActive = true;
  finaleState.statusText = `5秒で${finaleState.targetHits}回以上連打！（マウス不可）`;
}

function startFinaleSequence() {
  if (finaleState.active || transitionLock || isEndingVideoFinishing || isCleared) return;
  transitionLock = true;
  enemy.hp = 1;
  isOrangeMoveArea = false;
  firingActiveTimer = 0;
  player.gravityMode = false;
  player.controlsInverted = false;
  player.invertTimer = 0;
  player.invertBannerTimer = 0;
  player.sealTimer = 0;
  player.watchInvincible = false;

  if (typeof resetEnemyAttacks === "function") {
    resetEnemyAttacks();
  }

  // このセッションで初のフィナーレなら必ず 10000 回
  const seenInSession = sessionStorage.getItem(STAGE5_FINALE_SESSION_SEEN_KEY) === "true";
  const targetHits = !seenInSession ? FINALE_TARGET_HITS_FIRST_TRY : FINALE_TARGET_HITS_NORMAL;
  sessionStorage.setItem(STAGE5_FINALE_SESSION_SEEN_KEY, "true");

  const prevAttempts = parseInt(localStorage.getItem(STAGE5_FINALE_ATTEMPTS_KEY) || "0", 10) || 0;
  localStorage.setItem(STAGE5_FINALE_ATTEMPTS_KEY, String(prevAttempts + 1));

  playBgm("bgm6", true, true);
  finaleState.active = true;
  finaleState.targetHits = targetHits;
  finaleState.totalTimer = FINALE_TOTAL_DURATION;
  finaleState.blackoutTimer = 0;
  finaleState.betweenTimer = 0;
  startFinaleRound(0);
}

function startPhase2Transition() {
  if (transitionLock) return;
  transitionLock = true;
  bullets.length = 0;
  isOrangeMoveArea = false;
  firingActiveTimer = 0;
  player.gravityMode = false;
  player.controlsInverted = false;
  player.invertTimer = 0;
  player.invertBannerTimer = 0;
  player.sealTimer = 0;
  player.watchInvincible = false;

  if (typeof resetEnemyAttacks === "function") {
    resetEnemyAttacks();
  }

  playBgm("bgm3", false, true);
  playFullscreenVideo("phase2", () => {
    setStageBackgroundVideo(true);
    playBgm("bgm4", false, true);
    isDialoguePhase = true;
    dialogueTimer = DIALOGUE_TOTAL_DURATION;
    phase2BannerTimer = TITLE_BANNER_DURATION;
    triggerWhiteFadeIn();
  });
}

function resetStage() {
  sessionStorage.removeItem(STAGE5_FINALE_SESSION_SEEN_KEY);

  isPaused = false;
  isCleared = false;
  isGameOver = false;
  isRedirectingToMenu = false;
  isEndingVideoFinishing = false;
  clearTimer = 0;
  battlePhase = 1;
  transitionLock = false;
  isDialoguePhase = false;
  dialogueTimer = 0;
  introBannerTimer = TITLE_BANNER_DURATION;
  phase2BannerTimer = 0;
  isOrangeMoveArea = false;
  firingActiveTimer = 0;
  whiteFadeTimer = 0;
  finaleState.active = false;
  finaleState.roundActive = false;
  finaleState.betweenTimer = 0;
  finaleState.totalTimer = FINALE_TOTAL_DURATION;
  finaleState.targetHits = FINALE_TARGET_HITS_FIRST_TRY;

  bullets.length = 0;
  currentBgVideoSrc = "";
  setStageBackgroundVideo(false);
  layoutStage();

  if (typeof applyEnemyHpForPhase === "function") {
    applyEnemyHpForPhase(1, true);
  } else {
    enemy.maxHp = 100;
    enemy.hp = 100;
  }

  if (typeof resetPlayer === "function") resetPlayer();
  player.x = moveArea.x + moveArea.w * 0.25;
  player.y = moveArea.y + moveArea.h * 0.5;

  if (typeof resetEnemyAttacks === "function") resetEnemyAttacks();

  playBgm("bgm1", false, true);
  playFullscreenVideo("intro", () => {
    setStageBackgroundVideo(false);
    playBgm("bgm2", true, true);
    introBannerTimer = TITLE_BANNER_DURATION;
    triggerWhiteFadeIn();
  });
}

document.addEventListener("keydown", (e) => {
  if (videoState.playing) {
    if ((e.code === "Enter" || e.code === "NumpadEnter") && canSkipVideoWithEnter()) {
      e.preventDefault();
      finishFullscreenVideo();
    }
    return;
  }

  if (finaleState.active && finaleState.roundActive) {
    if (finaleState.pair.some((k) => k.code === e.code)) {
      finaleState.hits += 1;
    }
    return;
  }

  if (e.code === "Escape" && !isCleared && !isGameOver) {
    isPaused = !isPaused;
    if (isPaused) stopBgVideo();
    else startBgVideo();
    return;
  }

  if (isGameOver && (e.code === "Enter" || e.code === "NumpadEnter")) {
    stopBgVideo();
    stopBgm();
    window.location.href = "mainmenu.html";
    return;
  }

  if (!isPaused && !isCleared && !isGameOver && !isDialoguePhase) {
    if (typeof handleEnemy5KeyDown === "function") {
      handleEnemy5KeyDown(e);
    }
  }
});

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

canvas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || isPaused || isCleared || isGameOver || videoState.playing || isDialoguePhase || isEndingVideoFinishing) {
    return;
  }
  // フィナーレ中はマウスクリック非対応
  if (finaleState.active) return;

  if (typeof player !== "undefined" && player.sealTimer > 0) {
    return;
  }

  firingActiveTimer = FIRING_ACTIVE_HOLD;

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
});

window.addEventListener("resize", layoutStage);

function updateFinale(dt) {
  if (isEndingVideoFinishing || isRedirectingToMenu || isCleared) return;

  if (finaleState.blackoutTimer > 0) {
    finaleState.blackoutTimer = Math.max(0, finaleState.blackoutTimer - dt);
  }

  finaleState.totalTimer = Math.max(0, finaleState.totalTimer - dt);
  finaleState.roundTimer = finaleState.totalTimer;

  if (finaleState.roundActive && finaleState.hits >= finaleState.targetHits) {
    finaleState.roundActive = false;
    finaleState.active = false;
    isEndingVideoFinishing = true;
    playBgm("bgm6", true, false);
    playFullscreenVideo("ending", () => {
      triggerStageClear();
    });
    return;
  }

  if (finaleState.totalTimer <= 0) {
    // 失敗：HP100にして第2形態の戦闘画面へ戻す
    finaleState.roundActive = false;
    finaleState.active = false;
    finaleState.blackoutTimer = 0;
    enemy.maxHp = 100;
    enemy.hp = 100;
    battlePhase = 2;
    transitionLock = false;
    setStageBackgroundVideo(true);
    playBgm("bgm5", true, true);
    if (typeof resetEnemyAttacks === "function") resetEnemyAttacks();
    triggerWhiteFadeIn();
  }
}

function updateStage(dt) {
  if (introBannerTimer > 0) introBannerTimer = Math.max(0, introBannerTimer - dt);
  if (phase2BannerTimer > 0) phase2BannerTimer = Math.max(0, phase2BannerTimer - dt);
  if (whiteFadeTimer > 0) whiteFadeTimer = Math.max(0, whiteFadeTimer - dt);
  if (finaleState.blackoutTimer > 0) finaleState.blackoutTimer = Math.max(0, finaleState.blackoutTimer - dt);
  if (firingActiveTimer > 0) firingActiveTimer = Math.max(0, firingActiveTimer - dt);

  if (videoState.playing || isPaused || isGameOver || isRedirectingToMenu || isEndingVideoFinishing) return;
  if (isCleared) return;

  if (finaleState.active) {
    updateFinale(dt);
    return;
  }

  if (isDialoguePhase) {
    dialogueTimer -= dt;
    if (dialogueTimer <= 0) {
      isDialoguePhase = false;
      battlePhase = 2;
      transitionLock = false;
      if (typeof applyEnemyHpForPhase === "function") {
        applyEnemyHpForPhase(2, true);
      } else {
        enemy.maxHp = 300;
        enemy.hp = 300;
      }
      playBgm("bgm5", true, true);
      if (typeof resetEnemyAttacks === "function") resetEnemyAttacks();
    }
    return;
  }

  if (player.hp <= 0) {
    player.hp = 0;
    triggerGameOver();
    return;
  }

  clampPlayerToMoveArea();

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;

    const outOfArea =
      b.x - b.r < moveArea.x ||
      b.x + b.r > moveArea.x + moveArea.w ||
      b.y - b.r < moveArea.y ||
      b.y + b.r > moveArea.y + moveArea.h;

    if (outOfArea) {
      bullets.splice(i, 1);
      continue;
    }

    if (typeof tryHitDanmakuCubeBullet === "function" && tryHitDanmakuCubeBullet(b)) {
      bullets.splice(i, 1);
      enemy.hp = Math.max(0, enemy.hp - 1);
      continue;
    }

    if (
      b.x + b.r > enemy.x &&
      b.x - b.r < enemy.x + enemy.w &&
      b.y + b.r > enemy.y &&
      b.y - b.r < enemy.y + enemy.h
    ) {
      bullets.splice(i, 1);
      enemy.hp = Math.max(0, enemy.hp - 5);
    }
  }

  if (typeof updateEnemyAttacks === "function") {
    updateEnemyAttacks(dt);
  }

  if (enemy.hp <= 0) {
    if (battlePhase === 1) {
      enemy.hp = 0;
      startPhase2Transition();
    } else if (battlePhase === 2) {
      startFinaleSequence();
    }
  }

  if (player.hp <= 0) {
    player.hp = 0;
    triggerGameOver();
  }
}

function drawStage() {
  if (videoState.playing || isRedirectingToMenu || isEndingVideoFinishing || isCleared) return;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (isBgVideoReady && bgVideo.readyState >= 2) {
    ctx.drawImage(bgVideo, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = battlePhase === 2 ? "#1e0d24" : "#0b101b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (bgVideoErrorMessage) {
      ctx.fillStyle = "#ff5a5f";
      ctx.font = "bold 16px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(bgVideoErrorMessage, 24, canvas.height - 28);
    }
  }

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

  const pRatio = Math.max(0, player.hp / MAX_HP);
  ctx.fillStyle = "#2ecc71";
  ctx.fillRect(barX, barY, (barWidth / 2) * pRatio, barHeight);

  const eRatio = Math.max(0, enemy.hp / enemy.maxHp);
  ctx.fillStyle = battlePhase === 2 ? "#e056fd" : "#e74c3c";
  const eFill = (barWidth / 2) * eRatio;
  ctx.fillRect(barX + barWidth - eFill, barY, eFill, barHeight);

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.strokeRect(barX, barY, barWidth, barHeight);

  ctx.save();
  ctx.font = "bold 13px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ffffff";
  const hpText = `P:${player.hp}/${MAX_HP}  E:${enemy.hp}/${enemy.maxHp} (Phase ${battlePhase})`;
  ctx.strokeText(hpText, barX + barWidth / 2, barY + barHeight / 2);
  ctx.fillStyle = "#111111";
  ctx.fillText(hpText, barX + barWidth / 2, barY + barHeight / 2);
  ctx.restore();

  ctx.fillStyle = "#ffd166";
  for (const b of bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!isDialoguePhase && player.invertBannerTimer > 0) {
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

  if (isDialoguePhase) {
    const elapsed = DIALOGUE_TOTAL_DURATION - dialogueTimer;
    const perLine = DIALOGUE_TOTAL_DURATION / DIALOGUE_LINES.length;
    const idx = Math.min(DIALOGUE_LINES.length - 1, Math.floor(elapsed / perLine));
    ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
    ctx.fillRect(moveArea.x, moveArea.y - 54, moveArea.w, 44);
    ctx.fillStyle = "#ffe66d";
    setGeoFont(22, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(DIALOGUE_LINES[idx], canvas.width / 2, moveArea.y - 32);
  }
}

function drawStageOverlay() {
  if (videoState.playing || isRedirectingToMenu || isEndingVideoFinishing || isCleared) return;

  if (finaleState.active) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.86)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#ffd166";
    setGeoFont(28, 700);
    ctx.textAlign = "center";
    ctx.fillText(`FINAL RUSH  残り ${finaleState.totalTimer.toFixed(1)}s`, canvas.width / 2, 90);

    ctx.fillStyle = "#ffffff";
    setGeoFont(22, 700);
    ctx.fillText(finaleState.statusText, canvas.width / 2, 145);

    if (finaleState.roundActive && finaleState.pair.length === 2) {
      const labels = finaleState.pair.map((k) => k.label);
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = 3;
      ctx.strokeRect(canvas.width / 2 - 190, 210, 170, 110);
      ctx.strokeRect(canvas.width / 2 + 20, 210, 170, 110);

      ctx.fillStyle = "#ffffff";
      setGeoFont(36, 700);
      ctx.fillText(labels[0], canvas.width / 2 - 105, 265);
      ctx.fillText(labels[1], canvas.width / 2 + 105, 265);

      ctx.fillStyle = "#2ecc71";
      setGeoFont(32, 700);
      ctx.fillText(`${finaleState.hits} / ${finaleState.targetHits} 回`, canvas.width / 2, 390);
      ctx.fillStyle = "#ff5a5f";
      setGeoFont(22, 700);
      ctx.fillText(`残り時間: ${finaleState.roundTimer.toFixed(1)}s`, canvas.width / 2, 435);
    }
    return;
  }

  if (finaleState.blackoutTimer > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(1, finaleState.blackoutTimer)})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (isPaused && !isGameOver && !isCleared) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    setGeoFont(40, 700);
    ctx.textAlign = "center";
    ctx.fillText("PAUSE", canvas.width / 2, canvas.height / 2 - 16);
    setGeoFont(20, 700);
    ctx.fillText("Esc で再開", canvas.width / 2, canvas.height / 2 + 28);
  }

  if (isGameOver) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ff5a5f";
    setGeoFont(42, 700);
    ctx.textAlign = "center";
    ctx.fillText("あなたはせかいに敗北した。", canvas.width / 2, canvas.height / 2 - 16);
    ctx.fillStyle = "#ffffff";
    setGeoFont(20, 700);
    ctx.fillText("Enter でメインメニューへ", canvas.width / 2, canvas.height / 2 + 28);
  }

  if (!isPaused && !isGameOver && !isCleared && introBannerTimer > 0) {
    const alpha = Math.min(1, introBannerTimer / 0.6);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.fillRect(0, canvas.height / 2 - 70, canvas.width, 140);
    ctx.fillStyle = "#ffffff";
    setGeoFont(36, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("世界の魔女", canvas.width / 2, canvas.height / 2 - 22);
    ctx.fillStyle = "#ffd166";
    setGeoFont(24, 700);
    ctx.fillText("せかいに、抗え。", canvas.width / 2, canvas.height / 2 + 24);
    ctx.restore();
  }

  if (!isPaused && !isGameOver && !isCleared && phase2BannerTimer > 0) {
    const alpha = Math.min(1, phase2BannerTimer / 0.6);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.fillRect(0, canvas.height / 2 - 70, canvas.width, 140);
    ctx.fillStyle = "#ffffff";
    setGeoFont(36, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("世界の魔女・改", canvas.width / 2, canvas.height / 2 - 22);
    ctx.fillStyle = "#ffd166";
    setGeoFont(24, 700);
    ctx.fillText("せかいを、止めろ。", canvas.width / 2, canvas.height / 2 + 24);
    ctx.restore();
  }

  if (whiteFadeTimer > 0) {
    const alpha = Math.max(0, Math.min(1, whiteFadeTimer / WHITE_FADE_DURATION));
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
}