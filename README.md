<img src="docs/logo.svg" width="96" height="96" alt="Outpost logo: smug Kittu on a chessboard, rating his own move Brilliant">

# Outpost

Chess training with **Kittu**, a smug cat coach who roasts your moves (never you) and still teaches.

![Outpost: game review, the coach, opening courses and progress](docs/screenshots.png)

## Getting started

**Option A, Docker (everything: Neo4j, API, web):**

```bash
git clone git@github.com:MubashirTanwar/outpost.git && cd outpost
docker compose up --build                         # http://localhost:3000
# free local AI coach:  docker compose --profile ollama up --build && docker compose exec ollama ollama pull llama3.1
# Claude as the coach:  LLM_PROVIDER=anthropic ANTHROPIC_API_KEY=sk-ant-... docker compose up --build
```

**Option B, no Docker:**

```bash
./scripts/setup.sh        # Python venv + deps, npm deps, .env files; checks for Stockfish
cd backend && .venv/bin/uvicorn app.main:app --reload     # API on :8000
cd web && npm run dev                                      # web on :3000
```

Requirements: Python 3.11+, Node.js 24, Stockfish (`brew install stockfish` / `apt install stockfish`), and optionally Neo4j 5 (leave `NEO4J_URI` empty to use the in-memory graph, saved to `backend/.data/store.json`).

**Option C, Vercel (web only):** import this repo in Vercel and set **Root Directory** to `web`. With no `NEXT_PUBLIC_API_URL`, it runs in browser-only mode (see below).

## What's inside

A free, self-hosted alternative to chess.com's premium features. Enter your chess.com username and get:

- **Day Review**: every game you played on a given day, analysed by Stockfish and reviewed move by move with chess.com-style classifications (Brilliant `!!`, Great `!`, Best, Excellent, Good, Book, Inaccuracy `?!`, Mistake `?`, Miss, Blunder `??`), accuracy scores, key moments, and a written lesson from an AI coach.
- **Game Review**: a chess.com-style review screen with eval bar, advantage graph, move list with classification icons, best-move arrows, a "Retry" mode for your mistakes, and an AI "Explain" button. It also has live engine lines (top 3 or 5, with depth), and you can play your own moves on the board to explore variations. Review any single game by pasting its chess.com link, game number or PGN on the review page.
- **Linked lessons**: every game and move mentioned in the day's lesson is a link with a hover preview of the position (your move vs the best one).
- **Your Puzzles**: every mistake you make becomes a puzzle, served with spaced repetition and filterable by theme (forks, hanging pieces, back-rank, missed mates…). Mates and tactics run several moves, your opponent always replies, and any move as good as the engine's counts.
- **Progress**: an "Analyse my last 30 days" button reviews every recent game in the background (it keeps going if you leave the page; without a backend it runs in the open tab), then charts rating per time control, accuracy per game with a rolling average, and blunders per game over 30 days, 90 days or a year, with hover tooltips and a table view. It also shows your course and endgame progress. Click a point to open that game. An **Insights** section digs deeper: how often you convert winning positions, how often you punish mistakes, tilt after losses and in long sessions, mistakes by time left on the clock, results per opening, and your score against stronger and weaker players, with every example linked to its position.
- **AI Coach chat**: ask things like "What went wrong in my latest game?", "Why did I lose rating yesterday?" or "What should I study from my last 10 games?". The coach reviews any games it hasn't seen yet, then answers with the exact numbers (record, rating change per time control), the turning point of each game, your recurring patterns, and a study plan linked to your puzzles, course lines and endgame lessons. Every game and move it mentions is a link with a hover preview, and the positions you got wrong are shown as boards under the answer. Answers stream in as the model writes them (server-sent events from a LangGraph custom stream). It also answers questions about your weaknesses, openings, or a specific position.
- **Opening courses**: your course library (courses, chapters, studies and lines) imported from your course database, learned with a guided pass, an optional narrated walkthrough, spaced-repetition reviews, drills, quizzes and practice games. Progress shows as XP, levels, a streak, a daily goal and achievements.
- **Endgame Academy**: 4 stages (basic mates, king and pawn, rook endings, advanced), 13 lessons and 27 drills. Each lesson has theory cards with step-through demos, then several variations to play out against Stockfish for up to 3 stars.
- **Analysis board**: Stockfish 17.1 running in your browser, with up to five lines (click one to play it), a move list you can step through with the arrow keys, PGN/FEN loading and copying, and a board editor to set up any position from scratch.

The UI copies the look of chess.com: dark theme, cream-and-brown board, animated pieces, and move/capture/check sounds. The sounds are synthesised in the browser and the piece set is the open-licensed one bundled with react-chessboard; chess.com's own artwork and audio are not included.

## Architecture

![Architecture: the Next.js app, the FastAPI backend with its LangGraph agents, and the Neo4j graph](docs/architecture.svg)

