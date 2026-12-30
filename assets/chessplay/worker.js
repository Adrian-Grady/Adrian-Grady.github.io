/*
 * Web Worker running ChessPlay's alpha-beta search off the main UI thread.
 */
importScripts("engine.js");

self.onmessage = function (e) {
  const { id, fen, depth } = e.data || {};
  try {
    const board = self.ChessPlay.ChessBoard.loadFromFen(fen);
    const logic = new self.ChessPlay.ProgLogic(board, depth);
    const result = logic.compMove(board);
    if (!result || !result.move) {
      self.postMessage({ id, ok: true, result: null });
      return;
    }
    self.postMessage({
      id,
      ok: true,
      result: {
        move: result.move,
        score: result.score,
        whiteScore: result.whiteScore,
        nodes: result.nodes,
        elapsedMs: result.elapsedMs,
        depth: result.depth,
      },
    });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
