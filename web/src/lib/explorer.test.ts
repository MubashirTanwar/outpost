import assert from "node:assert/strict";
import { test } from "node:test";
import { count, explorerUrl, playerName, resultLabel, split } from "./explorer.ts";

test("results split into whole percentages that add to 100", () => {
  assert.deepEqual(split({ white: 47656, draws: 94334, black: 30678 }), { white: 28, draws: 54, black: 18 });
  assert.deepEqual(split({ white: 1, draws: 1, black: 1 }), { white: 33, draws: 34, black: 33 });
  assert.deepEqual(split({ white: 0, draws: 0, black: 0 }), { white: 0, draws: 0, black: 0 });
});

test("game counts read short", () => {
  assert.equal(count(987), "987");
  assert.equal(count(9876), "9,876");
  assert.equal(count(47656), "48k");
  assert.equal(count(1_368_125), "1.4M");
  assert.equal(count(23_400_000), "23M");
});

test("urls: masters take a position, the players' database also its filters", () => {
  const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
  const m = new URL(explorerUrl("masters", fen), "http://x");
  assert.equal(m.pathname, "/api/explorer/masters");
  assert.equal(m.searchParams.get("fen"), fen);
  assert.equal(m.searchParams.get("speeds"), null);
  const l = new URL(explorerUrl("lichess", fen, { speeds: ["blitz"], ratings: [1600, 1800] }), "http://x");
  assert.equal(l.searchParams.get("speeds"), "blitz");
  assert.equal(l.searchParams.get("ratings"), "1600,1800");
});

test("names and results", () => {
  assert.equal(playerName("Carlsen, M.."), "Carlsen, M.");
  assert.equal(resultLabel({ winner: "white" }), "1-0");
  assert.equal(resultLabel({ winner: null }), "½-½");
});
