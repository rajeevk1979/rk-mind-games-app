const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next');
const nextCtx = nextCanvas.getContext('2d');
const holdCanvas = document.getElementById('hold');
const holdCtx = holdCanvas.getContext('2d');

const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 20;

ctx.scale(BLOCK_SIZE, BLOCK_SIZE);
nextCtx.scale(BLOCK_SIZE, BLOCK_SIZE);
holdCtx.scale(BLOCK_SIZE, BLOCK_SIZE);

const COLORS = [
    null,
    '#FF0D72', // T
    '#0DC2FF', // O
    '#0DFF72', // S
    '#F538FF', // Z
    '#FF8E0D', // L
    '#FFE138', // J
    '#3877FF', // I
];

const SHAPES = [
    null,
    [[0, 1, 0], [1, 1, 1], [0, 0, 0]], // T
    [[2, 2], [2, 2]],                   // O
    [[0, 3, 3], [3, 3, 0], [0, 0, 0]], // S
    [[4, 4, 0], [0, 4, 4], [0, 0, 0]], // Z
    [[0, 0, 5], [5, 5, 5], [0, 0, 0]], // L
    [[6, 0, 0], [6, 6, 6], [0, 0, 0]], // J
    [[0, 0, 0, 0], [7, 7, 7, 7], [0, 0, 0, 0], [0, 0, 0, 0]], // I
];

// Audio controller using Web Audio API (Classic Tetris Theme A)
class AudioController {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.volume = 0.5;
        this.muted = false;
        this.loopTimeout = null;
        this.playing = false;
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

    playNote(freq, start, duration, type = 'triangle') {
        if (!this.ctx || this.muted || !this.playing) return;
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

    startMusic() {
        this.init();
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        if (this.playing) return;
        this.playing = true;
        this.playThemeLoop();
    }

    stopMusic() {
        this.playing = false;
        if (this.loopTimeout) {
            clearTimeout(this.loopTimeout);
            this.loopTimeout = null;
        }
    }

    playThemeLoop() {
        if (!this.playing) return;
        const now = this.ctx.currentTime;
        
        // Korobeiniki (Tetris Theme A)
        const notes = [
            659, 494, 523, 587, 523, 494, 440, 440, 523, 659, 587, 523, 494, 523, 587, 659, 523, 440, 440,
            587, 784, 880, 784, 740, 659, 523, 659, 587, 523, 494, 494, 523, 587, 659, 523, 440, 440
        ];
        
        const durations = [
            0.3, 0.15, 0.15, 0.3, 0.15, 0.15, 0.3, 0.15, 0.15, 0.3, 0.15, 0.15, 0.45, 0.15, 0.3, 0.3, 0.3, 0.3, 0.6,
            0.45, 0.15, 0.3, 0.15, 0.15, 0.3, 0.15, 0.15, 0.3, 0.15, 0.15, 0.45, 0.15, 0.3, 0.3, 0.3, 0.3, 0.6
        ];

        let totalDuration = 0;
        notes.forEach((freq, idx) => {
            const start = now + totalDuration;
            const duration = durations[idx] * 0.9;
            this.playNote(freq, start, duration, 'triangle');
            totalDuration += durations[idx];
        });

        this.loopTimeout = setTimeout(() => {
            this.playThemeLoop();
        }, totalDuration * 1000);
    }

    playLineClear() {
        this.init();
        if (this.muted || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(523.25, now); // C5
        osc.frequency.setValueAtTime(659.25, now + 0.1); // E5
        osc.frequency.setValueAtTime(783.99, now + 0.2); // G5
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.35);
    }
}
const audio = new AudioController();

let board = createMatrix(COLS, ROWS);
let player = {
    pos: {x: 0, y: 0},
    matrix: null,
    score: 0,
    level: 1,
    lines: 0,
    next: null,
    hold: null,
    canHold: true
};

let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let isPaused = false;
let isGameOver = false;

function createMatrix(w, h) {
    const matrix = [];
    while (h--) {
        matrix.push(new Array(w).fill(0));
    }
    return matrix;
}

function createPiece(type) {
    return SHAPES[type];
}

function drawMatrix(matrix, offset, context = ctx) {
    matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                context.fillStyle = COLORS[value];
                context.fillRect(x + offset.x, y + offset.y, 1, 1);
                context.lineWidth = 0.05;
                context.strokeStyle = 'rgba(0,0,0,0.5)';
                context.strokeRect(x + offset.x, y + offset.y, 1, 1);
            }
        });
    });
}

function draw() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawMatrix(board, {x: 0, y: 0});
    
    // Ghost piece
    const ghostPos = {...player.pos};
    while (!collide(board, {pos: ghostPos, matrix: player.matrix})) {
        ghostPos.y++;
    }
    ghostPos.y--;
    ctx.globalAlpha = 0.3;
    drawMatrix(player.matrix, ghostPos);
    ctx.globalAlpha = 1;

    drawMatrix(player.matrix, player.pos);
}

