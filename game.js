(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const timeValue = document.getElementById("timeValue");
  const objectiveValue = document.getElementById("objectiveValue");
  const scoreValue = document.getElementById("scoreValue");
  const balanceFill = document.getElementById("balanceFill");
  const battery1Fill = document.getElementById("battery1Fill");
  const battery2Fill = document.getElementById("battery2Fill");
  const menuOverlay = document.getElementById("menuOverlay");
  const instructionsOverlay = document.getElementById("instructionsOverlay");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const victoryOverlay = document.getElementById("victoryOverlay");
  const victoryTitle = document.getElementById("victoryTitle");
  const victoryMessage = document.getElementById("victoryMessage");
  const victoryScore = document.getElementById("victoryScore");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const replayLevelBtn = document.getElementById("replayLevelBtn");
  const winMainMenuBtn = document.getElementById("winMainMenuBtn");
  const gameOverOverlay = document.getElementById("gameOverOverlay");
  const endTitle = document.getElementById("endTitle");
  const endMessage = document.getElementById("endMessage");
  const finalScore = document.getElementById("finalScore");
  const loseMainMenuBtn = document.getElementById("loseMainMenuBtn");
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
    VICTORY: "VICTORY",
    GAME_OVER: "GAME_OVER",
  };

  let gameState = STATE.MENU;
  let width = 960;
  let height = 600;
  let lastTime = 0;

  // Web Audio API sound synthesizer for chimes & clockwork ticks
  let audioCtx = null;
  function getAudioCtx() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playChimeSound(freq = 660, duration = 0.45) {
    const ctxAudio = getAudioCtx();
    if (!ctxAudio) return;
    const now = ctxAudio.currentTime;

    const osc = ctxAudio.createOscillator();
    const overtone = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(ctxAudio.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration);
    overtone.stop(now + duration);
  }

  function playSyncChord() {
    playChimeSound(523.25, 0.5); // C5
    setTimeout(() => playChimeSound(659.25, 0.55), 70); // E5
    setTimeout(() => playChimeSound(783.99, 0.65), 140); // G5
  }

  const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    outerLeft: false,
    outerRight: false,
    innerLeft: false,
    innerRight: false,
  };

  const mouse = {
    active: false,
    normX: 0, // -1 (left) to +1 (right)
    normY: 0, // -1 (top) to +1 (bottom)
  };

  const player = {
    x: 480,
    y: 340,
    vx: 0,
    vy: 0,
    accel: 1450,
    maxSpeed: 320,
    facing: 1,
    dashTimer: 0,
    battery1: 100,
    battery2: 100,
    dashCost: 45,
  };

  const game = {
    score: 0,
    tilt: 0, // Outer gimbal ring angle (radians)
    innerTilt: 0, // Inner gimbal ring angle (radians)
    tiltVel: 0,
    maxTilt: 0.72,
    spinAngle: 0,
    bobPhase: 0,
    chimeTimer: 0,
    chimes: [],
    dustMotes: [],
    gears: [],
    chimeSynced: false,
    wasSynced: false,
    joltTimer: 4.5,
    platforms: [
      { x: 0.22, y: 0.48, w: 150, angle: 0.18 },
      { x: 0.78, y: 0.48, w: 150, angle: -0.2 },
    ],
    routeUnlocked: false,
    stabilizeProgress: 0,
    timeLeft: 60,
    level: 1,
    targetChimes: 10,
    weights: [],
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

  function resetGame(level = 1) {
    game.level = level;
    game.targetChimes = level === 1 ? 10 : 15;
    game.score = 0;
    game.tilt = 0;
    game.innerTilt = 0;
    game.tiltVel = 0;
    game.spinAngle = 0;
    game.chimeTimer = 0.6;
    game.chimes = [];
    game.joltTimer = level === 1 ? 4.5 : 3.0;
    game.platforms = level === 1
      ? [
          { x: 0.22, y: 0.48, w: 150, angle: 0.18 },
          { x: 0.78, y: 0.48, w: 150, angle: -0.2 },
        ]
      : [
          { x: 0.18, y: 0.56, w: 130, angle: 0.24 },
          { x: 0.5, y: 0.34, w: 120, angle: -0.22 },
          { x: 0.82, y: 0.56, w: 130, angle: 0.22 },
        ];
    game.routeUnlocked = false;
    game.stabilizeProgress = 0;
    game.timeLeft = level === 1 ? 60 : 30;
    game.weights = level === 2
      ? [
          { type: "vertical", baseX: 0.32, baseY: 0.42, phase: 0, x: 0, y: 0, r: 15 },
          { type: "horizontal", baseX: 0.5, baseY: 0.28, phase: 1.2, x: 0, y: 0, r: 16 },
          { type: "diagonal", baseX: 0.68, baseY: 0.46, phase: 2.4, x: 0, y: 0, r: 15 },
        ]
      : [];
    timeValue.textContent = `${game.timeLeft}s`;
    timeValue.style.color = "#fff6df";
    objectiveValue.textContent = `L${level}: 0/${game.targetChimes} • Locked`;
    game.chimeSynced = false;
    game.wasSynced = false;
    game.syncTargetOuter = 0;
    game.syncTargetInner = 0;
    player.x = width * 0.5;
    player.y = height * 0.54;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.dashTimer = 0;
    player.battery1 = 100;
    player.battery2 = 100;
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    keys.outerLeft = false;
    keys.outerRight = false;
    keys.innerLeft = false;
    keys.innerRight = false;
    scoreValue.textContent = "0";
    balanceFill.style.width = "100%";
    battery1Fill.style.width = "100%";
    battery2Fill.style.width = "100%";
    battery1Fill.classList.remove("battery-low");
    battery2Fill.classList.remove("battery-low");
  }

  function setState(nextState) {
    gameState = nextState;
    menuOverlay.classList.toggle("hidden", nextState !== STATE.MENU);
    instructionsOverlay.classList.toggle("hidden", nextState !== STATE.INSTRUCTIONS);
    pauseOverlay.classList.toggle("hidden", nextState !== STATE.PAUSED);
    victoryOverlay.classList.toggle("hidden", nextState !== STATE.VICTORY);
    gameOverOverlay.classList.toggle("hidden", nextState !== STATE.GAME_OVER);
    hud.classList.toggle("hidden", nextState !== STATE.PLAYING);
  }

  function startGame(level = 1) {
    resetGame(level);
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

    // Smooth 4-directional player movement + high-speed dash
    const moveX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const moveY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);

    if (moveX !== 0) player.facing = moveX;

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
    } else {
      player.vx += moveX * player.accel * dt;
      player.vy += moveY * player.accel * dt;

      const damping = Math.pow(0.0015, dt);
      if (moveX === 0) player.vx *= damping;
      if (moveY === 0) player.vy *= damping;

      const speed = Math.hypot(player.vx, player.vy);
      if (speed > player.maxSpeed) {
        player.vx = (player.vx / speed) * player.maxSpeed;
        player.vy = (player.vy / speed) * player.maxSpeed;
      }

      // Slowly recharge batteries when not dashing
      if (player.battery1 < 100) {
        player.battery1 = Math.min(100, player.battery1 + 4 * dt);
      } else if (player.battery2 < 100) {
        player.battery2 = Math.min(100, player.battery2 + 4 * dt);
      }
    }

    battery1Fill.style.width = `${Math.round(player.battery1)}%`;
    battery2Fill.style.width = `${Math.round(player.battery2)}%`;
    battery1Fill.classList.toggle("battery-low", player.battery1 < 30);
    battery2Fill.classList.toggle("battery-low", player.battery2 < 30);

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep player visible within the attic stage boundaries
    const marginX = 36;
    const minY = 58;
    const maxY = height * 0.84 - 28;
    if (player.x <= marginX) {
      player.x = marginX;
      if (player.vx < 0) player.vx = 0;
    } else if (player.x >= width - marginX) {
      player.x = width - marginX;
      if (player.vx > 0) player.vx = 0;
    }
    if (player.y <= minY) {
      player.y = minY;
      if (player.vy < 0) player.vy = 0;
    } else if (player.y >= maxY) {
      player.y = maxY;
      if (player.vy > 0) player.vy = 0;
    }

    // Two-node gimbal ring control (Mouse X/Y or Q/E & Z/C)
    const outerKeyDir = (keys.outerRight ? 1 : 0) - (keys.outerLeft ? 1 : 0);
    const innerKeyDir = (keys.innerRight ? 1 : 0) - (keys.innerLeft ? 1 : 0);

    if (outerKeyDir !== 0) {
      game.tilt = Math.max(-game.maxTilt, Math.min(game.maxTilt, game.tilt + outerKeyDir * 1.8 * dt));
    } else if (mouse.active) {
      const targetOuter = mouse.normX * game.maxTilt;
      game.tilt += (targetOuter - game.tilt) * Math.min(1, dt * 8);
    } else {
      game.tilt += (Math.sin(game.bobPhase * 0.9) * 0.14 - game.tilt) * Math.min(1, dt * 3);
    }

    if (innerKeyDir !== 0) {
      game.innerTilt = Math.max(-game.maxTilt, Math.min(game.maxTilt, game.innerTilt + innerKeyDir * 2.1 * dt));
    } else if (mouse.active) {
      const targetInner = mouse.normY * game.maxTilt;
      game.innerTilt += (targetInner - game.innerTilt) * Math.min(1, dt * 8);
    } else {
      game.innerTilt += (Math.cos(game.bobPhase * 1.1) * 0.16 - game.innerTilt) * Math.min(1, dt * 3);
    }

    const avgTilt = (Math.abs(game.tilt) + Math.abs(game.innerTilt)) * 0.5;
    balanceFill.style.width = `${Math.round(Math.max(0, 1 - avgTilt / game.maxTilt) * 100)}%`;

    // Chime synchronization puzzle: static center in Level 1, dynamic pendulum-tracking target in Level 2
    const syncTolerance = game.level === 1 ? 0.14 : 0.1;
    const syncTargetOuter = game.level === 1 ? 0 : Math.sin(game.bobPhase * 0.7) * 0.35;
    const syncTargetInner = game.level === 1 ? 0 : Math.cos(game.bobPhase * 0.9) * 0.35;
    game.syncTargetOuter = syncTargetOuter;
    game.syncTargetInner = syncTargetInner;

    game.chimeSynced =
      Math.abs(game.tilt - syncTargetOuter) < syncTolerance &&
      Math.abs(game.innerTilt - syncTargetInner) < syncTolerance;
    if (game.chimeSynced && !game.wasSynced) {
      playSyncChord();
    }
    game.wasSynced = game.chimeSynced;

    // Platform stabilization & external jolts
    game.joltTimer -= dt;
    if (game.joltTimer <= 0) {
      game.joltTimer = game.level === 1 ? 4.5 + Math.random() * 2.5 : 2.6 + Math.random() * 1.6;
      const joltStrength = game.level === 1 ? 0.26 : 0.34;
      for (const plat of game.platforms) {
        plat.angle += (Math.random() > 0.5 ? 1 : -1) * joltStrength;
      }
    }

    for (const plat of game.platforms) {
      // Gyroscope counters platform tilt toward level (0) when synced, or follows gimbal tilt
      const targetAngle = game.chimeSynced ? 0 : game.tilt * 0.45;
      plat.angle += (targetAngle - plat.angle) * Math.min(1, dt * (game.chimeSynced ? 3.2 : 1.4));
    }

    const levelThresh = game.level === 1 ? 0.08 : 0.06;
    const allLevel = game.platforms.every((p) => Math.abs(p.angle) < levelThresh);
    if (allLevel) {
      const fillRate = game.level === 1 ? 0.55 : 0.35;
      game.stabilizeProgress = Math.min(1, game.stabilizeProgress + dt * fillRate);
      if (game.stabilizeProgress >= 1 && !game.routeUnlocked) {
        game.routeUnlocked = true;
        playSyncChord();
      }
    } else {
      const decayRate = game.level === 1 ? 0.25 : 0.4;
      game.stabilizeProgress = Math.max(0, game.stabilizeProgress - dt * decayRate);
    }

    // Countdown timer (60s for Level 1, 30s for Level 2)
    game.timeLeft = Math.max(0, game.timeLeft - dt);
    const secs = Math.ceil(game.timeLeft);
    timeValue.textContent = secs <= 10 ? `⚠ ${secs}s` : `${secs}s`;
    timeValue.style.color = secs <= 10 ? "#ff6b5b" : "#fff6df";

    const routeText = game.routeUnlocked ? "Unlocked" : "Locked";
    objectiveValue.textContent = `L${game.level}: ${Math.min(game.score, game.targetChimes)}/${game.targetChimes} • ${routeText}`;

    if (game.timeLeft <= 0) {
      const totalSec = game.level === 1 ? 60 : 30;
      endTitle.textContent = "Time's Up!";
      endMessage.textContent = `The ${totalSec}-second clockwork spring ran out before Level ${game.level} was completed.`;
      finalScore.textContent = String(game.score);
      setState(STATE.GAME_OVER);
      return;
    }

    // Level Complete condition: Route unlocked + target Chimes collected
    if (game.routeUnlocked && game.score >= game.targetChimes) {
      victoryTitle.textContent = game.level === 1 ? "Level 1 Complete!" : "Level 2 Complete!";
      victoryMessage.textContent =
        game.level === 1
          ? "You synchronized the gyroscope, stabilized the platforms, and cleared the route!"
          : "You mastered the clockmaker's attic, dodged the cuckoo weights, and synchronized every chime!";
      nextLevelBtn.classList.toggle("hidden", game.level !== 1);
      victoryScore.textContent = String(game.score);
      playSyncChord();
      setState(STATE.VICTORY);
      return;
    }

    // Update unsynchronized cuckoo weight obstacles (Level 2 — faster speed)
    for (const w of game.weights) {
      const t = game.bobPhase * 2.1 + w.phase;
      if (w.type === "vertical") {
        w.x = width * w.baseX;
        w.y = height * w.baseY + Math.sin(t * 1.3) * 110;
      } else if (w.type === "horizontal") {
        w.x = width * w.baseX + Math.sin(t * 1.1) * (width * 0.26);
        w.y = height * w.baseY + Math.cos(t * 2.2) * 28;
      } else {
        w.x = width * w.baseX + Math.cos(t * 1.2) * 85;
        w.y = height * w.baseY + Math.sin(t * 1.6) * 85;
      }

      const dx = w.x - player.x;
      const dy = w.y - player.y;
      if (dx * dx + dy * dy < (w.r + 16) * (w.r + 16)) {
        endTitle.textContent = "Struck by Cuckoo Weight!";
        endMessage.textContent = "Avoid the swinging unsynchronized cuckoo weights along the route.";
        finalScore.textContent = String(game.score);
        setState(STATE.GAME_OVER);
        return;
      }
    }

    // Spawn and update golden chimes
    game.chimeTimer -= dt;
    if (game.chimeTimer <= 0) {
      spawnChime();
      game.chimeTimer = Math.max(0.55, 1.35 - game.score * 0.02);
    }

    for (let i = game.chimes.length - 1; i >= 0; i--) {
      const c = game.chimes[i];
      c.y += c.vy * dt;
      c.angle += dt * 2.5;

      const dx = c.x - player.x;
      const dy = c.y - player.y;
      if (dx * dx + dy * dy < 38 * 38) {
        game.score += game.chimeSynced ? 2 : 1;
        scoreValue.textContent = String(game.score);

        // Energy recovery opportunity from collecting chimes
        let recover = game.chimeSynced ? 28 : 18;
        if (player.battery1 < 100) {
          const add1 = Math.min(100 - player.battery1, recover);
          player.battery1 += add1;
          recover -= add1;
        }
        if (recover > 0 && player.battery2 < 100) {
          player.battery2 = Math.min(100, player.battery2 + recover);
        }

        playChimeSound(game.chimeSynced ? 880 : 660, 0.4);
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
    const isL2 = game.level === 2;
    // Warm timber wall gradient (Level 2 uses a deeper, more intense twilight-mahogany palette)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, isL2 ? "#1a0f14" : "#23150d");
    bgGrad.addColorStop(0.55, isL2 ? "#241318" : "#2b1a10");
    bgGrad.addColorStop(1, isL2 ? "#0d070a" : "#150c07");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Vertical wood planks with subtle alternating tones & grain
    const plankW = 68;
    for (let i = 0, x = 0; x < width; i++, x += plankW) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255, 210, 160, 0.025)" : "rgba(0, 0, 0, 0.08)";
      ctx.fillRect(x, 0, plankW, height);
      ctx.strokeStyle = "rgba(12, 6, 3, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Sloped attic roof rafters
    ctx.fillStyle = "#1b0f08";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width * 0.24, 0);
    ctx.lineTo(0, height * 0.26);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(width, 0);
    ctx.lineTo(width * 0.76, 0);
    ctx.lineTo(width, height * 0.26);
    ctx.closePath();
    ctx.fill();

    // Top horizontal beam
    ctx.fillStyle = "#3a2315";
    ctx.fillRect(0, 0, width, 18);
    ctx.fillStyle = "#563622";
    ctx.fillRect(0, 16, width, 4);

    // Round attic window with night sky, moon & light rays
    const winX = width * 0.5;
    const winY = height * 0.25;
    const winR = Math.min(width, height) * 0.155;

    const glow = ctx.createRadialGradient(winX, winY, winR * 0.2, winX, winY, winR * 2.8);
    glow.addColorStop(0, "rgba(255, 218, 145, 0.26)");
    glow.addColorStop(0.5, "rgba(255, 196, 100, 0.09)");
    glow.addColorStop(1, "rgba(255, 196, 100, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(winX, winY, winR * 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(winX, winY, winR, 0, Math.PI * 2);
    ctx.clip();

    const skyGrad = ctx.createLinearGradient(winX, winY - winR, winX, winY + winR);
    skyGrad.addColorStop(0, "#172238");
    skyGrad.addColorStop(1, "#2f4363");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(winX - winR, winY - winR, winR * 2, winR * 2);

    // Crescent moon & stars
    ctx.fillStyle = "#fff1c2";
    ctx.beginPath();
    ctx.arc(winX - winR * 0.28, winY - winR * 0.25, winR * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1c2942";
    ctx.beginPath();
    ctx.arc(winX - winR * 0.21, winY - winR * 0.29, winR * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 245, 210, 0.8)";
    for (const [sx, sy] of [[0.25, -0.35], [0.42, -0.1], [-0.45, 0.15], [0.18, 0.35]]) {
      ctx.beginPath();
      ctx.arc(winX + winR * sx, winY + winR * sy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Window frame & mullions
    ctx.save();
    ctx.beginPath();
    ctx.arc(winX, winY, winR, 0, Math.PI * 2);
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#4d301d";
    ctx.stroke();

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
        "rgba(150, 107, 42, 0.24)",
        "rgba(220, 178, 96, 0.28)"
      );
    }

    // Antique Tall-Case Clock (left)
    const clockX = width * 0.08;
    const clockY = height * 0.34;
    ctx.save();
    ctx.fillStyle = "#26160d";
    ctx.strokeStyle = "#5c3b24";
    ctx.lineWidth = 2;
    ctx.fillRect(clockX - 28, clockY, 56, height * 0.5);
    ctx.strokeRect(clockX - 28, clockY, 56, height * 0.5);
    // Clock dial
    ctx.beginPath();
    ctx.arc(clockX, clockY + 34, 20, 0, Math.PI * 2);
    ctx.fillStyle = "#e8d5ae";
    ctx.fill();
    ctx.strokeStyle = "#b8873c";
    ctx.stroke();
    // Clock hands
    ctx.strokeStyle = "#2c1c10";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(clockX, clockY + 34);
    ctx.lineTo(clockX + Math.cos(game.bobPhase * 0.2) * 11, clockY + 34 + Math.sin(game.bobPhase * 0.2) * 11);
    ctx.moveTo(clockX, clockY + 34);
    ctx.lineTo(clockX + Math.cos(game.bobPhase * 0.9) * 15, clockY + 34 + Math.sin(game.bobPhase * 0.9) * 15);
    ctx.stroke();
    ctx.restore();

    // Antique Cuckoo Clock House (right)
    const cuckooX = width * 0.91;
    const cuckooY = height * 0.38;
    ctx.save();
    ctx.fillStyle = "#2c190e";
    ctx.strokeStyle = "#6e472b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cuckooX - 32, cuckooY + 12);
    ctx.lineTo(cuckooX, cuckooY - 18);
    ctx.lineTo(cuckooX + 32, cuckooY + 12);
    ctx.lineTo(cuckooX + 26, cuckooY + 72);
    ctx.lineTo(cuckooX - 26, cuckooY + 72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cuckooX, cuckooY + 34, 15, 0, Math.PI * 2);
    ctx.fillStyle = "#ead8b3";
    ctx.fill();
    ctx.strokeStyle = "#b8873c";
    ctx.stroke();

    // Hanging pinecone weights (inactive when unsynchronized, active & bobbing when synced)
    const weightActive = gameState === STATE.PLAYING && game.chimeSynced;
    const weightBob = weightActive ? Math.sin(game.bobPhase * 3) * 4 : 0;
    ctx.strokeStyle = weightActive ? "rgba(240, 207, 123, 0.85)" : "rgba(120, 100, 75, 0.35)";
    ctx.beginPath();
    ctx.moveTo(cuckooX - 10, cuckooY + 72);
    ctx.lineTo(cuckooX - 10, cuckooY + 115 + weightBob);
    ctx.moveTo(cuckooX + 10, cuckooY + 72);
    ctx.lineTo(cuckooX + 10, cuckooY + 105 - weightBob);
    ctx.stroke();
    ctx.fillStyle = weightActive ? "#d49a3a" : "#4a3828";
    ctx.fillRect(cuckooX - 13, cuckooY + 115 + weightBob, 6, 14);
    ctx.fillRect(cuckooX + 7, cuckooY + 105 - weightBob, 6, 14);
    ctx.restore();

    // Hanging swinging pendulums
    const pendulums = [
      { x: width * 0.31, len: 110, phase: 0 },
      { x: width * 0.69, len: 95, phase: 1.4 },
    ];
    for (const p of pendulums) {
      const swing = Math.sin(game.bobPhase * 1.1 + p.phase) * 0.22;
      ctx.save();
      ctx.translate(p.x, 18);
      ctx.rotate(swing);
      ctx.strokeStyle = "rgba(210, 168, 86, 0.55)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, p.len);
      ctx.stroke();
      ctx.fillStyle = "#c79544";
      ctx.beginPath();
      ctx.arc(0, p.len, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f0cf7b";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Level 2 moving machinery: overhead pulley & reciprocating piston
    if (isL2) {
      const pistonY = height * 0.2 + Math.sin(game.bobPhase * 2.2) * 24;
      ctx.save();
      ctx.strokeStyle = "#d97b43";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(width * 0.22, 18);
      ctx.lineTo(width * 0.22, pistonY);
      ctx.moveTo(width * 0.78, 18);
      ctx.lineTo(width * 0.78, height * 0.4 - pistonY * 0.4);
      ctx.stroke();

      ctx.fillStyle = "#b8873c";
      ctx.fillRect(width * 0.22 - 10, pistonY, 20, 14);
      ctx.fillRect(width * 0.78 - 10, height * 0.4 - pistonY * 0.4, 20, 14);
      ctx.restore();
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
    const cx = width * 0.5 + Math.sin(game.tilt) * 45;
    const cy = height * 0.62 + Math.sin(game.bobPhase) * 3;

    ctx.save();
    ctx.translate(cx, cy);

    // Base stand & central spindle
    ctx.strokeStyle = "#8e6322";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(0, 68);
    ctx.stroke();

    ctx.fillStyle = "#4d301d";
    ctx.strokeStyle = "#c59545";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-34, 62, 68, 12, 4);
    ctx.fill();
    ctx.stroke();

    // --- NODE 1: OUTER GIMBAL RING (Brass) ---
    ctx.save();
    ctx.rotate(game.tilt);

    // Outer ring body
    ctx.strokeStyle = "#e6be6a";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.stroke();

    // Degree tick marks on outer ring
    ctx.strokeStyle = "rgba(44, 28, 16, 0.7)";
    ctx.lineWidth = 1.5;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48);
      ctx.lineTo(Math.cos(a) * 56, Math.sin(a) * 56);
      ctx.stroke();
    }

    // Outer ring rotation indicator needle (top)
    ctx.fillStyle = "#fff1c2";
    ctx.beginPath();
    ctx.arc(0, -52, 5, 0, Math.PI * 2);
    ctx.fill();

    // Pivot nodes connecting Outer & Inner rings
    for (const px of [-46, 46]) {
      ctx.fillStyle = "#f0cf7b";
      ctx.strokeStyle = "#5c3b16";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // --- NODE 2: INNER GIMBAL RING (Copper-Gold) ---
    ctx.save();
    ctx.rotate(game.innerTilt);

    ctx.strokeStyle = "#d97b43";
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.stroke();

    // Inner ring rotation indicator needle
    ctx.fillStyle = "#ffd6a8";
    ctx.beginPath();
    ctx.arc(36, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Spinning inner flywheel
    ctx.save();
    ctx.scale(Math.cos(game.spinAngle), 1);
    ctx.strokeStyle = "#f7dc94";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Central core hub
    ctx.fillStyle = "#f0cf7b";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // end Inner Ring
    ctx.restore(); // end Outer Ring

    // Visual angle feedback badge below gyroscope
    const outerDeg = Math.round((game.tilt * 180) / Math.PI);
    const innerDeg = Math.round((game.innerTilt * 180) / Math.PI);
    ctx.fillStyle = game.chimeSynced ? "rgba(74, 52, 18, 0.9)" : "rgba(30, 19, 12, 0.78)";
    ctx.strokeStyle = game.chimeSynced ? "#ffe28a" : "rgba(197, 149, 69, 0.65)";
    ctx.lineWidth = game.chimeSynced ? 2 : 1.5;
    ctx.beginPath();
    ctx.roundRect(-96, 80, 192, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = game.chimeSynced ? "#fff3b8" : "#f7deb0";
    ctx.font = "12px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const syncLabel = game.chimeSynced ? " ★ SYNCED (2x)" : "";
    const targetInfo =
      game.level === 2 && !game.chimeSynced
        ? ` (T: ${Math.round(((game.syncTargetOuter || 0) * 180) / Math.PI)}°/${Math.round(((game.syncTargetInner || 0) * 180) / Math.PI)}°)`
        : "";
    ctx.fillText(`Outer: ${outerDeg}° | Inner: ${innerDeg}°${syncLabel}${targetInfo}`, 0, 92);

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

  function drawPlayerBird() {
    if (gameState !== STATE.PLAYING && gameState !== STATE.PAUSED) return;

    const bob = Math.sin(game.bobPhase * 2.4) * 2.5;
    const flap = Math.sin(game.bobPhase * 6.5) * 0.42;
    const tilt = Math.max(-0.22, Math.min(0.22, player.vx * 0.0007));

    ctx.save();
    ctx.translate(player.x, player.y + bob);
    ctx.scale(player.facing, 1);
    ctx.rotate(tilt * player.facing);

    // Cute little shoes
    ctx.fillStyle = "#5c2b16";
    ctx.strokeStyle = "#f0cf7b";
    ctx.lineWidth = 1.5;
    for (const lx of [-7, 5]) {
      ctx.beginPath();
      ctx.moveTo(lx, 18);
      ctx.lineTo(lx, 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(lx + 3, 25, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Small flared dress
    ctx.fillStyle = "#c94c4c";
    ctx.strokeStyle = "#f4d78c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(10, -2);
    ctx.lineTo(16, 18);
    ctx.quadraticCurveTo(0, 22, -16, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dress collar
    ctx.fillStyle = "#fff3d1";
    ctx.beginPath();
    ctx.arc(0, -1, 7, 0, Math.PI);
    ctx.fill();

    // Tail feathers
    ctx.fillStyle = "#7a3b1e";
    ctx.beginPath();
    ctx.moveTo(-12, 2);
    ctx.lineTo(-26, -6);
    ctx.lineTo(-23, 6);
    ctx.closePath();
    ctx.fill();

    // Animated wing
    ctx.save();
    ctx.translate(-3, 2);
    ctx.rotate(flap - 0.2);
    ctx.fillStyle = "#a65933";
    ctx.strokeStyle = "#e6be6a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(-4, 0, 12, 6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cute round head
    ctx.fillStyle = "#8c4a27";
    ctx.strokeStyle = "#e6be6a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(2, -14, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small hat
    ctx.fillStyle = "#3a4d6b";
    ctx.strokeStyle = "#f0cf7b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(2, -23, 13, 3.5, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-5, -33, 14, 10, 4);
    ctx.fill();
    ctx.stroke();

    // Beak
    ctx.fillStyle = "#f5c451";
    ctx.beginPath();
    ctx.moveTo(13, -15);
    ctx.lineTo(22, -12);
    ctx.lineTo(13, -9);
    ctx.closePath();
    ctx.fill();

    // Eye & rosy cheek
    ctx.fillStyle = "#fff7e0";
    ctx.beginPath();
    ctx.arc(7, -16, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1e130c";
    ctx.beginPath();
    ctx.arc(8, -16, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 130, 130, 0.55)";
    ctx.beginPath();
    ctx.arc(5, -11, 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawPlatformsAndRoute() {
    for (const plat of game.platforms) {
      const px = width * plat.x;
      const py = height * plat.y;
      const level = Math.abs(plat.angle) < 0.08;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(plat.angle);

      ctx.fillStyle = "#4e301c";
      ctx.strokeStyle = level ? "#9be07b" : "#d97b43";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-plat.w * 0.5, -7, plat.w, 14, 5);
      ctx.fill();
      ctx.stroke();

      // Brass pivot pin
      ctx.fillStyle = "#f0cf7b";
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Route unlock banner at top-center
    if (gameState === STATE.PLAYING) {
      ctx.save();
      ctx.translate(width * 0.5, 36);
      ctx.fillStyle = game.routeUnlocked ? "rgba(42, 82, 46, 0.88)" : "rgba(30, 19, 12, 0.78)";
      ctx.strokeStyle = game.routeUnlocked ? "#9be07b" : "#c59545";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-105, -13, 210, 26, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = game.routeUnlocked ? "#eaffdf" : "#f7deb0";
      ctx.font = "12px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = game.routeUnlocked
        ? `★ ROUTE UNLOCKED! (${Math.min(game.score, 10)}/10 Chimes)`
        : `Level 1 — Stabilize Route: ${Math.round(game.stabilizeProgress * 100)}%`;
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
  }

  function drawWeights() {
    for (const w of game.weights) {
      ctx.save();
      // Chain from top beam
      ctx.strokeStyle = "rgba(210, 168, 86, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w.x, 18);
      ctx.lineTo(w.x, w.y);
      ctx.stroke();

      // Pinecone / brass weight body
      ctx.translate(w.x, w.y);
      ctx.fillStyle = "#8c3b27";
      ctx.strokeStyle = "#ff9d66";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, w.r * 0.78, w.r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f0cf7b";
      ctx.beginPath();
      ctx.arc(0, -w.r * 0.9, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function render() {
    drawAtticBackground();
    drawPlatformsAndRoute();
    drawWeights();
    drawChimes();
    drawCuckooGyroscope();
    drawPlayerBird();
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

  function triggerDash() {
    if (gameState !== STATE.PLAYING || player.dashTimer > 0) return;
    const totalEnergy = player.battery1 + player.battery2;
    if (totalEnergy < player.dashCost) return; // Prevent dashing when energy is unavailable

    let remaining = player.dashCost;
    if (player.battery2 >= remaining) {
      player.battery2 -= remaining;
    } else {
      remaining -= player.battery2;
      player.battery2 = 0;
      player.battery1 = Math.max(0, player.battery1 - remaining);
    }

    const dirX = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const dirY = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    const len = Math.hypot(dirX, dirY);
    const dashSpeed = 680;
    if (len > 0) {
      player.vx = (dirX / len) * dashSpeed;
      player.vy = (dirY / len) * dashSpeed;
    } else {
      player.vx = player.facing * dashSpeed;
      player.vy = 0;
    }
    player.dashTimer = 0.18;
    playChimeSound(740, 0.15);
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") keys.up = true;
    if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") keys.down = true;
    if (e.key === "q" || e.key === "Q") keys.outerLeft = true;
    if (e.key === "e" || e.key === "E") keys.outerRight = true;
    if (e.key === "z" || e.key === "Z") keys.innerLeft = true;
    if (e.key === "c" || e.key === "C") keys.innerRight = true;
    if (e.key === "Shift" || e.key === " ") {
      e.preventDefault();
      triggerDash();
    }
    if ((e.key === "p" || e.key === "P") && (gameState === STATE.PLAYING || gameState === STATE.PAUSED)) {
      setState(gameState === STATE.PLAYING ? STATE.PAUSED : STATE.PAUSED === gameState ? STATE.PLAYING : STATE.PAUSED);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") keys.up = false;
    if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") keys.down = false;
    if (e.key === "q" || e.key === "Q") keys.outerLeft = false;
    if (e.key === "e" || e.key === "E") keys.outerRight = false;
    if (e.key === "z" || e.key === "Z") keys.innerLeft = false;
    if (e.key === "c" || e.key === "C") keys.innerRight = false;
  });

  canvas.addEventListener("mousemove", (e) => {
    const rect = canvas.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    mouse.normX = Math.max(-1, Math.min(1, relX * 2 - 1));
    mouse.normY = Math.max(-1, Math.min(1, relY * 2 - 1));
    mouse.active = true;
  });

  canvas.addEventListener("mouseleave", () => {
    mouse.active = false;
  });

  startBtn.addEventListener("click", () => startGame(1));
  instructionsBtn.addEventListener("click", () => setState(STATE.INSTRUCTIONS));
  backToMenuBtn.addEventListener("click", () => setState(STATE.MENU));
  pauseBtn.addEventListener("click", () => setState(STATE.PAUSED));
  resumeBtn.addEventListener("click", () => setState(STATE.PLAYING));
  restartFromPauseBtn.addEventListener("click", () => startGame(game.level));
  restartBtn.addEventListener("click", () => startGame(game.level));
  nextLevelBtn.addEventListener("click", () => startGame(2));
  replayLevelBtn.addEventListener("click", () => startGame(game.level));
  winMainMenuBtn.addEventListener("click", () => {
    resetGame(1);
    setState(STATE.MENU);
  });
  loseMainMenuBtn.addEventListener("click", () => {
    resetGame(1);
    setState(STATE.MENU);
  });

  resizeCanvas();
  setState(STATE.MENU);
  requestAnimationFrame(loop);
})();
