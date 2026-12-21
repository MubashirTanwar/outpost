"""Put the written move notes into the app's course data.

    python courses/notes/apply_notes.py           # updates backend/app/data/courses.json and web/src/data/courses.json

Notes live in courses/notes/<course id>.json as {"<position>|<uci>": "note"}, where <position> is
the FEN before the move without its move counters. Keyed by position and move, so a note survives
a re-import (import_db.py applies them too) and a move shared by several lines is written once.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NOTES_DIR = Path(__file__).resolve().parent
OUTPUTS = [ROOT / "backend" / "app" / "data" / "courses.json", ROOT / "web" / "src" / "data" / "courses.json"]
START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -"


def load_notes() -> dict[str, dict[str, str]]:
    return {p.stem: json.loads(p.read_text()) for p in sorted(NOTES_DIR.glob("*.json"))}


def apply(courses: list[dict], notes: dict[str, dict[str, str]]) -> int:
    """Set each move's note from the notes files; returns how many moves got one."""
    count = 0
    for course in courses:
        course_notes = notes.get(course["id"], {})
        for ch in course["chapters"]:
            for line in ch["lines"]:
                before = START
                for m in line["moves"]:
                    # The database writes the en-passant square after every double step; python-chess
                    # (and so the notes keys) only when a capture is possible. Match on both forms.
                    note = course_notes.get(f"{before}|{m['uci']}") or course_notes.get(f"{_no_ep(before)}|{m['uci']}")
                    if note:
                        m["note"] = note
                        count += 1
                    before = " ".join(m["fen"].split()[:4])
    return count


def _no_ep(position: str) -> str:
    parts = position.split()
    return " ".join(parts[:3] + ["-"])


def main() -> int:
    notes = load_notes()
    payload = None
    for out in OUTPUTS:
        data = json.loads(out.read_text())
        n = apply(data["courses"], notes)
        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
        out.write_text(payload)
    print(f"Applied notes to {n} moves ({sum(len(v) for v in notes.values())} notes in {len(notes)} courses).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
