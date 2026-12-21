// メインループ：更新と描画の進行管理（ポーズ中は動きを停止）

let lastTime = performance.now();
let gameStarted = false;

function resetGame() {
  if (typeof resetPlayer === "function") {
    resetPlayer();
  }
  if (typeof resetStage === "function") {
    resetStage();
  }
}

function clampPlayerFallback() {
  if (typeof player === "undefined" || typeof moveArea === "undefined") return;
  if (moveArea.w <= 0 || moveArea.h <= 0) return;

  if (player.x < moveArea.x) player.x = moveArea.x;
  if (player.x + player.w > moveArea.x + moveArea.w) player.x = moveArea.x + moveArea.w - player.w;
  if (player.y < moveArea.y) player.y = moveArea.y;
  if (player.y + player.h > moveArea.y + moveArea.h) player.y = moveArea.y + moveArea.h - player.h;
}

function update(dt) {
  updateStage(dt);

  // ポーズ中・クリア中はプレイヤーの動きも止める
  if (!isPaused && !isCleared) {
    updatePlayer(dt);
    if (typeof clampPlayerToMoveArea === "function") {
      clampPlayerToMoveArea();
    } else {
      clampPlayerFallback();
    }
  }
}

function draw() {
  drawStage();

  if (!isCleared) {
    drawEnemyAttacks();
    drawCannon();
    drawPlayer();
  }

  drawStageOverlay();
}

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

function startMainLoop() {
  if (gameStarted) return;
  gameStarted = true;
  lastTime = performance.now();
  resetGame();
  requestAnimationFrame(gameLoop);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startMainLoop, { once: true });
} else {
  startMainLoop();
}