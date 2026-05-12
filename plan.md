# Tetris Game Development Plan

## Overview
Building a classic Tetris game using HTML5 Canvas, keeping the root directory clean by organizing games in separate folders.

## Phase 1: Project Setup & Folder Structure
- [ ] Create `tetris/` directory in the root.
- [ ] Create `tetris/index.html`, `tetris/style.css`, and `tetris/game.js`.
- [ ] Update root `index.html` to link to `tetris/index.html`.

## Phase 2: Core Canvas & Grid Setup
- [ ] Set up HTML5 `<canvas>` in `tetris/index.html`.
- [ ] Initialize game state (20x10 grid, score, level, lines, status flags).
- [ ] Implement main game loop using `requestAnimationFrame`.
- [ ] Draw board background, grid lines, and placed blocks.

## Phase 3: Tetromino Engine & Movement
- [ ] Define 7 standard tetrominoes (I, J, L, O, S, T, Z) with shapes and colors.
- [ ] Implement piece generation, rotation, and movement.
- [ ] Implement collision detection (walls, floor, placed blocks).
- [ ] Add gravity with dynamic drop speed per level.

## Phase 4: Advanced Mechanics & UI Features
- [ ] Implement Ghost Piece (landing preview).
- [ ] Implement Hold Piece functionality.
- [ ] Implement Next Piece preview.
- [ ] Add Line Clearing logic with scoring/level progression.
- [ ] Add Pause/Resume and Game Over modal with Restart.
- [ ] Implement High Score persistence via `localStorage`.

## Phase 5: Controls, Styling & Polish
- [ ] Bind keyboard controls (Arrows, Space, Shift, P).
- [ ] Style UI with `tetris/style.css` (dark theme, neon blocks, responsive).
- [ ] Optimize render loop for 60 FPS.
- [ ] Test edge cases and fix bugs.
