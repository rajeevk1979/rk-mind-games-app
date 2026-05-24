// roadmaster/game.js

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const ROAD_WIDTH = 200;
const ROAD_LEFT = 50;
const ROAD_RIGHT = 250;
const CAR_WIDTH = 30;
const CAR_HEIGHT = 50;

// Stage configs
const STAGES = [
    { name: "Desert Speedway", length: 8000, timeLimit: 40, grassColor: "#084008", stripeColor: "#d90000", roadColor: "#1c1c1c" },
    { name: "Forest Circuit", length: 9000, timeLimit: 35, grassColor: "#052e16", stripeColor: "#0000d9", roadColor: "#222222" },
    { name: "Neon Grand Prix", length: 10000, timeLimit: 30, grassColor: "#0f052e", stripeColor: "#ffaa00", roadColor: "#0d0d0d" }
];

let currentStageIndex = 0;
let trackLength = STAGES[currentStageIndex].length;
let timeLeft = STAGES[currentStageIndex].timeLimit;

// Game states: 'countdown', 'playing', 'paused', 'gameover', 'finished'
let gameState = 'countdown'; 
let score = 0;
let lap = 1;
let lives = 3;
let position = 6; // 1st to 6th
let gameInterval;
let lastTime = 0;
let isPaused = false;
let isGameOver = false;

let playerSpeed = 0; // Starts at 0 for countdown
let targetSpeed = 0;
let maxSpeed = 10;
let minSpeed = 2;

// Road scrolling offset
let roadOffset = 0;
let lapDistance = 0; // Distance traveled in the current lap

// Countdown states
let countdownTimer = 3.0; // 3 seconds countdown
let beepPlayed = [false, false, false]; // red, yellow, green beeps

// Win flag off waving state
let flagOffset = 0;

// Audio Synthesizer Class using Web Audio API
class AudioController {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.volume = 0.5;
        this.muted = false;
        
        // Music state
        this.loopTimeout = null;
        this.playing = false;

        // Engine sound nodes
        this.engineOsc = null;
        this.engineGain = null;
    }

    init() {
        if (this.ctx) return;
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.connect(this.ctx.destination);
        this.updateVolume();
    }

    updateVolume() {
        if (!this.masterGain) return;
        this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
        if (this.engineGain) {
            this.engineGain.gain.setValueAtTime(this.muted ? 0 : this.volume * 0.04, this.ctx.currentTime);
        }
    }

    setVolume(val) {
        this.volume = parseFloat(val);
        this.init();
        this.updateVolume();
    }

    toggleMute() {
        this.muted = !this.muted;
        this.init();
        this.updateVolume();
        return this.muted;
    }

    playNote(freq, start, duration, type = 'sine') {
        if (!this.ctx || this.muted) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        
        osc.connect(gain);
        gain.connect(this.masterGain);
        
        osc.start(start);
        osc.stop(start + duration);
    }

    playBeep(freq, duration = 0.15) {
        this.init();
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        this.playNote(freq, this.ctx.currentTime, duration, 'triangle');
    }

    startMusic() {
        this.init();
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        if (this.playing) return;
        this.playing = true;
        this.playThemeLoop();
        this.startEngine();
    }

    stopMusic() {
        this.playing = false;
        this.stopEngine();
        if (this.loopTimeout) {
            clearTimeout(this.loopTimeout);
            this.loopTimeout = null;
        }
    }

    playThemeLoop() {
        if (!this.playing) return;
        const now = this.ctx.currentTime;
        
        // Energetic Chiptune Driving Theme
        const notes = [
            294, 294, 349, 392, 440, 440, 392, 349,
            294, 294, 349, 392, 523, 440, 392, 0,
            294, 294, 349, 392, 440, 440, 392, 349,
            349, 392, 440, 440, 466, 494, 523, 587
        ];
        
        const durations = [
            0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2,
            0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2,
            0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2,
            0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.5
        ];

        let totalDuration = 0;
        notes.forEach((freq, idx) => {
            if (this.playing && freq > 0) {
                this.playNote(freq, now + totalDuration, durations[idx] * 0.9, 'triangle');
            }
            totalDuration += durations[idx];
        });

        this.loopTimeout = setTimeout(() => {
            this.playThemeLoop();
        }, totalDuration * 1000);
    }

    startEngine() {
        if (!this.ctx || this.muted) return;
        this.stopEngine();

        this.engineOsc = this.ctx.createOscillator();
        this.engineGain = this.ctx.createGain();

        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.setValueAtTime(60, this.ctx.currentTime); // Idle

        this.engineGain.gain.setValueAtTime(this.volume * 0.04, this.ctx.currentTime);

        this.engineOsc.connect(this.engineGain);
        this.engineGain.connect(this.masterGain);

        this.engineOsc.start();
    }

    updateEnginePitch(speed) {
        if (!this.engineOsc || this.muted || !this.playing) return;
        const freq = 60 + speed * 12;
        this.engineOsc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    }

    stopEngine() {
        if (this.engineOsc) {
            try { this.engineOsc.stop(); } catch(e) {}
            this.engineOsc.disconnect();
            this.engineOsc = null;
        }
        if (this.engineGain) {
            this.engineGain.disconnect();
            this.engineGain = null;
        }
    }

    playCrash() {
        this.init();
        if (this.muted || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(30, now + 0.65);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.start(now);
        osc.stop(now + 0.65);
    }

    playOvertake() {
        this.init();
        if (this.muted || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.08);
    }

    playVictory() {
        this.init();
        const now = this.ctx.currentTime;
        // Joyful ascending arpeggio
        const notes = [262, 330, 392, 523, 392, 523, 659, 784];
        notes.forEach((freq, idx) => {
            this.playNote(freq, now + idx * 0.15, 0.25, 'triangle');
        });
    }
}