function drawNext() {
    nextCtx.fillStyle = '#000';
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (player.next) {
        const offset = {
            x: (4 - player.next[0].length) / 2,
            y: (4 - player.next.length) / 2
        };
        drawMatrix(player.next, offset, nextCtx);
    }
}

function drawHold() {
    holdCtx.fillStyle = '#000';
    holdCtx.fillRect(0, 0, holdCanvas.width, holdCanvas.height);
    if (player.hold) {
        const offset = {
            x: (4 - player.hold[0].length) / 2,
            y: (4 - player.hold.length) / 2
        };
        drawMatrix(player.hold, offset, holdCtx);
    }
}

function merge(arena, player) {
    player.matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                arena[y + player.pos.y][x + player.pos.x] = value;
            }
        });
    });
}

function rotate(matrix, dir) {
    for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < y; ++x) {
            [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
        }
    }
    if (dir > 0) {
        matrix.forEach(row => row.reverse());
    } else {
        matrix.reverse();
    }
}

function playerRotate(dir) {
    const pos = player.pos.x;
    let offset = 1;
    rotate(player.matrix, dir);
    while (collide(board, player)) {
        player.pos.x += offset;
        offset = -(offset + (offset > 0 ? 1 : -1));
        if (offset > player.matrix[0].length) {
            rotate(player.matrix, -dir);
            player.pos.x = pos;
            return;
        }
    }
}

function collide(arena, player) {
    const [m, o] = [player.matrix, player.pos];
    for (let y = 0; y < m.length; ++y) {
        for (let x = 0; x < m[y].length; ++x) {
            if (m[y][x] !== 0 &&
                (arena[y + o.y] && arena[y + o.y][x + o.x]) !== 0) {
                return true;
            }
        }
    }
    return false;
}

function playerReset() {
    const pieces = 'ILJOTSZ';
    if (player.next === null) {
        const typeStr = pieces[pieces.length * Math.random() | 0];
        player.next = createPiece(pieces.indexOf(typeStr) + 1);
    }
    player.matrix = player.next;
    const nextTypeStr = pieces[pieces.length * Math.random() | 0];
    player.next = createPiece(pieces.indexOf(nextTypeStr) + 1);
    player.pos.y = 0;
    player.pos.x = (board[0].length / 2 | 0) - (player.matrix[0].length / 2 | 0);
    player.canHold = true;
    
    if (collide(board, player)) {
        endGame();
    }
    drawNext();
    drawHold();
}

function playerDrop() {
    player.pos.y++;
    if (collide(board, player)) {
        player.pos.y--;
        merge(board, player);
        arenaSweep();
        playerReset();
    }
    dropCounter = 0;
}

function playerMove(dir) {
    player.pos.x += dir;
    if (collide(board, player)) {
        player.pos.x -= dir;
    }
}

function playerHardDrop() {
    while (!collide(board, player)) {
        player.pos.y++;
    }
    player.pos.y--;
    merge(board, player);
    arenaSweep();
    playerReset();
    dropCounter = 0;
}

function playerHold() {
    if (!player.canHold) return;
    
    const currentPiece = player.matrix;
    if (player.hold === null) {
        player.hold = currentPiece;
        playerReset(); 
    } else {
        player.matrix = player.hold;
        player.hold = currentPiece;
        player.pos.y = 0;
        player.pos.x = (board[0].length / 2 | 0) - (player.matrix[0].length / 2 | 0);
        drawHold();
    }
    player.canHold = false;
}

function arenaSweep() {
    let rowCount = 0;
    outer: for (let y = board.length - 1; y > 0; --y) {
        for (let x = 0; x < board[y].length; ++x) {
            if (board[y][x] === 0) {
                continue outer;
            }
        }
        const row = board.splice(y, 1)[0].fill(0);
        board.unshift(row);
        ++y;
        rowCount++;
    }
    if (rowCount > 0) {
        player.lines += rowCount;
        player.score += rowCount * 100 * player.level;
        player.level = Math.floor(player.lines / 10) + 1;
        dropInterval = Math.max(100, 1000 - (player.level - 1) * 100);
        updateScore();
        audio.playLineClear();
    }
}

function updateScore() {
    document.getElementById('score').innerText = player.score;
    document.getElementById('level').innerText = player.level;
    document.getElementById('lines').innerText = player.lines;
}

function updateHighScore() {
    const highScore = localStorage.getItem('tetris-high-score') || 0;
    if (player.score > highScore) {
        localStorage.setItem('tetris-high-score', player.score);
        document.getElementById('high-score').innerText = player.score;
    } else {
        document.getElementById('high-score').innerText = highScore;
    }
}

