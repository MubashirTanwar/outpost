import { NextResponse, type NextRequest } from "next/server";

/**
 * The Lichess opening explorer, through our server:
 *   /api/explorer/masters?fen=…          over-the-board master games (2200+)
 *   /api/explorer/lichess?fen=…&speeds=…&ratings=…   every rated game on Lichess
 *   /api/explorer/masters/pgn/<id>       one master game's PGN
 * The players' database needs a Lichess API token (LICHESS_TOKEN, no scopes); answers are cached at
 * the edge, so repeat positions cost Lichess nothing.
 */
export const runtime = "nodejs";

const BASE = "https://explorer.lichess.ovh";
const PARAMS: Record<string, string[]> = {
  masters: ["fen", "play", "since", "until", "moves", "topGames"],
  lichess: ["variant", "fen", "play", "speeds", "ratings", "since", "until", "moves", "topGames", "recentGames"],
};

export async function GET(req: NextRequest, { params }: { params: { path: string[] } }) {
  const [db, kind, id] = params.path;
  const headers: Record<string, string> = { "User-Agent": "Outpost chess trainer (+https://chess-outpost.vercel.app)" };
  if (process.env.LICHESS_TOKEN) headers.Authorization = `Bearer ${process.env.LICHESS_TOKEN}`;

  let url: string;
  let maxAge: number;
  if (db === "masters" && kind === "pgn" && id && /^[a-zA-Z0-9]{8}$/.test(id)) {
    url = `${BASE}/masters/pgn/${id}`;
    maxAge = 30 * 86400;
  } else if ((db === "masters" || db === "lichess") && !kind) {
    const q = new URLSearchParams();
    for (const k of PARAMS[db]) {
      const v = req.nextUrl.searchParams.get(k);
      if (v !== null && v.length < 200) q.set(k, v);
    }
    if (!q.get("fen")) return NextResponse.json({ error: "fen is required" }, { status: 400 });
    url = `${BASE}/${db}?${q}`;
    maxAge = db === "masters" ? 7 * 86400 : 6 * 3600;
  } else {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  let res: Response;
  try {
    res = await fetch(url, { headers, cache: "no-store" });
  } catch {
    return NextResponse.json({ error: "The Lichess explorer didn't answer." }, { status: 502 });
  }
  if (res.status === 401)
    return NextResponse.json(
      { error: db === "lichess" ? "The Lichess players' database needs LICHESS_TOKEN on the server." : "The Lichess explorer refused the request." },
      { status: 401 },
    );
  if (res.status === 429) return NextResponse.json({ error: "Lichess is rate-limiting the explorer. Try again in a minute." }, { status: 429 });
  if (!res.ok) return NextResponse.json({ error: `The Lichess explorer returned ${res.status}.` }, { status: 502 });
  const body = await res.text();
  return new NextResponse(body, {
    headers: {
      "Content-Type": kind === "pgn" ? "application/x-chess-pgn; charset=utf-8" : "application/json",
      "Cache-Control": `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge}`,
    },
  });
}
