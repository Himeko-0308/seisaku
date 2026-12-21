// メインループ：更新と描画の進行管理（ポーズ中は動きを停止）

let lastTime = performance.now();

function resetGame() {
  resetPlayer();
  resetStage();
}

function update(dt) {
  updateStage(dt);

  // ポーズ中・クリア中はプレイヤーの動きも止める
  if (!isPaused && !isCleared) {
    updatePlayer(dt);
    clampPlayerToMoveArea();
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

resetGame();
requestAnimationFrame(gameLoop);