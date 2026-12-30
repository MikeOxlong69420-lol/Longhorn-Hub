#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "public/data/replays");
const UA = "LonghornHub/1.0 (GitHub Pages replay refresh)";
const CLASSICS = [
  "260040030",
  "252530194",
  "252810251",
  "282850201",
  "283062641",
  "293390158",
  "290050251",
  "213620251",
  "401032086",
  "401551788",
  "401628398",
  "232840251",
];

async function get(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

function teamOf(c) {
  const t = c.team || {};
  return {
    id: String(t.id || ""),
    abbr: t.abbreviation || "",
    name: t.displayName || t.shortDisplayName || "",
    color: t.color || "333333",
    alt: t.alternateColor || "ffffff",
    score: Number(c.score || 0),
    lines: (c.linescores || []).map((x) => Number(x.displayValue || x.value || 0)),
    home: c.homeAway === "home",
  };
}

function compactPlay(p, driveTeam) {
  const start = p.start || {};
  const end = p.end || {};
  return {
    t: p.type?.text || "Play",
    x: p.text || "",
    q: p.period?.number || 1,
    c: p.clock?.displayValue || "",
    y: Number(p.statYardage || 0),
    sc: !!p.scoringPlay,
    to: !!p.isTurnover,
    pen: !!p.isPenalty,
    off: String(start.team?.id || driveTeam || ""),
    sy: Number(start.yardLine ?? 50),
    ey: Number(end.yardLine ?? start.yardLine ?? 50),
    sd: Number(start.yardsToEndzone ?? 50),
    ed: Number(end.yardsToEndzone ?? start.yardsToEndzone ?? 50),
    dn: start.shortDownDistanceText || start.downDistanceText || "",
    spot: end.possessionText || start.possessionText || "",
    as: Number(p.awayScore || 0),
    hs: Number(p.homeScore || 0),
  };
}

function boxOf(summary) {
  const teams = summary.boxscore?.teams || [];
  const labels = ["Total Yards", "Passing", "Rushing", "Turnovers", "1st Downs"];
  const keys = ["totalYards", "netPassingYards", "rushingYards", "turnovers", "firstDowns"];
  return labels.map((label, i) => {
    const row = { label, a: "—", h: "—" };
    for (const team of teams) {
      const stat = (team.statistics || []).find((s) => s.name === keys[i] || s.label === label);
      const side = team.homeAway === "home" ? "h" : "a";
      if (stat) row[side] = stat.displayValue;
    }
    return row;
  });
}

async function pack(eventId, classic) {
  const summary = await get(
    `https://site.api.espn.com/apis/site/v2/sports/football/college-football/summary?event=${eventId}`,
  );
  const comp = summary.header?.competitions?.[0];
  if (!comp) return null;
  const competitors = (comp.competitors || []).map(teamOf);
  const home = competitors.find((t) => t.home) || competitors[0];
  const away = competitors.find((t) => !t.home) || competitors[1];
  const status = comp.status?.type?.name || "";
  const drives = summary.drives?.previous || [];
  const plays = [];
  const driveIndex = [];
  for (const d of drives) {
    const start = plays.length;
    for (const p of d.plays || []) plays.push(compactPlay(p, d.team?.id));
    if (plays.length > start) {
      driveIndex.push({
        i: start,
        off: d.team?.abbreviation || "",
        res: d.shortDisplayResult || d.displayResult || "",
        q: plays[start].q,
      });
    }
  }
  if (!plays.length && status !== "STATUS_SCHEDULED" && status !== "STATUS_IN_PROGRESS") return null;
  const opp = home.id === "251" ? away : home;
  const tex = home.id === "251" ? home : away;
  return {
    id: String(eventId),
    date: (comp.date || "").slice(0, 10),
    label: `Texas ${home.id === "251" ? "vs" : "at"} ${opp.name}`,
    short: `${tex.abbr} ${tex.score}–${opp.score} ${opp.abbr}`,
    classic,
    status,
    home,
    away,
    plays,
    drives: driveIndex,
    box: boxOf(summary),
  };
}

async function seasonIds(season) {
  const ids = [];
  for (const seasontype of [2, 3]) {
    const sched = await get(
      `https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams/251/schedule?season=${season}&seasontype=${seasontype}`,
    );
    for (const e of sched.events || []) ids.push(String(e.id));
  }
  return ids;
}

const index = [];
await mkdir(OUT, { recursive: true });
const ids = [...new Set([...(await seasonIds(2026)), ...CLASSICS])];
for (const id of ids) {
  try {
    const game = await pack(id, CLASSICS.includes(id));
    if (!game) continue;
    if (/easton royal/i.test(JSON.stringify(game))) throw new Error("blocked name in " + id);
    await writeFile(resolve(OUT, `${id}.json`), JSON.stringify(game));
    index.push({
      id: game.id,
      date: game.date,
      label: game.label,
      short: game.short,
      classic: game.classic,
      status: game.status,
      plays: game.plays.length,
      home: game.home.abbr,
      away: game.away.abbr,
      hs: game.home.score,
      as: game.away.score,
    });
    console.log(id, game.label, game.plays.length);
  } catch (err) {
    console.error("skip", id, err.message);
  }
}
index.sort((a, b) => b.date.localeCompare(a.date));
await writeFile(resolve(OUT, "index.json"), JSON.stringify(index));
console.log("saved", index.length);