function update(time = 0) {
    if (isPaused || isGameOver) return;

    const deltaTime = time - lastTime;
    lastTime = time;

    dropCounter += deltaTime;
    if (dropCounter > dropInterval) {
        playerDrop();
    }

    draw();
    requestAnimationFrame(update);
}

function togglePause() {
    if (isGameOver) return;
    isPaused = !isPaused;
    const pauseScreen = document.getElementById('pause-screen');
    const pauseBtn = document.getElementById('pause-btn');
    if (isPaused) {
        pauseScreen.classList.remove('hidden');
        if (pauseBtn) pauseBtn.innerText = 'Resume';
        audio.stopMusic();
    } else {
        pauseScreen.classList.add('hidden');
        if (pauseBtn) pauseBtn.innerText = 'Pause';
        audio.startMusic();
        lastTime = performance.now();
        update();
    }
}

function resetGame() {
    board = createMatrix(COLS, ROWS);
    player.score = 0;
    player.level = 1;
    player.lines = 0;
    player.hold = null;
    player.next = null;
    dropInterval = 1000;
    isGameOver = false;
    isPaused = false;
    
    document.getElementById('game-over').classList.add('hidden');
    document.getElementById('pause-screen').classList.add('hidden');
    hideLeaderboard();
    
    const pauseBtn = document.getElementById('pause-btn');
    if (pauseBtn) pauseBtn.innerText = 'Pause';
    
    updateScore();
    updateHighScore();
    playerReset();
    audio.stopMusic();
    audio.startMusic();
    update();
}

function endGame() {
    if (isGameOver) return;
    isGameOver = true;
    
    saveScoreToLeaderboard(player.score, player.lines);
    updateHighScore();
    audio.stopMusic();
    
    document.getElementById('game-over').classList.remove('hidden');
    document.getElementById('final-score').innerText = player.score;
}

// Personalized welcome logic
function displayWelcome() {
    const savedName = localStorage.getItem('game-username') || 'Player';
    const welcomeEl = document.getElementById('welcome-message');
    if (welcomeEl) {
        welcomeEl.innerHTML = `Welcome, <strong>${savedName}</strong>!`;
    }
}

// Leaderboard Logic
function getLeaderboard() {
    const data = localStorage.getItem('tetris-top-10');
    return data ? JSON.parse(data) : [];
}

function saveScoreToLeaderboard(score, lines) {
    if (score <= 0) return;
    const name = localStorage.getItem('game-username') || 'Player';
    const leaderboard = getLeaderboard();
    
    leaderboard.push({
        name: name,
        score: score,
        lines: lines,
        date: new Date().toLocaleDateString()
    });
    
    leaderboard.sort((a, b) => b.score - a.score);
    
    const top10 = leaderboard.slice(0, 10);
    localStorage.setItem('tetris-top-10', JSON.stringify(top10));
}

function showLeaderboard() {
    if (!isPaused && !isGameOver) {
        togglePause();
    }
    
    const leaderboard = getLeaderboard();
    const tbody = document.getElementById('leaderboard-body');
    tbody.innerHTML = '';
    
    if (leaderboard.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4">No high scores yet!</td></tr>`;
    } else {
        leaderboard.forEach((entry, idx) => {
            const tr = document.createElement('tr');
            const linesDisplay = entry.lines !== undefined ? entry.lines : '-';
            tr.innerHTML = `
                <td><strong>#${idx + 1}</strong></td>
                <td>${escapeHtml(entry.name)}</td>
                <td>${entry.score}</td>
                <td>${linesDisplay}</td>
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

document.addEventListener('keydown', event => {
    if (isGameOver) return;
    
    if (event.keyCode === 80) { // P
        togglePause();
        return;
    }
    if (isPaused) return;

    if (event.keyCode === 37) { // Left
        playerMove(-1);
    } else if (event.keyCode === 39) { // Right
        playerMove(1);
    } else if (event.keyCode === 40) { // Down
        playerDrop();
    } else if (event.keyCode === 38) { // Up
        playerRotate(1);
    } else if (event.keyCode === 32) { // Space
        playerHardDrop();
    } else if (event.keyCode === 67) { // C
        playerHold();
    }
});

// Event Listeners for Buttons
document.getElementById('restart-btn').addEventListener('click', resetGame);
document.getElementById('resume-btn').addEventListener('click', togglePause);
document.getElementById('new-game-btn').addEventListener('click', resetGame);
document.getElementById('pause-btn').addEventListener('click', togglePause);
document.getElementById('end-game-btn').addEventListener('click', endGame);
document.getElementById('leaderboard-btn').addEventListener('click', showLeaderboard);
document.getElementById('close-leaderboard-btn').addEventListener('click', hideLeaderboard);

// Audio Controls UI triggers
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

// Initialize
displayWelcome();
updateHighScore();
playerReset();
audio.startMusic();
update();
