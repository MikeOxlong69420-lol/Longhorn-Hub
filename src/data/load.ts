import archiveJson from "./archive.json";
import classicsJson from "./classics.json";
import commitsJson from "./commits.json";
import depthJson from "./depth.json";
import schoolsJson from "./schools.json";
import type { ClassicGame, Commit2027, DepthCharts, LiveData, SchoolBrand, Season } from "../types";

export const ARCHIVE_SEASONS = archiveJson as Season[];
export const CLASSIC_GAMES = classicsJson as ClassicGame[];
export const COMMITS_2027 = commitsJson as Commit2027[];
export const DEPTH_CHARTS = depthJson as DepthCharts;
export const SCHOOL_BRANDS = schoolsJson as Record<string, SchoolBrand>;

export async function loadLiveData(): Promise<LiveData> {
  const url = `${import.meta.env.BASE_URL}data/live-data.json`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not load live data (${res.status})`);
  }
  return (await res.json()) as LiveData;
}
