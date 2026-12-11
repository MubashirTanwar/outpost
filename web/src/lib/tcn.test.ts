import assert from "node:assert/strict";
import { test } from "node:test";
import { Chess } from "chess.js";
import { decodeTcn, pgnFromChesscom } from "./tcn.ts";

// A real game from chess.com's game endpoint (players anonymised): ends in checkmate.
const GAME = {"moveList": "gv2UlB92muZRks5Zft3NblXPegWGdmYIuC!TCKTEpxEVKS1SmSZKtUKUSU89lC6LUNLCvMCLcD7Zfe48oEVEN1", "pgnHeaders": {"Event": "Live Chess", "Site": "Chess.com", "Date": "2025.05.14", "White": "whiteplayer", "Black": "blackplayer", "Result": "1-0", "ECO": "A40", "WhiteElo": 1449, "BlackElo": 1433, "TimeControl": "60", "EndTime": "18:18:30 GMT+0000", "Termination": "whiteplayer won by checkmate", "SetUp": "1", "FEN": "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"}, "endTime": 1747246710};

test("decodes chess.com's move list into a legal game that ends as chess.com says", () => {
  const pgn = pgnFromChesscom(GAME);
  const c = new Chess();
  c.loadPgn(pgn);
  assert.equal(c.history().length, GAME.moveList.length / 2);
  assert.ok(c.isCheckmate());
  assert.match(pgn, /\[White "whiteplayer"\]/);
  assert.match(pgn, /\[WhiteElo "1449"\]/);
});

test("simple moves, castling and promotions", () => {
  // e2e4 = "mC": e2 is index 12 ("m"), e4 is 28 ("C").
  assert.deepEqual(decodeTcn("mC"), [{ from: "e2", to: "e4" }]);
  // White king e1 -> g1 (castling is the king's two-square move).
  assert.deepEqual(decodeTcn("eg"), [{ from: "e1", to: "g1" }]);
  // White pawn a7 (48 = "W") promoting straight to a8: queen code 64 + (1 straight) => "~".
  assert.deepEqual(decodeTcn("W~"), [{ from: "a7", to: "a8", promotion: "q" }]);
  // Black pawn h2 (15 = "p") capturing to g1 and promoting to a knight: 64 + 3 + 0 (left) => "(".
  assert.deepEqual(decodeTcn("p("), [{ from: "h2", to: "g1", promotion: "n" }]);
});
