/**
 * chess.com's compact move list ("TCN"): two characters per move, each an index into this alphabet
 * (squares a1=0 … h8=63; higher codes carry a promotion piece and direction). Used to rebuild the
 * PGN of any chess.com game from its public game endpoint.
 */
import { Chess } from "chess.js";

const T = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?{~}(^)[_]@#$,./&-*++=";
const FILES = "abcdefgh";

export interface TcnMove {
  from: string;
  to: string;
  promotion?: "q" | "n" | "r" | "b";
}

const square = (i: number) => FILES[i % 8] + (Math.floor(i / 8) + 1);

export function decodeTcn(tcn: string): TcnMove[] {
  const out: TcnMove[] = [];
  for (let i = 0; i + 1 < tcn.length; i += 2) {
    const from = T.indexOf(tcn[i]);
    let to = T.indexOf(tcn[i + 1]);
    if (from < 0 || to < 0 || from > 63) throw new Error("Unreadable chess.com move list");
    let promotion: TcnMove["promotion"];
    if (to > 63) {
      promotion = "qnrb"[Math.floor((to - 64) / 3)] as TcnMove["promotion"];
      // Straight ahead, or capturing to the left or right.
      to = from + (from < 16 ? -8 : 8) + ((to - 1) % 3) - 1;
    }
    out.push({ from: square(from), to: square(to), ...(promotion ? { promotion } : {}) });
  }
  return out;
}

export interface ChesscomCallbackGame {
  moveList: string;
  pgnHeaders: Record<string, string | number>;
  endTime?: number;
}

/** A PGN for a chess.com game, from its headers and encoded move list. */
export function pgnFromChesscom(game: ChesscomCallbackGame): string {
  const h = game.pgnHeaders;
  const start = h.SetUp === "1" || h.SetUp === 1 ? String(h.FEN ?? "") : "";
  const chess = start ? new Chess(start) : new Chess();
  for (const [k, v] of Object.entries(h)) chess.setHeader(k, String(v));
  for (const mv of decodeTcn(game.moveList)) chess.move(mv);
  return chess.pgn();
}
