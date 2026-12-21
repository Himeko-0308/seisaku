// メインループ：更新と描画の進行管理


let lastTime = performance.now();

function resetGame() {
  resetPlayer();
  resizeStage();
}

function update(dt) {
  updateStage();
  updatePlayer(dt);
}

function draw() {
  drawStage();
  drawPlayer();
}

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  update(dt);
  draw();

  requestAnimationFrame(gameLoop);
}

// 動作確認用の「戻る」ボタン
const backBtn = document.getElementById("back-btn");
if (backBtn) {
  backBtn.addEventListener("click", () => {
    document.getElementById("sub-screen").style.display = "none";
  });
}

resetGame();
requestAnimationFrame(gameLoop);