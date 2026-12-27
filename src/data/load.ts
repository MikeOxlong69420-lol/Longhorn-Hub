import archiveJson from "./archive.json";
import awardsJson from "./awards.json";
import baseballJson from "./baseball.json";
import bracketJson from "./cfp-bracket.json";
import classicsJson from "./classics.json";
import commitsJson from "./commits.json";
import depthJson from "./depth.json";
import highlightsJson from "./highlights.json";
import proJson from "./pro.json";
import schoolsJson from "./schools.json";
import tvJson from "./tv.json";
import type {
  AwardGroup,
  BaseballStatic,
  BracketGame,
  ClassicGame,
  Commit2027,
  DepthCharts,
  DraftHorn,
  HighlightVideo,
  LiveData,
  ProHorn,
  SchoolBrand,
  Season,
  SportTitles,
  TvGame,
} from "../types";

export const ARCHIVE_SEASONS = archiveJson as Season[];
export const CLASSIC_GAMES = classicsJson as ClassicGame[];
export const COMMITS_2027 = commitsJson as Commit2027[];
export const DEPTH_CHARTS = depthJson as DepthCharts;
export const SCHOOL_BRANDS = schoolsJson as Record<string, SchoolBrand>;
export const NATIONAL_AWARDS = awardsJson.national as AwardGroup[];
export const CONFERENCE_HONORS = awardsJson.conference as AwardGroup[];
export const TEAM_TITLES = awardsJson.titles as SportTitles[];
export const ALL_AWARD_GROUPS: AwardGroup[] = [...NATIONAL_AWARDS, ...CONFERENCE_HONORS];
export const NATIONAL_TROPHY_COUNT = NATIONAL_AWARDS.reduce((s, a) => s + a.w.length, 0);
export const CONFERENCE_HONOR_COUNT = CONFERENCE_HONORS.reduce((s, a) => s + a.w.length, 0);
export const TEAM_TITLE_COUNT = TEAM_TITLES.reduce((s, x) => s + x.t.length, 0);
export const TV_GAMES = tvJson as TvGame[];
export const CFP_BRACKET = bracketJson as BracketGame[];
export const NFL_HORNS = proJson.nfl as ProHorn[];
export const DRAFT_HORNS = proJson.draft as DraftHorn[];
export const HIGHLIGHT_VIDEOS = highlightsJson as HighlightVideo[];
export const BASEBALL_STATIC = baseballJson as BaseballStatic;

export async function loadLiveData(): Promise<LiveData> {
  const url = `${import.meta.env.BASE_URL}data/live-data.json`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not load live data (${res.status})`);
  }
  return (await res.json()) as LiveData;
}
