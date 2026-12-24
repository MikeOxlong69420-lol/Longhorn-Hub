export type GameResult = "W" | "L" | "T" | "UPCOMING" | "CANCELED" | "RESCHEDULED";

export interface Game {
  d: string;
  o: string;
  of: string;
  l: "H" | "A" | "N";
  ts: number | null;
  os: number | null;
  r: GameResult;
  tr: number | null;
  or: number | null;
  n: string;
}

export interface Season {
  y: number;
  w: number;
  l: number;
  t: number;
  g: Game[];
}

export interface NewsItem {
  t: string;
  s: string;
  d: string;
  u: string;
  ob?: boolean;
}

export interface InjuryItem {
  t: string;
  s: string;
  d: string;
  u: string;
}

export interface TickerItem {
  t: string;
  tag: "COMMIT" | "FINALISTS" | "PORTAL" | "NEWS";
  sc: string[];
  tx: boolean;
  s: string;
  d: string;
  u: string;
}

export interface ClassicGame {
  year: number;
  date: string;
  matchup: string;
  score: string;
  category: "texas" | "nebraska90s" | "2000s" | "2010s";
  blurb: string;
  ytQuery: string;
}

export interface DepthSlot {
  pos: string;
  starter: string;
  starterMeta: string;
  backup: string;
  backupMeta: string;
  projected?: boolean;
}

export interface DepthCharts {
  "2026": Record<"offense" | "defense" | "special", DepthSlot[]>;
  "2027": Record<"offense" | "defense" | "special", DepthSlot[]>;
  "2028": Record<"offense" | "defense" | "special", DepthSlot[]>;
}

export interface Commit2027 {
  name: string;
  pos: string;
  rating: string;
  note: string;
}

export interface NextGame {
  date: string;
  weekday: string;
  time: string;
  tv: string;
  opponent: string;
  opponentFull: string;
  texasRank: number | null;
  oppRank: number | null;
  location: "H" | "A" | "N";
  note: string;
  label: string;
}

export interface LiveData {
  lastUpdated: string;
  lastUpdatedLabel: string;
  currentSeason: Season;
  nextGame: NextGame | null;
  news: NewsItem[];
  injuries: InjuryItem[];
  recruiting: TickerItem[];
}

export interface SchoolBrand {
  abbr: string;
  bg: string;
  fg: string;
  lightText: string;
  darkText: string;
  aliases: string[];
}

export type AwardCat = "overall" | "offense" | "defense" | "special" | "conference";

export interface AwardWin {
  y: number;
  p: string;
  pos: string;
  n?: string;
}

export interface AwardGroup {
  name: string;
  desc: string;
  cat: AwardCat;
  w: AwardWin[];
}

export interface TeamTitle {
  y: number;
  n?: string;
}

export interface SportTitles {
  sport: string;
  t: TeamTitle[];
}

export interface AwardsData {
  national: AwardGroup[];
  conference: AwardGroup[];
  titles: SportTitles[];
}

export interface TvGame {
  d: string;
  dl: string;
  t: string;
  m: number;
  bowl: string;
  a: string;
  ar: number | null;
  h: string;
  hr: number | null;
  tv: string;
  line: string;
  ou: string;
  cfp: boolean;
}

export interface BracketTeam {
  seed: number | null;
  name: string;
  score: number | null;
}

export interface BracketGame {
  id: string;
  round: "First Round" | "Quarterfinals" | "Semifinals" | "Championship";
  bowl: string;
  venue: string;
  date: string;
  time: string;
  tv: string;
  a: BracketTeam;
  b: BracketTeam;
  final: boolean;
  note: string;
  line: string;
  espnDate: string;
}

export interface ProHorn {
  name: string;
  pos: string;
  team: string;
  note: string;
}

export interface DraftHorn {
  name: string;
  pos: string;
  rank: number;
  proj: string;
}

export interface ProData {
  nfl: ProHorn[];
  draft: DraftHorn[];
}
