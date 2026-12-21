// ステージ：背景・白い四角（左から順）・床・当たり判定・進行度保存・黒い四角・画面遷移

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const floor = { y: 0 };
const mouse = { x: 0, y: 0 };

// -----------------------------
// 背景・BGM設定（通常 / 黒い四角解放中）
// -----------------------------
const NORMAL_BG_SRC = "menu.png";
const BLACK_BG_SRC = "bagumenu.png"; // 黒い四角解放中の背景画像パスに変更してください

const NORMAL_BGM_SRC = "menu.mp3";
const BLACK_BGM_SRC = "bagu.mp3"; // 黒い四角解放中のBGMパスに変更してください

const stageBgImage = new Image();
stageBgImage.src = NORMAL_BG_SRC;
let isStageBgLoaded = false;
let currentBgSrc = NORMAL_BG_SRC;
stageBgImage.onload = () => {
  isStageBgLoaded = true;
};
stageBgImage.onerror = () => {
  isStageBgLoaded = false;
};

const bgm = new Audio(NORMAL_BGM_SRC);
bgm.loop = true;
bgm.volume = 0.5;
let currentBgmSrc = NORMAL_BGM_SRC;
let hasUserInteracted = false;

function playBgm() {
  bgm.play().catch(() => {
    // ブラウザの自動再生制限でブロックされた場合は、最初の操作時に再試行する
  });
}

function stopBgm() {
  bgm.pause();
  bgm.currentTime = 0;
}

function applyBlackStageTheme(isBlackUnlocked) {
  const targetBgSrc = isBlackUnlocked ? BLACK_BG_SRC : NORMAL_BG_SRC;
  if (currentBgSrc !== targetBgSrc) {
    currentBgSrc = targetBgSrc;
    isStageBgLoaded = false;
    stageBgImage.src = targetBgSrc;
  }

  const targetBgmSrc = isBlackUnlocked ? BLACK_BGM_SRC : NORMAL_BGM_SRC;
  if (currentBgmSrc !== targetBgmSrc) {
    currentBgmSrc = targetBgmSrc;
    const wasPlaying = !bgm.paused;
    bgm.pause();
    bgm.src = targetBgmSrc;
    bgm.currentTime = 0;
    bgm.load();
    if (wasPlaying || hasUserInteracted) {
      playBgm();
    }
  }
}

playBgm();
window.addEventListener("keydown", () => {
  hasUserInteracted = true;
  playBgm();
}, { once: true });
window.addEventListener("pointerdown", () => {
  hasUserInteracted = true;
  playBgm();
}, { once: true });

// -----------------------------
// クリア記録・6回目以降の永続化管理
// -----------------------------
const SESSION_CLEAR_KEY = "witch_game_session_cleared_stage";   // ブラウザを閉じるとリセットされる進行度 (0〜5)
const LOCAL_BLACK_COUNT_KEY = "witch_game_black_box_count";     // 黒い四角が出現した累積回数
const LOCAL_PERMANENT_KEY = "witch_game_permanent_cleared";     // 6回目以降 true になりリセットされなくなる
const SESSION_BLACK_COUNTED_KEY = "witch_game_black_counted_this_session";

// 現在のクリア済みステージ数（0〜5）を取得
function getClearedStageCount() {
  const isPermanent = localStorage.getItem(LOCAL_PERMANENT_KEY) === "true";
  if (isPermanent) {
    return 5;
  }
  const val = parseInt(sessionStorage.getItem(SESSION_CLEAR_KEY) || "0", 10);
  return isNaN(val) ? 0 : Math.max(0, Math.min(5, val));
}

// ステージクリア時にバトル画面側から呼び出す関数（例: recordStageClear(1)）
function recordStageClear(stageId) {
  const current = getClearedStageCount();
  if (stageId > current) {
    const nextCount = Math.min(5, stageId);
    sessionStorage.setItem(SESSION_CLEAR_KEY, String(nextCount));

    // 全5ステージクリア達成時に黒い四角の出現回数をカウント
    if (nextCount === 5 && localStorage.getItem(LOCAL_PERMANENT_KEY) !== "true") {
      const prevAppear = parseInt(localStorage.getItem(LOCAL_BLACK_COUNT_KEY) || "0", 10) || 0;
      const newAppear = prevAppear + 1;
      localStorage.setItem(LOCAL_BLACK_COUNT_KEY, String(newAppear));
      sessionStorage.setItem(SESSION_BLACK_COUNTED_KEY, "true");

      // 6回目以降はクリア判定をリセットしない
      if (newAppear >= 6) {
        localStorage.setItem(LOCAL_PERMANENT_KEY, "true");
      }
    }
  }
}

