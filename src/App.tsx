import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ARCHIVE_SEASONS,
  CLASSIC_GAMES,
  COMMITS_2027,
  DEPTH_CHARTS,
  SCHOOL_BRANDS,
  loadLiveData,
} from "./data/load";
import type {
  ClassicGame,
  DepthSlot,
  Game,
  LiveData,
  NewsItem,
  SchoolBrand,
  Season,
  TickerItem,
} from "./types";

const ORANGE = "#BF5700";

function coachForYear(year: number): string {
  if (year >= 2021) return "Steve Sarkisian";
  if (year >= 2017) return "Tom Herman";
  if (year >= 2014) return "Charlie Strong";
  return "Mack Brown";
}

function ytGameUrl(opp: string, year: number): string {
  return "https://www.youtube.com/results?search_query=" + encodeURIComponent(`Texas vs ${opp} ${year} full game`);
}

function isBowlOrPostseason(g: Game): boolean {
  const n = (g.n || "").toLowerCase();
  return n.includes("bowl") || n.includes("playoff") || n.includes("cfp") || n.includes("championship") || n.includes("national");
}

function isRedRiver(g: Game): boolean {
  const o = (g.of || g.o).toLowerCase();
  return o.includes("oklahoma") && !o.includes("oklahoma state");
}

function formatCentral(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Chicago",
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date) + " CT"
  );
}

function resultLabel(r: Game["r"]): string {
  if (r === "UPCOMING") return "NEXT";
  if (r === "CANCELED") return "Canceled";
  if (r === "RESCHEDULED") return "Rescheduled";
  return r;
}

function scoreLabel(g: Game): string {
  if (g.r === "CANCELED" || g.r === "RESCHEDULED") return "";
  if (g.ts !== null && g.os !== null) return `${g.ts}–${g.os}`;
  return "Upcoming";
}

function extraGameNote(g: Game): string {
  const note = (g.n || "").trim();
  if (!note) return "";
  if (g.r === "CANCELED" && /^canceled$/i.test(note)) return "";
  if (g.r === "RESCHEDULED" && /^rescheduled$/i.test(note)) return "";
  return note;
}

type MainTab = "news" | "archive" | "classics" | "recruiting" | "depth";

interface TabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