const audio = new AudioController();

// Player entity:
let playerCar = {
    x: 135,
    y: 350,
    width: CAR_WIDTH,
    height: CAR_HEIGHT,
    color: '#ffff00',
    trackProgress: 0 // Absolute distance down the track
};

// 5 Opponent AI Entities:
let aiCars = [
    { name: 'Red Bolt', color: '#ff3333', x: 65, y: 0, trackProgress: 500, targetSpeed: 6.0, speed: 6.0, lane: 0 },
    { name: 'Pink Panther', color: '#ffb8ff', x: 135, y: 0, trackProgress: 1000, targetSpeed: 6.5, speed: 6.5, lane: 1 },
    { name: 'Cyan Comet', color: '#00ffff', x: 205, y: 0, trackProgress: 1500, targetSpeed: 7.0, speed: 7.0, lane: 2 },
    { name: 'Amber Arrow', color: '#ffaa00', x: 65, y: 0, trackProgress: 2000, targetSpeed: 7.5, speed: 7.5, lane: 0 },
    { name: 'Shadow Racer', color: '#8c8c8c', x: 205, y: 0, trackProgress: 2500, targetSpeed: 8.2, speed: 8.2, lane: 2 }
];

// NPC Traffic Obstacle Cars:
let npcCars = [];

// Input handling
let keys = {};
document.addEventListener('keydown', e => {
    keys[e.keyCode] = true;
    if (e.keyCode === 80) togglePause();
});
document.addEventListener('keyup', e => {
    keys[e.keyCode] = false;
});