// クリア判定・黒い四角カウントを0へリセット
function resetClearProgress() {
  sessionStorage.removeItem(SESSION_CLEAR_KEY);
  sessionStorage.removeItem(SESSION_BLACK_COUNTED_KEY);
  localStorage.setItem(LOCAL_BLACK_COUNT_KEY, "0");
  localStorage.removeItem(LOCAL_PERMANENT_KEY);

  for (const spot of spots) {
    spot.active = false;
    spot.unlocked = spot.id === 1;
  }
  finalBlackSpot.visible = false;
  finalBlackSpot.active = false;

  applyBlackStageTheme(false);
}

// 画面を開いた時点で既に全クリア状態だった場合の初回カウント補正（直遷移対策）
(function syncBlackBoxAppearanceOnLoad() {
  if (localStorage.getItem(LOCAL_PERMANENT_KEY) === "true") return;
  const cleared = parseInt(sessionStorage.getItem(SESSION_CLEAR_KEY) || "0", 10) || 0;
  // セッション内でまだカウント未加算かつ5クリア済みの場合は記録
  const countedFlag = sessionStorage.getItem(SESSION_BLACK_COUNTED_KEY);
  if (cleared >= 5 && countedFlag !== "true") {
    sessionStorage.setItem(SESSION_BLACK_COUNTED_KEY, "true");
    const prevAppear = parseInt(localStorage.getItem(LOCAL_BLACK_COUNT_KEY) || "0", 10) || 0;
    const newAppear = prevAppear + 1;
    localStorage.setItem(LOCAL_BLACK_COUNT_KEY, String(newAppear));
    if (newAppear >= 6) {
      localStorage.setItem(LOCAL_PERMANENT_KEY, "true");
    }
  }
})();

// 左の四角から順番に「表示する文面（text）」と「飛ぶHTML先（url）」を設定
const spots = [
  {
    id: 1,
    text: "１：「試練の魔女」\nルールに、従え。",
    rx: 0.17,
    ry: 0.24,
    w: 180,
    h: 110,
    url: "battle1.html",
    active: false,
    unlocked: true
  },
  {
    id: 2,
    text: "２：「儀礼の魔女」\nしきたりに、抗え。",
    rx: 0.34,
    ry: 0.56,
    w: 180,
    h: 110,
    url: "battle2.html",
    active: false,
    unlocked: false
  },
  {
    id: 3,
    text: "３：「道化の魔女」\nてじなに、抗え。",
    rx: 0.50,
    ry: 0.24,
    w: 180,
    h: 110,
    url: "battle3.html",
    active: false,
    unlocked: false
  },
  {
    id: 4,
    text: "４：「自己の魔女」\nおのれに、抗え。",
    rx: 0.67,
    ry: 0.56,
    w: 180,
    h: 110,
    url: "battle4.html",
    active: false,
    unlocked: false
  },
  {
    id: 5,
    text: "５：「世界の魔女」\nせかいに、抗え。",
    rx: 0.83,
    ry: 0.24,
    w: 180,
    h: 110,
    url: "battle5.html",
    active: false,
    unlocked: false
  }
];

// 全ステージクリア後に画面中央に現れる「黒い四角」の設定
const finalBlackSpot = {
  text: "「???の魔女」\n???に抗え。",
  rx: 0.50,
  ry: 0.50,
  w: 210,
  h: 120,
  url: "battle6.html", // 移動先のHTMLファイル名に変更してください
  visible: false,
  active: false
};

// Deleteキーでクリア判定とカウントをリセット
window.addEventListener("keydown", (e) => {
  if (e.code === "Delete" || e.key === "Delete") {
    e.preventDefault();
    resetClearProgress();
  }
});

// 各四角の現在ピクセル座標を返す
function getSpotRect(spot) {
  const w = spot.w;
  const h = spot.h;
  const x = canvas.width * spot.rx - w / 2;
  const y = canvas.height * spot.ry - h / 2;
  return { x, y, w, h };
}

// 画面いっぱいにキャンバスサイズを合わせる
function resizeStage() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  floor.y = canvas.height - 40;
}

// マウス座標の更新
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
});

window.addEventListener("resize", resizeStage);

// ステージの更新処理
function updateStage() {
  let canClickSpot = false;
  const clearedCount = getClearedStageCount();

  // 全ステージ（5つ）クリア後、画面中央に黒い四角を出現させる
  finalBlackSpot.visible = clearedCount >= spots.length;
  applyBlackStageTheme(finalBlackSpot.visible);

  const pcx = player.x + player.w / 2;
  const pcy = player.y + player.h / 2;

  // 1〜5番のステージ解放判定と接触判定
  for (const spot of spots) {
    // 左から順番にクリアしていなければ進めない（id:1は常に解放、id:2は1クリア後…）
    spot.unlocked = spot.id <= clearedCount + 1;

    if (!spot.unlocked) {
      spot.active = false;
      continue;
    }

    const r = getSpotRect(spot);
    spot.active = pcx >= r.x && pcx <= r.x + r.w && pcy >= r.y && pcy <= r.y + r.h;

    if (spot.active) {
      const isMouseOver =
        mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h;
      if (isMouseOver) {
        canClickSpot = true;
      }
    }
  }

  if (finalBlackSpot.visible) {
    const fr = getSpotRect(finalBlackSpot);
    finalBlackSpot.active =
      pcx >= fr.x && pcx <= fr.x + fr.w && pcy >= fr.y && pcy <= fr.y + fr.h;

    if (finalBlackSpot.active) {
      const isMouseOverFinal =
        mouse.x >= fr.x &&
        mouse.x <= fr.x + fr.w &&
        mouse.y >= fr.y &&
        mouse.y <= fr.y + fr.h;
      if (isMouseOverFinal) {
        canClickSpot = true;
      }
    }
  } else {
    finalBlackSpot.active = false;
  }

  canvas.style.cursor = canClickSpot ? "pointer" : "default";
}

