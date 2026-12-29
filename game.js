(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const scoreValue = document.getElementById("scoreValue");
  const balanceFill = document.getElementById("balanceFill");
  const menuOverlay = document.getElementById("menuOverlay");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const finalScore = document.getElementById("finalScore");
  const birdPreviewCanvas = document.getElementById("birdPreviewCanvas");
  const birdCtx = birdPreviewCanvas ? birdPreviewCanvas.getContext("2d") : null;

  const startBtn = document.getElementById("startBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const backToMenuBtn = document.getElementById("backToMenuBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const resumeBtn = document.getElementById("resumeBtn");
  const restartFromPauseBtn = document.getElementById("restartFromPauseBtn");
  const restartBtn = document.getElementById("restartBtn");

  const STATE = {
    MENU: "MENU",
    INSTRUCTIONS: "INSTRUCTIONS",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    GAME_OVER: "GAME_OVER",
  };

  let gameState = STATE.MENU;
  let width = 960;
  let height = 600;
  let lastTime = 0;

  const keys = {
    left: false,
    right: false,
  };

  const game = {
    score: 0,
    tilt: 0, // radians, -maxTilt to +maxTilt
    tiltVel: 0,
    maxTilt: 0.72,
    spinAngle: 0,
    bobPhase: 0,
    chimeTimer: 0,
    chimes: [],
    dustMotes: [],
    gears: [],
  };

  function initDecorations() {
    game.dustMotes = Array.from({ length: 34 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1 + Math.random() * 2.2,
      vx: -6 + Math.random() * 12,
      vy: -8 + Math.random() * 4,
      alpha: 0.15 + Math.random() * 0.45,
    }));

    game.gears = [
      { x: width * 0.13, y: height * 0.25, radius: 56, teeth: 12, speed: 0.28, angle: 0 },
      { x: width * 0.22, y: height * 0.36, radius: 34, teeth: 9, speed: -0.46, angle: 0.4 },
      { x: width * 0.86, y: height * 0.28, radius: 64, teeth: 14, speed: -0.22, angle: 0.2 },
      { x: width * 0.77, y: height * 0.42, radius: 30, teeth: 8, speed: 0.52, angle: 0.8 },
    ];
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(200, Math.floor(rect.height));
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initDecorations();
  }

  function resetGame() {
    game.score = 0;
    game.tilt = 0;
    game.tiltVel = 0;
    game.spinAngle = 0;
    game.chimeTimer = 0.6;
    game.chimes = [];
    scoreValue.textContent = "0";
    balanceFill.style.width = "100%";
  }

  function setState(nextState) {
    gameState = nextState;
    menuOverlay.classList.toggle("hidden", nextState !== STATE.MENU);
    instructionsOverlay.classList.toggle("hidden", nextState !== STATE.INSTRUCTIONS);
    pauseOverlay.classList.toggle("hidden", nextState !== STATE.PAUSED);
    gameOverOverlay.classList.toggle("hidden", nextState !== STATE.GAME_OVER);
    hud.classList.toggle("hidden", nextState !== STATE.PLAYING);
  }

  function startGame() {
    resetGame();
    setState(STATE.PLAYING);
  }

  function spawnChime() {
    const spread = width * 0.34;
    const x = width * 0.5 + (Math.random() * 2 - 1) * spread;
    game.chimes.push({
      x,
      y: -24,
      vy: 95 + Math.min(120, game.score * 4),
      r: 13,
      angle: Math.random() * Math.PI * 2,
    });
  }

  function update(dt) {
    game.bobPhase += dt * 2.2;
    game.spinAngle += dt * (gameState === STATE.PLAYING ? 3.4 : 1.6);

    for (const gear of game.gears) {
      gear.angle += gear.speed * dt;
    }

    for (const mote of game.dustMotes) {
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      if (mote.y < -10) mote.y = height + 10;
      if (mote.x < -10) mote.x = width + 10;
      if (mote.x > width + 10) mote.x = -10;
    }

    if (gameState !== STATE.PLAYING) {
      // Gentle idle sway on the menu
      game.tilt = Math.sin(game.bobPhase * 0.7) * 0.08;
      return;
    }

    // Player torque + subtle attic draft instability
    const inputDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const controlTorque = inputDir * 2.7;
    const gravityTorque = Math.sin(game.tilt) * 1.45;
    const draft = Math.sin(game.bobPhase * 1.35) * 0.25;

    game.tiltVel += (controlTorque + gravityTorque + draft) * dt;
    game.tiltVel *= Math.pow(0.22, dt); // damping
    game.tilt += game.tiltVel * dt;

    const stability = Math.max(0, 1 - Math.abs(game.tilt) / game.maxTilt);
    balanceFill.style.width = `${Math.round(stability * 100)}%`;

    if (Math.abs(game.tilt) >= game.maxTilt) {
      finalScore.textContent = String(game.score);
      setState(STATE.GAME_OVER);
      return;
    }

    // Spawn and update golden chimes
    game.chimeTimer -= dt;
    if (game.chimeTimer <= 0) {
      spawnChime();
      game.chimeTimer = Math.max(0.55, 1.35 - game.score * 0.02);
    }

    const gyroX = width * 0.5 + Math.sin(game.tilt) * 70;
    const gyroY = height * 0.62;

    for (let i = game.chimes.length - 1; i >= 0; i--) {
      const c = game.chimes[i];
      c.y += c.vy * dt;
      c.angle += dt * 2.5;

      const dx = c.x - gyroX;
      const dy = c.y - (gyroY - 28);
      if (dx * dx + dy * dy < 44 * 44) {
        game.score += 1;
        scoreValue.textContent = String(game.score);
        game.chimes.splice(i, 1);
        continue;
      }

      if (c.y > height + 30) {
        game.chimes.splice(i, 1);
      }
    }
  }

  function drawGear(x, y, radius, teeth, angle, fill, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    const innerR = radius * 0.82;
    const outerR = radius;
    const step = (Math.PI * 2) / teeth;

    for (let i = 0; i < teeth; i++) {
      const a0 = i * step;
      const a1 = a0 + step * 0.25;
      const a2 = a0 + step * 0.5;
      const a3 = a0 + step * 0.75;
      ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
      ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
      ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
      ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = "#1c110a";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawAtticBackground() {
    // Warm timber wall gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, "#2b1b11");
    bgGrad.addColorStop(0.55, "#21140d");
    bgGrad.addColorStop(1, "#160d08");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle vertical wood planks
    ctx.strokeStyle = "rgba(15, 8, 4, 0.45)";
    ctx.lineWidth = 2;
    const plankW = 72;
    for (let x = plankW; x < width; x += plankW) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Round attic window with soft lantern/moonlight glow
    const winX = width * 0.5;
    const winY = height * 0.26;
    const winR = Math.min(width, height) * 0.16;

    const glow = ctx.createRadialGradient(winX, winY, winR * 0.2, winX, winY, winR * 2.5);
    glow.addColorStop(0, "rgba(255, 214, 130, 0.26)");
    glow.addColorStop(1, "rgba(255, 214, 130, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(winX, winY, winR * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(winX, winY, winR, 0, Math.PI * 2);
    ctx.fillStyle = "#2b384e";
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#4b301d";
    ctx.stroke();

    // Window panes
    ctx.strokeStyle = "#3c2516";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(winX - winR, winY);
    ctx.lineTo(winX + winR, winY);
    ctx.moveTo(winX, winY - winR);
    ctx.lineTo(winX, winY + winR);
    ctx.stroke();
    ctx.restore();

    // Background rotating brass gears
    for (const gear of game.gears) {
      drawGear(
        gear.x,
        gear.y,
        gear.radius,
        gear.teeth,
        gear.angle,
        "rgba(150, 107, 42, 0.22)",
        "rgba(220, 178, 96, 0.25)"
      );
    }

    // Attic workbench / floorbeam
    const benchY = height * 0.84;
    ctx.fillStyle = "#342014";
    ctx.fillRect(0, benchY, width, height - benchY);
    ctx.fillStyle = "#5a3924";
    ctx.fillRect(0, benchY, width, 6);

    // Floating dust motes
    for (const mote of game.dustMotes) {
      ctx.fillStyle = `rgba(255, 228, 168, ${mote.alpha})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawChimes() {
    for (const c of game.chimes) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = "#f2cc6b";
      ctx.strokeStyle = "#8a5f1d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#fff5d1";
      ctx.beginPath();
      ctx.arc(-3, -3, c.r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCuckooGyroscope() {
    const cx = width * 0.5 + Math.sin(game.tilt) * 70;
    const cy = height * 0.62 + Math.sin(game.bobPhase) * 4;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(game.tilt);

    // Gyroscope stand / spindle
    ctx.strokeStyle = "#b8873c";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(0, 54);
    ctx.stroke();

    // Outer brass gimbal ring
    ctx.strokeStyle = "#e6be6a";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();

    // Spinning inner flywheel
    ctx.save();
    ctx.scale(Math.cos(game.spinAngle), 1);
    ctx.strokeStyle = "#f7dc94";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Mechanical Cuckoo perched on top
    ctx.save();
    ctx.translate(0, -52);
    // Body
    ctx.fillStyle = "#8c4a27";
    ctx.strokeStyle = "#d9a95b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(10, -10, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brass beak
    ctx.fillStyle = "#f0cf7b";
    ctx.beginPath();
    ctx.moveTo(18, -11);
    ctx.lineTo(27, -8);
    ctx.lineTo(18, -5);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = "#fff5d6";
    ctx.beginPath();
    ctx.arc(12, -12, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawBirdPreview() {
    if (!birdCtx || gameState !== STATE.MENU) return;
    const w = birdPreviewCanvas.width;
    const h = birdPreviewCanvas.height;
    birdCtx.clearRect(0, 0, w, h);

    const t = game.bobPhase;
    const bobY = Math.sin(t * 2) * 3.5;
    const wingAngle = Math.sin(t * 5) * 0.45 - 0.2;
    const beakOpen = Math.max(0, Math.sin(t * 2.5)) * 0.28;

    birdCtx.save();
    birdCtx.translate(w * 0.5, h * 0.58 + bobY);

    // Brass perch ring
    birdCtx.strokeStyle = "#b8873c";
    birdCtx.lineWidth = 4;
    birdCtx.beginPath();
    birdCtx.arc(0, 18, 22, 0, Math.PI * 2);
    birdCtx.stroke();

    // Tail feathers
    birdCtx.fillStyle = "#6e381c";
    birdCtx.strokeStyle = "#c59545";
    birdCtx.lineWidth = 1.5;
    birdCtx.beginPath();
    birdCtx.moveTo(-18, 0);
    birdCtx.lineTo(-38, -10);
    birdCtx.lineTo(-34, 4);
    birdCtx.closePath();
    birdCtx.fill();
    birdCtx.stroke();

    // Body
    birdCtx.fillStyle = "#8c4a27";
    birdCtx.beginPath();
    birdCtx.ellipse(0, 0, 22, 15, -0.1, 0, Math.PI * 2);
    birdCtx.fill();
    birdCtx.stroke();

    // Animated wing
    birdCtx.save();
    birdCtx.translate(-4, -2);
    birdCtx.rotate(wingAngle);
    birdCtx.fillStyle = "#a95c32";
    birdCtx.beginPath();
    birdCtx.ellipse(-4, 0, 14, 7, -0.25, 0, Math.PI * 2);
    birdCtx.fill();
    birdCtx.stroke();
    birdCtx.restore();

    // Head
    birdCtx.fillStyle = "#8c4a27";
    birdCtx.beginPath();
    birdCtx.arc(16, -13, 11, 0, Math.PI * 2);
    birdCtx.fill();
    birdCtx.stroke();

    // Animated brass beak
    birdCtx.fillStyle = "#f0cf7b";
    birdCtx.save();
    birdCtx.translate(26, -13);
    birdCtx.rotate(-beakOpen);
    birdCtx.beginPath();
    birdCtx.moveTo(0, -3);
    birdCtx.lineTo(13, 0);
    birdCtx.lineTo(0, 1);
    birdCtx.closePath();
    birdCtx.fill();
    birdCtx.restore();

    birdCtx.save();
    birdCtx.translate(26, -12);
    birdCtx.rotate(beakOpen);
    birdCtx.beginPath();
    birdCtx.moveTo(0, 0);
    birdCtx.lineTo(11, 1);
    birdCtx.lineTo(0, 3);
    birdCtx.closePath();
    birdCtx.fill();
    birdCtx.restore();

    // Eye
    birdCtx.fillStyle = "#fff5d6";
    birdCtx.beginPath();
    birdCtx.arc(19, -15, 2.8, 0, Math.PI * 2);
    birdCtx.fill();
    birdCtx.fillStyle = "#2c1c10";
    birdCtx.beginPath();
    birdCtx.arc(19.6, -15, 1.3, 0, Math.PI * 2);
    birdCtx.fill();

    birdCtx.restore();
  }

  function render() {
    drawAtticBackground();
    drawChimes();
    drawCuckooGyroscope();
    drawBirdPreview();
  }

  function loop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000);
    lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("resize", resizeCanvas);

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    if ((e.key === "p" || e.key === "P") && (gameState === STATE.PLAYING || gameState === STATE.PAUSED)) {
      setState(gameState === STATE.PLAYING ? STATE.PAUSED : STATE.PLAYING);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  });

  startBtn.addEventListener("click", startGame);
  instructionsBtn.addEventListener("click", () => setState(STATE.INSTRUCTIONS));
  backToMenuBtn.addEventListener("click", () => setState(STATE.MENU));
  pauseBtn.addEventListener("click", () => setState(STATE.PAUSED));
  resumeBtn.addEventListener("click", () => setState(STATE.PLAYING));
  restartFromPauseBtn.addEventListener("click", startGame);
  restartBtn.addEventListener("click", startGame);

  resizeCanvas();
  setState(STATE.MENU);
  requestAnimationFrame(loop);
})();
