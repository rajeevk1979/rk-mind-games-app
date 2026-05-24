// pacman/game.js

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

const TILE_SIZE = 20;
const COLS = 19;
const ROWS = 22;

// Map representation:
// 1 = Wall, 2 = Pellet, 3 = Energizer, 0 = Empty, 4 = Ghost Cage Gate / Cage Space
const INITIAL_MAP = [
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [1,3,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,3,1],
    [1,2,1,1,2,1,1,1,2,1,2,1,1,1,2,1,1,2,1],
    [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
    [1,2,1,1,2,1,2,1,1,1,1,1,2,1,2,1,1,2,1],
    [1,2,2,2,2,1,2,2,2,1,2,2,2,1,2,2,2,2,1],
    [1,1,1,1,2,1,1,1,0,1,0,1,1,1,2,1,1,1,1],
    [0,0,0,1,2,1,0,0,0,0,0,0,0,1,2,1,0,0,0],
    [1,1,1,1,2,1,0,1,1,4,1,1,0,1,2,1,1,1,1],
    [0,0,0,0,2,0,0,1,4,4,4,1,0,0,2,0,0,0,0],
    [1,1,1,1,2,1,0,1,1,1,1,1,0,1,2,1,1,1,1],
    [0,0,0,1,2,1,0,0,0,0,0,0,0,1,2,1,0,0,0],
    [1,1,1,1,2,1,2,1,1,1,1,1,2,1,2,1,1,1,1],
    [1,2,2,2,2,2,2,2,2,1,2,2,2,2,2,2,2,2,1],
    [1,2,1,1,2,1,1,1,2,1,2,1,1,1,2,1,1,2,1],
    [1,3,2,1,2,2,2,2,2,0,2,2,2,2,2,1,2,3,1],
    [1,1,2,1,2,1,2,1,1,1,1,1,2,1,2,1,2,1,1],
    [1,2,2,2,2,1,2,2,2,1,2,2,2,1,2,2,2,2,1],
    [1,2,1,1,1,1,1,1,2,1,2,1,1,1,1,1,1,2,1],
    [1,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1],
    [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
    [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]
];

let map = JSON.parse(JSON.stringify(INITIAL_MAP));

// Game states:
let score = 0;
let level = 1;
let lives = 3;
let isPaused = false;
let isGameOver = false;
let gameInterval;
let frightenedTimer = 0;
let frightenedMode = false;
let totalPellets = countPellets();

// Audio Synthesizer Class using Web Audio API
class AudioController {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.volume = 0.5;
        this.muted = false;
        this.activeNodes = [];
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
        
        gain.gain.setValueAtTime(0.15, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        
        osc.connect(gain);
        gain.connect(this.masterGain);
        
        osc.start(start);
        osc.stop(start + duration);
        
        this.activeNodes.push(osc);
    }

    playTheme() {
        this.init();
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        
        const now = this.ctx.currentTime;
        const notes = [
            247, 494, 370, 311, 494, 370, 311, 0,
            262, 523, 392, 330, 523, 392, 330, 0,
            247, 494, 370, 311, 494, 370, 311, 0,
            311, 330, 349, 349, 370, 392, 415, 440, 466, 494
        ];
        
        const durations = [
            0.12, 0.12, 0.12, 0.12, 0.06, 0.12, 0.24, 0.05,
            0.12, 0.12, 0.12, 0.12, 0.06, 0.12, 0.24, 0.05,
            0.12, 0.12, 0.12, 0.12, 0.06, 0.12, 0.24, 0.05,
            0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.25
        ];

        let startOffset = now;
        notes.forEach((freq, idx) => {
            if (freq > 0) {
                this.playNote(freq, startOffset, durations[idx], 'triangle');
            }
            startOffset += durations[idx];
        });
    }

    playChomp() {
        this.init();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.type = 'triangle';
        const now = this.ctx.currentTime;
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.linearRampToValueAtTime(700, now + 0.08);
        osc.frequency.linearRampToValueAtTime(400, now + 0.16);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.16);
    }

    playDeath() {
        this.init();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.type = 'sawtooth';
        const now = this.ctx.currentTime;
        osc.frequency.setValueAtTime(550, now);
        osc.frequency.exponentialRampToValueAtTime(50, now + 0.8);
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        osc.start(now);
        osc.stop(now + 0.8);
    }

    playEatGhost() {
        this.init();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.type = 'square';
        const now = this.ctx.currentTime;
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(1000, now + 0.35);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
    }
}

const audio = new AudioController();

// Pacman Entity:
let pacman = {
    x: 9 * TILE_SIZE,
    y: 15 * TILE_SIZE,
    dir: {x: 0, y: 0},
    nextDir: {x: 0, y: 0},
    speed: 2,
    angle: 0.2, // Chomp mouth size
    mouthClosing: true
};

// Ghosts Entities:
let ghosts = [
    { name: 'Blinky', color: '#ff0000', x: 9 * TILE_SIZE, y: 8 * TILE_SIZE, dir: {x: 1, y: 0}, speed: 1, inCage: false, frightened: false, eaten: false },
    { name: 'Pinky', color: '#ffb8ff', x: 8 * TILE_SIZE, y: 9 * TILE_SIZE, dir: {x: 0, y: -1}, speed: 1, inCage: true, frightened: false, eaten: false },
    { name: 'Inky', color: '#00ffff', x: 9 * TILE_SIZE, y: 9 * TILE_SIZE, dir: {x: 0, y: -1}, speed: 1, inCage: true, frightened: false, eaten: false },
    { name: 'Clyde', color: '#ffb852', x: 10 * TILE_SIZE, y: 9 * TILE_SIZE, dir: {x: 0, y: -1}, speed: 1, inCage: true, frightened: false, eaten: false }
];

function countPellets() {
    let count = 0;
    map.forEach(row => {
        row.forEach(val => {
            if (val === 2 || val === 3) count++;
        });
    });
    return count;
}

function drawMap() {
    map.forEach((row, r) => {
        row.forEach((val, c) => {
            if (val === 1) {
                // Wall
                ctx.fillStyle = '#2121de';
                ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = '#050510';
                ctx.strokeRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
            } else if (val === 2) {
                // Pellet
                ctx.fillStyle = '#ffb8ae';
                ctx.beginPath();
                ctx.arc(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, 3, 0, Math.PI * 2);
                ctx.fill();
            } else if (val === 3) {
                // Energizer (Blinking)
                if (Math.floor(Date.now() / 250) % 2 === 0) {
                    ctx.fillStyle = '#ffff00';
                    ctx.beginPath();
                    ctx.arc(c * TILE_SIZE + TILE_SIZE / 2, r * TILE_SIZE + TILE_SIZE / 2, 7, 0, Math.PI * 2);
                    ctx.fill();
                }
            } else if (val === 4) {
                // Ghost Cage Hatch
                ctx.fillStyle = '#12123d';
                ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);
                if (r === 8 && c === 9) {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE + 8, TILE_SIZE, 4);
                }
            }
        });
    });
}

