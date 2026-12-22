#!/usr/bin/env node
/**
 * Zero-dependency daily refresh for Texas Football Hub.
 * Fetches public ESPN + Google News RSS data and writes public/data/live-data.json.
 * Any failed source falls back to the existing file so the site never goes blank.
 */

import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_PATH = resolve(ROOT, "public/data/live-data.json");
const TEXAS_ID = "251";
const UA = "LonghornHub/1.0 (GitHub Pages daily refresh; +https://github.com/MikeOxlong69420-lol/Longhorn-Hub)";
const TIMEOUT_MS = 20000;

const SOURCE_SUFFIX =
  /\s+[-–—]\s+(On3|247Sports|ESPN|Yahoo Sports|Sports Illustrated|USA Today|Burnt Orange Nation|Hook'?em Headlines|Rivals|Austin American-Statesman|CBS Sports|The Athletic|Saturday Down South|Longhorns Wire|ClutchPoints|FanSided)(\s*\/\s*(On3|247Sports))?$/i;

const SCHOOLS = [
  "Texas A&M",
  "Texas Tech",
  "Texas State",
  "Ohio State",
  "Notre Dame",
  "Oklahoma State",
  "Mississippi State",
  "Florida State",
  "Oregon State",
  "Penn State",
  "Kansas State",
  "Michigan State",
  "Arizona State",
  "North Carolina",
  "South Carolina",
  "Wake Forest",
  "Boise State",
  "Georgia Tech",
  "Virginia Tech",
  "Ole Miss",
  "Texas",
  "Georgia",
  "Alabama",
  "LSU",
  "Oregon",
  "Miami",
  "Oklahoma",
  "Michigan",
  "Tennessee",
  "Florida",
  "USC",
  "Clemson",
  "Auburn",
  "Missouri",
  "TCU",
  "Baylor",
  "SMU",
  "Nebraska",
  "Wisconsin",
  "Iowa",
  "Washington",
  "UCLA",
  "Utah",
  "BYU",
  "Arkansas",
  "Kentucky",
  "Vanderbilt",
  "Colorado",
  "Louisville",
  "Indiana",
  "Illinois",
  "Minnesota",
  "Rutgers",
  "Montana",
  "NC State",
  "Purdue",
];

function log(msg) {
  console.log(`[refresh] ${msg}`);
}

function warn(msg) {
  console.warn(`[refresh] ${msg}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchText(url, attempt = 1) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": UA, Accept: "application/json, application/rss+xml, text/xml, */*" },
    });
    if (res.status === 429 && attempt < 4) {
      const wait = 1500 * attempt * attempt;
      warn(`Rate limited on ${url}; retrying in ${wait}ms`);
      await sleep(wait);
      return fetchText(url, attempt + 1);
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url) {
  return JSON.parse(await fetchText(url));
}

function decodeXml(value) {
  return String(value || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .trim();
}

function tagValue(block, tag) {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
  const m = block.match(re);
  return m ? decodeXml(m[1]) : "";
}

function parseRss(xml) {
  const items = [];
  const re = /<item\b[\s\S]*?<\/item>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const block = m[0];
    const sourceMatch = block.match(/<source\b([^>]*)>([\s\S]*?)<\/source>/i);
    items.push({
      title: tagValue(block, "title"),
      link: tagValue(block, "link"),
      pubDate: tagValue(block, "pubDate"),
      source: sourceMatch ? decodeXml(sourceMatch[2]) : "",
    });
  }
  return items;
}

function stripSourceSuffix(title, source = "") {
  let t = String(title || "").trim();
  t = t.replace(SOURCE_SUFFIX, "");
  t = t.replace(/\s+[-–—]\s+On3$/i, "");
  if (source) {
    const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`\\s+[-–—]\\s+${escaped}$`, "i"), "");
  }
  // Google News titles are typically "Headline - Publisher".
  t = t.replace(/\s+[-–—]\s+[A-Z0-9][\w .+'’&/-]{1,48}$/u, (match, offset, full) => {
    const head = full.slice(0, offset);
    return head.length >= 24 ? "" : match;
  });
  return t.trim();
}

function normalizeTitle(title) {
  return stripSourceSuffix(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleTokens(title) {
  const stop = new Set(["the", "and", "for", "with", "from", "that", "this", "texas", "longhorns", "longhorn", "football", "ncaa", "after", "into"]);
  return new Set(
    normalizeTitle(title)
      .split(" ")
      .filter((w) => w.length > 2 && !stop.has(w)),
  );
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

function dedupeByTitle(items, getTitle) {
  const kept = [];
  const keptTokens = [];
  for (const item of items) {
    const title = getTitle(item);
    const key = normalizeTitle(title);
    if (!key) continue;
    const tokens = titleTokens(title);
    const duplicate = keptTokens.some((prev, i) => {
      if (normalizeTitle(getTitle(kept[i])) === key) return true;
      return jaccard(prev, tokens) >= 0.62;
    });
    if (duplicate) continue;
    kept.push(item);
    keptTokens.push(tokens);
  }
  return kept;
}

function centralParts(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    weekday: parts.weekday,
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    dayPeriod: parts.dayPeriod,
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute} ${parts.dayPeriod} CT`,
  };
}

function formatNewsDate(value) {
  if (!value) return "";
  const central = centralParts(value);
  if (central) {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${Number(central.day)} ${months[Number(central.month) - 1]} ${central.year}`;
  }
  const d = new Date(value);
  if (!Number.isNaN(d.getTime())) {
    return formatNewsDate(d.toISOString());
  }
  return String(value);
}

function formatUpdatedLabel(date = new Date()) {
  const text = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${text} CT`;
}

function rankOrNull(rank) {
  const n = Number(rank);
  if (!Number.isFinite(n) || n <= 0 || n > 25) return null;
  return n;
}

function scoreOrNull(score) {
  if (score == null) return null;
  if (typeof score === "object") {
    if (score.value == null && score.displayValue == null) return null;
    const n = Number(score.value ?? score.displayValue);
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(score);
  return Number.isFinite(n) ? n : null;
}

function mapStatus(statusName, completed) {
  const name = String(statusName || "").toUpperCase();
  if (name.includes("CANCEL")) return "CANCELED";
  if (name.includes("POSTPON") || name.includes("DELAY")) return "RESCHEDULED";
  if (completed || name.includes("FINAL")) return "FINAL";
  return "UPCOMING";
}

function schoolsInText(text) {
  const hits = [];
  const lower = ` ${text} `;
  const sorted = [...SCHOOLS].sort((a, b) => b.length - a.length);
  const taken = [];
  for (const school of sorted) {
    const re = new RegExp(`(^|[^A-Za-z])(${school.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})(?![A-Za-z])`, "gi");
    let m;
    while ((m = re.exec(lower))) {
      const start = m.index + m[1].length;
      const end = start + m[2].length;
      if (taken.some(([s, e]) => start < e && end > s)) continue;
      taken.push([start, end]);
      if (!hits.includes(school)) hits.push(school);
    }
  }
  return hits;
}

function isTexasHeadline(title) {
  const t = title.toLowerCase();
  if (/\blonghorns?\b/.test(t)) return true;
  if (/\btexas\b/.test(t) && !/\btexas a&m\b|\btexas tech\b|\btexas state\b|\btexas southern\b/.test(t)) return true;
  return false;
}

function classifyRecruiting(title) {
  const t = title.toLowerCase();
  if (/\b(transfer portal|enters? the portal|hitting the portal|portal|transfer decision)\b/.test(t)) return "PORTAL";
  if (/\b(commits?|committed|commitment|flips?|pledges?|signs?|signing day|signee)\b/.test(t)) return "COMMIT";
  if (/\b(finalists?|down to|top schools|offers?|crystal ball|prediction|wishlist|recruiting battle)\b/.test(t)) return "FINALISTS";
  return "NEWS";
}

function isRecruitingHeadline(title) {
  return /\b(recruit|recruiting|commit|committed|commitment|portal|signing|signee|class of|four-star|five-star|4-star|5-star|3-star|decommit|flip|flips)\b/i.test(
    title,
  );
}

function isGeneralGameNews(title) {
  return /\b(playoff|injury report|defeats?|beats |win over|box score|highlights|vs\.? boise|rose bowl berth)\b/i.test(title) && !isRecruitingHeadline(title);
}

function isInjuryHeadline(title) {
  return /\b(injur|availability|ruled out|questionable|doubtful|out for|will .{0,20} play|status)\b/i.test(title);
}

async function loadExisting() {
  try {
    return JSON.parse(await readFile(DATA_PATH, "utf8"));
  } catch (err) {
    warn(`Could not read existing live data: ${err.message}`);
    return {
      lastUpdated: new Date().toISOString(),
      lastUpdatedLabel: formatUpdatedLabel(),
      currentSeason: { y: new Date().getFullYear(), w: 0, l: 0, t: 0, g: [] },
      nextGame: null,
      news: [],
      injuries: [],
      recruiting: [],
    };
  }
}

async function fetchSchedule(existing) {
  const year = existing?.currentSeason?.y || new Date().getFullYear();
  const urls = [2, 3].map(
    (seasontype) =>
      `https://site.api.espn.com/apis/site/v2/sports/football/college-football/teams/${TEXAS_ID}/schedule?season=${year}&seasontype=${seasontype}`,
  );
  const payloads = [];
  for (const url of urls) payloads.push(await fetchJson(url));
  const events = payloads.flatMap((p) => p.events || []);
  if (!events.length) throw new Error("ESPN schedule returned no events");

  const games = [];
  for (const event of events) {
    const comp = event.competitions?.[0];
    if (!comp) continue;
    const texas = comp.competitors.find((c) => String(c.team?.id) === TEXAS_ID || c.team?.abbreviation === "TEX");
    const opp = comp.competitors.find((c) => c !== texas);
    if (!texas || !opp) continue;
    const central = centralParts(event.date || comp.date);
    const statusName = comp.status?.type?.name || event.status?.type?.name;
    const completed = Boolean(comp.status?.type?.completed);
    const mapped = mapStatus(statusName, completed);
    const ts = scoreOrNull(texas.score);
    const os = scoreOrNull(opp.score);
    let result = mapped;
    if (mapped === "FINAL") {
      if (ts == null || os == null) result = "UPCOMING";
      else if (ts > os) result = "W";
      else if (ts < os) result = "L";
      else result = "T";
    }
    const loc = comp.neutralSite ? "N" : texas.homeAway === "home" ? "H" : "A";
    const note = (comp.notes || []).map((n) => n.headline).filter(Boolean).join(" · ");
    const broadcasts = (comp.broadcasts || [])
      .filter((b) => b?.type?.shortName === "TV" || b?.media?.shortName)
      .map((b) => b.media?.shortName)
      .filter(Boolean);
    games.push({
      d: central?.date || String(event.date || "").slice(0, 10),
      o: opp.team?.shortDisplayName || opp.team?.location || opp.team?.displayName || "Opponent",
      of: opp.team?.displayName || opp.team?.shortDisplayName || "Opponent",
      l: loc,
      ts: result === "W" || result === "L" || result === "T" ? ts : null,
      os: result === "W" || result === "L" || result === "T" ? os : null,
      r: result === "FINAL" ? "UPCOMING" : result,
      tr: rankOrNull(texas.curatedRank?.current ?? texas.rank),
      or: rankOrNull(opp.curatedRank?.current ?? opp.rank),
      n: note,
      _time: central?.time || "",
      _weekday: central?.weekday || "",
      _tv: broadcasts[0] || "",
    });
  }

  games.sort((a, b) => a.d.localeCompare(b.d));
  const w = games.filter((g) => g.r === "W").length;
  const l = games.filter((g) => g.r === "L").length;
  const t = games.filter((g) => g.r === "T").length;
  const cleanGames = games.map(({ _time, _weekday, _tv, ...g }) => g);
  const nextRaw = games.find((g) => g.r === "UPCOMING");
  let nextGame = existing.nextGame || null;
  if (nextRaw) {
    const texasRank = nextRaw.tr;
    const oppRank = nextRaw.or;
    const texasLabel = texasRank ? `No. ${texasRank} Texas` : "Texas";
    const oppLabel = oppRank ? `No. ${oppRank} ${nextRaw.o}` : nextRaw.o;
    const vs = nextRaw.l === "A" ? "at" : "vs.";
    const dateLabel = [nextRaw._weekday ? `${nextRaw._weekday},` : "", formatPrettyDate(nextRaw.d)].filter(Boolean).join(" ");
    const timeLabel = nextRaw._time ? `at ${nextRaw._time}` : "";
    const tvLabel = nextRaw._tv ? `on ${nextRaw._tv}` : "";
    const when = [dateLabel, timeLabel, tvLabel].filter(Boolean).join(" ");
    const note = nextRaw.n || "Upcoming game";
    nextGame = {
      date: nextRaw.d,
      weekday: nextRaw._weekday,
      time: nextRaw._time,
      tv: nextRaw._tv,
      opponent: nextRaw.o,
      opponentFull: nextRaw.of,
      texasRank,
      oppRank,
      location: nextRaw.l,
      note,
      label: `${texasLabel} ${vs} ${oppLabel} · ${note} · ${when}`.replace(/\s+·\s+$/, ""),
    };
  } else if (!games.some((g) => g.r === "UPCOMING")) {
    nextGame = null;
  }

  return {
    currentSeason: { y: year, w, l, t, g: cleanGames },
    nextGame,
  };
}

function formatPrettyDate(isoDate) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[m - 1]} ${d}, ${y}`;
}

async function fetchEspnNews() {
  const data = await fetchJson(
    `https://site.api.espn.com/apis/site/v2/sports/football/college-football/news?team=${TEXAS_ID}&limit=30`,
  );
  const articles = data.articles || [];
  const mapped = articles
    .map((a) => ({
      t: stripSourceSuffix(a.headline || a.title || ""),
      s: "ESPN Texas",
      d: formatNewsDate(a.published || a.lastModified),
      u: a.links?.web?.href || a.links?.mobile?.href || "https://www.espn.com/college-football/team/_/id/251/texas-longhorns",
      ob: false,
    }))
    .filter((n) => n.t);
  const texasish = mapped.filter((n) => /texas|longhorn|sarkisian|manning|horn/i.test(n.t));
  return texasish.length >= 6 ? texasish : mapped;
}

