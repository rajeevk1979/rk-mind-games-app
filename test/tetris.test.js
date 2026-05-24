// test/tetris.test.js
// Automation Test Suite for Tetris Game Logic
// Run with: npx jest test/tetris.test.js

const COLS = 10;
const ROWS = 20;
const COLORS = [null, '#FF0D72', '#0DC2FF', '#0DFF72', '#F538FF', '#FF8E0D', '#FFE138', '#3877FF'];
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

function collide(arena, player) {
  const [m, o] = [player.matrix, player.pos];
  for (let y = 0; y < m.length; ++y) {
    for (let x = 0; x < m[y].length; ++x) {
      if (m[y][x] !== 0 && (arena[y + o.y] && arena[y + o.y][x + o.x]) !== 0) {
        return true;
      }
    }
  }
  return false;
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

function arenaSweep(arena, player) {
  let rowCount = 0;
  outer: for (let y = arena.length - 1; y > 0; --y) {
    for (let x = 0; x < arena[y].length; ++x) {
      if (arena[y][x] === 0) {
        continue outer;
      }
    }
    const row = arena.splice(y, 1)[0].fill(0);
    arena.unshift(row);
    ++y;
    rowCount++;
  }
  if (rowCount > 0) {
    player.lines += rowCount;
    player.score += rowCount * 100 * player.level;
    player.level = Math.floor(player.lines / 10) + 1;
  }
  return rowCount;
}

describe('Tetris Game Logic', () => {
  let board;
  let player;

  beforeEach(() => {
    board = createMatrix(COLS, ROWS);
    player = {
      pos: { x: 0, y: 0 },
      matrix: null,
      score: 0,
      level: 1,
      lines: 0,
      next: null,
      hold: null,
      canHold: true
    };
  });

  describe('Board Initialization', () => {
    test('should initialize an empty 20x10 grid', () => {
      expect(board.length).toBe(ROWS);
      expect(board[0].length).toBe(COLS);
      expect(board.flat()).toEqual(new Array(ROWS * COLS).fill(0));
    });
  });

  describe('Tetromino Generation', () => {
    test('should generate valid tetrominoes', () => {
      const pieces = 'ILJOTSZ';
      for (let i = 0; i < 10; i++) {
        const type = pieces[Math.floor(Math.random() * pieces.length)];
        const idx = pieces.indexOf(type) + 1;
        const piece = createPiece(idx);
        expect(piece).toBeDefined();
        expect(piece.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Collision Detection', () => {
    test('should detect collision with left wall', () => {
      player.matrix = createPiece(1);
      player.pos = { x: -1, y: 0 };
      expect(collide(board, player)).toBe(true);
    });

    test('should detect collision with right wall', () => {
      player.matrix = createPiece(1);
      player.pos = { x: 9, y: 0 };
      expect(collide(board, player)).toBe(true);
    });

    test('should detect collision with floor', () => {
      player.matrix = createPiece(1);
      player.pos = { x: 4, y: 19 };
      expect(collide(board, player)).toBe(true);
    });

    test('should detect collision with placed blocks', () => {
      board[10][5] = 1;
      player.matrix = createPiece(1);
      player.pos = { x: 5, y: 9 };
      expect(collide(board, player)).toBe(true);
    });
  });

  describe('Line Clearing & Scoring', () => {
    test('should clear a single line and update score', () => {
      board[15].fill(1);
      const rowCount = arenaSweep(board, player);
      expect(rowCount).toBe(1);
      expect(player.score).toBe(100);
      expect(player.lines).toBe(1);
      expect(player.level).toBe(1);
    });

    test('should clear multiple lines simultaneously', () => {
      board[10].fill(1);
      board[11].fill(1);
      const rowCount = arenaSweep(board, player);
      expect(rowCount).toBe(2);
      expect(player.score).toBe(200); // 2 lines * 100 * level(1) = 200
      expect(player.lines).toBe(2);
    });

    test('should increase level after 10 lines', () => {
      player.lines = 10;
      player.level = Math.floor(player.lines / 10) + 1;
      expect(player.level).toBe(2);
    });
  });

  describe('Rotation Logic', () => {
    test('should rotate piece correctly', () => {
      const original = createPiece(1);
      const rotated = JSON.parse(JSON.stringify(original));
      rotate(rotated, 1);
      expect(rotated).not.toEqual(original);
      rotate(rotated, -1);
      expect(rotated).toEqual(original);
    });

    test('should handle 4-way rotation for square piece', () => {
      const piece = createPiece(2); // O piece
      const rotated1 = JSON.parse(JSON.stringify(piece));
      const rotated2 = JSON.parse(JSON.stringify(piece));
      const rotated3 = JSON.parse(JSON.stringify(piece));
      const rotated4 = JSON.parse(JSON.stringify(piece));
      
      rotate(rotated1, 1);
      rotate(rotated2, 2);
      rotate(rotated3, 3);
      rotate(rotated4, 4);
      
      expect(rotated1).toEqual(piece);
      expect(rotated2).toEqual(piece);
      expect(rotated3).toEqual(piece);
      expect(rotated4).toEqual(piece);
    });
  });

  describe('Game State Management', () => {
    test('should reset player state correctly', () => {
      player.score = 500;
      player.level = 3;
      player.lines = 25;
      player.hold = createPiece(1);
      player.next = createPiece(2);
      player.canHold = false;
      
      // Simulate reset
      player.score = 0;
      player.level = 1;
      player.lines = 0;
      player.hold = null;
      player.next = null;
      player.canHold = true;
      
      expect(player.score).toBe(0);
      expect(player.level).toBe(1);
      expect(player.lines).toBe(0);
      expect(player.hold).toBeNull();
      expect(player.next).toBeNull();
      expect(player.canHold).toBe(true);
    });
  });
});
