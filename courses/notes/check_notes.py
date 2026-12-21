"""Check written move notes against the engine facts before they go into the courses.

    python courses/notes/check_notes.py facts.jsonl courses/notes/<course id>.json

Fails on a missing note, a note for a move that isn't in the facts, or a note that names a move
which is neither legal in the position nor part of the course line or the engine lines it was
written from, nor legal for the opponent (the guard against invented chess). Squares and pawn
pushes ("the d5-square", "d5") aren't checked, only piece moves, captures and castling.
"""

from __future__ import annotations

import json
import re
import sys

import chess

# Moves only: piece moves, pawn captures and castling. A bare "d5" is usually a square ("the d5-square"),
# so plain pawn pushes aren't checked.
SAN = re.compile(r"(?<![A-Za-z0-9-])(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?)[+#]?(?![A-Za-z0-9-])")


def strip(san: str) -> str:
    return san.rstrip("+#!?")


def main() -> int:
    facts = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
    notes = json.load(open(sys.argv[2]))
    problems = []
    keys = {f["key"] for f in facts}
    for k in notes:
        if k not in keys:
            problems.append(f"note for a move not in the facts: {k}")
    for f in facts:
        note = notes.get(f["key"])
        if not note:
            problems.append(f"missing: {f['line']} {f['move_no']}...{f['move']}")
            continue
        board = chess.Board(f["fen"])
        known = {strip(board.san(m)) for m in board.legal_moves}
        if not board.is_check():  # the opponent's ideas ("stops Bg5") count too
            other = board.copy()
            other.push(chess.Move.null())
            known |= {strip(other.san(m)) for m in other.legal_moves}
        text = " ".join([f["moves_so_far"], f["played"]["line"]] + [b["line"] for b in f["best"]] +
                        [t["line"] for t in f["tries"]] + ([f["threat"]["line"]] if f["threat"] else []))
        known |= {strip(t) for t in re.split(r"\s+|\d+\.+", text) if t}
        for m in SAN.finditer(note):
            if strip(m.group(1)) not in known:
                problems.append(f"{f['move_no']}...{f['move']} ({f['line']}): names {m.group(0)}, not legal and not in the engine lines")
        if len(note) > 420:
            problems.append(f"{f['move_no']}...{f['move']}: note too long ({len(note)} chars)")
    for p in problems:
        print(p)
    print(f"{len(facts)} moves, {len(notes)} notes, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