async function fetchGoogleNews(query) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-US&gl=US&ceid=US:en`;
  const xml = await fetchText(url);
  return parseRss(xml);
}

async function refreshNews(existing) {
  const collected = [];
  try {
    collected.push(...(await fetchEspnNews()));
    log(`ESPN news: ${collected.length} items`);
  } catch (err) {
    warn(`ESPN news failed: ${err.message}`);
  }
  try {
    await sleep(900);
    const rss = await fetchGoogleNews("Texas Longhorns football");
    for (const item of rss.slice(0, 25)) {
      collected.push({
        t: stripSourceSuffix(item.title, item.source),
        s: item.source || "Google News",
        d: formatNewsDate(item.pubDate),
        u: item.link,
        ob: /orangebloods/i.test(item.source || item.title),
      });
    }
    log(`Google News football: ${rss.length} items`);
  } catch (err) {
    warn(`Google News football failed: ${err.message}`);
  }
  const cleaned = dedupeByTitle(
    collected.filter((n) => n.t && n.u),
    (n) => n.t,
  ).slice(0, 30);
  return cleaned.length ? cleaned : existing.news;
}

async function refreshInjuries(existing) {
  try {
    await sleep(900);
    const rss = await fetchGoogleNews("Texas Longhorns football injury");
    const items = rss
      .map((item) => ({
        t: stripSourceSuffix(item.title, item.source),
        s: "Injury News",
        d: formatNewsDate(item.pubDate),
        u: item.link,
      }))
      .filter((n) => n.t && isInjuryHeadline(n.t));
    const cleaned = dedupeByTitle(items, (n) => n.t).slice(0, 12);
    log(`Injury headlines: ${cleaned.length}`);
    return cleaned.length ? cleaned : existing.injuries;
  } catch (err) {
    warn(`Injury feed failed: ${err.message}`);
    return existing.injuries;
  }
}

function toTickerItem(item, sourceFallback) {
  const title = stripSourceSuffix(item.title || item.t || "", item.source || "");
  const tag = classifyRecruiting(title);
  return {
    t: title,
    tag,
    sc: schoolsInText(title),
    tx: isTexasHeadline(title),
    s: item.source || sourceFallback,
    d: formatNewsDate(item.pubDate || item.d),
    u: item.link || item.u,
  };
}

async function refreshRecruiting(existing) {
  const collected = [];
  const queries = [
    ["Texas Longhorns recruiting", "Texas Recruiting"],
    ["Texas Longhorns transfer portal", "Texas Portal"],
    ["Texas Longhorns recruiting finalists OR offers", "Texas Recruiting"],
    ["college football recruiting commits", "On3 / 247Sports"],
    ["college football recruiting finalists", "On3 / 247Sports"],
    ["college football transfer portal", "On3 / 247Sports"],
  ];
  for (const [query, source] of queries) {
    try {
      await sleep(900);
      const rss = await fetchGoogleNews(query);
      for (const item of rss.slice(0, 30)) collected.push(toTickerItem(item, source));
      log(`Recruiting RSS "${query}": ${rss.length} items`);
    } catch (err) {
      warn(`Recruiting RSS "${query}" failed: ${err.message}`);
    }
  }

  const filtered = collected.filter((item) => {
    if (!item.t || !item.u) return false;
    if (!isRecruitingHeadline(item.t)) return false;
    if (isGeneralGameNews(item.t)) return false;
    if (/\bcommits? to improved\b/i.test(item.t)) return false;
    if (/\b(humidor|podcast|pot luck|mailbag)\b/i.test(item.t)) return false;
    return true;
  });
  const cleaned = dedupeByTitle(filtered, (n) => n.t).slice(0, 50);
  log(`Recruiting after clean/dedupe: ${cleaned.length} (Texas ${cleaned.filter((x) => x.tx).length})`);
  return cleaned.length ? cleaned : existing.recruiting;
}

function validate(data) {
  if (!data || typeof data !== "object") throw new Error("live data is not an object");
  if (!data.currentSeason || !Array.isArray(data.currentSeason.g)) throw new Error("currentSeason.g missing");
  if (!Array.isArray(data.news) || !Array.isArray(data.injuries) || !Array.isArray(data.recruiting)) {
    throw new Error("news/injuries/recruiting arrays missing");
  }
  if (!data.lastUpdated) throw new Error("lastUpdated missing");
}

async function main() {
  const existing = await loadExisting();
  const next = {
    lastUpdated: existing.lastUpdated,
    lastUpdatedLabel: existing.lastUpdatedLabel,
    currentSeason: existing.currentSeason,
    nextGame: existing.nextGame,
    news: existing.news || [],
    injuries: existing.injuries || [],
    recruiting: existing.recruiting || [],
  };

  try {
    const schedule = await fetchSchedule(existing);
    next.currentSeason = schedule.currentSeason;
    next.nextGame = schedule.nextGame;
    log(`Schedule: ${schedule.currentSeason.g.length} games, record ${schedule.currentSeason.w}-${schedule.currentSeason.l}`);
    if (schedule.nextGame) log(`Next game: ${schedule.nextGame.label}`);
  } catch (err) {
    warn(`Schedule refresh failed, keeping existing season: ${err.message}`);
  }

  next.news = await refreshNews(existing);
  next.injuries = await refreshInjuries(existing);
  next.recruiting = await refreshRecruiting(existing);

  const now = new Date();
  next.lastUpdated = now.toISOString();
  next.lastUpdatedLabel = formatUpdatedLabel(now);

  validate(next);
  await writeFile(DATA_PATH, JSON.stringify(next, null, 2) + "\n");
  log(`Wrote ${DATA_PATH}`);
  log(`Last updated: ${next.lastUpdatedLabel}`);
}

main().catch((err) => {
  console.error(`[refresh] fatal: ${err.stack || err.message}`);
  process.exit(1);
});
