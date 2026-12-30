import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ALL_AWARD_GROUPS,
  ARCHIVE_SEASONS,
  BASEBALL_STATIC,
  CFP_BRACKET,
  CLASSIC_GAMES,
  COMMITS_2027,
  CONFERENCE_HONOR_COUNT,
  DEPTH_CHARTS,
  DRAFT_HORNS,
  HIGHLIGHT_VIDEOS,
  NATIONAL_AWARDS,
  NATIONAL_TROPHY_COUNT,
  NFL_HORNS,
  SCHOOL_BRANDS,
  TEAM_TITLE_COUNT,
  TEAM_TITLES,
  TV_GAMES,
  loadLiveData,
} from "./data/load";
import HighlightsQueue from "./HighlightsQueue";
import FanPanels from "./FanPanels";
import { BaseballPanel, BasketballPanel } from "./SportPanels";
import type {
  AwardGroup,
  AwardWin,
  BracketGame,
  BracketTeam,
  ClassicGame,
  DepthSlot,
  DraftHorn,
  Game,
  LiveData,
  NewsItem,
  ProHorn,
  SchoolBrand,
  Season,
  SportTitles,
  TeamTitle,
  TickerItem,
  TvGame,
} from "./types";

const GamedayApp = lazy(() => import("./gameday/GamedayApp"));
const ReplayApp = lazy(() => import("./replay/ReplayApp"));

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

