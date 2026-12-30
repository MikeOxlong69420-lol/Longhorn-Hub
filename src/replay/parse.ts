import type { ReplayGame, ReplayPlay } from "./types";

export type Outcome =
  | "run"
  | "pass"
  | "incomplete"
  | "interception"
  | "sack"
  | "fumble"
  | "punt"
  | "kickoff"
  | "touchback"
  | "fg_good"
  | "fg_miss"
  | "extra_point"
  | "two_point"
  | "penalty"
  | "timeout"
  | "period"
  | "card";

export interface NamedPlayer {
  num: string;
  last: string;
}

export interface ParsedPlay {
  outcome: Outcome;
  card: boolean;
  start: number;
  end: number;
  catchAt: number | null;
  dir: 1 | -1;
  yards: number;
  passer: NamedPlayer | null;
  carrier: NamedPlayer | null;
  tacklers: NamedPlayer[];
  side: "left" | "middle" | "right" | "";
  depth: "short" | "deep" | "";
  touchdown: boolean;
  firstDown: boolean;
  turnover: boolean;
  outOfBounds: boolean;
  noPlay: boolean;
  keeper: boolean;
  kicker: NamedPlayer | null;
  pointsHome: number;
  pointsAway: number;
  scoreHome: number;
  scoreAway: number;
  caption: string;
  result: string;
  banner: string;
  los: string;
  down: string;
  actionSec: number;
}

const NAME = /#(\d+)\s+([A-Z])\.((?:de\s+)?[A-Za-z.'\-]+(?:\s+(?:Jr\.|Sr\.|III|II|IV|V))?)/g;

function lastName(raw: string) {
  return raw.replace(/\s+(Jr\.|Sr\.|III|II|IV|V)$/i, "").replace(/\.$/, "").replace(/^de\s+/i, "de ");
}

function players(text: string): NamedPlayer[] {
  const out: NamedPlayer[] = [];
  for (const m of text.matchAll(NAME)) out.push({ num: m[1], last: lastName(m[3]) });
  return out;
}

function teamYard(token: string, num: number, game: ReplayGame) {
  const home = game.home.abbr.toUpperCase();
  const away = game.away.abbr.toUpperCase();
  const t = token.toUpperCase();
  const homeTok = t === home || t === "TEXAS" || t === "TEX" || (game.home.id === "251" && t === "TEXAS");
  const awayTok = t === away || t === "BSU" || t === "BOIS" || t.startsWith(away);
  if (homeTok) return Math.max(0, Math.min(100, num));
  if (awayTok) return Math.max(0, Math.min(100, 100 - num));
  return null;
}

export function readSpot(text: string, game: ReplayGame): number | null {
  const hits = [...text.matchAll(/\b(TEXAS|TEX|BSU|BOIS|[A-Z]{2,4})\s*0*(\d{1,2})\b/gi)];
  if (!hits.length) {
    if (/\b50 yard line\b/i.test(text) || /\bto the 50\b/i.test(text)) return 50;
    return null;
  }
  const last = hits[hits.length - 1];
  return teamYard(last[1], Number(last[2]), game);
}

function spots(text: string, game: ReplayGame) {
  return [...text.matchAll(/\b(TEXAS|TEX|BSU|BOIS)\s*0*(\d{1,2})\b/gi)]
    .map((m) => teamYard(m[1], Number(m[2]), game))
    .filter((n): n is number => n !== null);
}

function sideOf(text: string): ParsedPlay["side"] {
  if (/\bleft\b/i.test(text)) return "left";
  if (/\bright\b/i.test(text)) return "right";
  if (/\bmiddle\b/i.test(text)) return "middle";
  return "";
}

function depthOf(text: string): ParsedPlay["depth"] {
  if (/\bdeep\b/i.test(text)) return "deep";
  if (/\bshort\b/i.test(text)) return "short";
  return "";
}

function dirOfPlay(play: ReplayPlay, game: ReplayGame): 1 | -1 {
  return play.off === game.home.id ? 1 : -1;
}

function startSpotLabel(play: ReplayPlay, game: ReplayGame) {
  const y = play.sy;
  if (y === 50) return "50";
  if (y < 50) return `${game.home.abbr} ${y}`;
  return `${game.away.abbr} ${100 - y}`;
}

function gainText(yards: number) {
  if (yards > 0) return `Gain of ${yards}`;
  if (yards < 0) return `Loss of ${Math.abs(yards)}`;
  return "No gain";
}

function yardWord(yards: number) {
  const n = Math.abs(yards);
  return `${n} yard${n === 1 ? "" : "s"}`;
}