function steerPlayer() {
    if (gameState !== 'playing') return;
    
    // Left: ArrowLeft (37) or A (65)
    if (keys[37] || keys[65]) {
        if (playerCar.x - 4 >= ROAD_LEFT) playerCar.x -= 4;
    }
    // Right: ArrowRight (39) or D (68)
    if (keys[39] || keys[68]) {
        if (playerCar.x + 4 <= ROAD_RIGHT - CAR_WIDTH) playerCar.x += 4;
    }
    // Accelerate: ArrowUp (38) or W (87)
    if (keys[38] || keys[87]) {
        targetSpeed = maxSpeed;
    } 
    // Decelerate / Brake: ArrowDown (40) or S (83)
    else if (keys[40] || keys[83]) {
        targetSpeed = minSpeed;
    } 
    // Cruising decay
    else {
        targetSpeed = 4;
    }

    if (playerSpeed < targetSpeed) playerSpeed += 0.15;
    else if (playerSpeed > targetSpeed) playerSpeed -= 0.25;
}

function handleCountdown(dt) {
    countdownTimer -= dt / 1000;
    
    if (countdownTimer > 2.0 && countdownTimer <= 3.0) {
        if (!beepPlayed[0]) {
            audio.playBeep(220, 0.2); // Red light beep
            beepPlayed[0] = true;
        }
    } else if (countdownTimer > 1.0 && countdownTimer <= 2.0) {
        if (!beepPlayed[1]) {
            audio.playBeep(220, 0.2); // Yellow light beep
            beepPlayed[1] = true;
        }
    } else if (countdownTimer > 0.0 && countdownTimer <= 1.0) {
        if (!beepPlayed[2]) {
            audio.playBeep(440, 0.4); // Green light beep!
            beepPlayed[2] = true;
        }
    }

    if (countdownTimer <= 0) {
        gameState = 'playing';
        playerSpeed = 4;
        audio.startMusic();
    }
}

function updatePositions() {
    // Collect all racer track progresses
    const racers = [
        { id: 'player', progress: playerCar.trackProgress },
        ...aiCars.map((ai, idx) => ({ id: `ai-${idx}`, progress: ai.trackProgress }))
    ];

    // Sort descending by progress
    racers.sort((a, b) => b.progress - a.progress);

    // Find player position
    const playerRank = racers.findIndex(r => r.id === 'player') + 1;
    position = playerRank;

    let posText = "6th";
    if (position === 1) posText = "1st";
    else if (position === 2) posText = "2nd";
    else if (position === 3) posText = "3rd";
    else if (position === 4) posText = "4th";
    else if (position === 5) posText = "5th";

    document.getElementById('position').innerText = posText;
}

function updateAI() {
    aiCars.forEach(ai => {
        // AI advances forward based on their speed
        ai.trackProgress += ai.speed;

        // Minor steering to stay inside lanes and wobble naturally
        if (Math.random() < 0.02) {
            const laneCenters = [65, 135, 205];
            // Shift lane occasionally
            if (Math.random() < 0.3) {
                ai.lane = Math.floor(Math.random() * laneCenters.length);
            }
        }

        const targetX = [65, 135, 205][ai.lane];
        if (ai.x < targetX) ai.x += 1;
        else if (ai.x > targetX) ai.x -= 1;
    });
}

function checkRacerCollisions() {
    const py = playerCar.y;

    aiCars.forEach(ai => {
        if (ai.eaten) return; // ignore visual cleanup

        // Render AI car relative to the player
        const relativeY = py - (ai.trackProgress - playerCar.trackProgress);

        // Check if on-screen and colliding
        if (relativeY > 0 && relativeY < canvas.height + 60) {
            const hit = (
                playerCar.x < ai.x + CAR_WIDTH &&
                playerCar.x + CAR_WIDTH > ai.x &&
                py < relativeY + CAR_HEIGHT &&
                py + CAR_HEIGHT > relativeY
            );

            if (hit) {
                handleRacerCrash();
            }
        }
    });

    // Check NPC traffic obstacle collisions
    npcCars.forEach(npc => {
        const relativeY = py - (npc.trackProgress - playerCar.trackProgress);

        if (relativeY > 0 && relativeY < canvas.height + 60) {
            const hit = (
                playerCar.x < npc.x + CAR_WIDTH &&
                playerCar.x + CAR_WIDTH > npc.x &&
                py < relativeY + CAR_HEIGHT &&
                py + CAR_HEIGHT > relativeY
            );

            if (hit) {
                handleRacerCrash();
            }
        }
    });
}