function drawPacman() {
    ctx.fillStyle = '#ffff00';
    const centerX = pacman.x + TILE_SIZE / 2;
    const centerY = pacman.y + TILE_SIZE / 2;
    const radius = TILE_SIZE / 2 - 1;

    // Mouth animation angles based on direction
    let rotation = 0;
    if (pacman.dir.x === 1) rotation = 0;
    else if (pacman.dir.x === -1) rotation = Math.PI;
    else if (pacman.dir.y === 1) rotation = Math.PI / 2;
    else if (pacman.dir.y === -1) rotation = -Math.PI / 2;

    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    
    // Draw sector with gap (mouth)
    ctx.arc(
        centerX,
        centerY,
        radius,
        rotation + pacman.angle,
        rotation + Math.PI * 2 - pacman.angle
    );
    ctx.lineTo(centerX, centerY);
    ctx.fill();

    // Chomp mouth updates
    if (pacman.dir.x !== 0 || pacman.dir.y !== 0) {
        if (pacman.mouthClosing) {
            pacman.angle -= 0.05;
            if (pacman.angle <= 0.05) pacman.mouthClosing = false;
        } else {
            pacman.angle += 0.05;
            if (pacman.angle >= 0.4) pacman.mouthClosing = true;
        }
    }
}

function drawGhosts() {
    ghosts.forEach(ghost => {
        ctx.beginPath();
        const centerX = ghost.x + TILE_SIZE / 2;
        const centerY = ghost.y + TILE_SIZE / 2;
        const radius = TILE_SIZE / 2 - 1;

        if (ghost.eaten) {
            // Eaten state: Just eyes
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(centerX - 4, centerY - 2, 3, 0, Math.PI * 2);
            ctx.arc(centerX + 4, centerY - 2, 3, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#0000ff';
            ctx.beginPath();
            ctx.arc(centerX - 4, centerY - 2, 1, 0, Math.PI * 2);
            ctx.arc(centerX + 4, centerY - 2, 1, 0, Math.PI * 2);
            ctx.fill();
            return;
        }

        ctx.fillStyle = (frightenedMode && !ghost.eaten) ? '#2121de' : ghost.color;
        if (frightenedMode && frightenedTimer < 2000 && Math.floor(Date.now() / 150) % 2 === 0) {
            ctx.fillStyle = '#ffffff'; // Blinking white near end of frightened mode
        }

        // Standard Ghost Dome body shape
        ctx.arc(centerX, centerY - 1, radius, Math.PI, 0, false);
        ctx.lineTo(centerX + radius, centerY + radius);
        // Squiggly bottom
        ctx.lineTo(centerX + radius / 2, centerY + radius / 2);
        ctx.lineTo(centerX, centerY + radius);
        ctx.lineTo(centerX - radius / 2, centerY + radius / 2);
        ctx.lineTo(centerX - radius, centerY + radius);
        ctx.closePath();
        ctx.fill();

        // Eyes
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(centerX - 4, centerY - 2, 3, 0, Math.PI * 2);
        ctx.arc(centerX + 4, centerY - 2, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = (frightenedMode) ? '#ffb8ae' : '#000000';
        ctx.beginPath();
        ctx.arc(centerX - 4 + (ghost.dir.x * 1.5), centerY - 2 + (ghost.dir.y * 1.5), 1.2, 0, Math.PI * 2);
        ctx.arc(centerX + 4 + (ghost.dir.x * 1.5), centerY - 2 + (ghost.dir.y * 1.5), 1.2, 0, Math.PI * 2);
        ctx.fill();
    });
}

function movePacman() {
    // Aligned with grid - check directions
    if (pacman.x % TILE_SIZE === 0 && pacman.y % TILE_SIZE === 0) {
        const currentGridX = Math.floor(pacman.x / TILE_SIZE);
        const currentGridY = Math.floor(pacman.y / TILE_SIZE);

        // Check next direction
        if (canMoveTo(currentGridX + pacman.nextDir.x, currentGridY + pacman.nextDir.y)) {
            pacman.dir = pacman.nextDir;
        }

        // Check path block
        if (!canMoveTo(currentGridX + pacman.dir.x, currentGridY + pacman.dir.y)) {
            pacman.dir = {x: 0, y: 0};
        }
    }

    // Wrap around screen tunnels
    pacman.x += pacman.dir.x * pacman.speed;
    pacman.y += pacman.dir.y * pacman.speed;

    if (pacman.x < 0) pacman.x = (COLS - 1) * TILE_SIZE;
    else if (pacman.x > (COLS - 1) * TILE_SIZE) pacman.x = 0;

    // Handle munching
    if (pacman.x % TILE_SIZE === 0 && pacman.y % TILE_SIZE === 0) {
        const gx = Math.floor(pacman.x / TILE_SIZE);
        const gy = Math.floor(pacman.y / TILE_SIZE);

        if (map[gy][gx] === 2) {
            // Eat Pellet
            map[gy][gx] = 0;
            score += 10;
            totalPellets--;
            audio.playChomp();
            updateScoreUI();
            checkLevelClear();
        } else if (map[gy][gx] === 3) {
            // Eat Energizer
            map[gy][gx] = 0;
            score += 50;
            totalPellets--;
            frightenedMode = true;
            frightenedTimer = 7000; // 7 seconds
            audio.playEatGhost();
            updateScoreUI();
            checkLevelClear();
        }
    }
}

function moveGhosts() {
    ghosts.forEach(ghost => {
        // Eaten mode speeds back to cage
        const speed = ghost.eaten ? 4 : (frightenedMode ? 0.5 : ghost.speed);

        if (ghost.x % TILE_SIZE === 0 && ghost.y % TILE_SIZE === 0) {
            const gx = Math.floor(ghost.x / TILE_SIZE);
            const gy = Math.floor(ghost.y / TILE_SIZE);

            if (ghost.eaten && gx === 9 && gy === 9) {
                // Recover eaten state in cage
                ghost.eaten = false;
            }

            // Simple cage exit
            if (ghost.inCage) {
                if (Math.random() < 0.05) {
                    ghost.x = 9 * TILE_SIZE;
                    ghost.y = 8 * TILE_SIZE;
                    ghost.inCage = false;
                }
            }

            // Decide direction at intersections
            const possibleDirs = [];
            const directions = [{x: 0, y: -1}, {x: 0, y: 1}, {x: -1, y: 0}, {x: 1, y: 0}];

            directions.forEach(d => {
                // No backwards movement
                if (d.x === -ghost.dir.x && d.y === -ghost.dir.y) return;
                
                const nx = gx + d.x;
                const ny = gy + d.y;
                if (ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS) {
                    if (map[ny][nx] !== 1 && map[ny][nx] !== 4) possibleDirs.push(d);
                    if (ghost.eaten && map[ny][nx] === 4) possibleDirs.push(d); // Eaten ghosts can enter cage
                }
            });

            if (possibleDirs.length > 0) {
                if (ghost.eaten) {
                    // Head towards cage spawn (9, 9)
                    possibleDirs.sort((a, b) => {
                        const distA = Math.hypot((gx + a.x) - 9, (gy + a.y) - 9);
                        const distB = Math.hypot((gx + b.x) - 9, (gy + b.y) - 9);
                        return distA - distB;
                    });
                    ghost.dir = possibleDirs[0];
                } else if (frightenedMode) {
                    // Random choices
                    ghost.dir = possibleDirs[Math.floor(Math.random() * possibleDirs.length)];
                } else {
                    // Target chasing (Blinky chases pacman directly)
                    if (ghost.name === 'Blinky') {
                        const targetX = Math.floor(pacman.x / TILE_SIZE);
                        const targetY = Math.floor(pacman.y / TILE_SIZE);
                        possibleDirs.sort((a, b) => {
                            const distA = Math.hypot((gx + a.x) - targetX, (gy + a.y) - targetY);
                            const distB = Math.hypot((gx + b.x) - targetX, (gy + b.y) - targetY);
                            return distA - distB;
                        });
                        ghost.dir = possibleDirs[0];
                    } else {
                        ghost.dir = possibleDirs[Math.floor(Math.random() * possibleDirs.length)];
                    }
                }
            } else {
                // Backtrack if cornered
                ghost.dir = {x: -ghost.dir.x, y: -ghost.dir.y};
            }
        }

        // Apply movement
        ghost.x += ghost.dir.x * speed;
        ghost.y += ghost.dir.y * speed;

        if (ghost.x < 0) ghost.x = (COLS - 1) * TILE_SIZE;
        else if (ghost.x > (COLS - 1) * TILE_SIZE) ghost.x = 0;
    });
}

function canMoveTo(gx, gy) {
    if (gx < 0 || gx >= COLS || gy < 0 || gy >= ROWS) return false;
    return map[gy][gx] !== 1 && map[gy][gx] !== 4; // Pacman cannot cross walls or cage limits
}

function checkCollisions() {
    const px = Math.floor((pacman.x + TILE_SIZE / 2) / TILE_SIZE);
    const py = Math.floor((pacman.y + TILE_SIZE / 2) / TILE_SIZE);

    ghosts.forEach(ghost => {
        const gx = Math.floor((ghost.x + TILE_SIZE / 2) / TILE_SIZE);
        const gy = Math.floor((ghost.y + TILE_SIZE / 2) / TILE_SIZE);

        if (px === gx && py === gy) {
            if (frightenedMode && !ghost.eaten) {
                // Eat Ghost
                ghost.eaten = true;
                score += 200;
                audio.playEatGhost();
                updateScoreUI();
            } else if (!ghost.eaten) {
                // Pacman Death
                handlePacmanDeath();
            }
        }
    });
}

function handlePacmanDeath() {
    lives--;
    audio.playDeath();
    updateLivesUI();
    if (lives <= 0) {
        endGame();
    } else {
        // Reset positions
        resetPositions();
    }
}

function resetPositions() {
    pacman.x = 9 * TILE_SIZE;
    pacman.y = 15 * TILE_SIZE;
    pacman.dir = {x: 0, y: 0};
    pacman.nextDir = {x: 0, y: 0};

    ghosts.forEach((ghost, idx) => {
        ghost.x = (8 + idx % 3) * TILE_SIZE;
        ghost.y = 9 * TILE_SIZE;
        ghost.dir = {x: 0, y: -1};
        ghost.inCage = true;
        ghost.frightened = false;
        ghost.eaten = false;
    });
    ghosts[0].inCage = false; // Blinky spawns outside cage
    ghosts[0].y = 8 * TILE_SIZE;
}

function checkLevelClear() {
    if (totalPellets <= 0) {
        level++;
        map = JSON.parse(JSON.stringify(INITIAL_MAP));
        totalPellets = countPellets();
        document.getElementById('level').innerText = level;
        resetPositions();
        audio.playTheme();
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

// Global Username setup:
function displayWelcome() {
    const savedName = localStorage.getItem('game-username') || 'Player';
    const welcomeEl = document.getElementById('welcome-message');
    if (welcomeEl) {
        welcomeEl.innerHTML = `Welcome, <strong>${savedName}</strong>!`;
    }
}

// Leaderboard Storage Systems:
function getLeaderboard() {
    const data = localStorage.getItem('pacman-top-10');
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
    localStorage.setItem('pacman-top-10', JSON.stringify(top10));
}

function updateHighScoreUI() {
    const leaderboard = getLeaderboard();
    const topScore = leaderboard.length > 0 ? leaderboard[0].score : 0;
    document.getElementById('high-score').innerText = topScore;
}

function showLeaderboard() {
    if (!isPaused && !isGameOver) {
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

// Loop Routine:
let lastTime = 0;
function update(time = 0) {
    if (isPaused || isGameOver) return;

    const dt = time - lastTime;
    lastTime = time;

    // Handle Energizer Frightened Mode timer decrement
    if (frightenedMode) {
        frightenedTimer -= dt;
        if (frightenedTimer <= 0) {
            frightenedMode = false;
            ghosts.forEach(g => { if(!g.eaten) g.frightened = false; });
        }
    }

    movePacman();
    moveGhosts();
    checkCollisions();

    // Render Frame
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMap();
    drawPacman();
    drawGhosts();

    gameInterval = requestAnimationFrame(update);
}

// System controls toggles:
function togglePause() {
    if (isGameOver) return;
    isPaused = !isPaused;
    
    const pauseScreen = document.getElementById('pause-screen');
    const pauseBtn = document.getElementById('pause-btn');
    
    if (isPaused) {
        pauseScreen.classList.remove('hidden');
        if (pauseBtn) pauseBtn.innerText = 'Resume';
        cancelAnimationFrame(gameInterval);
    } else {
        pauseScreen.classList.add('hidden');
        if (pauseBtn) pauseBtn.innerText = 'Pause';
        lastTime = performance.now();
        update();
    }
}

function resetGame() {
    score = 0;
    level = 1;
    lives = 3;
    isPaused = false;
    isGameOver = false;
    frightenedMode = false;
    frightenedTimer = 0;

    map = JSON.parse(JSON.stringify(INITIAL_MAP));
    totalPellets = countPellets();

    document.getElementById('game-over').classList.add('hidden');
    document.getElementById('pause-screen').classList.add('hidden');
    hideLeaderboard();

    const pauseBtn = document.getElementById('pause-btn');
    if (pauseBtn) pauseBtn.innerText = 'Pause';

    document.getElementById('level').innerText = level;
    updateScoreUI();
    updateLivesUI();
    updateHighScoreUI();
    resetPositions();

    cancelAnimationFrame(gameInterval);
    audio.playTheme();
    
    // Pause briefly during theme tune, then start loop
    setTimeout(() => {
        lastTime = performance.now();
        update();
    }, 4500);
}

function endGame() {
    if (isGameOver) return;
    isGameOver = true;
    
    saveScoreToLeaderboard(score, level);
    updateHighScoreUI();
    cancelAnimationFrame(gameInterval);

    document.getElementById('game-over').classList.remove('hidden');
    document.getElementById('final-score').innerText = score;
}

// Event Bindings:
document.addEventListener('keydown', event => {
    if (isGameOver) return;
    
    if (event.keyCode === 80) { // P
        togglePause();
        return;
    }
    if (isPaused) return;

    if (event.keyCode === 37 || event.keyCode === 65) { // Left / A
        pacman.nextDir = {x: -1, y: 0};
    } else if (event.keyCode === 39 || event.keyCode === 68) { // Right / D
        pacman.nextDir = {x: 1, y: 0};
    } else if (event.keyCode === 38 || event.keyCode === 87) { // Up / W
        pacman.nextDir = {x: 0, y: -1};
    } else if (event.keyCode === 40 || event.keyCode === 83) { // Down / S
        pacman.nextDir = {x: 0, y: 1};
    }
});

// Sidebar Buttons bindings
document.getElementById('new-game-btn').addEventListener('click', resetGame);
document.getElementById('pause-btn').addEventListener('click', togglePause);
document.getElementById('end-game-btn').addEventListener('click', endGame);
document.getElementById('leaderboard-btn').addEventListener('click', showLeaderboard);
document.getElementById('close-leaderboard-btn').addEventListener('click', hideLeaderboard);
document.getElementById('restart-btn').addEventListener('click', resetGame);
document.getElementById('resume-btn').addEventListener('click', togglePause);

// Audio Controls UI triggers:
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
    e.target.blur(); // Remove focus immediately to prevent arrow key capture
});

volSlider.addEventListener('keydown', (e) => {
    // Intercept and discard arrow keys to prevent interference with gameplay controls
    if ([37, 38, 39, 40].includes(e.keyCode)) {
        e.preventDefault();
        e.target.blur();
    }
});

// Initialization routine
displayWelcome();
updateLivesUI();
updateHighScoreUI();
resetGame();
