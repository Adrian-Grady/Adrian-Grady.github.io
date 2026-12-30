/*
 * Interactive UI controller for ChessPlay JS.
 */
(function () {
  "use strict";

  const CP = window.ChessPlay;
  if (!CP) return;

  // Crisp inline SVG chess pieces (standard Staunton-style silhouettes, identical on all OSes).
  function pieceSvg(code) {
    const isWhite = code > 0;
    const t = CP.pieceType(code);
    const fill = isWhite ? "#ffffff" : "#222222";
    const stroke = isWhite ? "#1f1f1f" : "#111111";
    const accent = isWhite ? "#1f1f1f" : "#e5e5e5";

    let body = "";
    switch (t) {
      case CP.PAWN:
        body =
          `<circle cx="22.5" cy="12" r="5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>` +
          `<path d="M16.5 22c0-2.8 2.2-5 6-5s6 2.2 6 5c0 1.8-.9 3.1-2.2 4 3.4 2.4 5.7 7.1 6.2 13h-20c.5-5.9 2.8-10.6 6.2-13-1.3-.9-2.2-2.2-2.2-4z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>`;
        break;
      case CP.ROOK:
        body =
          `<path d="M9 39h27v-3H9v3zm3.5-7l1.5-2.5h17l1.5 2.5h-20zm-.5 4v-4h21v4H12z" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>` +
          `<path d="M14 29.5v-13h17v13H14z" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>` +
          `<path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>`;
        break;
      case CP.KNIGHT:
        body =
          `<path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>` +
          `<path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>` +
          `<circle cx="15" cy="14.5" r="1.2" fill="${accent}"/>` +
          `<path d="M9.5 25.5a.5 .5 0 1 1-1 0 .5 .5 0 1 1 1 0z" fill="${accent}"/>`;
        break;
      case CP.BISHOP:
        body =
          `<g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">` +
          `<path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z"/>` +
          `<path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/>` +
          `<circle cx="22.5" cy="8" r="2.5"/>` +
          `</g>` +
          `<path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none" stroke="${accent}" stroke-width="1.5" stroke-linecap="round"/>`;
        break;
      case CP.QUEEN:
        body =
          `<g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round">` +
          `<circle cx="6" cy="12" r="2.2"/><circle cx="14" cy="9" r="2.2"/><circle cx="22.5" cy="8" r="2.2"/>` +
          `<circle cx="31" cy="9" r="2.2"/><circle cx="39" cy="12" r="2.2"/>` +
          `<path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/>` +
          `<path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>` +
          `</g>` +
          `<path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke="${accent}" stroke-width="1.3"/>`;
        break;
      case CP.KING:
        body =
          `<path d="M22.5 11.63V6M20 8h5" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>` +
          `<path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>` +
          `<path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>` +
          `<path d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0" fill="none" stroke="${accent}" stroke-width="1.3"/>`;
        break;
      default:
        return "";
    }

    return `<svg class="cp-piece" viewBox="0 0 45 45" aria-hidden="true">${body}</svg>`;
  }

  function initChessPlay(root) {
    const workerUrl = root.dataset.workerUrl || "/assets/chessplay/worker.js";
    let board = new CP.ChessBoard();
    let playerColor = CP.WHITE;
    let depth = 3;
    let selected = null;
    let cachedLegal = [];
    let moveHistorySan = [];
    let lastMove = null;
    let pendingPromo = null;
    let aiThinking = false;
    let worker = null;
    let reqId = 0;

    let lastAiMove = "—";
    let lastAiScore = "—";
    let lastNodes = "—";
    let lastTime = "—";

    root.innerHTML = `
      <div class="cp-app">
        <div class="cp-board-wrap">
          <div class="cp-board" role="grid" aria-label="Chessboard"></div>
          <div class="cp-promo-overlay" hidden>
            <div class="cp-promo-box">
              <h4>Promote pawn to</h4>
              <div class="cp-promo-choices"></div>
            </div>
          </div>
        </div>

        <div class="cp-panel">
          <div class="cp-status" aria-live="polite"></div>

          <div class="cp-controls-grid">
            <div class="cp-field">
              <label for="cp-difficulty">Difficulty (search depth)</label>
              <select id="cp-difficulty">
                <option value="3" selected>1 — Easy (depth 3)</option>
                <option value="5">2 — Normal (depth 5)</option>
                <option value="7">3 — Hard (depth 7)</option>
                <option value="9">4 — Very Hard (depth 9)</option>
              </select>
            </div>
            <div class="cp-field">
              <label for="cp-side">Play as</label>
              <select id="cp-side">
                <option value="1" selected>White</option>
                <option value="-1">Black (original default)</option>
              </select>
            </div>
          </div>
          <div class="cp-depth-note" hidden></div>

          <div class="cp-buttons">
            <button type="button" class="cp-btn cp-btn-primary" data-action="new">New Game</button>
            <button type="button" class="cp-btn" data-action="undo">Undo</button>
            <button type="button" class="cp-btn" data-action="stop" hidden>Stop AI</button>
          </div>

          <form class="cp-move-form" autocomplete="off">
            <input type="text" placeholder="Type move (e.g., e4, Nf3, O-O, e2e4)" aria-label="Enter move in SAN or coordinate notation" />
            <button type="submit" class="cp-btn">Move</button>
          </form>
          <div class="cp-error" role="alert"></div>

          <div class="cp-stats">
            <div class="cp-stat"><div class="cp-stat-label">AI Move</div><div class="cp-stat-val" data-stat="move">—</div></div>
            <div class="cp-stat"><div class="cp-stat-label">AI Score</div><div class="cp-stat-val" data-stat="score">—</div></div>
            <div class="cp-stat"><div class="cp-stat-label">Nodes</div><div class="cp-stat-val" data-stat="nodes">—</div></div>
            <div class="cp-stat"><div class="cp-stat-label">Search Time</div><div class="cp-stat-val" data-stat="time">—</div></div>
          </div>

          <div class="cp-history-wrap">
            <div class="cp-history-title">Moves</div>
            <div class="cp-history"></div>
          </div>
        </div>
      </div>
    `;

    const boardEl = root.querySelector(".cp-board");
    const statusEl = root.querySelector(".cp-status");
    const diffEl = root.querySelector("#cp-difficulty");
    const sideEl = root.querySelector("#cp-side");
    const depthNoteEl = root.querySelector(".cp-depth-note");
    const newBtn = root.querySelector('[data-action="new"]');
    const undoBtn = root.querySelector('[data-action="undo"]');
    const stopBtn = root.querySelector('[data-action="stop"]');
    const formEl = root.querySelector(".cp-move-form");
    const inputEl = formEl.querySelector("input");
    const errorEl = root.querySelector(".cp-error");
    const promoOverlay = root.querySelector(".cp-promo-overlay");
    const promoChoices = root.querySelector(".cp-promo-choices");
    const historyEl = root.querySelector(".cp-history");
    const statMoveEl = root.querySelector('[data-stat="move"]');
    const statScoreEl = root.querySelector('[data-stat="score"]');
    const statNodesEl = root.querySelector('[data-stat="nodes"]');
    const statTimeEl = root.querySelector('[data-stat="time"]');

    function stopWorker() {
      if (worker) {
        worker.terminate();
        worker = null;
      }
      aiThinking = false;
      stopBtn.hidden = true;
    }

    function ensureWorker() {
      if (typeof Worker === "undefined") return null;
      if (!worker) {
        worker = new Worker(workerUrl);
        worker.onmessage = onWorkerMessage;
        worker.onerror = function (err) {
          stopWorker();
          errorEl.textContent = "AI worker error: " + (err.message || "unknown error");
          render();
        };
      }
      return worker;
    }

    function updateDepthNote() {
      if (depth >= 9) {
        depthNoteEl.hidden = false;
        depthNoteEl.textContent = "Depth 9 matches the original 'Very Hard' setting and can take a long time in JS — use Stop AI if needed.";
      } else if (depth >= 7) {
        depthNoteEl.hidden = false;
        depthNoteEl.textContent = "Depth 7 can take several seconds per move in the browser.";
      } else {
        depthNoteEl.hidden = true;
      }
    }

    function formatScore(score) {
      if (score === "—") return "—";
      if (Math.abs(score) > CP.MATE_THRESHOLD) {
        const plyToMate = CP.MATE_SCORE - Math.abs(score);
        const moves = Math.max(1, Math.ceil(plyToMate / 2));
        return (score > 0 ? "+M" : "-M") + moves;
      }
      return (score > 0 ? "+" : "") + score;
    }

    function formatTime(ms) {
      if (ms < 1000) return `${ms} ms`;
      return `${(ms / 1000).toFixed(2)} s`;
    }

    function endGameText() {
      const eg = board.endGame;
      if (!eg) return "";
      if (eg.type === "Checkmate") {
        const winner = eg.wonSide === CP.WHITE ? "White" : "Black";
        return `Game Over: Checkmate! ${winner} wins.`;
      }
      const labels = {
        Stalemate: "Stalemate (draw)",
        FiftyMoveRule: "50-move rule (draw)",
        InsufficientMaterial: "Insufficient material (draw)",
        Repetition: "Threefold repetition (draw)",
      };
      return `Game Over: ${labels[eg.type] || eg.type}.`;
    }

    function renderBoard() {
      boardEl.innerHTML = "";
      const flipped = playerColor === CP.BLACK;
      const whiteChecked = board.whiteKingChecked;
      const blackChecked = board.blackKingChecked;
      const wk = whiteChecked ? board.getKingPos(CP.WHITE) : null;
      const bk = blackChecked ? board.getKingPos(CP.BLACK) : null;

      const selectedMoves = selected
        ? cachedLegal.filter((m) => m.fromX === selected.x && m.fromY === selected.y)
        : [];
      const targetMap = new Map();
      for (const m of selectedMoves) {
        const key = m.toX + "," + m.toY;
        if (!targetMap.has(key)) targetMap.set(key, []);
        targetMap.get(key).push(m);
      }

      for (let row = 0; row < 8; row++) {
        const y = flipped ? row : 7 - row;
        for (let col = 0; col < 8; col++) {
          const x = flipped ? 7 - col : col;
          const isLight = (x + y) % 2 === 1;
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "cp-square " + (isLight ? "light" : "dark");
          btn.dataset.x = x;
          btn.dataset.y = y;
          btn.setAttribute("aria-label", CP.squareName(x, y));

          if (lastMove && ((lastMove.fromX === x && lastMove.fromY === y) || (lastMove.toX === x && lastMove.toY === y))) {
            btn.classList.add("last-move");
          }
          if (selected && selected.x === x && selected.y === y) {
            btn.classList.add("selected");
          }
          if ((wk && wk.x === x && wk.y === y) || (bk && bk.x === x && bk.y === y)) {
            btn.classList.add("in-check");
          }

          const code = board.get(x, y);
          const targets = targetMap.get(x + "," + y);
          if (targets) {
            const isEnPassant =
              selected &&
              CP.pieceType(board.get(selected.x, selected.y)) === CP.PAWN &&
              selected.x !== x &&
              code === CP.EMPTY;
            btn.classList.add(code !== CP.EMPTY || isEnPassant ? "legal-capture" : "legal-dot");
          }

          if (col === 0) {
            const rankLbl = document.createElement("span");
            rankLbl.className = "cp-coord cp-coord-rank";
            rankLbl.textContent = String(y + 1);
            btn.appendChild(rankLbl);
          }
          if (row === 7) {
            const fileLbl = document.createElement("span");
            fileLbl.className = "cp-coord cp-coord-file";
            fileLbl.textContent = String.fromCharCode(97 + x);
            btn.appendChild(fileLbl);
          }

          if (code !== CP.EMPTY) {
            btn.insertAdjacentHTML("beforeend", pieceSvg(code));
          }

          btn.addEventListener("click", onSquareClick);
          boardEl.appendChild(btn);
        }
      }
    }

    function renderHistory() {
      historyEl.innerHTML = "";
      for (let i = 0; i < moveHistorySan.length; i += 2) {
        const num = document.createElement("div");
        num.className = "cp-move-num";
        num.textContent = `${i / 2 + 1}.`;
        const w = document.createElement("div");
        w.textContent = moveHistorySan[i] || "";
        const b = document.createElement("div");
        b.textContent = moveHistorySan[i + 1] || "";
        historyEl.appendChild(num);
        historyEl.appendChild(w);
        historyEl.appendChild(b);
      }
      historyEl.scrollTop = historyEl.scrollHeight;
    }

    function render() {
      cachedLegal = board.isEndGame ? [] : board.legalMoves();
      renderBoard();
      renderHistory();

      if (board.isEndGame) {
        statusEl.textContent = endGameText();
        statusEl.classList.remove("thinking");
      } else if (aiThinking) {
        statusEl.textContent = `AI is thinking (depth ${depth})...`;
        statusEl.classList.add("thinking");
      } else {
        const turnName = board.turn === CP.WHITE ? "White" : "Black";
        const checkNote = board.isKingChecked(board.turn) ? " — Check!" : "";
        statusEl.textContent =
          board.turn === playerColor
            ? `Your turn (${turnName})${checkNote}`
            : `AI's turn (${turnName})${checkNote}`;
        statusEl.classList.remove("thinking");
      }

      statMoveEl.textContent = lastAiMove;
      statScoreEl.textContent = formatScore(lastAiScore);
      statNodesEl.textContent = lastNodes;
      statTimeEl.textContent = lastTime;

      undoBtn.disabled = aiThinking || board.history.length === 0;
      inputEl.disabled = aiThinking || board.isEndGame || board.turn !== playerColor;
      formEl.querySelector("button").disabled = inputEl.disabled;
      stopBtn.hidden = !aiThinking;
    }

    function applyMove(mv) {
      const san = board.moveToSan(mv, cachedLegal);
      if (!board.move(mv, true)) return false;
      moveHistorySan.push(san);
      lastMove = mv;
      selected = null;
      errorEl.textContent = "";
      return san;
    }

    function openPromotionPicker(moves) {
      pendingPromo = moves;
      promoChoices.innerHTML = "";
      const color = board.turn;
      for (const pType of [CP.QUEEN, CP.ROOK, CP.BISHOP, CP.KNIGHT]) {
        const match = moves.find((m) => m.promotion === pType);
        if (!match) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cp-promo-btn";
        btn.title = CP.TYPE_TO_SAN[pType];
        btn.innerHTML = pieceSvg(color * pType);
        btn.addEventListener("click", () => {
          promoOverlay.hidden = true;
          pendingPromo = null;
          if (applyMove(match)) {
            render();
            if (!board.isEndGame) triggerAiMove();
          }
        });
        promoChoices.appendChild(btn);
      }
      promoOverlay.hidden = false;
    }

    function onSquareClick(e) {
      if (aiThinking || board.isEndGame || board.turn !== playerColor || pendingPromo) return;
      const x = parseInt(e.currentTarget.dataset.x, 10);
      const y = parseInt(e.currentTarget.dataset.y, 10);
      const clickedCode = board.get(x, y);

      if (selected) {
        const matching = cachedLegal.filter(
          (m) => m.fromX === selected.x && m.fromY === selected.y && m.toX === x && m.toY === y
        );
        if (matching.length === 1) {
          if (applyMove(matching[0])) {
            render();
            if (!board.isEndGame) triggerAiMove();
          }
          return;
        }
        if (matching.length > 1) {
          openPromotionPicker(matching);
          return;
        }
      }

      if (clickedCode !== CP.EMPTY && CP.pieceColor(clickedCode) === playerColor) {
        selected = selected && selected.x === x && selected.y === y ? null : { x, y };
      } else {
        selected = null;
      }
      renderBoard();
    }

    function onWorkerMessage(e) {
      const { id, ok, result, error } = e.data || {};
      if (id !== reqId) return;

      aiThinking = false;
      stopBtn.hidden = true;

      if (!ok) {
        errorEl.textContent = "AI error: " + (error || "unknown");
        render();
        return;
      }

      if (!result || !result.move) {
        errorEl.textContent = "AI could not make a legal move.";
        render();
        return;
      }

      const san = applyMove(result.move);
      if (san) {
        lastAiMove = `${san} (${CP.formatMoveCoord(result.move)})`;
        lastAiScore = result.score;
        lastNodes = result.nodes.toLocaleString();
        lastTime = formatTime(result.elapsedMs);
      } else {
        errorEl.textContent = "AI returned an illegal move.";
      }
      render();
    }

    function triggerAiMove() {
      if (board.isEndGame || board.turn === playerColor) return;
      errorEl.textContent = "";

      const w = ensureWorker();
      if (w) {
        aiThinking = true;
        reqId++;
        render();
        w.postMessage({ id: reqId, fen: board.toFen(), depth });
      } else {
        // Fallback if Web Workers are unavailable
        aiThinking = true;
        render();
        setTimeout(() => {
          const logic = new CP.ProgLogic(board, depth);
          const result = logic.compMove(board);
          aiThinking = false;
          if (result && result.move) {
            const san = applyMove(result.move);
            if (san) {
              lastAiMove = `${san} (${CP.formatMoveCoord(result.move)})`;
              lastAiScore = result.score;
              lastNodes = result.nodes.toLocaleString();
              lastTime = formatTime(result.elapsedMs);
            }
          }
          render();
        }, 20);
      }
    }

    function startNewGame() {
      stopWorker();
      reqId++;
      promoOverlay.hidden = true;
      pendingPromo = null;
      playerColor = parseInt(sideEl.value, 10);
      depth = parseInt(diffEl.value, 10);
      board = new CP.ChessBoard();
      selected = null;
      moveHistorySan = [];
      lastMove = null;
      lastAiMove = "—";
      lastAiScore = "—";
      lastNodes = "—";
      lastTime = "—";
      errorEl.textContent = "";
      updateDepthNote();
      render();
      if (playerColor === CP.BLACK) {
        triggerAiMove();
      }
    }

    diffEl.addEventListener("change", () => {
      depth = parseInt(diffEl.value, 10);
      updateDepthNote();
    });

    sideEl.addEventListener("change", startNewGame);
    newBtn.addEventListener("click", startNewGame);

    stopBtn.addEventListener("click", () => {
      stopWorker();
      reqId++;
      render();
    });

    undoBtn.addEventListener("click", () => {
      if (aiThinking || board.history.length === 0) return;
      promoOverlay.hidden = true;
      pendingPromo = null;
      selected = null;
      errorEl.textContent = "";

      // If it's the player's turn and at least 2 moves have been played, undo both AI and player moves.
      if (board.turn === playerColor && board.history.length >= 2) {
        board.cancel();
        moveHistorySan.pop();
        board.cancel();
        moveHistorySan.pop();
      } else {
        board.cancel();
        moveHistorySan.pop();
      }

      const prevRec = board.history[board.history.length - 1];
      lastMove = prevRec ? prevRec.move : null;
      render();
      if (!board.isEndGame && board.turn !== playerColor) {
        triggerAiMove();
      }
    });

    formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      if (aiThinking || board.isEndGame || board.turn !== playerColor) return;
      const parsed = board.tryParsePlayerMove(inputEl.value);
      if (!parsed) {
        errorEl.textContent = "Invalid move. Try SAN (e4, Nf3, O-O) or coordinates (e2e4).";
        return;
      }
      inputEl.value = "";
      if (applyMove(parsed)) {
        render();
        if (!board.isEndGame) triggerAiMove();
      }
    });

    updateDepthNote();
    render();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-chessplay]").forEach(initChessPlay);
  });
})();
