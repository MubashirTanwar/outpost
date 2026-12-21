"""Engine facts for course moves, for writing the move notes ("why this move").

    python courses/notes/engine_facts.py COURSE_ID [--depth 16] > facts.jsonl

For every unique learner move in the course (position + move), prints one JSON line with the
line it comes from, the engine's view of the course move, the best alternatives, the natural
tries (captures, checks, castling) with what goes wrong after them, and the opponent's threat.
Evaluations are in pawns from the learner's point of view.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

import chess
import chess.engine

ROOT = Path(__file__).resolve().parents[2]


def key(board: chess.Board, move: chess.Move) -> str:
    return " ".join(board.fen().split()[:4]) + "|" + move.uci()


def score(info, pov: chess.Color) -> str:
    s = info["score"].pov(pov)
    if s.is_mate():
        return f"mate {s.mate()}"
    return f"{s.score() / 100:+.2f}"


def num(text: str) -> float:
    """A score() string as a number, for sorting (mates count as +/-100)."""
    if text.startswith("mate"):
        return 100.0 if int(text.split()[1]) > 0 else -100.0
    return float(text)


def san_line(board: chess.Board, pv: list[chess.Move], plies: int) -> str:
    b, out = board.copy(), []
    for mv in pv[:plies]:
        if mv not in b.legal_moves:
            break
        num = f"{b.fullmove_number}." if b.turn == chess.WHITE else (f"{b.fullmove_number}..." if not out else "")
        out.append(num + b.san(mv))
        b.push(mv)
    return " ".join(out)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("course")
    ap.add_argument("--depth", type=int, default=16)
    args = ap.parse_args()
    courses = json.loads((ROOT / "web/src/data/courses.json").read_text())["courses"]
    course = next(c for c in courses if c["id"] == args.course)
    learner = chess.WHITE if course["color"] == "white" else chess.BLACK
    engine = chess.engine.SimpleEngine.popen_uci(shutil.which("stockfish") or "/usr/games/stockfish")
    engine.configure({"Threads": 4, "Hash": 256})
    seen: set[str] = set()
    for ch in course["chapters"]:
        for line in ch["lines"]:
            board = chess.Board()
            sans: list[str] = []
            for m in line["moves"]:
                move = chess.Move.from_uci(m["uci"])
                if board.turn == learner and key(board, move) not in seen:
                    seen.add(key(board, move))
                    deep = chess.engine.Limit(depth=args.depth)
                    top = engine.analyse(board, deep, multipv=4)
                    best = [{"move": board.san(i["pv"][0]), "eval": score(i, learner),
                             "line": san_line(board, i["pv"], 6)} for i in top if i.get("pv")]
                    played = engine.analyse(board, deep, root_moves=[move])
                    tries = []
                    top_moves = {i["pv"][0] for i in top if i.get("pv")}
                    for alt in board.legal_moves:
                        if alt == move or alt in top_moves:
                            continue
                        if board.is_capture(alt) or board.gives_check(alt) or board.is_castling(alt):
                            i = engine.analyse(board, chess.engine.Limit(depth=12), root_moves=[alt])
                            tries.append({"move": board.san(alt), "eval": score(i, learner),
                                          "line": san_line(board, i.get("pv", []), 5)})
                    threat = None
                    if not board.is_check():
                        nb = board.copy()
                        nb.push(chess.Move.null())
                        i = engine.analyse(nb, chess.engine.Limit(depth=12))
                        if i.get("pv"):
                            threat = {"move": nb.san(i["pv"][0]), "eval_if_ignored": score(i, learner),
                                      "line": san_line(nb, i["pv"], 4)}
                    print(json.dumps({
                        "key": key(board, move), "chapter": ch["title"], "line": line["name"],
                        "moves_so_far": " ".join(sans[-8:]), "move": board.san(move),
                        "move_no": board.fullmove_number, "fen": board.fen(),
                        "played": {"eval": score(played, learner), "line": san_line(board, played.get("pv", []), 6)},
                        "best": best, "tries": sorted(tries, key=lambda t: num(t["eval"]))[:5], "threat": threat,
                    }), flush=True)
                sans.append((f"{board.fullmove_number}." if board.turn == chess.WHITE else "") + board.san(move))
                board.push(move)
    engine.quit()
    return 0


if __name__ == "__main__":
    sys.exit(main())