// 複数行テキストを四角の中央に描画するヘルパー関数
function drawMultilineText(text, centerX, centerY, lineHeight) {
  const lines = text.split("\n");
  const totalHeight = (lines.length - 1) * lineHeight;
  const startY = centerY - totalHeight / 2;

  lines.forEach((line, index) => {
    ctx.fillText(line, centerX, startY + index * lineHeight);
  });
}

// ステージの描画処理
function drawStage() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 背景
  if (isStageBgLoaded) {
    ctx.drawImage(stageBgImage, 0, 0, canvas.width, canvas.height);
  } else if (finalBlackSpot.visible) {
    ctx.fillStyle = "#0b0b10";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = "#d3d3d3";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 20;
    ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

    ctx.fillStyle = "#000000";
    ctx.font = "bold 44px sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText("画像", canvas.width - 36, floor.y - 16);
  }

  // 床の描画
  ctx.fillStyle = "#888888";
  ctx.fillRect(0, floor.y, canvas.width, canvas.height - floor.y);

  const clearedCount = getClearedStageCount();

  // 白い四角と文章の描画（1〜5）
  for (const spot of spots) {
    const r = getSpotRect(spot);

    if (spot.unlocked) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(r.x, r.y, r.w, r.h);

      // クリア済みマーク（任意表示）
      if (spot.id <= clearedCount) {
        ctx.fillStyle = "#2ecc71";
        ctx.font = "bold 12px sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText("CLEAR", r.x + r.w - 8, r.y + 6);
      }
    } else {
      // 未解放の四角は暗く表示してロック中と分かるようにする
      ctx.fillStyle = "rgba(120, 120, 120, 0.55)";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = "#eeeeee";
      ctx.font = "bold 16px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("LOCKED", r.x + r.w / 2, r.y + r.h / 2);
    }

    // 解放済みかつプレイヤーが乗っているときだけ文章を表示
    if (spot.unlocked && spot.active) {
      ctx.strokeStyle = "#ff5a5f";
      ctx.lineWidth = 4;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      ctx.fillStyle = "#111111";
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      drawMultilineText(spot.text, r.x + r.w / 2, r.y + r.h / 2, 26);
    }
  }

  // 全クリア後に画面中央に現れる黒い四角の描画
  if (finalBlackSpot.visible) {
    const fr = getSpotRect(finalBlackSpot);

    ctx.fillStyle = "#000000";
    ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.strokeRect(fr.x, fr.y, fr.w, fr.h);

    if (finalBlackSpot.active) {
      ctx.strokeStyle = "#ff5a5f";
      ctx.lineWidth = 4;
      ctx.strokeRect(fr.x, fr.y, fr.w, fr.h);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 18px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      drawMultilineText(finalBlackSpot.text, fr.x + fr.w / 2, fr.y + fr.h / 2, 26);
    }
  }
}

// 文章が表示されている四角をクリックしたときの移動処理
canvas.addEventListener("click", (e) => {
  const rect = canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;

  // 1. 中央の黒い四角のクリック判定
  if (finalBlackSpot.visible && finalBlackSpot.active) {
    const fr = getSpotRect(finalBlackSpot);
    if (cx >= fr.x && cx <= fr.x + fr.w && cy >= fr.y && cy <= fr.y + fr.h) {
      stopBgm();
      window.location.href = finalBlackSpot.url;
      return;
    }
  }

  // 2. 白い四角（1〜5）のクリック判定（解放済みのみ）
  for (const spot of spots) {
    if (!spot.unlocked || !spot.active) continue;

    const r = getSpotRect(spot);
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
      stopBgm();
      window.location.href = spot.url;
      break;
    }
  }
});

function triggerStageClear() {
  if (isCleared) return;
  isCleared = true;
  clearTimer = 1.2;
  stopBattleBgm();

  // ▼ クリアしたステージ番号（battle1なら 1）を記録する
  const clearedStageId = 1;
  const prevCleared = parseInt(sessionStorage.getItem("witch_game_session_cleared_stage") || "0", 10) || 0;
  if (clearedStageId > prevCleared) {
    sessionStorage.setItem("witch_game_session_cleared_stage", String(clearedStageId));
    sessionStorage.removeItem("witch_game_black_counted_this_session");
  }
}