function handleRacerCrash() {
    lives--;
    audio.playCrash();
    updateLivesUI();
    
    if (lives <= 0) {
        endGame();
    } else {
        // Halt speed and drop player back
        playerSpeed = minSpeed;
        playerCar.x = 135;
        playerCar.trackProgress = Math.max(0, playerCar.trackProgress - 800); // Set back slightly on crash
        
        lastTime = performance.now();
        gameInterval = requestAnimationFrame(updateGameLoop);
    }
}

function updateGameLoop(time = 0) {
    if (isPaused || isGameOver || gameState === 'finished') return;

    const dt = time - lastTime;
    lastTime = time;

    const stage = STAGES[currentStageIndex];

    if (gameState === 'countdown') {
        handleCountdown(dt);
    } else if (gameState === 'playing') {
        steerPlayer();
        
        // Progress down the track
        playerCar.trackProgress += playerSpeed;
        lapDistance += playerSpeed;
        score = Math.floor(playerCar.trackProgress / 10);
        updateScoreUI();
        updateHighScore();

        // Lap Timer countdown
        timeLeft -= dt / 1000;
        updateTimerUI();

        if (timeLeft <= 0) {
            handleTimeOut();
            return;
        }

        // Check Lap Completion finish lines
        if (lapDistance >= stage.length) {
            if (lap < 3) {
                lap++;
                lapDistance = 0;
                timeLeft = stage.timeLimit; // Reset timer for new lap
                audio.playOvertake();
                document.getElementById('lap').innerText = `${lap} / 3`;
            } else {
                // Completed Lap 3: Finish Race!
                handleRaceFinish();
                return;
            }
        }

        updateAI();

        // Update and recycle NPC traffic cars throughout the game
        npcCars.forEach(npc => {
            npc.trackProgress += npc.speed;
            
            // Recycle NPC cars when they fall far behind the player
            if (playerCar.trackProgress - npc.trackProgress > 300) {
                npc.trackProgress = playerCar.trackProgress + 600 + Math.random() * 600;
                npc.lane = Math.floor(Math.random() * 3);
                npc.x = [65, 135, 205][npc.lane];
                npc.speed = 2.5 + Math.random() * 2.0; // Slow traffic speeds
                const trafficColors = ['#006633', '#003366', '#999999', '#cccccc', '#660066', '#663300'];
                npc.color = trafficColors[Math.floor(Math.random() * trafficColors.length)];
            }
        });

        updatePositions();
        checkRacerCollisions();
    }

    // Scroll lines
    roadOffset += playerSpeed;

    // Drawing Frame
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawCircuitRoad();
    
    // Draw AI cars relative to player
    aiCars.forEach(ai => {
        const relativeY = playerCar.y - (ai.trackProgress - playerCar.trackProgress);
        if (relativeY >= -CAR_HEIGHT && relativeY <= canvas.height) {
            drawCarEntity({ x: ai.x, y: relativeY, color: ai.color }, false);
        }
    });

    // Draw NPC traffic obstacle cars relative to player
    npcCars.forEach(npc => {
        const relativeY = playerCar.y - (npc.trackProgress - playerCar.trackProgress);
        if (relativeY >= -CAR_HEIGHT && relativeY <= canvas.height) {
            drawCarEntity({ x: npc.x, y: relativeY, color: npc.color }, false);
        }
    });

    // Draw scrolling finish line if near lap completion
    const distanceToFinish = stage.length - lapDistance;
    if (distanceToFinish < canvas.height && distanceToFinish > -100) {
        const lineY = playerCar.y + distanceToFinish;
        drawFinishLine(lineY);
    }

    // Draw Player
    drawCarEntity(playerCar, true);

    // Draw traffic lights overlay in countdown
    if (gameState === 'countdown') {
        drawTrafficLights();
    }

    gameInterval = requestAnimationFrame(updateGameLoop);
}