function pointsFor(text: string, outcome: Outcome, touchdown: boolean) {
  if (outcome === "fg_good") return 3;
  if (/safety/i.test(text)) return 2;
  if (outcome === "extra_point" && /good/i.test(text) && !/no good|failed|missed/i.test(text)) return 1;
  if (outcome === "two_point" && /good/i.test(text) && !/failed|no good/i.test(text)) return 2;
  if (!touchdown) return 0;
  if (/kick attempt good|extra point good|\(KICK\)|\bKick\)/i.test(text) && !/failed|no good|missed/i.test(text)) return 7;
  if (/pass attempt good|two-point.*good|conversion.*good/i.test(text) && !/failed/i.test(text)) return 8;
  return 6;
}

function captionFor(p: Omit<ParsedPlay, "caption" | "result" | "banner" | "scoreHome" | "scoreAway" | "pointsHome" | "pointsAway" | "los" | "down" | "actionSec">, play: ReplayPlay) {
  const who = p.carrier?.last || p.passer?.last || "The offense";
  const dir = p.side ? ` ${p.side === "middle" ? "up the middle" : `to the ${p.side}`}` : "";
  if (p.outcome === "incomplete") return `${p.passer?.last || "The quarterback"}'s${p.depth ? ` ${p.depth}` : ""} pass${p.carrier ? ` to ${p.carrier.last}` : ""}${p.side ? ` on the ${p.side}` : ""} falls incomplete.`;
  if (p.outcome === "pass") return `${p.passer?.last || "The quarterback"} throws${p.depth ? ` ${p.depth}` : ""}${p.side ? ` ${p.side}` : ""}${p.carrier ? ` to ${p.carrier.last}` : ""}${p.touchdown ? " for a touchdown" : ` for ${yardWord(p.yards)}`}.`;
  if (p.outcome === "run") return `${who} runs${dir} for ${yardWord(p.yards)}${p.touchdown ? " and a touchdown" : ""}.`;
  if (p.outcome === "sack") return `${p.passer?.last || "The quarterback"} is sacked for a loss of ${Math.abs(p.yards)} yards.`;
  if (p.outcome === "fumble") return p.touchdown ? `${p.carrier?.last || "A defender"} returns the fumble for a touchdown.` : `${who} fumbles${p.turnover ? ", and the defense recovers" : ", and the offense recovers"}.`;
  if (p.outcome === "touchback") return `${p.kicker?.last || "The kicker"} kicks off for a touchback.`;
  if (p.outcome === "kickoff") return `${p.kicker?.last || "The kicker"} kicks off${/return/i.test(play.x) ? ", and it is returned" : ""}.`;
  if (p.outcome === "punt") {
    if (/muffed/i.test(play.x) && p.carrier) return `${p.kicker?.last || "The punter"} punts, and ${p.carrier.last} recovers the muff.`;
    if (/fair catch/i.test(play.x) && p.carrier) return `${p.kicker?.last || "The punter"} punts, fair catch by ${p.carrier.last}.`;
    return `${p.kicker?.last || "The punter"} punts${p.outOfBounds ? " out of bounds" : ""}.`;
  }
  if (p.outcome === "fg_good") return `${p.kicker?.last || "The kicker"} makes the field goal.`;
  if (p.outcome === "fg_miss") return `${p.kicker?.last || "The kicker"} misses the field goal.`;
  if (p.outcome === "penalty" || p.noPlay) {
    const foul = play.x.match(/PENALTY\s+(TEXAS|BSU|BOIS)?\s*([A-Za-z ]+?)(?:\s*\(|\s+\d|\.|$)/i);
    const team = foul?.[1] ? `${foul[1]} ` : "";
    const name = (foul?.[2] || "penalty").trim().toLowerCase();
    return `${team}${name}. No play.`.replace(/^\w/, (c) => c.toUpperCase());
  }
  if (p.outcome === "timeout") return play.x;
  if (p.outcome === "period") return play.x;
  if (p.outcome === "interception") return `${p.passer?.last || "The quarterback"} is intercepted.`;
  return play.x;
}

function resultFor(p: { outcome: Outcome; yards: number; touchdown: boolean; firstDown: boolean; turnover: boolean }) {
  if (p.touchdown) return "Touchdown";
  if (p.outcome === "incomplete") return "Incomplete";
  if (p.outcome === "sack") return `Sack, loss of ${Math.abs(p.yards)}`;
  if (p.outcome === "fg_good") return "Field goal good";
  if (p.outcome === "fg_miss") return "Field goal missed";
  if (p.outcome === "touchback") return "Touchback";
  if (p.outcome === "punt") return "Punt";
  if (p.outcome === "kickoff") return "Kickoff return";
  if (p.outcome === "fumble") return p.turnover ? "Fumble, turnover" : "Fumble recovered";
  if (p.outcome === "penalty") return "No play";
  if (p.outcome === "timeout") return "Timeout";
  if (p.outcome === "period") return "End of period";
  if (p.outcome === "card") return "No play";
  const gain = gainText(p.yards);
  return p.firstDown ? `${gain}, first down` : gain;
}

function bannerFor(p: { outcome: Outcome; touchdown: boolean; firstDown: boolean; turnover: boolean }) {
  if (p.touchdown) return "TOUCHDOWN";
  if (p.outcome === "fg_good") return "FIELD GOAL";
  if (p.turnover) return "TURNOVER";
  if (p.outcome === "sack") return "SACK";
  if (p.firstDown) return "FIRST DOWN";
  return "";
}

export function parsePlay(play: ReplayPlay, game: ReplayGame): ParsedPlay {
  const text = play.x || "";
  const type = (play.t || "").toLowerCase();
  const named = players(text);
  const noPlay = /\bNO PLAY\b/i.test(text) && !/TOUCHDOWN/i.test(text);
  let outcome: Outcome = "card";
  if (/^(end period|end of half|end of game)$/i.test(play.t) || /^end of /i.test(text)) outcome = "period";
  else if (/timeout/i.test(type) || /^timeout\b/i.test(text)) outcome = "timeout";
  else if (noPlay || type === "penalty") outcome = "penalty";
  else if (/field goal/i.test(type) && /good/i.test(text) && !/no good/i.test(text)) outcome = "fg_good";
  else if (/field goal/i.test(type)) outcome = "fg_miss";
  else if (/extra point|pat/i.test(type)) outcome = "extra_point";
  else if (/two.?point|2pt/i.test(type)) outcome = "two_point";
  else if (/sack/i.test(type) || /\bsacked\b/i.test(text)) outcome = /fumble/i.test(text) ? "fumble" : "sack";
  else if (/interception|intercepted/i.test(type + " " + text)) outcome = "interception";
  else if (/fumble/i.test(type) || /\bfumbled\b/i.test(text)) outcome = "fumble";
  else if (/punt/i.test(type)) outcome = /touchback/i.test(text) ? "touchback" : "punt";
  else if (/kickoff/i.test(type)) outcome = /touchback/i.test(text) ? "touchback" : "kickoff";
  else if (/incompletion|incomplete/i.test(type + " " + text)) outcome = "incomplete";
  else if (/pass|reception|receiving/i.test(type) || /pass complete/i.test(text)) outcome = "pass";
  else if (/rush|run|kneel/i.test(type + " " + text)) outcome = "run";
  else if (/pass from/i.test(text)) outcome = "pass";

  const card = outcome === "penalty" || outcome === "timeout" || outcome === "period" || outcome === "card" || noPlay;
  const dir = dirOfPlay(play, game);
  const found = spots(text, game);
  let start = play.sy;
  let end = play.ey;
  if (outcome === "touchback") end = dir === 1 ? 75 : 25;
  else if (outcome === "fumble") {
    const rec = text.match(/recovered by[\s\S]*?\bat\s+((?:TEXAS|TEX|BSU|BOIS)\s*\d{1,2})/i);
    const ret = text.match(/return\s+\d+\s+yards?\s+to the\s+((?:TEXAS|TEX|BSU|BOIS)\s*\d{1,2})/i);
    const spot = readSpot(ret?.[1] || rec?.[1] || "", game);
    if (spot !== null) end = spot;
    else if (found.length) end = found[found.length - 1];
  } else if (!card && found.length) {
    end = found[found.length - 1];
  }
  if (/TOUCHDOWN/i.test(text) && outcome !== "fumble") end = dir === 1 ? 100 : 0;
  if (outcome === "fg_good" || outcome === "fg_miss") end = dir === 1 ? 100 : 0;
  if (outcome === "incomplete") end = start;
  if (card) end = found.length ? found[found.length - 1] : play.sy;

  const catchHit = text.match(/caught at\s+((?:TEXAS|TEX|BSU|BOIS)\s*\d{1,2})/i);
  const throwHit = text.match(/thrown to\s+((?:TEXAS|TEX|BSU|BOIS)\s*\d{1,2})/i);
  const catchAt = readSpot(catchHit?.[1] || throwHit?.[1] || "", game);

  let passer: NamedPlayer | null = null;
  let carrier: NamedPlayer | null = null;
  if (outcome === "pass" || outcome === "incomplete" || outcome === "sack" || outcome === "interception") {
    passer = named[0] || null;
    carrier = outcome === "pass" || outcome === "incomplete" ? named[1] || null : named[0] || null;
  } else if (outcome === "run" || outcome === "fumble") {
    carrier = named[0] || null;
  } else if (outcome === "punt" || outcome === "kickoff" || outcome === "touchback" || outcome === "fg_good" || outcome === "fg_miss") {
    carrier = named[0] || null;
    if ((outcome === "kickoff" || outcome === "punt") && /return|fair catch|recovered/i.test(text) && named[1]) carrier = named[1];
    const recovered = text.match(/recovered by\s+(?:TEXAS|BSU|BOIS)?\s*(#\d+\s+[A-Z]\.(?:de\s+)?[A-Za-z.'\-]+(?:\s+[A-Za-z.'\-]+)?)/i);
    if (recovered) {
      const hit = players(recovered[1])[0];
      if (hit) carrier = hit;
    }
  }
  const tackleChunk = text.match(/\(([^)]*#\d+[^)]*)\)/);
  const tacklers = tackleChunk ? players(tackleChunk[1]) : [];

  const touchdown = /TOUCHDOWN/i.test(text) || /touchdown/i.test(type);
  const firstDown = /1ST DOWN|first down/i.test(text);
  const turnover = outcome === "interception" || /Fumble Recovery \(Opponent\)|Fumble Return Touchdown/i.test(play.t) || (/recovered by/i.test(text) && !/recovered by (TEXAS|BSU|BOIS)/i.test(text) && outcome === "fumble" && play.to);
  const fumRet = text.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+\d+\s+Yd Fumble Return/);
  if (fumRet) carrier = { num: "", last: fumRet[1].split(" ").pop() || fumRet[1] };
  const fromPass = text.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+\d+\s+Yd pass from\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (fromPass) {
    carrier = { num: "", last: fromPass[1].split(" ").pop() || fromPass[1] };
    passer = { num: "", last: fromPass[2].split(" ").pop() || fromPass[2] };
  }
  const yards = Number.isFinite(play.y) ? play.y : 0;
  const base = {
    outcome,
    card,
    start,
    end,
    catchAt,
    dir,
    yards,
    passer,
    carrier,
    tacklers,
    side: sideOf(text),
    depth: depthOf(text),
    touchdown,
    firstDown,
    turnover: !!(turnover || play.to || /Fumble Return Touchdown/i.test(play.t)),
    outOfBounds: /out of bounds/i.test(text),
    noPlay,
    keeper: outcome === "run" && /Manning|Madsen|Cutforth|Lacey/i.test(carrier?.last || ""),
    kicker: outcome === "punt" || outcome === "kickoff" || outcome === "touchback" || outcome === "fg_good" || outcome === "fg_miss" ? named[0] || null : null,
  };
  const actionSec = card ? 0 : outcome === "kickoff" || outcome === "punt" || outcome === "touchback" || (outcome === "pass" && Math.abs((catchAt ?? end) - start) >= 20) ? 6 : outcome === "incomplete" || outcome === "sack" ? 4 : 5;
  return {
    ...base,
    pointsHome: 0,
    pointsAway: 0,
    scoreHome: 0,
    scoreAway: 0,
    caption: captionFor(base, play),
    result: resultFor(base),
    banner: bannerFor(base),
    los: startSpotLabel(play, game),
    down: play.dn || (outcome === "kickoff" || outcome === "touchback" ? "Kickoff" : ""),
    actionSec,
  };
}

export function parseGame(game: ReplayGame): ParsedPlay[] {
  let home = 0;
  let away = 0;
  return game.plays.map((play) => {
    const parsed = parsePlay(play, game);
    const pts = pointsFor(play.x, parsed.outcome, parsed.touchdown);
    let scoredHome = false;
    if (pts) {
      if (/Fumble Return Touchdown/i.test(play.t) || parsed.outcome === "fumble" && parsed.touchdown) scoredHome = play.off !== game.home.id;
      else if (/safety/i.test(play.x)) scoredHome = play.off !== game.home.id;
      else scoredHome = play.off === game.home.id;
      if (scoredHome) home += pts;
      else away += pts;
    }
    parsed.pointsHome = scoredHome ? pts : 0;
    parsed.pointsAway = !scoredHome && pts ? pts : 0;
    parsed.scoreHome = home;
    parsed.scoreAway = away;
    return parsed;
  });
}
