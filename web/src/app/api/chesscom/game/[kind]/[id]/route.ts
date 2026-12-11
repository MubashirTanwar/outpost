import { NextResponse } from "next/server";
import { pgnFromChesscom, type ChesscomCallbackGame } from "@/lib/tcn";

/**
 * Any chess.com game by its number: chess.com's game endpoint (not reachable from the browser,
 * which is why this runs on the server) gives the players, the date and the moves. The client then
 * looks the game up in a player's public archive to get the clock times, using this as the fallback.
 */
export const runtime = "nodejs";

const UA = "Outpost chess trainer (+https://chess-outpost.vercel.app)";

export async function GET(_req: Request, { params }: { params: { kind: string; id: string } }) {
  const kind = params.kind === "daily" ? "daily" : "live";
  if (!/^\d{5,15}$/.test(params.id)) return NextResponse.json({ error: "bad game number" }, { status: 400 });
  let res: Response;
  try {
    res = await fetch(`https://www.chess.com/callback/${kind}/game/${params.id}`, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      next: { revalidate: 86400 },
    });
  } catch {
    return NextResponse.json({ error: "chess.com didn't answer" }, { status: 502 });
  }
  if (res.status === 404) return NextResponse.json({ error: "no such game" }, { status: 404 });
  if (!res.ok) return NextResponse.json({ error: `chess.com returned ${res.status}` }, { status: 502 });
  const body = (await res.json().catch(() => null)) as { game?: ChesscomCallbackGame & { isFinished?: boolean } } | null;
  const game = body?.game;
  if (!game?.moveList || !game.pgnHeaders) return NextResponse.json({ error: "no such game" }, { status: 404 });
  let pgn: string;
  try {
    pgn = pgnFromChesscom(game);
  } catch {
    return NextResponse.json({ error: "couldn't read this game's moves" }, { status: 422 });
  }
  const h = game.pgnHeaders;
  return NextResponse.json(
    { white: String(h.White ?? ""), black: String(h.Black ?? ""), end_time: game.endTime ?? null, finished: game.isFinished !== false, pgn },
    { headers: { "Cache-Control": game.isFinished === false ? "no-store" : "public, s-maxage=86400" } },
  );
}