function drawCircuitRoad() {
    const stage = STAGES[currentStageIndex];

    // Grass colors specific to the active Stage theme
    ctx.fillStyle = stage.grassColor;
    ctx.fillRect(0, 0, ROAD_LEFT, canvas.height);
    ctx.fillRect(ROAD_RIGHT, 0, canvas.width - ROAD_RIGHT, canvas.height);

    // Striped shoulders scrolling
    const stripeHeight = 40;
    const stripeOffset = Math.floor(roadOffset) % (stripeHeight * 2);
    for (let y = -stripeHeight * 2 + stripeOffset; y < canvas.height; y += stripeHeight * 2) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ROAD_LEFT - 5, y, 5, stripeHeight);
        ctx.fillRect(ROAD_RIGHT, y, 5, stripeHeight);
        
        ctx.fillStyle = stage.stripeColor;
        ctx.fillRect(ROAD_LEFT - 5, y + stripeHeight, 5, stripeHeight);
        ctx.fillRect(ROAD_RIGHT, y + stripeHeight, 5, stripeHeight);
    }

    // Main Asphalt
    ctx.fillStyle = stage.roadColor;
    ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, canvas.height);

    // Dotted white separator lines
    ctx.fillStyle = '#ffffff';
    const dashLength = 30;
    const dashGap = 30;
    const scrollOffset = Math.floor(roadOffset) % (dashLength + dashGap);
    for (let y = -dashLength - dashGap + scrollOffset; y < canvas.height; y += dashLength + dashGap) {
        ctx.fillRect(ROAD_LEFT + 65, y, 4, dashLength);
        ctx.fillRect(ROAD_LEFT + 135, y, 4, dashLength);
    }
}

function drawFinishLine(y) {
    // Draw black and white checkerboard finish line across the asphalt
    const blockWidth = 10;
    const blockHeight = 10;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ROAD_LEFT, y, ROAD_WIDTH, blockHeight * 2);

    ctx.fillStyle = '#000000';
    for (let x = ROAD_LEFT; x < ROAD_RIGHT; x += blockWidth * 2) {
        ctx.fillRect(x, y, blockWidth, blockHeight);
        ctx.fillRect(x + blockWidth, y + blockHeight, blockWidth, blockHeight);
    }
}

function drawCarEntity(car, isPlayer = false) {
    ctx.fillStyle = car.color;
    ctx.fillRect(car.x, car.y + 8, CAR_WIDTH, CAR_HEIGHT - 16);
    
    // Windshield glass
    ctx.fillStyle = '#b3f0ff';
    ctx.fillRect(car.x + 4, car.y + 15, CAR_WIDTH - 8, 12);
    ctx.fillStyle = '#000000';
    ctx.fillRect(car.x + 6, car.y + 17, CAR_WIDTH - 12, 8); 
    
    // Bonnet
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(car.x + CAR_WIDTH / 2, car.y + 8, CAR_WIDTH / 2, Math.PI, 0, false);
    ctx.fill();

    // Tires
    ctx.fillStyle = '#333';
    ctx.fillRect(car.x - 3, car.y + 8, 3, 10);
    ctx.fillRect(car.x + CAR_WIDTH, car.y + 8, 3, 10);
    ctx.fillRect(car.x - 3, car.y + CAR_HEIGHT - 18, 3, 10);
    ctx.fillRect(car.x + CAR_WIDTH, car.y + CAR_HEIGHT - 18, 3, 10);

    if (isPlayer) {
        ctx.fillStyle = '#ffff99';
        ctx.fillRect(car.x + 2, car.y + 3, 4, 3);
        ctx.fillRect(car.x + CAR_WIDTH - 6, car.y + 3, 4, 3);
        
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(car.x, car.y + CAR_HEIGHT - 4, 6, 4);
        ctx.fillRect(car.x + CAR_WIDTH - 6, car.y + CAR_HEIGHT - 4, 6, 4);
    } else {
        ctx.fillStyle = '#111';
        ctx.fillRect(car.x - 2, car.y + CAR_HEIGHT - 8, CAR_WIDTH + 4, 3);
    }
}