- **Web app** (Next.js): everything you see. It runs Stockfish 17.1 in the browser, so with no backend it still reviews games and keeps your progress in localStorage.
- **Backend** (FastAPI): fetches games from chess.com, reviews them with native Stockfish, and runs two LangGraph agents. The **day review** walks a fixed pipeline; the **coach** routes each question to only the steps it needs (your games, a position, your profile, your openings), then streams the answer.
- **Neo4j**: every reviewed game, mistake, position, motif, puzzle and course line, linked together. Positions are keyed by FEN, so the coach can see that you went wrong in the *same position* in different games, or keep making the same kind of mistake. With `NEO4J_URI` empty an in-memory store stands in, saved to a JSON file so restarts keep your games.
- **LLM** (optional): Claude or a local Ollama model gives Kittu his voice. The facts (evals, best moves, counts, rating changes) always come from the engine and the graph; with no LLM the coach uses templates.

### How moves are classified

Each position is analysed with MultiPV 2. Evaluations are converted to winning chances with Lichess' curve (`50 + 50·(2/(1+e^(−0.00368·cp)) − 1)`). The drop in winning chances decides the class: <2 excellent, <5 good, <10 inaccuracy, <20 mistake, otherwise blunder. On top of that:

- **Best**: you played the engine's top move.
- **Great**: the top move, where the second-best move was at least 15% worse (the only good move).
- **Brilliant**: a near-best move that sacrifices material (checked along the engine line, or by leaving a piece en prise), leaves you at least equal, and isn't played from an already completely winning position (above 90% winning chances).
- **Miss**: a mistake or blunder that failed to punish your opponent's own mistake.
- **Book / Forced**: opening theory, or the only legal move.

Accuracy uses Lichess' per-move formula, blended from the arithmetic and harmonic means. Reviews run at depth 18 by default, about what chess.com uses.

#### Comparing with chess.com

chess.com's review algorithm isn't public, so the numbers won't match exactly. When a game has also been reviewed on chess.com, its API reports chess.com's accuracy, and the review screen shows it under ours. To measure the gap on your own games:

```bash
cd backend && python scripts/compare_chesscom.py YOUR_USERNAME --games 30
```

It reviews your recent games that chess.com has reviewed, prints both accuracies side by side with the average error, and reports the win% curve steepness that would have matched chess.com best. The details are saved to `compare-<username>.json`. Mistakes are tagged with motifs: `hanging_piece`, `fork`, `pin`, `allowed_mate`, `back_rank`, `missed_mate`, `missed_tactic`, `weakened_king`, `time_pressure`, plus the game phase. The same logic runs in Python (`backend/app/review.py`) and TypeScript (`web/src/lib/classify.ts`), and both have the same tests.

## Opening courses

Courses come from your course database (SQLite: courses → chapters → studies → variations with
their moves). Import them, then commit the two data files to publish them on the site.

```bash
python courses/import_db.py path/to/chess.db   # writes backend/app/data/courses.json and web/src/data/courses.json
```

The importer checks every move with python-chess, skips broken lines and empty courses (it prints
what it skipped), and names each line after the move where it branches off its study's earlier
lines ("Main line", "8...Qb6"). Run it again whenever the database changes, then restart the app.

In the app a course page shows chapter → study → lines. Every line can be learned in any order:

| | |
|---|---|
| Learn | Optionally watch the line first (narrated walkthrough), then play your moves with an arrow to guide you, then replay the whole line from memory. |
| Review | No hints. A wrong move counts as a mistake and shows the right one. A perfect review moves the line up the ladder (4h, 1d, 3d, 1w, 2w, 1mo, 3mo, 6mo); a mistake drops it two steps. A line counts as *mastered* once it survives the one-week review. |
| Drill shuffle / Quiz | Random learned lines, and "find the repertoire move" questions from lines you've learned. |
| Practice vs Kittu | Play the opening against the bot, which answers with the course's replies; any move the course teaches in a position counts. |

Progress is kept in your browser and, when the backend is running, synced to Neo4j. The day review checks your real games against the courses you study and tells you where you, or your opponent, left the course.

## Run it locally (full stack)

```bash
docker compose up --build                    # Neo4j + API + web, template coaching
# or with a free local LLM:
docker compose --profile ollama up --build
docker compose exec ollama ollama pull llama3.1
# or with Claude:
LLM_PROVIDER=anthropic ANTHROPIC_API_KEY=sk-ant-... docker compose up --build
```

Open http://localhost:3000. Neo4j's browser is at http://localhost:7474 (user `neo4j`, password `chesscoach`). Try `MATCH (p:Player)-[:MADE]->(m)-[:HAS_MOTIF]->(mo) RETURN mo.name, count(*)`.

### Without Docker

```bash
# Backend
brew install stockfish          # or: apt install stockfish
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # set STOCKFISH_PATH, NEO4J_URI (blank = in-memory), LLM_PROVIDER
uvicorn app.main:app --reload

# Frontend
cd ../web
npm install                     # also copies the Stockfish WASM build into public/
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run dev
```