function boxScoreUrl(g: Game): string {
  const opponent = (g.of || g.o).trim();
  return "https://www.google.com/search?q=" + encodeURIComponent(`Texas Longhorns vs ${opponent} ${g.d} ESPN box score`);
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

type MainTab = "home" | "news" | "archive" | "classics" | "recruiting" | "depth" | "tv" | "pro" | "awards" | "basketball" | "baseball";

function inAwardEra(year: number, era: string): boolean {
  if (era === "70s") return year >= 1970 && year <= 1989;
  if (era === "90s") return year >= 1990 && year <= 2009;
  if (era === "10s") return year >= 2010;
  return true;
}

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

function GameRow({ year, g, showSite, replayId, onReplay }: { year: number; g: Game; showSite?: boolean; replayId?: string; onReplay?: (id: string) => void }) {
  const site = g.l === "H" ? "Home" : g.l === "A" ? "Away" : "Neutral";
  const prefix = g.l === "A" ? "@ " : g.l === "N" ? "vs " : "";
  return (
    <div className="stack-row game-row">
      <span className="meta game-date">
        {year} · {g.d}
      </span>
      <div className="game-info">
        <span className="game-opp">
          {prefix}
          {g.or ? `#${g.or} ` : ""}
          {g.o}
          {g.tr ? <span className="game-rank"> (TX #{g.tr})</span> : null}
        </span>
        {showSite ? <span className="meta">{site}</span> : null}
        {extraGameNote(g) ? <span className="pill orange">{extraGameNote(g)}</span> : null}
        <ResultBadge r={g.r} />
        {scoreLabel(g) ? <span className="game-score">{scoreLabel(g)}</span> : null}
      </div>
      <span className="row-actions">
        {replayId && onReplay ? (
          <button type="button" className="link-btn" onClick={() => onReplay(replayId)}>
            Watch Replay
          </button>
        ) : null}
        <a className="out-link" href={ytGameUrl(g.o, year)} target="_blank" rel="noopener noreferrer">
          Watch ↗
        </a>
        <a className="out-link" href={boxScoreUrl(g)} target="_blank" rel="noopener noreferrer">
          Box Score ↗
        </a>
      </span>
    </div>
  );
}

function ClassicRow({ c, replayId, onReplay }: { c: ClassicGame; replayId?: string; onReplay?: (id: string) => void }) {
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
          {replayId && onReplay ? (
            <button type="button" className="link-btn" onClick={() => onReplay(replayId)}>
              Watch Replay
            </button>
          ) : null}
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
        <span aria-label="to" style={{ color: "#d2c3b6", fontWeight: 900, fontSize: "16px", lineHeight: 1 }}>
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

function TvTeam({ name, rank }: { name: string; rank: number | null }) {
  if (/winner/i.test(name)) {
    return <span className="tv-placeholder">{name}</span>;
  }
  return (
    <span className="tv-team">
      {rank ? <span className="meta">#{rank}</span> : null}
      <SchoolBadge name={name} />
    </span>
  );
}

function TvGameRow({ g }: { g: TvGame }) {
  const texas = g.a === "Texas" || g.h === "Texas";
  return (
    <div className={texas ? "tv-game texas" : "tv-game"}>
      <div className="stack-top">
        <span style={{ fontWeight: 800, whiteSpace: "nowrap", minWidth: "74px" }}>{g.t} CT</span>
        <span className="tv-pill">{g.tv}</span>
        <span className="meta">{g.bowl}</span>
      </div>
      <div className="stack-top" style={{ marginTop: 8 }}>
        <TvTeam name={g.a} rank={g.ar} />
        <span className="meta">vs</span>
        <TvTeam name={g.h} rank={g.hr} />
      </div>
      <div className="stack-top" style={{ marginTop: 8 }}>
        <span className={g.line !== "Line TBD" ? "pill orange" : "pill"}>{g.line}</span>
        {g.ou ? <span className="pill">O/U {g.ou}</span> : null}
        <a className="out-link" href={`https://www.espn.com/college-football/scoreboard/_/date/${g.d.replace(/-/g, "")}`} target="_blank" rel="noopener noreferrer">
          Stats & Box Score ↗
        </a>
      </div>
    </div>
  );
}

function ProRow({ pos, name, tag, note, href }: { pos: string; name: string; tag: string; note: string; href: string }) {
  return (
    <StackRow
      top={
        <>
          <span style={{ fontWeight: 800, color: ORANGE, minWidth: "44px" }}>{pos}</span>
          <span style={{ fontWeight: 800 }}>{name}</span>
          <span className="pill">{tag}</span>
          <a className="out-link" href={href} target="_blank" rel="noopener noreferrer">
            News ↗
          </a>
        </>
      }
      body={<span style={{ color: "#d2c3b6" }}>{note}</span>}
    />
  );
}

function AwardSection({ award, wins }: { award: AwardGroup; wins: AwardWin[] }) {
  return (
    <div className="award-block">
      <div className="award-head">
        <h3>{award.name}</h3>
        <span className="award-count">
          {wins.length} Texas {wins.length === 1 ? "winner" : "winners"}
        </span>
      </div>
      <div className="award-desc">{award.desc}</div>
      <StackList>
        {wins.map((w, i) => (
          <StackRow
            key={`${w.y}-${w.p}-${i}`}
            top={
              <>
                <span style={{ color: ORANGE, fontWeight: 900, minWidth: "44px" }}>{w.y}</span>
                <span style={{ fontWeight: 800 }}>{w.p}</span>
                <span className="pill">{w.pos}</span>
                {w.n ? <span className="pill orange">{w.n}</span> : null}
                <a
                  className="out-link"
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${w.p} Texas ${w.y} highlights`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Highlights ↗
                </a>
              </>
            }
          />
        ))}
      </StackList>
    </div>
  );
}

function SportTitleSection({ sport, titles }: { sport: string; titles: TeamTitle[] }) {
  return (
    <div className="award-block">
      <div className="award-head">
        <h3>{sport}</h3>
        <span className="award-count">
          {titles.length} {titles.length === 1 ? "title" : "titles"}
        </span>
      </div>
      <div className="title-pills">
        {titles.map((t, i) => (
          <span className="title-pill" key={`${t.y}-${i}`}>
            {t.y}
            {t.n ? <span>{t.n}</span> : null}
          </span>
        ))}
      </div>
    </div>
  );
}

function BracketTeamLine({ t, winner, done }: { t: BracketTeam; winner: boolean; done: boolean }) {
  const placeholder = /winner/i.test(t.name);
  return (
    <div className="bracket-team">
      <span className={winner ? "bracket-seed win" : "bracket-seed"}>{t.seed ?? ""}</span>
      {placeholder ? <span className="tv-placeholder">{t.name}</span> : <SchoolBadge name={t.name} />}
      {done && t.score !== null ? <span className={winner ? "bracket-score win" : "bracket-score"}>{t.score}</span> : null}
    </div>
  );
}

function BracketCard({ g, selected, onSelect }: { g: BracketGame; selected: boolean; onSelect: (id: string) => void }) {
  const aWin = g.final && g.a.score !== null && g.b.score !== null && g.a.score > g.b.score;
  const bWin = g.final && g.a.score !== null && g.b.score !== null && g.b.score > g.a.score;
  const texas = g.a.name === "Texas" || g.b.name === "Texas";
  const cls = ["bracket-card", selected ? "selected" : "", texas ? "texas" : ""].filter(Boolean).join(" ");
  return (
    <button type="button" aria-pressed={selected} onClick={() => onSelect(g.id)} className={cls}>
      <div className="bracket-card-label">
        {g.bowl}
        {g.final ? " · Final" : ""}
      </div>
      <BracketTeamLine t={g.a} winner={aWin} done={g.final} />
      <BracketTeamLine t={g.b} winner={bWin} done={g.final} />
      {!g.final ? (
        <div className="bracket-meta">
          <span>{g.date}</span>
          <span>{g.time}</span>
          <span className="tv-name">{g.tv}</span>
        </div>
      ) : (
        <div className="bracket-meta">{g.date}</div>
      )}
    </button>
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
          <span style={{ color: slot.projected ? ORANGE : "#d2c3b6", fontWeight: 600, fontSize: "15px" }}>{slot.starterMeta}</span>
        </>
      }
      body={
        <span style={{ color: "#d2c3b6" }}>
          Backup: <span style={{ color: "#f6efe8", fontWeight: 600 }}>{slot.backup}</span> · {slot.backupMeta}
        </span>
      }
    />
  );
}

function WinsChart({
  seasons,
  selectedYear,
  onSelectYear,
}: {
  seasons: Season[];
  selectedYear: string;
  onSelectYear: (year: string) => void;
}) {
  const points = [...seasons].sort((a, b) => a.y - b.y).map((s) => ({ label: String(s.y).slice(2), value: s.w, year: s.y }));
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <div className="chart" role="group" aria-label="Texas wins per season from 2000 to 2026">
      {points.map((p) => {
        const selected = selectedYear === String(p.year);
        return (
          <button
            type="button"
            className={selected ? "chart-col selected" : "chart-col"}
            key={p.year}
            title={`${p.year}: ${p.value} wins`}
            aria-pressed={selected}
            aria-label={`${p.year} season, ${p.value} wins. View games.`}
            onClick={() => onSelectYear(String(p.year))}
          >
            <span className="chart-value">{p.value}</span>
            <span className="chart-bar" style={{ height: `${Math.max(8, (p.value / max) * 130)}px` }} />
            <span className="chart-label">{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function App() {
  const [live, setLive] = useState<LiveData | null>(null);
  const [loadError, setLoadError] = useState<string>("");
  const [tab, setTab] = useState<MainTab>("home");
  const [globalQuery, setGlobalQuery] = useState<string>("");
  const [selectedYear, setSelectedYear] = useState<string>("2026");
  const [archiveFilter, setArchiveFilter] = useState<string>("all");
  const [oppFilter, setOppFilter] = useState<string>("");
  const [classicFilter, setClassicFilter] = useState<string>("all");
  const [classicView, setClassicView] = useState<"full" | "queue">("full");
  const [gamedayOpen, setGamedayOpen] = useState(false);
  const [replayOpen, setReplayOpen] = useState(false);
  const [replayId, setReplayId] = useState<string | undefined>(undefined);
  const [replayDates, setReplayDates] = useState<Record<string, string>>({});
  const [replayGames, setReplayGames] = useState<{ id: string; date: string; label: string; short: string; plays: number }[]>([]);
  const [recScope, setRecScope] = useState<string>("texas");
  const [recTag, setRecTag] = useState<string>("all");
  const [selectedSchool, setSelectedSchool] = useState<string>("");
  const [depthYear, setDepthYear] = useState<"2026" | "2027" | "2028">("2026");
  const [depthUnit, setDepthUnit] = useState<"offense" | "defense" | "special">("offense");
  const [tvFilter, setTvFilter] = useState<string>("all");
  const [showBracket, setShowBracket] = useState<boolean>(false);
  const [bracketGame, setBracketGame] = useState<string>("fr3");
  const [proFilter, setProFilter] = useState<string>("all");
  const [awardCat, setAwardCat] = useState<string>("all");
  const [awardEra, setAwardEra] = useState<string>("all");
  const explorerRef = useRef<HTMLElement | null>(null);

  function selectSeasonFromChart(year: string) {
    setSelectedYear(year);
    requestAnimationFrame(() => {
      explorerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/replays/index.json`)
      .then((r) => r.json())
      .then((rows: { id: string; date: string; label: string; short: string; plays: number }[]) => {
        const map: Record<string, string> = {};
        for (const row of rows) {
          if (!row.plays) continue;
          map[row.date] = row.id;
          const prev = new Date(`${row.date}T12:00:00Z`);
          prev.setUTCDate(prev.getUTCDate() - 1);
          const key = prev.toISOString().slice(0, 10);
          if (!map[key]) map[key] = row.id;
        }
        setReplayDates(map);
        setReplayGames(rows.filter((row) => row.plays));
      })
      .catch(() => undefined);
  }, []);

  function classicReplayId(c: ClassicGame) {
    const year = c.date.slice(-4);
    const hit = replayGames.find((g) => g.date.startsWith(year) && c.matchup.toLowerCase().includes(g.label.split(" ").pop()?.toLowerCase() || "___"));
    const loose = replayGames.find((g) => {
      const opp = c.matchup.toLowerCase();
      return (g.date.startsWith(year) || g.date.startsWith(String(Number(year) - 1)) || g.date.startsWith(String(Number(year) + 1))) && opp.split(" ").some((w) => w.length > 3 && g.label.toLowerCase().includes(w));
    });
    return hit?.id || loose?.id;
  }

  function openReplay(id?: string) {
    setReplayId(id);
    setReplayOpen(true);
  }

  function openTab(next: MainTab) {
    setTab(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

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
    const matchedHighlights = HIGHLIGHT_VIDEOS.filter((v) => `${v.title} ${v.source} ${v.year ?? ""} ${v.categories.join(" ")}`.toLowerCase().includes(q));
    const matchedHoops = (live?.basketball?.games ?? []).filter((g) => `${g.date} ${g.opponent} ${g.opponentFull} ${g.note}`.toLowerCase().includes(q));
    const matchedBaseball = (live?.baseball?.games ?? []).filter((g) => `${g.date} ${g.opponent} ${g.opponentFull} ${g.note}`.toLowerCase().includes(q));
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

    const matchedNfl = NFL_HORNS.filter((p) => `${p.name} ${p.pos} ${p.team} ${p.note}`.toLowerCase().includes(q));
    const matchedDraft = DRAFT_HORNS.filter((p) => `${p.name} ${p.pos} ${p.proj} ${p.rank}`.toLowerCase().includes(q));

    const matchedAwards: { award: string; w: AwardWin }[] = [];
    for (const a of ALL_AWARD_GROUPS) {
      for (const w of a.w) {
        if (`${a.name} ${w.y} ${w.p} ${w.pos} ${w.n ?? ""}`.toLowerCase().includes(q)) matchedAwards.push({ award: a.name, w });
      }
    }

    return {
      games: matchedGames.slice(0, 12),
      totalGames: matchedGames.length,
      classics: matchedClassics,
      highlights: matchedHighlights,
      hoops: matchedHoops.slice(0, 8),
      baseball: matchedBaseball.slice(0, 8),
      news: matchedNews.slice(0, 8),
      ticker: matchedTicker.slice(0, 8),
      players: matchedPlayers.slice(0, 10),
      nfl: matchedNfl.slice(0, 8),
      draft: matchedDraft.slice(0, 8),
      awards: matchedAwards.slice(0, 12),
      totalAwards: matchedAwards.length,
    };
  }, [globalQuery, seasons, newsFeed, recruitingTicker, live]);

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

  const filteredClassics = useMemo(() => {
    if (classicFilter === "all") return CLASSIC_GAMES;
    return CLASSIC_GAMES.filter((c) => c.category === classicFilter);
  }, [classicFilter]);

  const tvFilterOptions = useMemo(() => {
    return [
      { value: "all", label: "All Upcoming", count: TV_GAMES.length },
      { value: "cfp", label: "CFP Playoff", count: TV_GAMES.filter((g) => g.cfp).length },
      { value: "week", label: "This Week (Dec 21–26)", count: TV_GAMES.filter((g) => g.d <= "2026-12-26").length },
      { value: "ny", label: "New Year's Bowls", count: TV_GAMES.filter((g) => g.d >= "2026-12-31" && g.d <= "2027-01-02").length },
    ].filter((o) => o.count > 0);
  }, []);

  const filteredTvGames = useMemo(() => {
    return TV_GAMES.filter((g) => {
      if (tvFilter === "cfp") return g.cfp;
      if (tvFilter === "week") return g.d <= "2026-12-26";
      if (tvFilter === "ny") return g.d >= "2026-12-31" && g.d <= "2027-01-02";
      return true;
    });
  }, [tvFilter]);

  const tvDates = useMemo(() => {
    const dates: string[] = [];
    for (const g of filteredTvGames) if (!dates.includes(g.d)) dates.push(g.d);
    return dates;
  }, [filteredTvGames]);

  const selectedBracketGame = CFP_BRACKET.find((g) => g.id === bracketGame) ?? null;
  const bracketVisible = showBracket || tvFilter === "cfp";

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
      <header className="topbar">
        <a
          className="topbar-brand"
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            openTab("home");
          }}
        >
          <img src={`${import.meta.env.BASE_URL}longhorn-land-logo.jpg`} alt="" width={40} height={40} />
          Longhorn Land
        </a>
        <div className="topbar-meta">Updated {lastUpdatedText}</div>
      </header>
      <section className="section" id="top">
        <div className="hero replay-hero">
          <div className="kicker">Animated play-by-play</div>
          <h1>Watch the game again</h1>
          <div className="hero-copy">
            Real Texas plays, animated on a football field. Pick a game and watch it on the couch or the TV.
          </div>
          <div className="link-row" style={{ marginTop: 14 }}>
            <button type="button" className="primary-btn gameday-launch" onClick={() => openReplay("260040030")}>
              Watch the 2006 Rose Bowl
            </button>
            <button type="button" className="link-btn" onClick={() => openReplay()}>
              Choose a game
            </button>
            <button type="button" className="link-btn" onClick={() => setGamedayOpen(true)}>
              Walk the campus
            </button>
          </div>
          <div className="home-picks">
            {replayGames.slice(0, 6).map((g) => (
              <button key={g.id} type="button" className="home-pick" onClick={() => openReplay(g.id)}>
                <strong>{g.short}</strong>
                <span>{g.label}</span>
              </button>
            ))}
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
        <SectionTitle title="Quick Search" caption="Search every game, classic, highlight video, headline, recruiting update, depth chart player, Pro Horn, award winner, basketball game, and baseball game on this page." />
        <div className="field">
          <label htmlFor="quick-search">Search Texas games, classics, news, recruiting, depth chart players, Pro Horns, or award winners</label>
          <input
            id="quick-search"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="Try: Arch Manning, Rose Bowl, Nebraska, 2005, Ismael Camara, Heisman, Bijan..."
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
              Found {searchResults.totalGames} archive games, {searchResults.classics.length} classics, {searchResults.highlights.length} highlight videos, {searchResults.hoops.length} basketball games, {searchResults.baseball.length} baseball games, {searchResults.news.length} news headlines,{" "}
              {searchResults.ticker.length} recruiting/portal items, {searchResults.players.length} depth chart entries, {searchResults.nfl.length + searchResults.draft.length} Pro Horns, and{" "}
              {searchResults.totalAwards} award winners.
            </div>

            {searchResults.games.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Archive Games ({searchResults.totalGames})</div>
                <StackList>
                  {searchResults.games.map(({ year, g }) => (
                    <GameRow key={`${year}-${g.d}-${g.o}`} year={year} g={g} replayId={replayDates[g.d]} onReplay={openReplay} />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.classics.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Classic Games ({searchResults.classics.length})</div>
                <StackList>
                  {searchResults.classics.map((c, i) => (
                    <ClassicRow key={`${c.date}-${i}`} c={c} replayId={classicReplayId(c)} onReplay={openReplay} />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.hoops.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Basketball Games ({searchResults.hoops.length})</div>
                <StackList>
                  {searchResults.hoops.map((g) => (
                    <StackRow
                      key={g.id}
                      top={
                        <>
                          <span className="meta">{g.date}</span>
                          <span style={{ fontWeight: 700 }}>
                            Texas vs {g.opponent}
                          </span>
                          {g.texasScore !== null && g.oppScore !== null ? <span style={{ fontWeight: 800 }}>{g.texasScore}–{g.oppScore}</span> : <span className="pill">Upcoming</span>}
                        </>
                      }
                    />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.baseball.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Baseball Games ({searchResults.baseball.length})</div>
                <StackList>
                  {searchResults.baseball.map((g) => (
                    <StackRow
                      key={g.id}
                      top={
                        <>
                          <span className="meta">{g.date}</span>
                          <span style={{ fontWeight: 700 }}>
                            Texas vs {g.opponent}
                          </span>
                          {g.texasScore !== null && g.oppScore !== null ? <span style={{ fontWeight: 800 }}>{g.texasScore}–{g.oppScore}</span> : <span className="pill">Upcoming</span>}
                        </>
                      }
                    />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.highlights.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Top Plays & Highlights ({searchResults.highlights.length})</div>
                <StackList>
                  {searchResults.highlights.map((v) => (
                    <StackRow
                      key={v.id}
                      top={
                        <>
                          <span style={{ fontWeight: 700 }}>{v.title}</span>
                          <span className="pill">{v.source}</span>
                          {v.duration ? <span className="meta">{v.duration}</span> : null}
                          <a className="out-link" href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noopener noreferrer">
                            Open on YouTube ↗
                          </a>
                        </>
                      }
                    />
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

            {searchResults.nfl.length + searchResults.draft.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Pro Horns Matches</div>
                <StackList>
                  {searchResults.nfl.map((p: ProHorn) => (
                    <ProRow
                      key={`nfl-${p.name}`}
                      pos={p.pos}
                      name={p.name}
                      tag={p.team}
                      note={p.note}
                      href={`https://news.google.com/search?q=${encodeURIComponent(p.name + " " + p.team)}&hl=en-US&gl=US&ceid=US:en`}
                    />
                  ))}
                  {searchResults.draft.map((p: DraftHorn) => (
                    <ProRow
                      key={`draft-${p.name}`}
                      pos={p.pos}
                      name={p.name}
                      tag={p.proj}
                      note={`Consensus big board rank: #${p.rank} (NFL Mock Draft Database)`}
                      href={`https://news.google.com/search?q=${encodeURIComponent(p.name + " Texas NFL Draft 2027")}&hl=en-US&gl=US&ceid=US:en`}
                    />
                  ))}
                </StackList>
              </div>
            )}

            {searchResults.awards.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="sub-label">Award Winner Matches ({searchResults.totalAwards})</div>
                <StackList>
                  {searchResults.awards.map(({ award, w }, i) => (
                    <StackRow
                      key={`${award}-${w.y}-${w.p}-${i}`}
                      top={
                        <>
                          <span style={{ color: ORANGE, fontWeight: 900, minWidth: "44px" }}>{w.y}</span>
                          <span style={{ fontWeight: 800 }}>{w.p}</span>
                          <span className="pill">{w.pos}</span>
                          <span className="pill orange">{award}</span>
                        </>
                      }
                    />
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
          onChange={(v: MainTab) => openTab(v)}
          options={[
            { value: "home", label: "Home" },
            { value: "news", label: "News & Injuries", count: newsFeed.length },
            { value: "archive", label: "2000–2026 Archive", count: totals.games },
            { value: "classics", label: "Classic Games", count: CLASSIC_GAMES.length },
            { value: "recruiting", label: "Recruiting & Portal", count: recruitingTicker.length },
            { value: "depth", label: "Depth Charts (26–28)" },
            { value: "tv", label: "TV Schedule", count: TV_GAMES.length },
            { value: "pro", label: "Pro Horns", count: NFL_HORNS.length + DRAFT_HORNS.length },
            { value: "awards", label: "Award Winners", count: NATIONAL_TROPHY_COUNT },
            { value: "basketball", label: "Basketball" },
            { value: "baseball", label: "Baseball" },
          ]}
        />
      </section>

      {tab === "home" && (
        <>
        <FanPanels
          seasons={seasons}
          nextLabel={nextGameLabel.replace(/^Next up:\s*/i, "")}
          nextDate={live.nextGame?.date}
          nextTime={live.nextGame?.time}
          onOpenGameday={() => setGamedayOpen(true)}
        />
        <section className="section">
          <SectionTitle title="Today on the Forty Acres" caption="Tap a card to open that section. Everything stays one tap away." />
          <div className="dash-grid">
            <button type="button" className="dash-card" onClick={() => openTab("news")}>
              <strong>
                {currentSeason.w}–{currentSeason.l}
              </strong>
              <span>Football · 2026</span>
              <p>{nextGameLabel.replace(/^Next up:\s*/i, "")}</p>
            </button>
            <button type="button" className="dash-card" onClick={() => openTab("basketball")}>
              <strong>{live.basketball?.record || "Hoops"}</strong>
              <span>
                Basketball
                {live.basketball?.coachesRank ? ` · Coaches No. ${live.basketball.coachesRank}` : ""}
                {live.basketball?.apRank ? ` · AP No. ${live.basketball.apRank}` : ""}
              </span>
              <p>{live.basketball?.nextGameLabel || "Open the basketball tab for the full schedule."}</p>
            </button>
            <button type="button" className="dash-card" onClick={() => openTab("baseball")}>
              <strong>Feb 19</strong>
              <span>Baseball opener vs Clemson</span>
              <p>{live.baseball?.nextGameLabel || "2027 season preview, roster, and schedule."}</p>
            </button>
            <button type="button" className="dash-card" onClick={() => openTab("classics")}>
              <strong>TV Queue</strong>
              <span>Classic games & highlights</span>
              <p>Play Texas classics and iconic college football back-to-back on the TV.</p>
            </button>
          </div>
          <div className="callout" style={{ marginTop: 14 }}>
            <strong>Latest football headline</strong>
            {newsFeed[0]?.t || "Headlines refresh every evening from free public sources."}
          </div>
          <div className="portal-tiles">
            <button type="button" className="portal-tile" onClick={() => openTab("recruiting")}>
              <strong>{recruitingTicker.filter((x) => x.tag === "PORTAL").length}</strong>
              <span>Portal headlines</span>
            </button>
            <button type="button" className="portal-tile" onClick={() => openTab("recruiting")}>
              <strong>{recruitingTicker.filter((x) => x.tag === "COMMIT").length}</strong>
              <span>Commit headlines</span>
            </button>
            <button type="button" className="portal-tile" onClick={() => openTab("recruiting")}>
              <strong>{recruitingTicker.filter((x) => x.tx).length}</strong>
              <span>Texas recruiting items</span>
            </button>
            <button type="button" className="portal-tile" onClick={() => openTab("archive")}>
              <strong>{totals.games}</strong>
              <span>Games in the archive</span>
            </button>
          </div>
        </section>
        </>
      )}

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
            <StackList>
              {newsFeed.map((item: NewsItem, i: number) => (
                <NewsRow key={`${item.d}-${i}`} n={item} sourceOrange={item.ob} />
              ))}
            </StackList>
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
              <p className="chart-hint">Tap any bar to view that season</p>
              <WinsChart seasons={seasons} selectedYear={selectedYear} onSelectYear={selectSeasonFromChart} />
            </div>
          </section>

          <section className="section" id="season-explorer" ref={explorerRef}>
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
                  <GameRow key={`${year}-${g.d}-${g.o}`} year={year} g={g} showSite replayId={replayDates[g.d]} onReplay={openReplay} />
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
            caption="Curated offseason replays — Texas classics plus prime 1990s Nebraska and iconic college football games. Use the TV Queue for back-to-back highlights."
          />
          <TabBar
            label="Classic Games view"
            value={classicView}
            onChange={(v: "full" | "queue") => setClassicView(v)}
            options={[
              { value: "full", label: "Classic Full Games", count: CLASSIC_GAMES.length },
              { value: "queue", label: "Top Plays & Highlights (TV Queue)", count: HIGHLIGHT_VIDEOS.length },
            ]}
          />
          {classicView === "full" ? (
            <>
              <div style={{ marginTop: 12 }}>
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
              </div>
              <div style={{ marginTop: 14 }}>
                <StackList>
                  {filteredClassics.map((c, i) => (
                    <ClassicRow key={`${c.date}-${i}`} c={c} replayId={classicReplayId(c)} onReplay={openReplay} />
                  ))}
                </StackList>
              </div>
            </>
          ) : (
            <div style={{ marginTop: 14 }}>
              <HighlightsQueue videos={HIGHLIGHT_VIDEOS} />
            </div>
          )}
        </section>
      )}

      {tab === "recruiting" && (
        <section className="section">
          <SectionTitle
            title="Recruiting & Transfer Portal Ticker"
            caption="Free public commitments, finalist lists, and portal entries. Tap a tile to filter the feed."
          />
          <div className="portal-tiles">
            <button type="button" className="portal-tile" onClick={() => changeRecTag("all")}>
              <strong>{recruitingTicker.length}</strong>
              <span>All items</span>
            </button>
            <button type="button" className="portal-tile" onClick={() => changeRecTag("PORTAL")}>
              <strong>{recruitingTicker.filter((x) => x.tag === "PORTAL").length}</strong>
              <span>Portal</span>
            </button>
            <button type="button" className="portal-tile" onClick={() => changeRecTag("COMMIT")}>
              <strong>{recruitingTicker.filter((x) => x.tag === "COMMIT").length}</strong>
              <span>Commits</span>
            </button>
            <button type="button" className="portal-tile" onClick={() => changeRecTag("FINALISTS")}>
              <strong>{recruitingTicker.filter((x) => x.tag === "FINALISTS").length}</strong>
              <span>Finalists / offers</span>
            </button>
          </div>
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
                recruiting commits (including 5★ IOL Ismael Camara, 4★ WR Briceson Thrower, and 4★ playmakers). Subject to NFL early declarations and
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

      {tab === "tv" && (
        <section className="section">
          <SectionTitle
            title="Bowl & Playoff TV Schedule"
            caption="Every remaining bowl and College Football Playoff game, grouped by day and kickoff window. All times Central (CST). Lines as of Dec 20, 2026."
          />
          <TabBar label="TV schedule filter" value={tvFilter} onChange={(v: string) => setTvFilter(v)} options={tvFilterOptions} />
          <div className="chip-row" style={{ margin: "10px 0 4px" }}>
            <button
              type="button"
              className={bracketVisible ? "chip active" : "chip"}
              aria-pressed={bracketVisible}
              onClick={() => setShowBracket(!bracketVisible)}
            >
              {bracketVisible ? "Hide CFP Bracket" : "View CFP Bracket"}
            </button>
          </div>
          {bracketVisible && (
            <div style={{ marginTop: 12, minWidth: 0 }}>
              <SectionTitle title="2026–27 College Football Playoff Bracket" caption="Tap any game to see the result or kickoff details below. Seeds 1–4 had first-round byes." />
              <div className="bracket-grid">
                {(["First Round", "Quarterfinals", "Semifinals", "Championship"] as const).map((round) => (
                  <div className="bracket-round" key={round}>
                    <div className="bracket-round-title">{round}</div>
                    <div className="bracket-round-games">
                      {CFP_BRACKET.filter((g) => g.round === round).map((g) => (
                        <BracketCard key={g.id} g={g} selected={bracketGame === g.id} onSelect={(id: string) => setBracketGame(id)} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              {selectedBracketGame ? (
                <div className="bracket-detail">
                  <h3>
                    {selectedBracketGame.a.seed ? `No. ${selectedBracketGame.a.seed} ` : ""}
                    {selectedBracketGame.a.name}{" "}
                    {selectedBracketGame.final ? `${selectedBracketGame.a.score}–${selectedBracketGame.b.score}` : "vs"}{" "}
                    {selectedBracketGame.b.seed ? `No. ${selectedBracketGame.b.seed} ` : ""}
                    {selectedBracketGame.b.name}
                  </h3>
                  <div className="meta" style={{ marginTop: 4 }}>
                    {selectedBracketGame.bowl} · {selectedBracketGame.venue} · {selectedBracketGame.date}
                    {selectedBracketGame.final ? " · Final" : ` · ${selectedBracketGame.time} · ${selectedBracketGame.tv}`}
                  </div>
                  {selectedBracketGame.final ? (
                    <div style={{ marginTop: 8, fontSize: 15, lineHeight: 1.5 }}>{selectedBracketGame.note}</div>
                  ) : (
                    <div className="chip-row" style={{ marginTop: 8 }}>
                      <span className="pill orange">{selectedBracketGame.line}</span>
                    </div>
                  )}
                  <div className="link-row" style={{ marginTop: 10 }}>
                    <a
                      className="out-link"
                      href={`https://www.espn.com/college-football/scoreboard/_/date/${selectedBracketGame.espnDate}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      ESPN Scoreboard & Stats ↗
                    </a>
                    {selectedBracketGame.final ? (
                      <a
                        className="out-link"
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${selectedBracketGame.a.name} vs ${selectedBracketGame.b.name} CFP first round highlights`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Watch Highlights on YouTube ↗
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="note-muted">Tap a game in the bracket to see details.</div>
              )}
            </div>
          )}
          {tvDates.map((d) => {
            const dayGames = filteredTvGames.filter((g) => g.d === d);
            const windows: { label: string; test: (m: number) => boolean }[] = [
              { label: "Early · before 2:00 PM CT", test: (m: number) => m < 840 },
              { label: "Afternoon · 2:00–5:59 PM CT", test: (m: number) => m >= 840 && m < 1080 },
              { label: "Primetime · 6:00 PM CT or later", test: (m: number) => m >= 1080 },
            ];
            return (
              <div key={d} style={{ minWidth: 0 }}>
                <div className="group-label">{dayGames[0].dl}</div>
                {windows.map((w) => {
                  const wg = dayGames.filter((g) => w.test(g.m));
                  if (wg.length === 0) return null;
                  return (
                    <div key={w.label} style={{ minWidth: 0 }}>
                      <div className="sub-label">{w.label}</div>
                      <div className="stack">
                        {wg.map((g) => (
                          <TvGameRow key={`${g.d}-${g.bowl}`} g={g} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
          <div className="note-muted">
            Spreads show the favored team. CFP quarterfinal lines from DraftKings; other bowl lines from BetMGM. Semifinal and championship teams and lines are set after earlier rounds.
          </div>
        </section>
      )}

      {tab === "pro" && (
        <section className="section">
          <SectionTitle
            title="Pro Horns · Longhorns in the NFL & 2027 Draft Watch"
            caption="Notable former Longhorns on 2026 NFL rosters, plus current Texas players projected in the 2027 NFL Draft."
          />
          <TabBar
            label="Pro Horns filter"
            value={proFilter}
            onChange={(v: string) => setProFilter(v)}
            options={[
              { value: "all", label: "All", count: NFL_HORNS.length + DRAFT_HORNS.length },
              { value: "nfl", label: "Active NFL Horns", count: NFL_HORNS.length },
              { value: "draft", label: "2027 Draft Watch", count: DRAFT_HORNS.length },
            ]}
          />
          {proFilter !== "draft" && (
            <div style={{ minWidth: 0 }}>
              <div className="sub-label">Active NFL Horns ({NFL_HORNS.length})</div>
              <StackList>
                {NFL_HORNS.map((p) => (
                  <ProRow
                    key={p.name}
                    pos={p.pos}
                    name={p.name}
                    tag={p.team}
                    note={p.note}
                    href={`https://news.google.com/search?q=${encodeURIComponent(p.name + " " + p.team)}&hl=en-US&gl=US&ceid=US:en`}
                  />
                ))}
              </StackList>
            </div>
          )}
          {proFilter !== "nfl" && (
            <div style={{ minWidth: 0 }}>
              <div className="sub-label">2027 NFL Draft Watch ({DRAFT_HORNS.length})</div>
              <StackList>
                {DRAFT_HORNS.map((p) => (
                  <ProRow
                    key={p.name}
                    pos={p.pos}
                    name={p.name}
                    tag={p.proj}
                    note={`Consensus big board rank: #${p.rank} (NFL Mock Draft Database)`}
                    href={`https://news.google.com/search?q=${encodeURIComponent(p.name + " Texas NFL Draft 2027")}&hl=en-US&gl=US&ceid=US:en`}
                  />
                ))}
              </StackList>
            </div>
          )}
        </section>
      )}

      {tab === "awards" && (
        <section className="section">
          <SectionTitle
            title="Award Winners (1970–Present)"
            caption="Every national trophy and major conference honor a Texas Longhorn has won since 1970, grouped by award. Only Texas winners are listed."
          />
          <div className="award-metrics">
            <div className="award-metric">
              <strong>{NATIONAL_TROPHY_COUNT}</strong>
              <span>National trophy wins since 1970</span>
            </div>
            <div className="award-metric">
              <strong>{NATIONAL_AWARDS.length}</strong>
              <span>Different national awards won</span>
            </div>
            <div className="award-metric">
              <strong>{CONFERENCE_HONOR_COUNT}</strong>
              <span>Conference honors listed</span>
            </div>
          </div>
          <div style={{ marginBottom: 10 }}>
            <TabBar
              label="Award category"
              value={awardCat}
              onChange={(v: string) => setAwardCat(v)}
              options={[
                { value: "all", label: "All" },
                { value: "national", label: "National Trophies", count: NATIONAL_TROPHY_COUNT },
                { value: "overall", label: "Overall / QB" },
                { value: "offense", label: "Offense" },
                { value: "defense", label: "Defense" },
                { value: "special", label: "Special Teams & Leadership" },
                { value: "conference", label: "Conference Honors", count: CONFERENCE_HONOR_COUNT },
                { value: "titles", label: "National Championships", count: TEAM_TITLE_COUNT },
              ]}
            />
          </div>
          <TabBar
            label="Award era"
            value={awardEra}
            onChange={(v: string) => setAwardEra(v)}
            options={[
              { value: "all", label: "All Eras" },
              { value: "70s", label: "1970s–1980s" },
              { value: "90s", label: "1990s–2000s" },
              { value: "10s", label: "2010s–2020s" },
            ]}
          />

          {awardCat !== "titles" &&
            ALL_AWARD_GROUPS.filter((a) => {
              if (awardCat === "all") return true;
              if (awardCat === "national") return a.cat !== "conference";
              return a.cat === awardCat;
            }).map((a) => {
              const wins = a.w.filter((w) => inAwardEra(w.y, awardEra));
              if (wins.length === 0) return null;
              return <AwardSection key={a.name} award={a} wins={wins} />;
            })}

          {(awardCat === "all" || awardCat === "titles") && (
            <div style={{ marginTop: 28, minWidth: 0 }}>
              <SectionTitle
                title="National Championships (All Texas Sports)"
                caption="Every national team championship claimed by Texas Athletics, grouped by sport. Source: texaslonghorns.com."
              />
              <div className="award-metrics">
                <div className="award-metric">
                  <strong>{TEAM_TITLE_COUNT}</strong>
                  <span>National team championships</span>
                </div>
                <div className="award-metric">
                  <strong>{TEAM_TITLES.length}</strong>
                  <span>Sports with a national title</span>
                </div>
              </div>
              {TEAM_TITLES.map((s: SportTitles) => {
                const titles = s.t.filter((t) => inAwardEra(t.y, awardEra));
                if (titles.length === 0) return null;
                return <SportTitleSection key={s.sport} sport={s.sport} titles={titles} />;
              })}
              <div className="note-muted">
                Men's Basketball has no claimed national championship. AIAW marks women's titles won before the NCAA sponsored those sports. The 2026 Men's Tennis title is the ITA National Indoor
                championship, which Texas Athletics counts.
              </div>
            </div>
          )}

          {awardCat !== "titles" && (
            <div className="note-muted">
              Conference honors cover Big 12 and SEC player awards since 1996 and First-Team All-SEC picks from 2024–2026. Southwest Conference Player of the Year winners aren't listed because no reliable
              year-by-year record was found.
            </div>
          )}
        </section>
      )}

      {tab === "basketball" && <BasketballPanel data={live.basketball} />}

      {tab === "baseball" && <BaseballPanel live={live.baseball} info={BASEBALL_STATIC} />}

      <p className="footer-note">
        Sources: ESPN public APIs (football/basketball team 251, baseball team 126), Google News RSS, NCAA NET, ESPN Bracketology, 247Sports, and Burnt
        Orange Nation public headlines. Last updated {lastUpdatedText}.
      </p>
      <div className="back-top">
        <button type="button" className="primary-btn" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          Back to top
        </button>
      </div>
      {gamedayOpen ? (
        <Suspense fallback={<div className="gameday-loading">Loading the Forty Acres…</div>}>
          <GamedayApp onClose={() => setGamedayOpen(false)} />
        </Suspense>
      ) : null}
      {replayOpen ? (
        <Suspense fallback={<div className="gameday-loading">Loading replay…</div>}>
          <ReplayApp startId={replayId} onClose={() => setReplayOpen(false)} />
        </Suspense>
      ) : null}
      <nav className="dock" aria-label="Main sections">
        {(
          [
            ["home", "Home"],
            ["news", "News"],
            ["replay", "Replay"],
            ["classics", "Watch"],
            ["gameday", "Gameday"],
          ] as [MainTab | "gameday" | "replay", string][]
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={value === "gameday" ? (gamedayOpen ? "active" : "") : value === "replay" ? (replayOpen ? "active" : "") : tab === value ? "active" : ""}
            onClick={() => (value === "gameday" ? setGamedayOpen(true) : value === "replay" ? openReplay() : openTab(value))}
          >
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
