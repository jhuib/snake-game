(function () {
  "use strict";

  const GRID_SIZE = 20;
  const CELL = 20;
  const BASE_INTERVAL = 140;
  const SPEED_STEP = 4;
  const MIN_INTERVAL = 60;
  const RAINBOW_BUFF_MS = 30000;
  const SLOW_INTERVAL_BONUS = 55;
  const HIGH_SCORE_KEY = "snake-high-score";

  const DEFAULT_SEGMENT = {
    fill: ["#5cb85c", "#388e3c", "#1b5e20"],
    stroke: "#2e5c28",
  };

  const DEFAULT_HEAD_SEGMENT = {
    fill: ["#7ed957", "#4caf50", "#2e7d32"],
    stroke: "#1b5e20",
  };

  const RAINBOW_SEGMENT_PALETTE = [
    { fill: ["#ff8a80", "#e74c3c", "#c0392b"], stroke: "#922b21" },
    { fill: ["#fff59d", "#f1c40f", "#d4ac0d"], stroke: "#9a7d0a" },
    { fill: ["#a5d6a7", "#66bb6a", "#388e3c"], stroke: "#2e7d32" },
    { fill: ["#90caf9", "#42a5f5", "#1976d2"], stroke: "#1565c0" },
    { fill: ["#ce93d8", "#ab47bc", "#7b1fa2"], stroke: "#6a1b9a" },
    { fill: ["#ffcc80", "#ffa726", "#ef6c00"], stroke: "#e65100" },
  ];

  const FOOD_TYPES = [
    {
      id: "apple",
      shape: "circle",
      effect: null,
      score: 10,
      primary: "#e74c3c",
      secondary: "#c0392b",
      highlight: "#ff8a80",
      glow: "rgba(231, 76, 60, 0.45)",
    },
    {
      id: "cheese",
      shape: "square",
      effect: null,
      score: 10,
      primary: "#f1c40f",
      secondary: "#d4ac0d",
      highlight: "#fff59d",
      glow: "rgba(241, 196, 15, 0.45)",
    },
    {
      id: "starfruit",
      shape: "star",
      effect: null,
      score: 15,
      primary: "#e67e22",
      secondary: "#d35400",
      highlight: "#ffcc80",
      glow: "rgba(230, 126, 34, 0.45)",
    },
    {
      id: "berry",
      shape: "diamond",
      effect: "rainbow",
      score: 10,
      primary: "#9b59b6",
      secondary: "#7d3c98",
      highlight: "#ce93d8",
      glow: "rgba(155, 89, 182, 0.45)",
    },
  ];

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const highScoreEl = document.getElementById("high-score");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayMessage = document.getElementById("overlay-message");
  const startBtn = document.getElementById("start-btn");
  const speedLabel = document.getElementById("speed-label");

  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
  };

  const KEY_MAP = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "up",
    W: "up",
    s: "down",
    S: "down",
    a: "left",
    A: "left",
    d: "right",
    D: "right",
  };

  let snake = [];
  let direction = DIRECTIONS.right;
  let nextDirection = DIRECTIONS.right;
  let food = { x: 0, y: 0, type: FOOD_TYPES[0] };
  let score = 0;
  let highScore = loadHighScore();
  let gameLoopId = null;
  let lastTick = 0;
  let rainbowBuffUntil = 0;
  let state = "idle";
  let animPhase = 0;

  highScoreEl.textContent = highScore;

  function loadHighScore() {
    const v = parseInt(localStorage.getItem(HIGH_SCORE_KEY), 10);
    return Number.isFinite(v) ? v : 0;
  }

  function saveHighScore() {
    if (score > highScore) {
      highScore = score;
      localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
      highScoreEl.textContent = highScore;
    }
  }

  function hasRainbowBuff() {
    return performance.now() < rainbowBuffUntil;
  }

  function getSegmentPalette(index, total) {
    const isHead = index === total - 1;
    if (!hasRainbowBuff()) {
      return isHead ? DEFAULT_HEAD_SEGMENT : DEFAULT_SEGMENT;
    }
    const paletteIndex = index % RAINBOW_SEGMENT_PALETTE.length;
    return RAINBOW_SEGMENT_PALETTE[paletteIndex];
  }

  function applyRainbowBuff() {
    rainbowBuffUntil = performance.now() + RAINBOW_BUFF_MS;
    updateStatusLabel();
  }

  function applyFoodEffect(foodType) {
    if (foodType.effect === "rainbow") applyRainbowBuff();
  }

  function getBaseTickInterval() {
    const level = Math.floor(score / SPEED_STEP);
    return Math.max(MIN_INTERVAL, BASE_INTERVAL - level * 12);
  }

  function getTickInterval() {
    let interval = getBaseTickInterval();
    if (hasRainbowBuff()) interval += SLOW_INTERVAL_BONUS;
    return interval;
  }

  function updateStatusLabel() {
    const level = Math.floor(score / SPEED_STEP);
    const labels = ["普通", "较快", "快速", "极速", "疯狂"];
    let text = "速度: " + (labels[Math.min(level, labels.length - 1)] || "疯狂");
    const now = performance.now();
    if (hasRainbowBuff()) {
      const remain = Math.ceil((rainbowBuffUntil - now) / 1000);
      text += " · 彩虹减速 " + Math.max(0, remain) + "s";
    }
    speedLabel.textContent = text;
    speedLabel.classList.toggle("rainbow-buff", hasRainbowBuff());
  }

  function initSnake() {
    const mid = Math.floor(GRID_SIZE / 2);
    snake = [
      { x: mid - 2, y: mid },
      { x: mid - 1, y: mid },
      { x: mid, y: mid },
    ];
    direction = DIRECTIONS.right;
    nextDirection = DIRECTIONS.right;
  }

  function randomFood() {
    const empty = [];
    const occupied = new Set(snake.map((s) => s.x + "," + s.y));

    for (let x = 0; x < GRID_SIZE; x++) {
      for (let y = 0; y < GRID_SIZE; y++) {
        if (!occupied.has(x + "," + y)) {
          empty.push({ x, y });
        }
      }
    }

    if (empty.length === 0) return null;

    const pos = empty[Math.floor(Math.random() * empty.length)];
    const type = FOOD_TYPES[Math.floor(Math.random() * FOOD_TYPES.length)];
    return { x: pos.x, y: pos.y, type };
  }

  function spawnFood() {
    const pos = randomFood();
    if (pos) food = pos;
    return pos !== null;
  }

  function setDirection(name) {
    const dir = DIRECTIONS[name];
    if (!dir) return;
    const opposite =
      direction.x + dir.x === 0 && direction.y + dir.y === 0;
    if (!opposite) nextDirection = dir;
  }

  function showOverlay(title, message, showButton) {
    overlayTitle.textContent = title;
    overlayMessage.textContent = message;
    startBtn.textContent = state === "paused" ? "继续" : "开始游戏";
    startBtn.style.display = showButton ? "inline-block" : "none";
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function resetGame() {
    score = 0;
    scoreEl.textContent = "0";
    rainbowBuffUntil = 0;
    updateStatusLabel();
    initSnake();
    spawnFood();
    draw();
  }

  function startGame() {
    if (state === "playing") return;
    if (state === "idle" || state === "gameover") resetGame();
    state = "playing";
    hideOverlay();
    lastTick = performance.now();
    if (gameLoopId) cancelAnimationFrame(gameLoopId);
    gameLoopId = requestAnimationFrame(loop);
  }

  function pauseGame() {
    if (state !== "playing") return;
    state = "paused";
    if (gameLoopId) {
      cancelAnimationFrame(gameLoopId);
      gameLoopId = null;
    }
    showOverlay("已暂停", "按空格键或点击继续", true);
  }

  function resumeGame() {
    if (state !== "paused") return;
    state = "playing";
    hideOverlay();
    lastTick = performance.now();
    gameLoopId = requestAnimationFrame(loop);
  }

  function gameOver() {
    state = "gameover";
    saveHighScore();
    if (gameLoopId) {
      cancelAnimationFrame(gameLoopId);
      gameLoopId = null;
    }
    showOverlay("游戏结束", "得分: " + score + " — 按 R 或点击重试", true);
  }

  function tick() {
    direction = nextDirection;
    const head = snake[snake.length - 1];
    const newHead = {
      x: head.x + direction.x,
      y: head.y + direction.y,
    };

    if (
      newHead.x < 0 ||
      newHead.x >= GRID_SIZE ||
      newHead.y < 0 ||
      newHead.y >= GRID_SIZE
    ) {
      gameOver();
      return;
    }

    for (let i = 0; i < snake.length; i++) {
      if (snake[i].x === newHead.x && snake[i].y === newHead.y) {
        gameOver();
        return;
      }
    }

    snake.push(newHead);

    if (newHead.x === food.x && newHead.y === food.y) {
      score += food.type.score;
      scoreEl.textContent = score;
      applyFoodEffect(food.type);

      if (!spawnFood()) {
        state = "gameover";
        saveHighScore();
        showOverlay("恭喜通关！", "你吃光了所有食物！得分: " + score, true);
        if (gameLoopId) cancelAnimationFrame(gameLoopId);
        gameLoopId = null;
        return;
      }
    } else {
      snake.shift();
    }
  }

  function loop(now) {
    if (state !== "playing") return;

    animPhase += 0.08;
    let needStatusUpdate = false;
    if (rainbowBuffUntil > 0 && now >= rainbowBuffUntil) {
      rainbowBuffUntil = 0;
      needStatusUpdate = true;
    }
    const tickStatus = Math.floor(now / 500);
    const prevTickStatus = Math.floor((now - 16) / 500);
    if (tickStatus !== prevTickStatus && hasRainbowBuff()) {
      needStatusUpdate = true;
    }
    if (needStatusUpdate) updateStatusLabel();

    const tickInterval = getTickInterval();
    if (now - lastTick >= tickInterval) {
      tick();
      lastTick = now;
    }

    draw();
    gameLoopId = requestAnimationFrame(loop);
  }

  function drawGrassBackground() {
    const light = "#6aab55";
    const dark = "#4d8a42";
    const darkDeep = "#3d7340";

    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const checker = (x + y) % 2 === 0;
        ctx.fillStyle = checker ? light : dark;
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }

    ctx.globalAlpha = 0.18;
    for (let i = 0; i < 120; i++) {
      const gx = ((i * 37) % GRID_SIZE) * CELL + (i % 7);
      const gy = ((i * 53) % GRID_SIZE) * CELL + (i % 5);
      ctx.strokeStyle = darkDeep;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gx + 4, gy + CELL - 2);
      ctx.quadraticCurveTo(gx + 2, gy + 6, gx + 6, gy + 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = "rgba(45, 90, 39, 0.25)";
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL, 0);
      ctx.lineTo(i * CELL, GRID_SIZE * CELL);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * CELL);
      ctx.lineTo(GRID_SIZE * CELL, i * CELL);
      ctx.stroke();
    }
  }

  function roundRect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function getHeadRotation() {
    if (direction === DIRECTIONS.up) return -Math.PI / 2;
    if (direction === DIRECTIONS.down) return Math.PI / 2;
    if (direction === DIRECTIONS.left) return Math.PI;
    return 0;
  }

  function drawSnakeEyes(cx, cy, size) {
    const rot = getHeadRotation();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    const eyeOffset = size * 0.22;
    const eyeR = size * 0.12;
    [-1, 1].forEach((side) => {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(eyeOffset, side * eyeOffset * 0.7, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a2e1a";
      ctx.beginPath();
      ctx.arc(eyeOffset + 1, side * eyeOffset * 0.7, eyeR * 0.55, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = "rgba(255, 120, 120, 0.7)";
    ctx.beginPath();
    ctx.arc(size * 0.05, 0, size * 0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawSnakeSegment(seg, index, total) {
    const isHead = index === total - 1;
    const pad = isHead ? 1 : 2;
    const size = CELL - pad * 2;
    const x = seg.x * CELL + pad;
    const y = seg.y * CELL + pad;
    const cx = x + size / 2;
    const cy = y + size / 2;

    const palette = getSegmentPalette(index, total);
    const bodyGrad = ctx.createLinearGradient(x, y, x + size, y + size);
    bodyGrad.addColorStop(0, palette.fill[0]);
    bodyGrad.addColorStop(0.5, palette.fill[1]);
    bodyGrad.addColorStop(1, palette.fill[2]);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = isHead ? 6 : 3;
    ctx.shadowOffsetY = 2;

    roundRect(x, y, size, size, isHead ? 7 : 5);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = palette.stroke;
    ctx.lineWidth = isHead ? 2 : 1.5;
    ctx.stroke();

    if (!isHead && index % 2 === 0) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.beginPath();
      ctx.ellipse(cx - 2, cy - 2, size * 0.18, size * 0.12, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isHead) {
      drawSnakeEyes(cx, cy, size);
    }

    ctx.restore();
  }

  function drawStar(cx, cy, outerR, innerR, points) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (Math.PI / points) * i - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawFoodShape(type, cx, cy) {
    const pulse = 1 + Math.sin(animPhase) * 0.06;
    const r = CELL * 0.34 * pulse;

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, CELL * 0.7);
    glow.addColorStop(0, type.glow);
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, CELL * 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, cy);

    if (type.shape === "circle") {
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      grad.addColorStop(0, type.highlight);
      grad.addColorStop(0.6, type.primary);
      grad.addColorStop(1, type.secondary);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = type.secondary;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#43a047";
      ctx.beginPath();
      ctx.ellipse(r * 0.2, -r * 0.95, r * 0.35, r * 0.2, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#2e7d32";
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (type.shape === "square") {
      const s = r * 1.35;
      const grad = ctx.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, type.highlight);
      grad.addColorStop(1, type.secondary);
      ctx.fillStyle = grad;
      roundRect(-s, -s, s * 2, s * 2, 4);
      ctx.fill();
      ctx.strokeStyle = type.secondary;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
      [[-0.4, -0.3], [0.35, 0.4], [-0.1, 0.55]].forEach(([ox, oy]) => {
        ctx.beginPath();
        ctx.arc(ox * s, oy * s, s * 0.12, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (type.shape === "star") {
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.2);
      grad.addColorStop(0, type.highlight);
      grad.addColorStop(0.7, type.primary);
      grad.addColorStop(1, type.secondary);
      ctx.fillStyle = grad;
      drawStar(0, 0, r * 1.15, r * 0.5, 5);
      ctx.fill();
      ctx.strokeStyle = type.secondary;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (type.shape === "diamond") {
      const grad = ctx.createLinearGradient(0, -r * 1.2, 0, r * 1.2);
      grad.addColorStop(0, type.highlight);
      grad.addColorStop(0.5, type.primary);
      grad.addColorStop(1, type.secondary);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r * 1.2);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = type.secondary;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.5);
      ctx.lineTo(r * 0.25, 0);
      ctx.lineTo(0, r * 0.3);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function draw() {
    drawGrassBackground();

    for (let i = 0; i < snake.length; i++) {
      drawSnakeSegment(snake[i], i, snake.length);
    }

    const fx = food.x * CELL + CELL / 2;
    const fy = food.y * CELL + CELL / 2;
    drawFoodShape(food.type, fx, fy);
  }

  function handleKey(e) {
    if (KEY_MAP[e.key]) {
      e.preventDefault();
      if (state === "playing" || state === "paused") {
        setDirection(KEY_MAP[e.key]);
      }
      return;
    }

    if (e.key === " " || e.code === "Space") {
      e.preventDefault();
      if (state === "playing") pauseGame();
      else if (state === "paused") resumeGame();
      else if (state === "idle" || state === "gameover") startGame();
      return;
    }

    if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      state = "idle";
      if (gameLoopId) cancelAnimationFrame(gameLoopId);
      gameLoopId = null;
      resetGame();
      showOverlay("准备开始", "按空格键或点击开始", true);
    }
  }

  let touchStartX = 0;
  let touchStartY = 0;

  function handleTouchStart(e) {
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }

  function handleTouchEnd(e) {
    if (state !== "playing" && state !== "paused") return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    const minSwipe = 24;
    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDirection(dx > 0 ? "right" : "left");
    } else {
      setDirection(dy > 0 ? "down" : "up");
    }
  }

  startBtn.addEventListener("click", () => {
    if (state === "paused") resumeGame();
    else startGame();
  });

  document.addEventListener("keydown", handleKey);
  canvas.addEventListener("touchstart", handleTouchStart, { passive: true });
  canvas.addEventListener("touchend", handleTouchEnd, { passive: true });

  document.querySelectorAll(".pad-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state === "playing" || state === "paused") {
        setDirection(btn.dataset.dir);
        if (state === "paused") resumeGame();
      }
    });
  });

  initSnake();
  spawnFood();
  draw();
  showOverlay("准备开始", "按空格键或点击开始", true);
})();
