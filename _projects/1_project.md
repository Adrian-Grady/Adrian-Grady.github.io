---
layout: page
title: ChessPlay
description: Playable JavaScript port of my C# alpha-beta chess engine with Zobrist hashing and a transposition table.
img: assets/img/chessplay-thumb.png
importance: 1
category: work
permalink: /projects/chessplay/
---

<link rel="stylesheet" href="{{ '/assets/chessplay/chessplay.css' | relative_url }}">

A playable browser port of **ChessPlay**, a chess engine I originally wrote in **C# (.NET 9)** using `Gera.Chess`. This version replaces the external board library with a self-contained JS rules engine while keeping the underlying search, hashing, move ordering, and evaluation logic intact — running inside a Web Worker so the UI stays responsive.

<div data-chessplay data-worker-url="{{ '/assets/chessplay/worker.js' | relative_url }}"></div>

<script src="{{ '/assets/chessplay/engine.js' | relative_url }}"></script>
<script src="{{ '/assets/chessplay/ui.js' | relative_url }}"></script>

---

### How the engine works

- **Search:** Minimax with **alpha-beta pruning** across the original 4 depth presets — Easy (`3`), Normal (`5`), Hard (`7`), and Very Hard (`9`). White maximizes, Black minimizes.
- **Zobrist hashing & transposition table:** 64-bit `BigInt` Zobrist keys (`pieceKeys`, `sideKey`, `castlingKeys`, `enPassantFileKeys`) backing a transposition table with `Exact`, `LowerBound`, and `UpperBound` entries and mate-distance score adjustment.
- **Move ordering:** Checks the transposition table best move first, then captures via **MVV-LVA** (including en passant), pawn promotions, direct checks, and quiet moves.
- **Evaluation:** Material weights (`P=100, N=300, B=300, R=500, Q=900, K=10000`), positional bonuses (centralization for knights/bishops/queens, pawn advancement and center-file preference, open-file bonus for rooks), check bonus (`±30`), and mobility (`moveCount * 2`).
- **Move input:** Click pieces directly on the board, or type moves in standard algebraic notation (`e4`, `Nf3`, `O-O`, `a8=Q`) or coordinate notation (`e2e4`, `a7a8q`).

### Files

- Engine & board rules: `assets/chessplay/engine.js`
- Web Worker wrapper: `assets/chessplay/worker.js`
- Interactive UI & styling: `assets/chessplay/ui.js`, `assets/chessplay/chessplay.css`