## Deploy the frontend to Vercel

1. Import the repo in Vercel and set **Root Directory** to `web`.
2. Optionally set `NEXT_PUBLIC_API_URL` to a backend you host (any machine running the Docker image, or your own computer through a tunnel such as `cloudflared tunnel --url http://localhost:8000`). Set `CORS_ORIGINS` on the backend to your Vercel URL.

3. Set `DATABASE_URL` to a Postgres database to save everything there: reviews, pasted games, puzzles and their attempts, day overviews, and course and endgame progress. With Supabase, use the **Transaction pooler** URL from Supabase → Connect. The direct `db.<ref>.supabase.co` host is IPv6-only and Vercel can't reach it. The tables are created on the first request, and [`web/db/schema.sql`](web/db/schema.sql) has the same SQL if you'd rather run it yourself. Open `/api/store/health` to check: it should say `"connected": true`.

With no backend, the Vercel deploy runs in **browser-only mode**. Game and day reviews run with Stockfish WASM in your browser, and puzzles from your mistakes, the opening and endgame trainers and the analysis board all work. Without `DATABASE_URL`, everything is saved in `localStorage` on that device. With it, every save also goes to Postgres, so any device with the same chess.com username picks it up, and reviews are never analysed twice. Anything a browser saved before the database existed is uploaded the next time it opens the app. The AI coach and the cross-game pattern graph need the backend.

4. For the admin panel at `/admin`, set `ADMIN_PASSWORD` and `NEXTAUTH_SECRET` (any long random string, for example `openssl rand -base64 32`). It needs `DATABASE_URL` too, and has these pages:
   - **Overview:** players active today, this week and this month; games reviewed per day; accuracy; puzzles; XP; time controls and openings.
   - **History:** every review, day, puzzle attempt and progress save, filterable by kind and player.
   - **Players:** sortable by games, accuracy, Game Rating, rating, XP, puzzles and last active, with a page per player showing their games, trends, puzzles by theme, streak and achievements.
   - **Records:** best accuracy, biggest overperformance, most brilliant moves, biggest blunder, longest game, and the most games, XP, puzzles and longest streak.

5. Optionally set `LICHESS_TOKEN` (lichess.org → Preferences → API access tokens, no scopes) for the Lichess players' database in the opening explorer. The masters database works without it.

The analysis board has an **opening explorer** with two databases:
- **Masters:** over-the-board games, players rated 2200+.
- **Lichess:** rated games, filterable by time control and rating.

Every position shows each move's game count, the share of white wins, draws and black wins, the average rating, the opening name, and the top and recent games. Click a move to play it, or a game to load it at that position. The board's **Load** box takes a FEN, a PGN or a chess.com or Lichess game link. A game review's **Analyse** button opens the current position there.

**Review one game** works for anyone's game. With a chess.com link, the server reads chess.com's game endpoint for the players and the date, and the game is then read from a player's public archive, which has the clock times. If chess.com won't answer, the app asks for either player's username. Lichess links and PGNs work too.

Every table has row-level security on with no policies. The app's server connects as the database owner and isn't affected, but Supabase's public REST and GraphQL APIs (the anon key) can't read or write these tables.

## Configuration (backend)

| Variable | Default | |
|---|---|---|
| `STOCKFISH_PATH` | `stockfish` | Binary path, or a command such as `node /path/stockfish.js` |
| `ENGINE_DEPTH` | `18` | Depth per position (about what chess.com uses). Lower it (e.g. 14) on a slow machine |
| `BACKFILL_DEPTH` | `14` | Depth for the background "last 30 days" analysis, which only feeds the charts. About 5x faster than 18 |
| `NEO4J_URI` | *(empty)* | Empty = in-memory graph, saved to `MEMORY_STORE_FILE` |
| `MEMORY_STORE_FILE` | `.data/store.json` | Where the in-memory graph is saved (relative to `backend/`). Empty = keep nothing |
| `LLM_PROVIDER` | `none` | `anthropic`, `ollama`, or `none` |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Effort is set by `ANTHROPIC_EFFORT` (default `medium`) |
| `OLLAMA_MODEL` | `llama3.1` | Any model you have pulled |

With `LLM_PROVIDER=anthropic`, requests opt into server-side refusal fallbacks (`fallbacks: "default"`). Whatever the provider, if the LLM is unreachable the agents fall back to template coaching, so a review never fails because of the LLM.

## Tests

```bash
cd backend && pytest                       # classifier, agents (fake engine), API
STOCKFISH_PATH=/usr/games/stockfish pytest # + real-engine test
NEO4J_TEST_URI=bolt://localhost:7687 pytest tests/test_neo4j.py
cd ../web && npm test && npm run typecheck && npm run build
python ../courses/build_endgames.py --check   # endgame data valid and JSON up to date
```

CI (`.github/workflows/ci.yml`) runs all of these against real Stockfish and Neo4j.