function drawTrafficLights() {
    // Black card backplate
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(40, 100, 220, 80);
    ctx.strokeStyle = '#ffff00';
    ctx.strokeRect(40, 100, 220, 80);

    const radius = 22;
    const centerY = 140;

    // 1. Red Light
    ctx.fillStyle = (countdownTimer > 2.0 && countdownTimer <= 3.0) ? '#ff3333' : '#4a0000';
    if (countdownTimer > 2.0 && countdownTimer <= 3.0) ctx.shadowColor = '#ff3333';
    ctx.beginPath();
    ctx.arc(80, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0; // Clear

    // 2. Yellow Light
    ctx.fillStyle = (countdownTimer > 1.0 && countdownTimer <= 2.0) ? '#ffaa00' : '#4a2f00';
    if (countdownTimer > 1.0 && countdownTimer <= 2.0) ctx.shadowColor = '#ffaa00';
    ctx.beginPath();
    ctx.arc(150, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // 3. Green Light
    ctx.fillStyle = (countdownTimer > 0.0 && countdownTimer <= 1.0) ? '#33ff33' : '#004a00';
    if (countdownTimer > 0.0 && countdownTimer <= 1.0) ctx.shadowColor = '#33ff33';
    ctx.beginPath();
    ctx.arc(220, centerY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
}

function drawCheckeredFlag() {
    flagOffset += 0.2;
    const block = 15;
    const startY = 150;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(10, 80, 280, 180);
    ctx.strokeStyle = '#ffff00';
    ctx.strokeRect(10, 80, 280, 180);

    // Draw waving checker blocks
    for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 12; c++) {
            const waveX = Math.sin(c * 0.5 + flagOffset) * 6;
            ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#000000';
            ctx.fillRect(40 + c * block + waveX, startY + r * block, block, block);
        }
    }

    ctx.fillStyle = '#ffaa00';
    ctx.font = 'bold 20px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    
    let suffix = "th";
    if (position === 1) suffix = "st";
    else if (position === 2) suffix = "nd";
    else if (position === 3) suffix = "rd";
    
    ctx.fillText("FINISH!", 150, 115);
    ctx.font = 'bold 16px "Segoe UI", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`You Placed: ${position}${suffix}`, 150, 240);
}

function handleTimeOut() {
    isGameOver = true;
    audio.stopMusic();
    cancelAnimationFrame(gameInterval);

    const overScreen = document.getElementById('game-over');
    overScreen.classList.remove('hidden');
    overScreen.querySelector('h2').innerText = "TIME OUT!";
    overScreen.querySelector('p').innerHTML = `Lap limit expired!<br>Score: <span id="final-score">${score}</span>`;
}

function handleRaceFinish() {
    gameState = 'finished';
    audio.stopMusic();
    audio.playVictory();
    
    saveScoreToLeaderboard(score, currentStageIndex + 1);
    updateHighScore();

    // Redraw with Checkered flag waving
    let animateWin = () => {
        if (gameState !== 'finished') return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawCircuitRoad();
        drawCarEntity(playerCar, true);
        drawCheckeredFlag();
        requestAnimationFrame(animateWin);
    };
    animateWin();

    setTimeout(() => {
        const overScreen = document.getElementById('game-over');
        overScreen.classList.remove('hidden');
        
        let suffix = "th";
        if (position === 1) suffix = "st";
        else if (position === 2) suffix = "nd";
        else if (position === 3) suffix = "rd";

        overScreen.querySelector('h2').innerText = "RACE COMPLETED!";
        overScreen.querySelector('p').innerHTML = `Final Position: <strong>${position}${suffix}</strong><br>Stage Cleared!<br>Final Score: <span id="final-score">${score}</span>`;
        
        // If finished in top 3, advance stage capability!
        if (position <= 3 && currentStageIndex < STAGES.length - 1) {
            currentStageIndex++;
        }
    }, 4000);
}

function updateTimerUI() {
    const el = document.getElementById('timer');
    if (timeLeft < 0) timeLeft = 0;
    el.innerText = `${timeLeft.toFixed(1)}s`;

    if (timeLeft < 10.0) {
        el.classList.add('timer-warn');
    } else {
        el.classList.remove('timer-warn');
    }
}

function updateScoreUI() {
    document.getElementById('score').innerText = score;
}

function updateLivesUI() {
    const container = document.getElementById('lives-container');
    container.innerHTML = '';
    for (let i = 0; i < lives; i++) {
        const div = document.createElement('div');
        div.className = 'life-icon';
        container.appendChild(div);
    }
}

function updateHighScore() {
    const highScore = localStorage.getItem('roadmaster-high-score') || 0;
    if (score > highScore) {
        localStorage.setItem('roadmaster-high-score', score);
        document.getElementById('high-score').innerText = score;
    } else {
        document.getElementById('high-score').innerText = highScore;
    }
}

function showLeaderboard() {
    if (!isPaused && !isGameOver && gameState !== 'finished') {
        togglePause();
    }
    
    const leaderboard = getLeaderboard();
    const tbody = document.getElementById('leaderboard-body');
    tbody.innerHTML = '';
    
    if (leaderboard.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4">No scores yet!</td></tr>`;
    } else {
        leaderboard.forEach((entry, idx) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>#${idx + 1}</strong></td>
                <td>${escapeHtml(entry.name)}</td>
                <td>${entry.score}</td>
                <td>${entry.level}</td>
            `;
            tbody.appendChild(tr);
        });
    }
    document.getElementById('leaderboard-screen').classList.remove('hidden');
}

function hideLeaderboard() {
    document.getElementById('leaderboard-screen').classList.add('hidden');
}

function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function displayWelcome() {
    const savedName = localStorage.getItem('game-username') || 'Player';
    const welcomeEl = document.getElementById('welcome-message');
    if (welcomeEl) {
        welcomeEl.innerHTML = `Welcome, <strong>${savedName}</strong>!`;
    }
}

function getLeaderboard() {
    const data = localStorage.getItem('roadmaster-top-10');
    return data ? JSON.parse(data) : [];
}

function saveScoreToLeaderboard(score, level) {
    if (score <= 0) return;
    const name = localStorage.getItem('game-username') || 'Player';
    const leaderboard = getLeaderboard();
    
    leaderboard.push({
        name: name,
        score: score,
        level: level,
        date: new Date().toLocaleDateString()
    });
    
    leaderboard.sort((a, b) => b.score - a.score);
    
    const top10 = leaderboard.slice(0, 10);
    localStorage.setItem('roadmaster-top-10', JSON.stringify(top10));
}

function endGame() {
    if (isGameOver) return;
    isGameOver = true;
    audio.stopMusic();
    cancelAnimationFrame(gameInterval);

    saveScoreToLeaderboard(score, currentStageIndex + 1);
    updateHighScore();

    const overScreen = document.getElementById('game-over');
    overScreen.classList.remove('hidden');
    overScreen.querySelector('h2').innerText = "GAME OVER";
    overScreen.querySelector('p').innerHTML = `Score: <span id="final-score">${score}</span>`;
}

function togglePause() {
    if (isGameOver || gameState === 'finished') return;
    isPaused = !isPaused;
    
    const pauseScreen = document.getElementById('pause-screen');
    const pauseBtn = document.getElementById('pause-btn');
    
    if (isPaused) {
        pauseScreen.classList.remove('hidden');
        if (pauseBtn) pauseBtn.innerText = 'Resume';
        audio.stopMusic();
        cancelAnimationFrame(gameInterval);
    } else {
        pauseScreen.classList.add('hidden');
        if (pauseBtn) pauseBtn.innerText = 'Pause';
        if (gameState === 'playing') audio.startMusic();
        lastTime = performance.now();
        updateGameLoop();
    }
}

function resetGame() {
    score = 0;
    lap = 1;
    lives = 3;
    isPaused = false;
    isGameOver = false;
    gameState = 'countdown';
    
    countdownTimer = 3.0;
    beepPlayed = [false, false, false];

    const stage = STAGES[currentStageIndex];
    trackLength = stage.length;
    timeLeft = stage.timeLimit;
    lapDistance = 0;
    
    playerSpeed = 0;
    targetSpeed = 0;

    document.getElementById('stage').innerText = stage.name;
    document.getElementById('lap').innerText = `${lap} / 3`;
    document.getElementById('timer').innerText = `${timeLeft.toFixed(1)}s`;
    document.getElementById('timer').classList.remove('timer-warn');

    document.getElementById('game-over').classList.add('hidden');
    document.getElementById('pause-screen').classList.add('hidden');
    hideLeaderboard();

    const pauseBtn = document.getElementById('pause-btn');
    if (pauseBtn) pauseBtn.innerText = 'Pause';

    updateScoreUI();
    updateLivesUI();
    updateHighScore();

    playerCar.x = 135;
    playerCar.trackProgress = 0;
    keys = {};

    // Position AI Cars on the starting grid in columns
    aiCars.forEach((ai, idx) => {
        ai.lane = idx % 3;
        ai.x = [65, 135, 205][ai.lane];
        ai.trackProgress = 200 + idx * 180; // Grid slots staggered ahead
        ai.speed = ai.targetSpeed;
        ai.eaten = false;
    });

    // Initialize NPC traffic obstacle cars spaced along the track
    const trafficColors = ['#006633', '#003366', '#999999', '#cccccc', '#660066', '#663300'];
    npcCars = [
        { lane: 0, x: 65, trackProgress: 800, speed: 3.2, color: trafficColors[0] },
        { lane: 1, x: 135, trackProgress: 1400, speed: 3.8, color: trafficColors[1] },
        { lane: 2, x: 205, trackProgress: 2000, speed: 2.8, color: trafficColors[2] }
    ];

    cancelAnimationFrame(gameInterval);
    audio.stopMusic();
    
    lastTime = performance.now();
    updateGameLoop();
}

// Side Panel buttons bindings
document.getElementById('new-game-btn').addEventListener('click', resetGame);
document.getElementById('pause-btn').addEventListener('click', togglePause);
document.getElementById('end-game-btn').addEventListener('click', endGame);
document.getElementById('leaderboard-btn').addEventListener('click', showLeaderboard);
document.getElementById('close-leaderboard-btn').addEventListener('click', hideLeaderboard);
document.getElementById('restart-btn').addEventListener('click', resetGame);
document.getElementById('resume-btn').addEventListener('click', togglePause);

// Audio UI controls triggers
const audioBtn = document.getElementById('audio-toggle-btn');
const volSlider = document.getElementById('volume-slider');

audioBtn.addEventListener('click', () => {
    const isMuted = audio.toggleMute();
    audioBtn.innerText = isMuted ? 'Music: OFF' : 'Music: ON';
    audioBtn.style.color = isMuted ? '#888' : 'var(--text-color)';
});

volSlider.addEventListener('input', (e) => {
    audio.setVolume(e.target.value);
});

volSlider.addEventListener('change', (e) => {
    e.target.blur();
});

volSlider.addEventListener('keydown', (e) => {
    if ([37, 38, 39, 40].includes(e.keyCode)) {
        e.preventDefault();
        e.target.blur();
    }
});

// Initialize
displayWelcome();
updateLivesUI();
updateHighScore();
resetGame();
