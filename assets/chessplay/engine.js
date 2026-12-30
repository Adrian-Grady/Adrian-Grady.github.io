/*
 * ChessPlay JS Engine
 * Faithful JavaScript port of Adrian Grady's C# ChessPlay engine (ProgLogic.cs & zobrist.cs),
 * with a self-contained board/rules engine replacing Gera.Chess.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ChessPlay = api;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // Piece type constants matching ProgLogic.MapPieceType
  const EMPTY = 0;
  const PAWN = 1;
  const KNIGHT = 2;
  const BISHOP = 3;
  const ROOK = 4;
  const QUEEN = 5;
  const KING = 6;

  // Colors
  const WHITE = 1;
  const BLACK = -1;

  // Engine constants matching ProgLogic.cs
  const MATE_SCORE = 100000;
  const MATE_THRESHOLD = 90000;
  const INFINITY = 1000000;

  // Transposition table bounds matching TTBound enum
  const TT_EXACT = 0;
  const TT_LOWER = 1;
  const TT_UPPER = 2;

  // Castling bitmask matching Zobrist.ParseFenState
  const CASTLE_WK = 1;
  const CASTLE_WQ = 2;
  const CASTLE_BK = 4;
  const CASTLE_BQ = 8;

  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  const KNIGHT_DX = [1, 2, 2, 1, -1, -2, -2, -1];
  const KNIGHT_DY = [2, 1, -1, -2, -2, -1, 1, 2];
  const BISHOP_DIRS = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  const ROOK_DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const QUEEN_DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  const PIECE_CHAR_MAP = {
    p: -PAWN,
    n: -KNIGHT,
    b: -BISHOP,
    r: -ROOK,
    q: -QUEEN,
    k: -KING,
    P: PAWN,
    N: KNIGHT,
    B: BISHOP,
    R: ROOK,
    Q: QUEEN,
    K: KING,
  };

  const TYPE_TO_SAN = ["", "", "N", "B", "R", "Q", "K"];
  const TYPE_TO_FEN = ["", "p", "n", "b", "r", "q", "k"];
  const PROMO_TYPES = [QUEEN, ROOK, BISHOP, KNIGHT];

  function isPosInbounds(x, y) {
    return x >= 0 && x <= 7 && y >= 0 && y <= 7;
  }

  function squareIndex(x, y) {
    return y * 8 + x;
  }

  function intToChar(x) {
    return String.fromCharCode(97 + x);
  }

  function squareName(x, y) {
    return intToChar(x) + String(y + 1);
  }

  function pieceType(code) {
    return code < 0 ? -code : code;
  }

  function pieceColor(code) {
    return code > 0 ? WHITE : code < 0 ? BLACK : 0;
  }

  function makePiece(color, type) {
    return color * type;
  }

  function pieceTypeToZobristIndex(type) {
    // Matches Zobrist.PieceTypeIndex: P=0, N=1, B=2, R=3, Q=4, K=5
    return type - 1;
  }

  function pieceBaseValueCode(code) {
    switch (pieceType(code)) {
      case PAWN:
        return 100;
      case KNIGHT:
        return 300;
      case BISHOP:
        return 300;
      case ROOK:
        return 500;
      case QUEEN:
        return 900;
      case KING:
        return 10000;
      default:
        return 0;
    }
  }

  function movesEqual(a, b) {
    return (
      a !== null &&
      b !== null &&
      a.fromX === b.fromX &&
      a.fromY === b.fromY &&
      a.toX === b.toX &&
      a.toY === b.toY &&
      (a.promotion || 0) === (b.promotion || 0)
    );
  }

  function formatMoveCoord(m) {
    const base = squareName(m.fromX, m.fromY) + squareName(m.toX, m.toY);
    if (m.promotion) return base + TYPE_TO_FEN[m.promotion];
    return base;
  }

  function formatMoveBraced(m) {
    const fromSq = squareName(m.fromX, m.fromY);
    const toSq = squareName(m.toX, m.toY);
    if (m.promotion) return `{${fromSq} - ${toSq} - =${TYPE_TO_SAN[m.promotion]}}`;
    return `{${fromSq} - ${toSq}}`;
  }

  // Deterministic 64-bit PRNG (SplitMix64) seeded with 0, matching the deterministic Zobrist setup.
  function createSplitMix64(seed) {
    let state = BigInt(seed) & 0xffffffffffffffffn;
    const MASK = 0xffffffffffffffffn;
    return function next64() {
      state = (state + 0x9e3779b97f4a7c15n) & MASK;
      let z = state;
      z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
      z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK;
      return (z ^ (z >> 31n)) & MASK;
    };
  }

  // ---------------------------------------------------------------------------
  // Zobrist — port of zobrist.cs
  // ---------------------------------------------------------------------------
  class Zobrist {
    constructor(board) {
      const rand64 = createSplitMix64(0);
      this.pieceKeys = new Array(2);
      for (let c = 0; c < 2; c++) {
        this.pieceKeys[c] = new Array(6);
        for (let t = 0; t < 6; t++) {
          this.pieceKeys[c][t] = new BigUint64Array(64);
          for (let sq = 0; sq < 64; sq++) {
            this.pieceKeys[c][t][sq] = rand64();
          }
        }
      }

      this.sideKey = rand64();

      this.castlingKeys = new BigUint64Array(16);
      for (let i = 0; i < 16; i++) {
        this.castlingKeys[i] = rand64();
      }

      this.enPassantFileKeys = new BigUint64Array(8);
      for (let f = 0; f < 8; f++) {
        this.enPassantFileKeys[f] = rand64();
      }

      this.hash = board ? this.computeHash(board) : 0n;
    }

    computeHash(board) {
      let h = 0n;
      const cells = board.cells;
      for (let y = 0; y < 8; y++) {
        const rowOffset = y * 8;
        for (let x = 0; x < 8; x++) {
          const code = cells[rowOffset + x];
          if (code === EMPTY) continue;
          const c = code > 0 ? 0 : 1;
          const t = pieceTypeToZobristIndex(code > 0 ? code : -code);
          h ^= this.pieceKeys[c][t][rowOffset + x];
        }
      }

      if (board.turn === WHITE) h ^= this.sideKey;
      h ^= this.castlingKeys[board.castlingMask];
      if (board.epX >= 0) h ^= this.enPassantFileKeys[board.epX];
      return h;
    }

    togglePiece(hash, code, x, y) {
      const c = code > 0 ? 0 : 1;
      const t = pieceTypeToZobristIndex(code > 0 ? code : -code);
      return hash ^ this.pieceKeys[c][t][squareIndex(x, y)];
    }

    toggleSide(hash) {
      return hash ^ this.sideKey;
    }

    updateHashForMove(_hash, boardAfterMove, _move) {
      // Matches zobrist.cs: recompute cleanly to stay exact across castling, en passant, promotions.
      return this.computeHash(boardAfterMove);
    }
  }

  // ---------------------------------------------------------------------------
  // ChessBoard — self-contained rules & state engine replacing Gera.Chess
  // ---------------------------------------------------------------------------
  class ChessBoard {
    constructor(fen) {
      this.cells = new Int8Array(64);
      this.turn = WHITE;
      this.castlingMask = 0;
      this.epX = -1;
      this.epY = -1;
      this.halfmoveClock = 0;
      this.fullmoveNumber = 1;
      this.whiteKingSq = -1;
      this.blackKingSq = -1;
      this.history = [];
      this.positionCounts = new Map();
      this.endGame = null;
      this.zob = new Zobrist(null);

      this.loadFromFen(fen || START_FEN);
    }

    static loadFromFen(fen) {
      return new ChessBoard(fen);
    }

    loadFromFen(fen) {
      this.cells.fill(EMPTY);
      this.turn = WHITE;
      this.castlingMask = 0;
      this.epX = -1;
      this.epY = -1;
      this.halfmoveClock = 0;
      this.fullmoveNumber = 1;
      this.whiteKingSq = -1;
      this.blackKingSq = -1;
      this.history = [];
      this.positionCounts = new Map();
      this.endGame = null;

      const parts = fen.trim().split(/\s+/);
      const ranks = parts[0].split("/");
      for (let r = 0; r < 8; r++) {
        const y = 7 - r;
        let x = 0;
        const rankStr = ranks[r];
        for (let i = 0; i < rankStr.length; i++) {
          const ch = rankStr[i];
          if (ch >= "1" && ch <= "8") {
            x += ch.charCodeAt(0) - 48;
          } else {
            const code = PIECE_CHAR_MAP[ch] || EMPTY;
            this.cells[squareIndex(x, y)] = code;
            if (code === KING) this.whiteKingSq = squareIndex(x, y);
            else if (code === -KING) this.blackKingSq = squareIndex(x, y);
            x++;
          }
        }
      }

      if (parts.length >= 2) {
        this.turn = parts[1] === "b" ? BLACK : WHITE;
      }

      if (parts.length >= 3) {
        const c = parts[2];
        if (c.includes("K")) this.castlingMask |= CASTLE_WK;
        if (c.includes("Q")) this.castlingMask |= CASTLE_WQ;
        if (c.includes("k")) this.castlingMask |= CASTLE_BK;
        if (c.includes("q")) this.castlingMask |= CASTLE_BQ;
      }

      if (parts.length >= 4 && parts[3] !== "-" && parts[3].length === 2) {
        const fx = parts[3].charCodeAt(0) - 97;
        const fy = parts[3].charCodeAt(1) - 49;
        if (isPosInbounds(fx, fy)) {
          this.epX = fx;
          this.epY = fy;
        }
      }

      if (parts.length >= 5) {
        const hm = parseInt(parts[4], 10);
        if (!Number.isNaN(hm)) this.halfmoveClock = hm;
      }

      if (parts.length >= 6) {
        const fm = parseInt(parts[5], 10);
        if (!Number.isNaN(fm)) this.fullmoveNumber = fm;
      }

      this._recordPosition();
      this._updateEndGame();
    }

    toFen() {
      const rankStrs = [];
      for (let y = 7; y >= 0; y--) {
        let empty = 0;
        let s = "";
        for (let x = 0; x < 8; x++) {
          const code = this.cells[squareIndex(x, y)];
          if (code === EMPTY) {
            empty++;
          } else {
            if (empty > 0) {
              s += String(empty);
              empty = 0;
            }
            const ch = TYPE_TO_FEN[pieceType(code)];
            s += code > 0 ? ch.toUpperCase() : ch;
          }
        }
        if (empty > 0) s += String(empty);
        rankStrs.push(s);
      }

      const side = this.turn === WHITE ? "w" : "b";
      let castle = "";
      if (this.castlingMask & CASTLE_WK) castle += "K";
      if (this.castlingMask & CASTLE_WQ) castle += "Q";
      if (this.castlingMask & CASTLE_BK) castle += "k";
      if (this.castlingMask & CASTLE_BQ) castle += "q";
      if (!castle) castle = "-";

      const ep = this.epX >= 0 ? squareName(this.epX, this.epY) : "-";
      return `${rankStrs.join("/")} ${side} ${castle} ${ep} ${this.halfmoveClock} ${this.fullmoveNumber}`;
    }

    clone() {
      return new ChessBoard(this.toFen());
    }

    get(x, y) {
      return this.cells[squareIndex(x, y)];
    }

    get isEndGame() {
      return this.endGame !== null;
    }

    get whiteKingChecked() {
      if (this.whiteKingSq < 0) return false;
      return this.isSquareAttacked(this.whiteKingSq & 7, this.whiteKingSq >> 3, BLACK);
    }

    get blackKingChecked() {
      if (this.blackKingSq < 0) return false;
      return this.isSquareAttacked(this.blackKingSq & 7, this.blackKingSq >> 3, WHITE);
    }

    isKingChecked(color) {
      return color === WHITE ? this.whiteKingChecked : this.blackKingChecked;
    }

    getKingPos(color) {
      const sq = color === WHITE ? this.whiteKingSq : this.blackKingSq;
      if (sq < 0) return null;
      return { x: sq & 7, y: sq >> 3 };
    }

    isSquareAttacked(targetX, targetY, byColor) {
      const cells = this.cells;

      // Pawn attacks
      const pawnCode = byColor * PAWN;
      const pawnOriginY = targetY - byColor;
      if (pawnOriginY >= 0 && pawnOriginY <= 7) {
        if (targetX > 0 && cells[squareIndex(targetX - 1, pawnOriginY)] === pawnCode) return true;
        if (targetX < 7 && cells[squareIndex(targetX + 1, pawnOriginY)] === pawnCode) return true;
      }

      // Knight attacks
      const knightCode = byColor * KNIGHT;
      for (let i = 0; i < 8; i++) {
        const nx = targetX + KNIGHT_DX[i];
        const ny = targetY + KNIGHT_DY[i];
        if (isPosInbounds(nx, ny) && cells[squareIndex(nx, ny)] === knightCode) return true;
      }

      // King attacks
      const kingCode = byColor * KING;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const nx = targetX + dx;
          const ny = targetY + dy;
          if (isPosInbounds(nx, ny) && cells[squareIndex(nx, ny)] === kingCode) return true;
        }
      }

      // Bishop / Queen diagonal attacks
      const bishopCode = byColor * BISHOP;
      const queenCode = byColor * QUEEN;
      for (let i = 0; i < 4; i++) {
        const dx = BISHOP_DIRS[i][0];
        const dy = BISHOP_DIRS[i][1];
        let nx = targetX + dx;
        let ny = targetY + dy;
        while (isPosInbounds(nx, ny)) {
          const code = cells[squareIndex(nx, ny)];
          if (code !== EMPTY) {
            if (code === bishopCode || code === queenCode) return true;
            break;
          }
          nx += dx;
          ny += dy;
        }
      }

      // Rook / Queen orthogonal attacks
      const rookCode = byColor * ROOK;
      for (let i = 0; i < 4; i++) {
        const dx = ROOK_DIRS[i][0];
        const dy = ROOK_DIRS[i][1];
        let nx = targetX + dx;
        let ny = targetY + dy;
        while (isPosInbounds(nx, ny)) {
          const code = cells[squareIndex(nx, ny)];
          if (code !== EMPTY) {
            if (code === rookCode || code === queenCode) return true;
            break;
          }
          nx += dx;
          ny += dy;
        }
      }

      return false;
    }

    _positionKey() {
      const h = this.zob.computeHash(this);
      return h.toString(16);
    }

    _recordPosition() {
      const key = this._positionKey();
      this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
      return key;
    }

    // Attempt move; returns true if legal and applied, false if illegal (board unchanged).
    // trackEndGame: pass false inside alpha-beta search for speed when caller checks moveCount === 0.
    move(mv, trackEndGame = true) {
      const cells = this.cells;
      const fromSq = squareIndex(mv.fromX, mv.fromY);
      const toSq = squareIndex(mv.toX, mv.toY);
      const moving = cells[fromSq];
      if (moving === EMPTY || pieceColor(moving) !== this.turn) return false;

      const movingType = pieceType(moving);
      const color = this.turn;
      const dest = cells[toSq];
      if (dest !== EMPTY && pieceColor(dest) === color) return false;

      // Save undo record
      const record = {
        fromSq,
        toSq,
        moving,
        captured: dest,
        capSq: toSq,
        isEnPassant: false,
        isCastle: false,
        rookFromSq: -1,
        rookToSq: -1,
        rookCode: EMPTY,
        castlingMask: this.castlingMask,
        epX: this.epX,
        epY: this.epY,
        halfmoveClock: this.halfmoveClock,
        fullmoveNumber: this.fullmoveNumber,
        whiteKingSq: this.whiteKingSq,
        blackKingSq: this.blackKingSq,
        endGame: this.endGame,
        posKey: null,
        move: mv,
      };

      // Handle en passant capture
      if (movingType === PAWN && mv.fromX !== mv.toX && dest === EMPTY) {
        if (mv.toX !== this.epX || mv.toY !== this.epY) return false;
        const epSq = squareIndex(mv.toX, mv.fromY);
        const epVictim = cells[epSq];
        if (epVictim !== -color * PAWN) return false;
        record.isEnPassant = true;
        record.captured = epVictim;
        record.capSq = epSq;
        cells[epSq] = EMPTY;
      }

      // Move piece
      cells[fromSq] = EMPTY;
      let placed = moving;
      if (movingType === PAWN && (mv.toY === 0 || mv.toY === 7)) {
        const promo = mv.promotion || QUEEN;
        placed = makePiece(color, promo);
      }
      cells[toSq] = placed;

      // Update king square & castling rook move
      if (movingType === KING) {
        if (color === WHITE) this.whiteKingSq = toSq;
        else this.blackKingSq = toSq;

        if (Math.abs(mv.toX - mv.fromX) === 2) {
          record.isCastle = true;
          const y = mv.fromY;
          if (mv.toX === 6) {
            record.rookFromSq = squareIndex(7, y);
            record.rookToSq = squareIndex(5, y);
          } else if (mv.toX === 2) {
            record.rookFromSq = squareIndex(0, y);
            record.rookToSq = squareIndex(3, y);
          }
          record.rookCode = cells[record.rookFromSq];
          cells[record.rookFromSq] = EMPTY;
          cells[record.rookToSq] = record.rookCode;
        }
      }

      // Check legality: moving side's king must not be left in check
      if (this.isKingChecked(color)) {
        // Roll back
        cells[fromSq] = moving;
        cells[toSq] = record.isEnPassant ? EMPTY : dest;
        if (record.isEnPassant) cells[record.capSq] = record.captured;
        if (record.isCastle) {
          cells[record.rookFromSq] = record.rookCode;
          cells[record.rookToSq] = EMPTY;
        }
        this.whiteKingSq = record.whiteKingSq;
        this.blackKingSq = record.blackKingSq;
        return false;
      }

      // Update castling rights
      let cm = this.castlingMask;
      if (movingType === KING) {
        cm &= color === WHITE ? ~(CASTLE_WK | CASTLE_WQ) : ~(CASTLE_BK | CASTLE_BQ);
      }
      if (fromSq === 0 || toSq === 0) cm &= ~CASTLE_WQ;
      if (fromSq === 7 || toSq === 7) cm &= ~CASTLE_WK;
      if (fromSq === 56 || toSq === 56) cm &= ~CASTLE_BQ;
      if (fromSq === 63 || toSq === 63) cm &= ~CASTLE_BK;
      this.castlingMask = cm;

      // Update en passant square
      if (movingType === PAWN && Math.abs(mv.toY - mv.fromY) === 2) {
        this.epX = mv.fromX;
        this.epY = (mv.fromY + mv.toY) >> 1;
      } else {
        this.epX = -1;
        this.epY = -1;
      }

      // Clocks & turn
      if (movingType === PAWN || record.captured !== EMPTY) {
        this.halfmoveClock = 0;
      } else {
        this.halfmoveClock++;
      }
      if (color === BLACK) this.fullmoveNumber++;
      this.turn = -color;

      if (trackEndGame) {
        record.posKey = this._recordPosition();
        this._updateEndGame();
      } else {
        this.endGame = null;
      }

      this.history.push(record);
      return true;
    }

    cancel() {
      const record = this.history.pop();
      if (!record) return false;

      if (record.posKey !== null) {
        const prev = this.positionCounts.get(record.posKey) || 0;
        if (prev <= 1) this.positionCounts.delete(record.posKey);
        else this.positionCounts.set(record.posKey, prev - 1);
      }

      const cells = this.cells;
      cells[record.fromSq] = record.moving;
      if (record.isEnPassant) {
        cells[record.toSq] = EMPTY;
        cells[record.capSq] = record.captured;
      } else {
        cells[record.toSq] = record.captured;
      }
      if (record.isCastle) {
        cells[record.rookFromSq] = record.rookCode;
        cells[record.rookToSq] = EMPTY;
      }

      this.castlingMask = record.castlingMask;
      this.epX = record.epX;
      this.epY = record.epY;
      this.halfmoveClock = record.halfmoveClock;
      this.fullmoveNumber = record.fullmoveNumber;
      this.whiteKingSq = record.whiteKingSq;
      this.blackKingSq = record.blackKingSq;
      this.turn = pieceColor(record.moving);
      this.endGame = record.endGame;
      return true;
    }

    _hasInsufficientMaterial() {
      const minors = [];
      for (let i = 0; i < 64; i++) {
        const code = this.cells[i];
        if (code === EMPTY) continue;
        const t = pieceType(code);
        if (t === KING) continue;
        if (t === PAWN || t === ROOK || t === QUEEN) return false;
        minors.push({ color: pieceColor(code), type: t, sqColor: ((i & 7) + (i >> 3)) & 1 });
      }
      if (minors.length <= 1) return true;
      if (
        minors.length === 2 &&
        minors[0].type === BISHOP &&
        minors[1].type === BISHOP &&
        minors[0].color !== minors[1].color &&
        minors[0].sqColor === minors[1].sqColor
      ) {
        return true;
      }
      return false;
    }

    _updateEndGame() {
      const legal = this.legalMoves();
      if (legal.length === 0) {
        if (this.isKingChecked(this.turn)) {
          this.endGame = {
            type: "Checkmate",
            wonSide: -this.turn,
          };
        } else {
          this.endGame = {
            type: "Stalemate",
            wonSide: 0,
          };
        }
        return;
      }

      if (this.halfmoveClock >= 100) {
        this.endGame = { type: "FiftyMoveRule", wonSide: 0 };
        return;
      }

      if (this._hasInsufficientMaterial()) {
        this.endGame = { type: "InsufficientMaterial", wonSide: 0 };
        return;
      }

      const key = this._positionKey();
      if ((this.positionCounts.get(key) || 0) >= 3) {
        this.endGame = { type: "Repetition", wonSide: 0 };
        return;
      }

      this.endGame = null;
    }

    legalMoves() {
      const pseudo = generateMoves(this);
      const legal = [];
      for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        if (this.move(m, false)) {
          this.cancel();
          legal.push(m);
        }
      }
      return legal;
    }

    moveToSan(mv, cachedLegalMoves) {
      const moving = this.get(mv.fromX, mv.fromY);
      const mType = pieceType(moving);
      const color = pieceColor(moving);

      // Castling
      if (mType === KING && Math.abs(mv.toX - mv.fromX) === 2) {
        let san = mv.toX === 6 ? "O-O" : "O-O-O";
        this.move(mv, false);
        const oppChecked = this.isKingChecked(-color);
        const oppLegal = oppChecked ? this.legalMoves().length : 1;
        this.cancel();
        if (oppChecked) san += oppLegal === 0 ? "#" : "+";
        return san;
      }

      const dest = this.get(mv.toX, mv.toY);
      const isEnPassant = mType === PAWN && mv.fromX !== mv.toX && dest === EMPTY;
      const isCapture = dest !== EMPTY || isEnPassant;

      let san = "";
      if (mType === PAWN) {
        if (isCapture) san += intToChar(mv.fromX);
      } else {
        san += TYPE_TO_SAN[mType];
        const allLegal = cachedLegalMoves || this.legalMoves();
        const ambiguous = [];
        for (let i = 0; i < allLegal.length; i++) {
          const other = allLegal[i];
          if (other.fromX === mv.fromX && other.fromY === mv.fromY) continue;
          if (other.toX !== mv.toX || other.toY !== mv.toY) continue;
          if (this.get(other.fromX, other.fromY) === moving) ambiguous.push(other);
        }
        if (ambiguous.length > 0) {
          const sameFile = ambiguous.some((o) => o.fromX === mv.fromX);
          const sameRank = ambiguous.some((o) => o.fromY === mv.fromY);
          if (!sameFile) san += intToChar(mv.fromX);
          else if (!sameRank) san += String(mv.fromY + 1);
          else san += squareName(mv.fromX, mv.fromY);
        }
      }

      if (isCapture) san += "x";
      san += squareName(mv.toX, mv.toY);
      if (mv.promotion) san += "=" + TYPE_TO_SAN[mv.promotion];

      this.move(mv, false);
      const oppChecked = this.isKingChecked(-color);
      const oppLegal = oppChecked ? this.legalMoves().length : 1;
      this.cancel();
      if (oppChecked) san += oppLegal === 0 ? "#" : "+";

      return san;
    }

    tryParsePlayerMove(rawInput) {
      const legalMoves = this.legalMoves();
      const input = String(rawInput || "").trim();
      if (!input) return null;

      // 1. SAN match (case-sensitive first, then forgiving without +/#)
      const strippedInput = input.replace(/[+#!?]+$/g, "");
      for (let i = 0; i < legalMoves.length; i++) {
        const m = legalMoves[i];
        const san = this.moveToSan(m, legalMoves);
        if (san === input) return m;
        if (san.replace(/[+#]+$/g, "") === strippedInput) return m;
        if (san.replace(/[+#]+$/g, "").toLowerCase() === strippedInput.toLowerCase() && !m.promotion) {
          if (input.startsWith("o-") || input.startsWith("O-")) return m;
        }
      }

      // 2. Braced notation match
      const braced = input.startsWith("{") ? input : `{${input}}`;
      for (let i = 0; i < legalMoves.length; i++) {
        const m = legalMoves[i];
        if (formatMoveBraced(m).toLowerCase() === braced.toLowerCase()) return m;
      }

      // 3. Coordinate / UCI notation (e.g. e2e4, e2-e4, a7a8q, a7a8=Q)
      const compact = input.replace(/[-\s]/g, "");
      if (compact.length >= 4 && compact.length <= 6) {
        const fromStr = compact.slice(0, 2).toLowerCase();
        const toStr = compact.slice(2, 4).toLowerCase();
        const promoPart = compact.length > 4 ? compact.slice(4).replace(/^=/, "").toUpperCase() : "";

        for (let i = 0; i < legalMoves.length; i++) {
          const m = legalMoves[i];
          if (squareName(m.fromX, m.fromY) !== fromStr || squareName(m.toX, m.toY) !== toStr) continue;

          if (m.promotion) {
            const expected = TYPE_TO_SAN[m.promotion];
            if (!promoPart && expected === "Q") return m;
            if (expected === promoPart) return m;
          } else if (!promoPart) {
            return m;
          }
        }
      }

      return null;
    }

    toAscii() {
      const lines = [];
      for (let y = 7; y >= 0; y--) {
        let row = `${y + 1} `;
        for (let x = 0; x < 8; x++) {
          const code = this.get(x, y);
          if (code === EMPTY) row += "- ";
          else {
            const ch = TYPE_TO_FEN[pieceType(code)];
            row += (code > 0 ? ch.toUpperCase() : ch) + " ";
          }
        }
        lines.push(row.trimEnd());
      }
      lines.push("  a b c d e f g h");
      return lines.join("\n");
    }
  }

  // ---------------------------------------------------------------------------
  // Move Generation — port of ProgLogic.generateMoves
  // ---------------------------------------------------------------------------
  function addPawnMoveOrPromotions(moves, fromX, fromY, toX, toY) {
    if (toY === 0 || toY === 7) {
      for (let i = 0; i < PROMO_TYPES.length; i++) {
        moves.push({ fromX, fromY, toX, toY, promotion: PROMO_TYPES[i] });
      }
    } else {
      moves.push({ fromX, fromY, toX, toY, promotion: 0 });
    }
  }

  function generateMoves(board) {
    const moves = [];
    const cells = board.cells;
    const color = board.turn;
    const enemy = -color;
    const epX = board.epX;
    const epY = board.epY;

    for (let y = 0; y < 8; y++) {
      const rowOffset = y * 8;
      for (let x = 0; x < 8; x++) {
        const code = cells[rowOffset + x];
        if (code === EMPTY || pieceColor(code) !== color) continue;

        const t = pieceType(code);
        if (t === PAWN) {
          const dir = color === WHITE ? 1 : -1;
          const startRank = color === WHITE ? 1 : 6;
          const ny = y + dir;

          if (isPosInbounds(x, ny) && cells[squareIndex(x, ny)] === EMPTY) {
            addPawnMoveOrPromotions(moves, x, y, x, ny);
            if (y === startRank) {
              const ny2 = y + 2 * dir;
              if (isPosInbounds(x, ny2) && cells[squareIndex(x, ny2)] === EMPTY) {
                moves.push({ fromX: x, fromY: y, toX: x, toY: ny2, promotion: 0 });
              }
            }
          }

          for (let i = -1; i <= 1; i += 2) {
            const nx = x + i;
            if (!isPosInbounds(nx, ny)) continue;
            const dest = cells[squareIndex(nx, ny)];
            if (dest !== EMPTY && pieceColor(dest) === enemy) {
              addPawnMoveOrPromotions(moves, x, y, nx, ny);
            }
          }

          if (epX >= 0 && epY === ny && Math.abs(epX - x) === 1 && isPosInbounds(epX, epY) && cells[squareIndex(epX, epY)] === EMPTY) {
            const epPawn = cells[squareIndex(epX, y)];
            if (epPawn === enemy * PAWN) {
              moves.push({ fromX: x, fromY: y, toX: epX, toY: epY, promotion: 0 });
            }
          }
        } else if (t === KNIGHT) {
          for (let i = 0; i < 8; i++) {
            const nx = x + KNIGHT_DX[i];
            const ny = y + KNIGHT_DY[i];
            if (!isPosInbounds(nx, ny)) continue;
            const dest = cells[squareIndex(nx, ny)];
            if (dest === EMPTY || pieceColor(dest) === enemy) {
              moves.push({ fromX: x, fromY: y, toX: nx, toY: ny, promotion: 0 });
            }
          }
        } else if (t === BISHOP || t === ROOK || t === QUEEN) {
          const dirs = t === BISHOP ? BISHOP_DIRS : t === ROOK ? ROOK_DIRS : QUEEN_DIRS;
          for (let d = 0; d < dirs.length; d++) {
            const dx = dirs[d][0];
            const dy = dirs[d][1];
            let nx = x + dx;
            let ny = y + dy;
            while (isPosInbounds(nx, ny)) {
              const dest = cells[squareIndex(nx, ny)];
              if (dest === EMPTY) {
                moves.push({ fromX: x, fromY: y, toX: nx, toY: ny, promotion: 0 });
              } else {
                if (pieceColor(dest) === enemy) {
                  moves.push({ fromX: x, fromY: y, toX: nx, toY: ny, promotion: 0 });
                }
                break;
              }
              nx += dx;
              ny += dy;
            }
          }
        } else if (t === KING) {
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              if (dx === 0 && dy === 0) continue;
              const nx = x + dx;
              const ny = y + dy;
              if (!isPosInbounds(nx, ny)) continue;
              const dest = cells[squareIndex(nx, ny)];
              if (dest === EMPTY || pieceColor(dest) === enemy) {
                moves.push({ fromX: x, fromY: y, toX: nx, toY: ny, promotion: 0 });
              }
            }
          }

          const homeRank = color === WHITE ? 0 : 7;
          if (x === 4 && y === homeRank) {
            const ksBit = color === WHITE ? CASTLE_WK : CASTLE_BK;
            const qsBit = color === WHITE ? CASTLE_WQ : CASTLE_BQ;
            const myRook = color * ROOK;

            if (
              (board.castlingMask & ksBit) !== 0 &&
              cells[squareIndex(7, y)] === myRook &&
              cells[squareIndex(5, y)] === EMPTY &&
              cells[squareIndex(6, y)] === EMPTY &&
              !board.isSquareAttacked(4, y, enemy) &&
              !board.isSquareAttacked(5, y, enemy) &&
              !board.isSquareAttacked(6, y, enemy)
            ) {
              moves.push({ fromX: x, fromY: y, toX: 6, toY: y, promotion: 0 });
            }

            if (
              (board.castlingMask & qsBit) !== 0 &&
              cells[squareIndex(0, y)] === myRook &&
              cells[squareIndex(3, y)] === EMPTY &&
              cells[squareIndex(2, y)] === EMPTY &&
              cells[squareIndex(1, y)] === EMPTY &&
              !board.isSquareAttacked(4, y, enemy) &&
              !board.isSquareAttacked(3, y, enemy) &&
              !board.isSquareAttacked(2, y, enemy)
            ) {
              moves.push({ fromX: x, fromY: y, toX: 2, toY: y, promotion: 0 });
            }
          }
        }
      }
    }

    return moves;
  }

  // ---------------------------------------------------------------------------
  // ProgLogic — port of ProgLogic.cs
  // ---------------------------------------------------------------------------
  class ProgLogic {
    constructor(inBoard, maxDepth) {
      if (!inBoard) throw new Error("Board is required");
      this.board = inBoard;
      this.depth = Math.max(1, maxDepth | 0);
      this.zob = new Zobrist(inBoard);
      this.rootHash = this.zob.hash;
      this.tt = new Map();
      this.totalCount = 0;
    }

    static toTTScore(score, currentDepth) {
      if (score > MATE_THRESHOLD) return score + currentDepth;
      if (score < -MATE_THRESHOLD) return score - currentDepth;
      return score;
    }

    static fromTTScore(score, currentDepth) {
      if (score > MATE_THRESHOLD) return score - currentDepth;
      if (score < -MATE_THRESHOLD) return score + currentDepth;
      return score;
    }

    static evaluateEndGame(board, currentDepth) {
      if (board.endGame && board.endGame.type === "Checkmate") {
        if (board.endGame.wonSide === WHITE) return MATE_SCORE - currentDepth;
        if (board.endGame.wonSide === BLACK) return -(MATE_SCORE - currentDepth);
      }
      return 0;
    }

    static tryGetCapture(board, mv) {
      const moving = board.get(mv.fromX, mv.fromY);
      if (moving === EMPTY) return 0;

      const dest = board.get(mv.toX, mv.toY);
      if (dest !== EMPTY && pieceColor(dest) !== pieceColor(moving)) return dest;

      if (pieceType(moving) === PAWN && mv.fromX !== mv.toX && dest === EMPTY) {
        const epPawn = board.get(mv.toX, mv.fromY);
        if (epPawn === -pieceColor(moving) * PAWN) return epPawn;
      }

      return 0;
    }

    static givesDirectCheck(board, mv, attackerCode) {
      const attackerColor = pieceColor(attackerCode);
      const enemyKing = board.getKingPos(-attackerColor);
      if (!enemyKing) return false;

      const kx = enemyKing.x;
      const ky = enemyKing.y;
      const fromX = mv.fromX;
      const fromY = mv.fromY;
      const toX = mv.toX;
      const toY = mv.toY;

      let landedType = pieceType(attackerCode);
      if (landedType === PAWN && (toY === 0 || toY === 7)) {
        landedType = mv.promotion || QUEEN;
      }

      if (landedType === PAWN) {
        const dir = attackerColor === WHITE ? 1 : -1;
        return Math.abs(toX - kx) === 1 && toY + dir === ky;
      }

      if (landedType === KNIGHT) {
        const dx = Math.abs(toX - kx);
        const dy = Math.abs(toY - ky);
        return (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
      }

      const diagonal = Math.abs(toX - kx) === Math.abs(toY - ky) && toX !== kx;
      const orthogonal = (toX === kx) !== (toY === ky);

      if (
        (landedType === BISHOP && !diagonal) ||
        (landedType === ROOK && !orthogonal) ||
        (landedType === QUEEN && !diagonal && !orthogonal) ||
        landedType === KING
      ) {
        return false;
      }

      const stepX = Math.sign(kx - toX);
      const stepY = Math.sign(ky - toY);
      let cx = toX + stepX;
      let cy = toY + stepY;

      while (isPosInbounds(cx, cy)) {
        if (cx === kx && cy === ky) return true;
        if (!(cx === fromX && cy === fromY) && board.get(cx, cy) !== EMPTY) return false;
        cx += stepX;
        cy += stepY;
      }

      return false;
    }

    static orderMoves(board, inMoves, ttBestMove) {
      if (!inMoves || inMoves.length === 0) return [];

      const scored = new Array(inMoves.length);
      for (let i = 0; i < inMoves.length; i++) {
        const mv = inMoves[i];

        if (ttBestMove && movesEqual(mv, ttBestMove)) {
          scored[i] = { move: mv, score: 1000000 };
          continue;
        }

        const attacker = board.get(mv.fromX, mv.fromY);
        if (attacker === EMPTY) {
          scored[i] = { move: mv, score: -2147483647 };
          continue;
        }

        let score = 0;
        const victim = ProgLogic.tryGetCapture(board, mv);
        if (victim !== EMPTY) {
          score += 10000 + pieceBaseValueCode(victim) * 10 - pieceBaseValueCode(attacker);
        }

        if (pieceType(attacker) === PAWN && (mv.toY === 0 || mv.toY === 7)) {
          const promo = mv.promotion || QUEEN;
          if (promo === QUEEN) score += 6000;
          else if (promo === KNIGHT) score += 4500;
          else if (promo === ROOK) score += 4000;
          else score += 3500;
        }

        const givesCheck = ProgLogic.givesDirectCheck(board, mv, attacker);
        if (givesCheck) score += 3000;

        if (victim === EMPTY && !givesCheck) {
          score += 1000 - pieceBaseValueCode(attacker);
        }

        scored[i] = { move: mv, score };
      }

      scored.sort((a, b) => b.score - a.score);
      const result = new Array(scored.length);
      for (let i = 0; i < scored.length; i++) {
        result[i] = scored[i].move;
      }
      return result;
    }

    static pieceSquareBonus(board, code, x, y) {
      let bonus = 0;
      const t = pieceType(code);

      if (t === KNIGHT || t === BISHOP) {
        const dx = Math.min(x, 7 - x);
        const dy = Math.min(y, 7 - y);
        bonus += (dx + dy) * 4;
      } else if (t === PAWN) {
        bonus += (code > 0 ? y : 7 - y) * 2;
        const distFromCenterFile = Math.min(Math.abs(x - 3), Math.abs(x - 4));
        bonus += (3 - distFromCenterFile) * 2;
      } else if (t === ROOK) {
        let emptyCount = 0;
        for (let ry = 0; ry < 8; ry++) {
          if (ry === y) continue;
          if (board.cells[ry * 8 + x] === EMPTY) emptyCount++;
        }
        bonus += emptyCount;
      } else if (t === QUEEN) {
        const dx = Math.min(x, 7 - x);
        const dy = Math.min(y, 7 - y);
        bonus += (dx + dy) * 2;
      }

      return bonus;
    }

    static evaluatePosition(board, moveCount) {
      if (board.isEndGame) return ProgLogic.evaluateEndGame(board, 0);

      let material = 0;
      let psq = 0;
      const cells = board.cells;

      for (let y = 0; y < 8; y++) {
        const rowOffset = y * 8;
        for (let x = 0; x < 8; x++) {
          const code = cells[rowOffset + x];
          if (code === EMPTY) continue;
          const val = pieceBaseValueCode(code);
          const sq = ProgLogic.pieceSquareBonus(board, code, x, y);
          if (code > 0) {
            material += val;
            psq += sq;
          } else {
            material -= val;
            psq -= sq;
          }
        }
      }

      let score = material + psq;
      const checkVal = 30;
      if (board.blackKingChecked) score += checkVal;
      if (board.whiteKingChecked) score -= checkVal;

      const mobilityTerm = moveCount * 2;
      score += board.turn === WHITE ? mobilityTerm : -mobilityTerm;

      return score;
    }

    recursiveBoardExplore(currentDepth, searchBoard, alpha, beta, maxDepth, hash) {
      this.totalCount++;

      if (searchBoard.isEndGame) {
        return {
          score: ProgLogic.evaluateEndGame(searchBoard, currentDepth),
          bestMove: null,
        };
      }

      const remainingDepth = maxDepth - currentDepth;
      const alphaOrig = alpha;
      const betaOrig = beta;
      let ttBestMove = null;

      const entry = this.tt.get(hash);
      if (entry !== undefined) {
        ttBestMove = entry.bestMove;
        if (currentDepth > 0 && entry.depth >= remainingDepth) {
          const ttScore = ProgLogic.fromTTScore(entry.score, currentDepth);
          if (entry.bound === TT_EXACT) return { score: ttScore, bestMove: entry.bestMove };
          if (entry.bound === TT_LOWER) alpha = Math.max(alpha, ttScore);
          else if (entry.bound === TT_UPPER) beta = Math.min(beta, ttScore);
          if (alpha >= beta) return { score: ttScore, bestMove: entry.bestMove };
        }
      }

      let moves = generateMoves(searchBoard);
      const moveCount = moves.length;

      if (currentDepth >= maxDepth || moveCount === 0) {
        let evalScore;
        if (moveCount === 0) {
          if (searchBoard.turn === WHITE && searchBoard.whiteKingChecked) {
            evalScore = -(MATE_SCORE - currentDepth);
          } else if (searchBoard.turn === BLACK && searchBoard.blackKingChecked) {
            evalScore = MATE_SCORE - currentDepth;
          } else {
            evalScore = 0;
          }
        } else {
          evalScore = ProgLogic.evaluatePosition(searchBoard, moveCount);
        }

        this.tt.set(hash, {
          depth: remainingDepth,
          score: ProgLogic.toTTScore(evalScore, currentDepth),
          bestMove: null,
          bound: TT_EXACT,
        });
        return { score: evalScore, bestMove: null };
      }

      moves = ProgLogic.orderMoves(searchBoard, moves, ttBestMove);

      const isMaximizing = searchBoard.turn === WHITE;
      let legalMoves = 0;
      let bestScore = isMaximizing ? -INFINITY - 1 : INFINITY + 1;
      let bestMove = null;

      for (let i = 0; i < moves.length; i++) {
        const m = moves[i];
        if (!searchBoard.move(m, false)) continue;
        legalMoves++;

        const childHash = this.zob.computeHash(searchBoard);
        const childRes = this.recursiveBoardExplore(
          currentDepth + 1,
          searchBoard,
          alpha,
          beta,
          maxDepth,
          childHash
        );
        searchBoard.cancel();

        if (isMaximizing) {
          if (bestMove === null || childRes.score > bestScore) {
            bestScore = childRes.score;
            bestMove = m;
          }
          if (bestScore > alpha) alpha = bestScore;
        } else {
          if (bestMove === null || childRes.score < bestScore) {
            bestScore = childRes.score;
            bestMove = m;
          }
          if (bestScore < beta) beta = bestScore;
        }

        if (alpha >= beta) break;
      }

      if (legalMoves === 0) {
        if (searchBoard.turn === WHITE) {
          bestScore = searchBoard.whiteKingChecked ? -(MATE_SCORE - currentDepth) : 0;
        } else {
          bestScore = searchBoard.blackKingChecked ? MATE_SCORE - currentDepth : 0;
        }
        bestMove = null;
      }

      let bound = TT_EXACT;
      if (bestScore <= alphaOrig) bound = TT_UPPER;
      else if (bestScore >= betaOrig) bound = TT_LOWER;

      this.tt.set(hash, {
        depth: remainingDepth,
        score: ProgLogic.toTTScore(bestScore, currentDepth),
        bestMove,
        bound,
      });

      return { score: bestScore, bestMove };
    }

    compMove(inBoard) {
      if (inBoard.isEndGame) return null;

      const searchBoard = ChessBoard.loadFromFen(inBoard.toFen());
      this.rootHash = this.zob.computeHash(searchBoard);
      this.tt.clear();
      this.totalCount = 0;

      const aiIsWhite = searchBoard.turn === WHITE;
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      const res = this.recursiveBoardExplore(0, searchBoard, -INFINITY, INFINITY, this.depth, this.rootHash);
      const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();

      const displayScore = aiIsWhite ? res.score : -res.score;
      return {
        move: res.bestMove,
        score: displayScore,
        whiteScore: res.score,
        nodes: this.totalCount,
        elapsedMs: Math.round(t1 - t0),
        depth: this.depth,
      };
    }
  }

  return {
    EMPTY,
    PAWN,
    KNIGHT,
    BISHOP,
    ROOK,
    QUEEN,
    KING,
    WHITE,
    BLACK,
    MATE_SCORE,
    MATE_THRESHOLD,
    INFINITY,
    START_FEN,
    TYPE_TO_SAN,
    TYPE_TO_FEN,
    squareName,
    pieceType,
    pieceColor,
    formatMoveCoord,
    formatMoveBraced,
    movesEqual,
    Zobrist,
    ChessBoard,
    ProgLogic,
    generateMoves,
  };
});
