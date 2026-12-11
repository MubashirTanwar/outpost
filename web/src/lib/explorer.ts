/** The Lichess opening explorer (masters and the Lichess players' database), via /api/explorer. */

export type ExplorerDb = "masters" | "lichess";
export const SPEEDS = ["bullet", "blitz", "rapid", "classical", "correspondence"] as const;
export const RATINGS = [400, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500] as const;
export type Speed = (typeof SPEEDS)[number];

export interface ExplorerPlayer {
  name: string;
  rating: number;
}
export interface ExplorerGame {
  id: string;
  uci?: string;
  winner: "white" | "black" | null;
  white: ExplorerPlayer;
  black: ExplorerPlayer;
  year: number;
  month?: string;
  speed?: string;
}
export interface ExplorerMove {
  uci: string;
  san: string;
  averageRating?: number;
  white: number;
  draws: number;
  black: number;
  game: ExplorerGame | null;
  opening?: { eco: string; name: string } | null;
}
export interface ExplorerResult {
  white: number;
  draws: number;
  black: number;
  moves: ExplorerMove[];
  topGames?: ExplorerGame[];
  recentGames?: ExplorerGame[];
  opening?: { eco: string; name: string } | null;
}

export interface LichessFilters {
  speeds: Speed[];
  ratings: number[];
}
export const DEFAULT_FILTERS: LichessFilters = { speeds: ["blitz", "rapid", "classical"], ratings: [1600, 1800, 2000, 2200, 2500] };

export function explorerUrl(db: ExplorerDb, fen: string, filters: LichessFilters = DEFAULT_FILTERS): string {
  const q = new URLSearchParams({ fen, moves: "15", topGames: "8" });
  if (db === "lichess") {
    q.set("speeds", filters.speeds.join(","));
    q.set("ratings", filters.ratings.join(","));
    q.set("recentGames", "6");
  }
  return `/api/explorer/${db}?${q}`;
}

export const total = (r: { white: number; draws: number; black: number }) => r.white + r.draws + r.black;

/** White win / draw / black win as whole percentages that always add up to 100. */
export function split(r: { white: number; draws: number; black: number }): { white: number; draws: number; black: number } {
  const n = total(r);
  if (!n) return { white: 0, draws: 0, black: 0 };
  const w = Math.round((r.white / n) * 100);
  const b = Math.round((r.black / n) * 100);
  return { white: w, draws: Math.max(0, 100 - w - b), black: b };
}

/** 1234 → "1,234"; 12345 → "12k"; 1234567 → "1.2M". */
export function count(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  return n.toLocaleString("en-US");
}

/** "Carlsen, M.." → "Carlsen, M." (the masters database doubles some dots). */
export const playerName = (s: string) => s.replace(/\.\.+$/, ".");

export function resultLabel(g: Pick<ExplorerGame, "winner">): string {
  return g.winner === "white" ? "1-0" : g.winner === "black" ? "0-1" : "½-½";
}

const cache = new Map<string, Promise<ExplorerResult>>();

export class ExplorerError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Explorer data for a position (cached for the session; a failed lookup isn't cached). */
export function fetchExplorer(db: ExplorerDb, fen: string, filters?: LichessFilters): Promise<ExplorerResult> {
  const url = explorerUrl(db, fen, filters);
  let p = cache.get(url);
  if (!p) {
    p = fetch(url).then(async (res) => {
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new ExplorerError(body?.error ?? `The explorer returned ${res.status}.`, res.status);
      }
      return (await res.json()) as ExplorerResult;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** A game from the explorer as PGN: masters through our server, Lichess games straight from Lichess. */
export async function fetchExplorerGame(db: ExplorerDb, id: string): Promise<string> {
  const res = await fetch(db === "masters" ? `/api/explorer/masters/pgn/${id}` : `https://lichess.org/game/export/${id}?clocks=false&evals=false`, {
    headers: { Accept: "application/x-chess-pgn" },
  });
  if (!res.ok) throw new Error(`Couldn't load that game (${res.status}).`);
  return res.text();
}