function TabBar<T extends string>({
  options,
  value,
  onChange,
  size = "sub",
  label,
}: {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: "main" | "sub";
  label?: string;
}) {
  return (
    <div className={size === "main" ? "tabbar main" : "tabbar"} role="tablist" aria-label={label}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={active ? "tab active" : "tab"}
            onClick={() => onChange(opt.value)}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined ? <span className="tab-count">{opt.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function SectionTitle({ title, caption }: { title: string; caption?: string }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {caption ? <p>{caption}</p> : null}
    </div>
  );
}

function ResultBadge({ r }: { r: Game["r"] }) {
  const cls = r === "W" ? "badge win" : r === "L" ? "badge loss" : r === "CANCELED" ? "badge cancel" : r === "RESCHEDULED" ? "badge resched" : "badge";
  return <span className={cls}>{resultLabel(r)}</span>;
}

function TagBadge({ tag }: { tag: TickerItem["tag"] }) {
  const cls = tag === "COMMIT" ? "tag commit" : tag === "NEWS" ? "tag news" : "tag";
  return <span className={cls}>{tag}</span>;
}

function StackList({ children }: { children: ReactNode }) {
  return <div className="stack">{children}</div>;
}

function StackRow({ top, body }: { top: ReactNode; body?: ReactNode }) {
  return (
    <div className="stack-row">
      <div className="stack-top">{top}</div>
      {body !== undefined && body !== null && body !== "" ? <div className="stack-body">{body}</div> : null}
    </div>
  );
}

function GameRow({ year, g, showSite }: { year: number; g: Game; showSite?: boolean }) {
  const site = g.l === "H" ? "Home" : g.l === "A" ? "Away" : "Neutral";
  const prefix = g.l === "A" ? "@ " : g.l === "N" ? "vs " : "";
  return (
    <StackRow
      top={
        <>
          <span className="meta">
            {year} · {g.d}
          </span>
          <span style={{ fontWeight: 700, minWidth: 0 }}>
            {prefix}
            {g.or ? `#${g.or} ` : ""}
            {g.o}
            {g.tr ? <span style={{ color: "#5c534c", fontWeight: 600 }}> (TX #{g.tr})</span> : null}
          </span>
          {showSite ? <span className="meta">{site}</span> : null}
          {extraGameNote(g) ? <span className="pill orange">{extraGameNote(g)}</span> : null}
          <ResultBadge r={g.r} />
          {scoreLabel(g) ? <span style={{ fontWeight: 800, whiteSpace: "nowrap" }}>{scoreLabel(g)}</span> : null}
          <a className="out-link" href={ytGameUrl(g.o, year)} target="_blank" rel="noopener noreferrer">
            Watch ↗
          </a>
        </>
      }
    />
  );
}

function ClassicRow({ c }: { c: ClassicGame }) {
  const catLabel: Record<ClassicGame["category"], string> = {
    texas: "Texas Classic",
    nebraska90s: "Prime Nebraska & 90s",
    "2000s": "2000s",
    "2010s": "2010–2015",
  };
  return (
    <StackRow
      top={
        <>
          <span className="meta">{c.date}</span>
          <span className="pill">{catLabel[c.category]}</span>
          <span style={{ fontWeight: 700, minWidth: 0 }}>{c.matchup}</span>
          <span style={{ fontWeight: 800 }}>{c.score}</span>
          <a
            className="out-link"
            href={"https://www.youtube.com/results?search_query=" + encodeURIComponent(c.ytQuery)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Watch ↗
          </a>
        </>
      }
      body={c.blurb}
    />
  );
}

function NewsRow({ n, sourceOrange }: { n: { t: string; s: string; d: string; u: string }; sourceOrange?: boolean }) {
  return (
    <StackRow
      top={
        <>
          <span className="meta">{n.d}</span>
          <span className={sourceOrange ? "pill orange" : "pill"}>{n.s}</span>
          <a className="out-link" href={n.u} target="_blank" rel="noopener noreferrer">
            Read ↗
          </a>
        </>
      }
      body={n.t}
    />
  );
}

const FALLBACK_PALETTE: { bg: string; darkText: string }[] = [
  { bg: "#3B4A5A", darkText: "#B8C7D6" },
  { bg: "#5A3E6B", darkText: "#D2B8E0" },
  { bg: "#2F5D50", darkText: "#9FD3C2" },
  { bg: "#6B4A2B", darkText: "#DCBE9C" },
];

function schoolBrand(name: string): SchoolBrand {
  const known = SCHOOL_BRANDS[name];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const pick = FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
  const words = name.split(/\s+/).filter((w) => w.length > 0);
  const abbr = (words.length > 1 ? words.map((w) => w[0]).join("") : name.slice(0, 3)).slice(0, 4).toUpperCase();
  return { abbr, bg: pick.bg, fg: "#FFFFFF", lightText: pick.bg, darkText: pick.darkText, aliases: [] };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

interface SchoolHit {
  name: string;
  start: number;
  end: number;
}

function findSchoolsInText(text: string): SchoolHit[] {
  const candidates: { name: string; alias: string }[] = [];
  for (const name of Object.keys(SCHOOL_BRANDS)) {
    candidates.push({ name, alias: name });
    for (const a of SCHOOL_BRANDS[name].aliases) candidates.push({ name, alias: a });
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);
  const hits: SchoolHit[] = [];
  for (const c of candidates) {
    const re = new RegExp("(^|[^A-Za-z])(" + escapeRegex(c.alias) + ")(?![A-Za-z])", "gi");
    let m: RegExpExecArray | null = re.exec(text);
    while (m) {
      const start = m.index + m[1].length;
      const end = start + m[2].length;
      const overlaps = hits.some((h) => start < h.end && end > h.start);
      if (!overlaps) hits.push({ name: c.name, start, end });
      m = re.exec(text);
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}

interface TickerVisual {
  schools: string[];
  from: string | null;
  to: string | null;
  portalMove: boolean;
}

function tickerVisual(item: TickerItem): TickerVisual {
  const text = item.t;
  const hits = findSchoolsInText(text);
  const named: string[] = [];
  for (const h of hits) if (!named.includes(h.name)) named.push(h.name);

  if (item.tag === "PORTAL") {
    const entering =
      /(plans to enter|entering|enters|entered|hitting|hits|jumps into|joining) (the )?(ncaa )?transfer portal|loses .{0,40} to (the )?transfer portal/i.test(
        text,
      );
    if (!entering || hits.length === 0) return { schools: named, from: null, to: null, portalMove: false };
    const from = hits[0].name;
    let to: string | null = null;
    const dest = /(commits? to|committed to|transfers? to|transferred to|lands at|landed at|heading to|headed to|picks|chooses) /i.exec(text);
    if (dest) {
      const after = hits.find((h) => h.start >= dest.index + dest[0].length - 1 && h.name !== from);
      const before = text.slice(Math.max(0, dest.index - 24), dest.index).toLowerCase();
      const hedged = /potential|possible|could|would|might|rumor|\?/.test(before) || /potential|possible|landing spot/i.test(text);
      if (after && !hedged) to = after.name;
    }
    return { schools: named, from, to, portalMove: true };
  }

  if (item.tag === "COMMIT") {
    const verb = /(re-?commits?|commits?|committed|flips|pledged|pledges|signs) (to|with) /i.exec(text);
    if (verb) {
      const after = hits.find((h) => h.start >= verb.index + verb[0].length - 1);
      if (after) return { schools: [after.name], from: null, to: null, portalMove: false };
      return { schools: [], from: null, to: null, portalMove: false };
    }
    return { schools: named, from: null, to: null, portalMove: false };
  }

  return { schools: named, from: null, to: null, portalMove: false };
}

function SchoolBadge({ name, compact }: { name: string; compact?: boolean }) {
  const b = schoolBrand(name);
  return (
    <span className="school-badge">
      <span
        className={compact ? "school-abbr compact" : "school-abbr"}
        aria-hidden={compact ? true : undefined}
        title={name}
        style={{ background: b.bg, color: b.fg }}
      >
        {b.abbr}
      </span>
      {compact ? null : <span style={{ color: b.lightText, fontWeight: 800, fontSize: "14px", overflowWrap: "anywhere" }}>{name}</span>}
    </span>
  );
}

function TickerBadges({ item }: { item: TickerItem }) {
  const v = tickerVisual(item);
  if (item.tag === "PORTAL" && v.portalMove && v.from) {
    return (
      <>
        <SchoolBadge name={v.from} />
        <span aria-label="to" style={{ color: "#5c534c", fontWeight: 900, fontSize: "16px", lineHeight: 1 }}>
          →
        </span>
        {v.to ? (
          <SchoolBadge name={v.to} />
        ) : (
          <span className="unknown-badge" title="Destination not known yet">
            ?
          </span>
        )}
      </>
    );
  }
  return (
    <>
      {v.schools.map((s) => (
        <SchoolBadge key={s} name={s} />
      ))}
    </>
  );
}

function TickerRow({ r }: { r: TickerItem }) {
  return (
    <StackRow
      top={
        <>
          <span className="meta">{r.d}</span>
          <TagBadge tag={r.tag} />
          <TickerBadges item={r} />
          <a className="out-link" href={r.u} target="_blank" rel="noopener noreferrer">
            {r.s} ↗
          </a>
        </>
      }
      body={r.t}
    />
  );
}

function DepthRow({ slot, lead }: { slot: DepthSlot; lead?: string }) {
  return (
    <StackRow
      top={
        <>
          {lead ? <span className="meta">{lead}</span> : null}
          <span style={{ fontWeight: 800, color: ORANGE, minWidth: "44px" }}>{slot.pos}</span>
          <span style={{ fontWeight: 700, minWidth: 0 }}>{slot.starter}</span>
          <span style={{ color: slot.projected ? ORANGE : "#5c534c", fontWeight: 600, fontSize: "13px" }}>{slot.starterMeta}</span>
        </>
      }
      body={
        <span style={{ color: "#5c534c" }}>
          Backup: <span style={{ color: "#1f1a17", fontWeight: 600 }}>{slot.backup}</span> · {slot.backupMeta}
        </span>
      }
    />
  );
}

function WinsChart({ seasons }: { seasons: Season[] }) {
  const points = [...seasons].sort((a, b) => a.y - b.y).map((s) => ({ label: String(s.y).slice(2), value: s.w, year: s.y }));
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <div className="chart" role="img" aria-label="Texas wins per season from 2000 to 2026">
      {points.map((p) => (
        <div className="chart-col" key={p.year} title={`${p.year}: ${p.value} wins`}>
          <div className="chart-value">{p.value}</div>
          <div className="chart-bar" style={{ height: `${Math.max(8, (p.value / max) * 130)}px` }} />
          <div className="chart-label">{p.label}</div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [live, setLive] = useState<LiveData | null>(null);
  const [loadError, setLoadError] = useState<string>("");
  const [tab, setTab] = useState<MainTab>("news");
  const [globalQuery, setGlobalQuery] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<string>("2026");
  const [archiveFilter, setArchiveFilter] = useState<string>("all");
  const [oppFilter, setOppFilter] = useState<string>("");
  const [newsSource, setNewsSource] = useState<string>("all");
  const [classicFilter, setClassicFilter] = useState<string>("all");
  const [recScope, setRecScope] = useState<string>("texas");
  const [recTag, setRecTag] = useState<string>("all");
  const [selectedSchool, setSelectedSchool] = useState<string>("");
  const [depthYear, setDepthYear] = useState<"2026" | "2027" | "2028">("2026");
  const [depthUnit, setDepthUnit] = useState<"offense" | "defense" | "special">("offense");

  useEffect(() => {
    loadLiveData()
      .then(setLive)
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : "Could not load live data"));
  }, []);

  const seasons = useMemo(() => {
    if (!live) return ARCHIVE_SEASONS;
    return [live.currentSeason, ...ARCHIVE_SEASONS.filter((s) => s.y !== live.currentSeason.y)];
  }, [live]);

  const newsFeed = live?.news ?? [];
  const injuryFeed = live?.injuries ?? [];
  const recruitingTicker = live?.recruiting ?? [];

  const tickerMatches = (item: TickerItem, scope: string, tag: string, school: string): boolean => {
    if (scope === "texas" && !item.tx) return false;
    if (tag !== "all" && item.tag !== tag) return false;
    if (school && !item.sc.includes(school) && !findSchoolsInText(item.t).some((h) => h.name === school)) return false;
    return true;
  };

  const pickSchool = (school: string) => {
    if (selectedSchool === school) {
      setSelectedSchool("");
      return;
    }
    setSelectedSchool(school);
    let scope = recScope;
    let tag = recTag;
    if (!recruitingTicker.some((item) => tickerMatches(item, scope, tag, school))) {
      if (scope === "texas" && recruitingTicker.some((item) => tickerMatches(item, "all", tag, school))) {
        scope = "all";
      } else {
        scope = "all";
        tag = "all";
      }
      setRecScope(scope);
      setRecTag(tag);
    }
  };

  const changeRecScope = (v: string) => {
    setRecScope(v);
    if (selectedSchool && !recruitingTicker.some((item) => tickerMatches(item, v, recTag, selectedSchool))) {
      if (recruitingTicker.some((item) => tickerMatches(item, v, "all", selectedSchool))) setRecTag("all");
      else setSelectedSchool("");
    }
  };

  const changeRecTag = (v: string) => {
    setRecTag(v);
    if (selectedSchool && !recruitingTicker.some((item) => tickerMatches(item, recScope, v, selectedSchool))) {
      if (recruitingTicker.some((item) => tickerMatches(item, "all", v, selectedSchool))) setRecScope("all");
      else setSelectedSchool("");
    }
  };

  const totals = useMemo(() => {
    let w = 0;
    let l = 0;
    let games = 0;
    let bowlW = 0;
    let bowlL = 0;
    for (const s of seasons) {
      w += s.w;
      l += s.l;
      games += s.g.length;
      for (const g of s.g) {
        if (isBowlOrPostseason(g)) {
          if (g.r === "W") bowlW++;
          else if (g.r === "L") bowlL++;
        }
      }
    }
    return { w, l, games, bowlW, bowlL, seasons: seasons.length };
  }, [seasons]);

  const currentSeason = seasons.find((s) => s.y === 2026) || seasons[0];

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return null;

    const matchedGames: { year: number; g: Game }[] = [];
    for (const s of seasons) {
      for (const g of s.g) {
        const hay = `${s.y} ${g.o} ${g.of} ${g.n} ${g.d}`.toLowerCase();
        if (hay.includes(q)) matchedGames.push({ year: s.y, g });
      }
    }

    const matchedClassics = CLASSIC_GAMES.filter((c) => `${c.year} ${c.matchup} ${c.blurb} ${c.score}`.toLowerCase().includes(q));
    const matchedNews = newsFeed.filter((n) => `${n.t} ${n.s}`.toLowerCase().includes(q));
    const matchedTicker = recruitingTicker.filter((r) => `${r.t} ${r.tag} ${r.sc.join(" ")} ${r.s}`.toLowerCase().includes(q));

    const matchedPlayers: { year: string; unit: string; slot: DepthSlot }[] = [];
    for (const yr of ["2026", "2027", "2028"] as const) {
      for (const unit of ["offense", "defense", "special"] as const) {
        for (const slot of DEPTH_CHARTS[yr][unit]) {
          const hay = `${slot.pos} ${slot.starter} ${slot.backup} ${slot.starterMeta} ${slot.backupMeta}`.toLowerCase();
          if (hay.includes(q)) matchedPlayers.push({ year: yr, unit, slot });
        }
      }
    }

    return {
      games: matchedGames.slice(0, 12),
      totalGames: matchedGames.length,
      classics: matchedClassics,
      news: matchedNews.slice(0, 8),
      ticker: matchedTicker.slice(0, 8),
      players: matchedPlayers.slice(0, 10),
    };
  }, [globalQuery, seasons, newsFeed, recruitingTicker]);

  const archiveScope = useMemo(() => {
    const oq = oppFilter.trim().toLowerCase();
    const out: { year: number; g: Game }[] = [];
    const list = selectedYear === "all" ? seasons : seasons.filter((s) => String(s.y) === selectedYear);
    for (const s of list) {
      for (const g of s.g) {
        if (oq && !`${g.o} ${g.of} ${g.n}`.toLowerCase().includes(oq)) continue;
        out.push({ year: s.y, g });
      }
    }
    return out;
  }, [selectedYear, oppFilter, seasons]);

  const archiveFilterOptions = useMemo(() => {
    const opts = [
      { value: "all", label: "All Games", count: archiveScope.length },
      { value: "wins", label: "Wins", count: archiveScope.filter(({ g }) => g.r === "W").length },
      { value: "losses", label: "Losses", count: archiveScope.filter(({ g }) => g.r === "L").length },
      { value: "bowls", label: "Bowls & CFP", count: archiveScope.filter(({ g }) => isBowlOrPostseason(g)).length },
      { value: "ou", label: "Red River (OU)", count: archiveScope.filter(({ g }) => isRedRiver(g)).length },
    ];
    return opts.filter((o) => o.count > 0);
  }, [archiveScope]);

  const activeArchiveFilter = archiveFilterOptions.some((o) => o.value === archiveFilter) ? archiveFilter : "all";

  const archiveRows = useMemo(() => {
    return archiveScope.filter(({ g }) => {
      if (activeArchiveFilter === "wins" && g.r !== "W") return false;
      if (activeArchiveFilter === "losses" && g.r !== "L") return false;
      if (activeArchiveFilter === "bowls" && !isBowlOrPostseason(g)) return false;
      if (activeArchiveFilter === "ou" && !isRedRiver(g)) return false;
      return true;
    });
  }, [archiveScope, activeArchiveFilter]);

  const activeSeasonObj = useMemo(
    () => (selectedYear === "all" ? null : seasons.find((s) => String(s.y) === selectedYear) || null),
    [selectedYear, seasons],
  );

  const hotSchools = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of recruitingTicker) {
      const schools = item.sc.length ? item.sc : findSchoolsInText(item.t).map((h) => h.name);
      for (const sc of schools) counts[sc] = (counts[sc] || 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [recruitingTicker]);

  const recTagOptions = useMemo(() => {
    const opts = [
      { value: "all", label: "All" },
      { value: "COMMIT", label: "Commits", count: recruitingTicker.filter((x) => tickerMatches(x, recScope, "COMMIT", selectedSchool)).length },
      { value: "FINALISTS", label: "Finalists", count: recruitingTicker.filter((x) => tickerMatches(x, recScope, "FINALISTS", selectedSchool)).length },
      { value: "PORTAL", label: "Portal", count: recruitingTicker.filter((x) => tickerMatches(x, recScope, "PORTAL", selectedSchool)).length },
    ];
    return opts.filter((opt) => opt.value === "all" || (opt.count ?? 0) > 0);
  }, [recruitingTicker, recScope, selectedSchool]);

  const activeRecTag = recTagOptions.some((o) => o.value === recTag) ? recTag : "all";

  const filteredTicker = useMemo(() => {
    return recruitingTicker.filter((item) => tickerMatches(item, recScope, activeRecTag, selectedSchool));
  }, [recScope, activeRecTag, selectedSchool, recruitingTicker]);

  const newsSourceOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const n of newsFeed) counts[n.s] = (counts[n.s] || 0) + 1;
    return [
      { value: "all", label: "All Sources", count: newsFeed.length },
      ...Object.keys(counts)
        .filter((s) => counts[s] > 0)
        .map((s) => ({ value: s, label: s, count: counts[s] })),
    ];
  }, [newsFeed]);

  const activeNewsSource = newsSourceOptions.some((o) => o.value === newsSource) ? newsSource : "all";
  const filteredNews = useMemo(() => {
    if (activeNewsSource === "all") return newsFeed;
    return newsFeed.filter((n) => n.s === activeNewsSource);
  }, [activeNewsSource, newsFeed]);

  const filteredClassics = useMemo(() => {
    if (classicFilter === "all") return CLASSIC_GAMES;
    return CLASSIC_GAMES.filter((c) => c.category === classicFilter);
  }, [classicFilter]);

  const qEncoded = encodeURIComponent(globalQuery.trim() || "Texas Longhorns football");
  const lastUpdatedText = live ? live.lastUpdatedLabel || formatCentral(live.lastUpdated) : "";
  const nextGameLabel =
    live?.nextGame?.label ||
    (currentSeason
      ? `Next up: Texas · ${currentSeason.y} season`
      : "Next up: Texas Longhorns");

  if (!live && !loadError) {
    return (
      <div className="app">
        <div className="status">Loading Texas Football Hub…</div>
      </div>
    );
  }

  if (!live) {
    return (
      <div className="app">
        <div className="callout">
          <strong>Could not load live data</strong>
          {loadError}. Historical archive, classics, and depth charts still work after a refresh of this page.
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <section className="section">
        <div className="hero">
          <div className="kicker">Texas Longhorns Football</div>
          <h1>
            Longhorn Land
            <img
              className="hero-logo"
              src={`${import.meta.env.BASE_URL}longhorn-land-logo.jpg`}
              alt=""
              width={48}
              height={48}
            />
          </h1>
          <div className="hero-copy">
            News, Orangebloods headlines, every Texas game since 2000, classic college football replays, recruiting and portal moves, and projected
            depth charts — all in one place.
          </div>
          <div className="hero-pills">
            <div className="hero-pill">
              <strong>
                {currentSeason.w}–{currentSeason.l}
              </strong>
              <span>2026 Season</span>
            </div>
            <div className="hero-pill">
              <strong>
                {totals.w}–{totals.l}
              </strong>
              <span>Record Since 2000</span>
            </div>
            <div className="hero-pill">
              <strong>{totals.games}</strong>
              <span>Games in Archive</span>
            </div>
            <div className="hero-pill">
              <strong>
                {totals.bowlW}–{totals.bowlL}
              </strong>
              <span>Bowls & CFP</span>
            </div>
          </div>
          <div className="hero-next">Next up: {nextGameLabel.replace(/^Next up:\s*/i, "")}</div>
          <div className="hero-updated">Last updated: {lastUpdatedText}</div>
        </div>
      </section>

      <section className="section">
        <SectionTitle title="Quick Search" caption="Search every game, classic, headline, recruiting update, and depth chart player on this page." />
        <div className="field">
          <label htmlFor="quick-search">Search Texas games, classics, news, recruiting, or depth chart players</label>
          <input
            id="quick-search"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Try: Arch Manning, Rose Bowl, Nebraska, 2005, Easton Royal, portal..."
          />
        </div>
        <div className="link-row" style={{ marginTop: 10 }}>
          <a
            className="primary-btn"
            href={`https://www.google.com/search?q=${encodeURIComponent(globalQuery.trim() ? "Texas Longhorns football " + globalQuery.trim() : "Texas Longhorns football")}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Google (Texas Football) ↗
          </a>
          <a className="link-btn" href="https://forums.orangebloods.com/index.php?forums/inside-the-40-acres.24/" target="_blank" rel="noopener noreferrer">
            Orangebloods · Inside the 40 Acres ↗
          </a>
          <a className="link-btn" href={`https://www.espn.com/search/_/q/${qEncoded}`} target="_blank" rel="noopener noreferrer">
            ESPN Texas ↗
          </a>
          <a
            className="link-btn"
            href={`https://www.youtube.com/results?search_query=${encodeURIComponent(globalQuery.trim() ? globalQuery.trim() + " full game" : "Texas Longhorns football full game")}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            YouTube Full Games ↗
          </a>
        </div>

        {searchResults && (
          <div style={{ marginTop: 16 }}>
            <div className="callout">
              <strong>Instant matches for "{globalQuery.trim()}"</strong>
              Found {searchResults.totalGames} archive games, {searchResults.classics.length} classics, {searchResults.news.length} news headlines,{" "}
              {searchResults.ticker.length} recruiting/portal items, and {searchResults.players.length} depth chart entries.
            </div>

            {searchResults.games.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Archive Games ({searchResults.totalGames})</div>
                <StackList>
                  {searchResults.games.map(({ year, g }) => (
                    <GameRow key={`${year}-${g.d}-${g.o}`} year={year} g={g} />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.classics.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Classic Games ({searchResults.classics.length})</div>
                <StackList>
                  {searchResults.classics.map((c, i) => (
                    <ClassicRow key={`${c.date}-${i}`} c={c} />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.players.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Depth Chart Matches</div>
                <StackList>
                  {searchResults.players.map((p, i) => (
                    <DepthRow key={`${p.year}-${p.unit}-${p.slot.pos}-${i}`} slot={p.slot} lead={`${p.year} · ${p.unit.toUpperCase()}`} />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.ticker.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Recruiting & Portal Matches</div>
                <StackList>
                  {searchResults.ticker.map((r, i) => (
                    <TickerRow key={`${r.d}-${i}`} r={r} />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.news.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">News Matches</div>
                <StackList>
                  {searchResults.news.map((n, i) => (
                    <NewsRow key={`${n.d}-${i}`} n={n} />
                  ))}
                </StackList>
              </div>
            )}
          </div>
        )}
      </section>

      <section className="section">
        <TabBar<MainTab>
          size="main"
          label="Texas Football Hub sections"
          value={tab}
          onChange={(v: MainTab) => setTab(v)}
          options={[
            { value: "news", label: "News & Injuries", count: newsFeed.length },
            { value: "archive", label: "2000–2026 Archive", count: totals.games },
            { value: "classics", label: "Classic Games", count: CLASSIC_GAMES.length },
            { value: "recruiting", label: "Recruiting & Portal", count: recruitingTicker.length },
            { value: "depth", label: "Depth Charts (26–28)" },
          ]}
        />
      </section>

      {tab === "news" && (
        <>
          <section className="section">
            <SectionTitle
              title="Injury & Availability Report"
              caption="Official SEC availability reports publish Wed–Sat during conference play; postseason updates come from beat reports."
            />
            <div className="callout">
              <strong>Latest Texas Injury & Playoff Availability Headlines</strong>
              No. 5 Texas defeated No. 12 Boise State 44–18 in the CFP First Round and advances to the CFP Quarterfinal at the Rose Bowl vs. Wake
              Forest on Friday, Jan 1, 2027 at 7:00 PM CT on ESPN. Tap any beat update below for details.
            </div>
            <div style={{ marginTop: 12 }}>
              <StackList>
                {injuryFeed.map((item, i) => (
                  <NewsRow key={`${item.d}-${i}`} n={item} />
                ))}
              </StackList>
            </div>
          </section>

          <section className="section">
            <SectionTitle
              title="Longhorns News & Headlines"
              caption="Free Texas football headlines — tap the burnt-orange button above to jump straight into Inside the 40 Acres."
            />
            <div className="link-row" style={{ marginBottom: 14 }}>
              <a className="primary-btn" href="https://forums.orangebloods.com/index.php?forums/inside-the-40-acres.24/" target="_blank" rel="noopener noreferrer">
                Orangebloods · Inside the 40 Acres ↗
              </a>
              <a className="link-btn" href="https://www.espn.com/college-football/team/_/id/251/texas-longhorns" target="_blank" rel="noopener noreferrer">
                ESPN Texas ↗
              </a>
              <a className="link-btn" href="https://www.burntorangenation.com/" target="_blank" rel="noopener noreferrer">
                Burnt Orange Nation ↗
              </a>
            </div>
            <TabBar label="News source" value={activeNewsSource} onChange={(v: string) => setNewsSource(v)} options={newsSourceOptions} />
            <div style={{ marginTop: 12 }}>
              <StackList>
                {filteredNews.map((item: NewsItem, i: number) => (
                  <NewsRow key={`${item.d}-${i}`} n={item} sourceOrange={item.ob} />
                ))}
              </StackList>
            </div>
          </section>
        </>
      )}

      {tab === "archive" && (
        <>
          <section className="section">
            <SectionTitle title="2000–2026 Texas Longhorns Archive" caption="Complete regular-season, conference title, bowl, and CFP game log sourced from ESPN." />
            <p>
              Every Texas Longhorns football game from the 2000 season through the 2026 CFP First Round win over Boise State, with one-click YouTube
              full-game links on every matchup.
            </p>
            <div className="metrics">
              <div className="metric">
                <strong>{totals.seasons}</strong>
                <span>Seasons (2000–2026)</span>
              </div>
              <div className="metric">
                <strong>{totals.games}</strong>
                <span>Total Games</span>
              </div>
              <div className="metric">
                <strong>
                  {totals.w}–{totals.l}
                </strong>
                <span>Overall Record</span>
              </div>
              <div className="metric">
                <strong>
                  {totals.bowlW}–{totals.bowlL}
                </strong>
                <span>Bowl & CFP Record</span>
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <div className="sub-label">Wins per season</div>
              <WinsChart seasons={seasons} />
            </div>
          </section>

          <section className="section">
            <SectionTitle title="Season & Game Explorer" />
            <div className="grid-2">
              <div className="field">
                <label htmlFor="season-select">Season</label>
                <select id="season-select" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)}>
                  <option value="all">All Seasons (2000–2026)</option>
                  {seasons.map((s) => (
                    <option key={s.y} value={String(s.y)}>
                      {s.y} ({s.w}–{s.l} · {coachForYear(s.y)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="opp-filter">Filter by Opponent or Bowl</label>
                <input
                  id="opp-filter"
                  value={oppFilter}
                  onChange={(e) => setOppFilter(e.target.value)}
                  placeholder="e.g. Oklahoma, Alabama, Rose Bowl..."
                />
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <TabBar label="Game filter" value={activeArchiveFilter} onChange={(v: string) => setArchiveFilter(v)} options={archiveFilterOptions} />
            </div>
            {activeSeasonObj && (
              <div className="callout" style={{ marginTop: 12 }}>
                <strong>
                  {activeSeasonObj.y} Texas Longhorns · {activeSeasonObj.w}–{activeSeasonObj.l}
                </strong>
                Head Coach: {coachForYear(activeSeasonObj.y)} · {activeSeasonObj.g.length} scheduled games shown ({archiveRows.length} matching current
                filter).
              </div>
            )}
            <div style={{ marginTop: 12 }}>
              <StackList>
                {archiveRows.map(({ year, g }) => (
                  <GameRow key={`${year}-${g.d}-${g.o}`} year={year} g={g} showSite />
                ))}
              </StackList>
            </div>
          </section>
        </>
      )}

      {tab === "classics" && (
        <section className="section">
          <SectionTitle
            title="1990–2015 Classic CFB Watch Room"
            caption="Curated offseason replays — Texas classics plus prime 1990s Nebraska and iconic college football games."
          />
          <TabBar
            label="Classic game filter"
            value={classicFilter}
            onChange={(v: string) => setClassicFilter(v)}
            options={[
              { value: "all", label: "All Classics", count: CLASSIC_GAMES.length },
              { value: "texas", label: "Texas Classics" },
              { value: "nebraska90s", label: "Prime Nebraska & 90s" },
              { value: "2000s", label: "2000s" },
              { value: "2010s", label: "2010–2015" },
            ]}
          />
          <div style={{ marginTop: 14 }}>
            <StackList>
              {filteredClassics.map((c, i) => (
                <ClassicRow key={`${c.date}-${i}`} c={c} />
              ))}
            </StackList>
          </div>
        </section>
      )}

      {tab === "recruiting" && (
        <section className="section">
          <SectionTitle
            title="Recruiting & Transfer Portal Ticker"
            caption="Graphics-free text feed of On3, 247Sports, and Rivals commitments, finalist lists, and portal entries."
          />
          <div className="sub-label">Hot Schools in Current Feed · tap a school to filter</div>
          <div className="chip-row" style={{ marginBottom: 14 }}>
            <button type="button" className={selectedSchool === "" ? "chip active" : "chip"} aria-pressed={selectedSchool === ""} onClick={() => setSelectedSchool("")}>
              All Schools
            </button>
            {hotSchools.map(([school, count]) => {
              const active = selectedSchool === school;
              return (
                <button key={school} type="button" className={active ? "chip active" : "chip"} aria-pressed={active} onClick={() => pickSchool(school)}>
                  <SchoolBadge name={school} compact />
                  <span>
                    {school} ({count})
                  </span>
                </button>
              );
            })}
          </div>
          <div className="link-row" style={{ marginBottom: 14 }}>
            <TabBar
              label="Recruiting scope"
              value={recScope}
              onChange={(v: string) => changeRecScope(v)}
              options={[
                { value: "texas", label: "Texas Only", count: recruitingTicker.filter((x) => x.tx).length },
                { value: "all", label: "All CFB", count: recruitingTicker.length },
              ]}
            />
            <TabBar label="Recruiting type" value={activeRecTag} onChange={(v: string) => changeRecTag(v)} options={recTagOptions} />
          </div>
          {filteredTicker.length === 0 ? (
            <div className="callout">No recruiting or portal items match the current filters. Try All CFB or clear the school chip.</div>
          ) : (
            <StackList>
              {filteredTicker.map((item, i) => (
                <TickerRow key={`${item.d}-${i}`} r={item} />
              ))}
            </StackList>
          )}
        </section>
      )}

      {tab === "depth" && (
        <>
          <section className="section">
            <SectionTitle
              title="Texas Depth Charts & Projected Future Lineups"
              caption="Current 2026 lineup from the live ESPN roster; 2027 and 2028 project returning eligibility plus verified 2027 commits."
            />
            <div className="link-row" style={{ marginBottom: 14 }}>
              <TabBar<"2026" | "2027" | "2028">
                label="Depth chart season"
                value={depthYear}
                onChange={(v: "2026" | "2027" | "2028") => setDepthYear(v)}
                options={[
                  { value: "2026", label: "Current (2026)" },
                  { value: "2027", label: "2027 Projected" },
                  { value: "2028", label: "2028 Projected" },
                ]}
              />
              <TabBar<"offense" | "defense" | "special">
                label="Depth chart unit"
                value={depthUnit}
                onChange={(v: "offense" | "defense" | "special") => setDepthUnit(v)}
                options={[
                  { value: "offense", label: "Offense" },
                  { value: "defense", label: "Defense" },
                  { value: "special", label: "Special Teams" },
                ]}
              />
            </div>
            {depthYear !== "2026" && (
              <div className="callout" style={{ marginBottom: 12 }}>
                <strong>{depthYear} Projected Lineup</strong>
                Projects graduating seniors off the 2026 ESPN roster, advances returning underclassmen (FR→SO→JR→SR), and slots verified 2027 Texas
                recruiting commits (including 5★+ WR Easton Royal, 5★ IOL Ismael Camara, and 4★ playmakers). Subject to NFL early declarations and
                transfer portal moves.
              </div>
            )}
            <StackList>
              {DEPTH_CHARTS[depthYear][depthUnit].map((slot, i) => (
                <DepthRow key={`${slot.pos}-${i}`} slot={slot} />
              ))}
            </StackList>
          </section>

          <section className="section">
            <SectionTitle
              title="Verified 2027 Texas Recruiting Class Commits"
              caption="Key incoming Longhorns commitments factored into the 2027 and 2028 projected depth charts (via On3)."
            />
            <StackList>
              {COMMITS_2027.map((c) => (
                <StackRow
                  key={c.name}
                  top={
                    <>
                      <span style={{ fontWeight: 800, color: ORANGE, minWidth: "44px" }}>{c.pos}</span>
                      <span style={{ fontWeight: 700 }}>{c.name}</span>
                      <span className={c.rating.startsWith("5★") ? "rating five" : "rating"}>{c.rating}</span>
                    </>
                  }
                  body={c.note}
                />
              ))}
            </StackList>
          </section>
        </>
      )}

      <p className="footer-note">
        Sources: ESPN College Football API (Texas Team #251), Google News RSS, On3, 247Sports, and Burnt Orange Nation public headlines. Last updated{" "}
        {lastUpdatedText}.
      </p>
      <div className="back-top">
        <button type="button" className="primary-btn" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          Back to top
        </button>
      </div>
    </div>
  );
}
