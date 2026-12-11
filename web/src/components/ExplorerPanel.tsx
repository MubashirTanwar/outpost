"use client";

import { Database, Loader2, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import {
  count,
  DEFAULT_FILTERS,
  fetchExplorer,
  fetchExplorerGame,
  playerName,
  RATINGS,
  resultLabel,
  SPEEDS,
  split,
  total,
  type ExplorerDb,
  type ExplorerGame,
  type ExplorerResult,
  type LichessFilters,
} from "@/lib/explorer";

const PREFS = "cc-explorer";

/**
 * The opening explorer for the position on the board: how often each move was played in master
 * games or on Lichess, how those games ended, and the games themselves.
 */
export function ExplorerPanel({
  fen,
  onPlay,
  onLoadGame,
}: {
  fen: string;
  onPlay: (uci: string) => void;
  /** A game from the database, as PGN. */
  onLoadGame: (pgn: string) => void;
}) {
  const [db, setDb] = useState<ExplorerDb>("masters");
  const [filters, setFilters] = useState<LichessFilters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [state, setState] = useState<{ key: string; data?: ExplorerResult; error?: string }>({ key: "" });
  const [loadingGame, setLoadingGame] = useState<string | null>(null);

  // Remember the database and filters on this device.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS) || "null");
      if (saved?.db === "masters" || saved?.db === "lichess") setDb(saved.db);
      if (Array.isArray(saved?.filters?.speeds) && Array.isArray(saved?.filters?.ratings)) setFilters(saved.filters);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ db, filters }));
    } catch {}
  }, [db, filters]);

  const key = `${db}|${fen}|${filters.speeds.join()}|${filters.ratings.join()}`;
  useEffect(() => {
    let cancelled = false;
    // A short wait, so stepping quickly through a game doesn't ask about every position.
    const t = setTimeout(() => {
      fetchExplorer(db, fen, filters)
        .then((data) => !cancelled && setState({ key, data }))
        .catch((e) => !cancelled && setState({ key, error: e instanceof Error ? e.message : String(e) }));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // key covers db, fen and filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = state.key === key ? state : null;
  const data = current?.data;
  const n = data ? total(data) : 0;

  const openGame = async (g: ExplorerGame) => {
    setLoadingGame(g.id);
    try {
      onLoadGame(await fetchExplorerGame(db, g.id));
    } catch (e) {
      setState((s) => ({ ...s, error: e instanceof Error ? e.message : String(e) }));
    } finally {
      setLoadingGame(null);
    }
  };

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <Database size={16} className="text-brand-light" />
        <div className="flex rounded-md bg-panel2 p-0.5 text-sm font-bold">
          {(["masters", "lichess"] as const).map((d) => (
            <button
              key={d}
              onClick={() => setDb(d)}
              className={`rounded px-2.5 py-1 ${db === d ? "bg-[#4b4847] text-white" : "text-muted hover:text-white"}`}
              aria-pressed={db === d}
            >
              {d === "masters" ? "Masters" : "Lichess"}
            </button>
          ))}
        </div>
        {db === "lichess" && (
          <button
            className={`ml-auto rounded p-1.5 ${showFilters ? "bg-[#4b4847] text-white" : "text-muted hover:text-white"}`}
            onClick={() => setShowFilters((v) => !v)}
            aria-label="Filters"
            title="Time controls and ratings"
          >
            <SlidersHorizontal size={16} />
          </button>
        )}
        <span className={`${db === "lichess" ? "" : "ml-auto"} text-xs tabular-nums text-muted`}>{data ? `${count(n)} games` : ""}</span>
      </div>

      {db === "lichess" && showFilters && (
        <div className="space-y-2 border-b border-line px-3 py-2 text-xs">
          <div className="flex flex-wrap gap-1">
            {SPEEDS.map((s) => (
              <Chip key={s} on={filters.speeds.includes(s)} onClick={() => setFilters((f) => ({ ...f, speeds: toggle(f.speeds, s).length ? toggle(f.speeds, s) : f.speeds }))}>
                {s}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {RATINGS.map((r) => (
              <Chip key={r} on={filters.ratings.includes(r)} onClick={() => setFilters((f) => ({ ...f, ratings: toggle(f.ratings, r).length ? toggle(f.ratings, r) : f.ratings }))}>
                {r}+
              </Chip>
            ))}
          </div>
        </div>
      )}

      {data?.opening && (
        <div className="truncate px-3 pt-2 text-xs font-bold text-soft" title={data.opening.name}>
          <span className="text-muted">{data.opening.eco}</span> {data.opening.name}
        </div>
      )}

      {!current ? (
        <div className="flex items-center gap-2 px-3 py-4 text-sm text-muted">
          <Loader2 size={14} className="animate-spin" /> Looking up this position…
        </div>
      ) : current.error && !data ? (
        <p className="px-3 py-4 text-sm text-[#ff8a7a]">{current.error}</p>
      ) : data && n === 0 ? (
        <p className="px-3 py-4 text-sm text-muted">
          No {db === "masters" ? "master games" : "Lichess games with these filters"} reached this position.
        </p>
      ) : data ? (
        <>
          <table className="mt-1 w-full text-[13px]">
            <thead className="text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-1 text-left font-bold">Move</th>
                <th className="px-1 py-1 text-right font-bold">Games</th>
                <th className="w-[46%] px-3 py-1 text-left font-bold">Results</th>
              </tr>
            </thead>
            <tbody>
              {data.moves.map((m) => {
                const games = total(m);
                return (
                  <tr key={m.uci} className="cursor-pointer hover:bg-[#2d2b28]" onClick={() => onPlay(m.uci)} title={m.averageRating ? `Average rating ${m.averageRating}` : undefined}>
                    <td className="px-3 py-1 font-bold text-white">{m.san}</td>
                    <td className="whitespace-nowrap px-1 py-1 text-right tabular-nums text-soft">
                      {count(games)} <span className="text-muted">{n ? Math.round((games / n) * 100) : 0}%</span>
                    </td>
                    <td className="px-3 py-1">
                      <ResultBar r={m} />
                    </td>
                  </tr>
                );
              })}
              <tr className="border-t border-line/60">
                <td className="px-3 py-1 text-muted">Σ</td>
                <td className="px-1 py-1 text-right tabular-nums text-soft">{count(n)}</td>
                <td className="px-3 py-1">
                  <ResultBar r={data} />
                </td>
              </tr>
            </tbody>
          </table>

          <GameList title={db === "masters" ? "Top games" : "Top rated games"} games={data.topGames} loading={loadingGame} onOpen={openGame} />
          <GameList title="Recent games" games={data.recentGames} loading={loadingGame} onOpen={openGame} />
          {current.error && <p className="px-3 pb-2 text-xs text-[#ff8a7a]">{current.error}</p>}
        </>
      ) : null}
      <p className="border-t border-line px-3 py-1.5 text-[10px] text-muted">
        {db === "masters" ? "Over-the-board games, players rated 2200+." : `Rated Lichess games: ${filters.speeds.join(", ")}; ${filters.ratings.map((r) => `${r}+`).join(", ")}.`} Data: Lichess opening explorer.
      </p>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`rounded px-2 py-0.5 font-bold capitalize ${on ? "bg-brand/30 text-brand-light" : "bg-panel2 text-muted hover:text-white"}`}>
      {children}
    </button>
  );
}

/** White wins / draws / black wins as one bar, labelled with percentages where they fit. */
function ResultBar({ r }: { r: { white: number; draws: number; black: number } }) {
  const s = split(r);
  const seg = (pct: number, cls: string, label: string) =>
    pct > 0 ? (
      <div className={`flex items-center justify-center overflow-hidden ${cls}`} style={{ width: `${pct}%` }} title={`${label} ${pct}%`}>
        {pct >= 12 ? `${pct}%` : ""}
      </div>
    ) : null;
  return (
    <div className="flex h-4 w-full overflow-hidden rounded-sm text-[10px] font-bold leading-none">
      {seg(s.white, "bg-[#f0f0f0] text-[#312e2b]", "White wins")}
      {seg(s.draws, "bg-[#777471] text-white", "Draws")}
      {seg(s.black, "bg-[#1f1e1b] text-white", "Black wins")}
    </div>
  );
}

function GameList({ title, games, loading, onOpen }: { title: string; games?: ExplorerGame[]; loading: string | null; onOpen: (g: ExplorerGame) => void }) {
  if (!games?.length) return null;
  return (
    <div className="mt-1 border-t border-line/60">
      <div className="px-3 pt-2 text-[11px] font-bold uppercase tracking-wide text-muted">{title}</div>
      <ul className="py-1">
        {games.map((g) => (
          <li key={g.id}>
            <button className="flex w-full items-center gap-2 px-3 py-1 text-left text-xs hover:bg-[#2d2b28]" onClick={() => onOpen(g)} title="Open this game">
              <span className="w-8 shrink-0 tabular-nums text-muted">{g.year}</span>
              <span className="min-w-0 flex-1 truncate">
                <span className={g.winner === "white" ? "font-bold text-white" : "text-soft"}>{playerName(g.white.name)}</span>{" "}
                <span className="text-muted">{g.white.rating}</span>
                <span className="text-muted"> – </span>
                <span className={g.winner === "black" ? "font-bold text-white" : "text-soft"}>{playerName(g.black.name)}</span>{" "}
                <span className="text-muted">{g.black.rating}</span>
              </span>
              {loading === g.id ? <Loader2 size={12} className="animate-spin" /> : <span className="shrink-0 font-bold tabular-nums text-soft">{resultLabel(g)}</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
