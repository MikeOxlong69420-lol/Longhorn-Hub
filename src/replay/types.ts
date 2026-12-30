export interface ReplayTeam {
  id: string;
  abbr: string;
  name: string;
  color: string;
  alt: string;
  score: number;
  lines: number[];
  home: boolean;
}

export interface ReplayPlay {
  t: string;
  x: string;
  q: number;
  c: string;
  y: number;
  sc: boolean;
  to: boolean;
  pen: boolean;
  off: string;
  sy: number;
  ey: number;
  sd: number;
  ed: number;
  dn: string;
  spot: string;
  as: number;
  hs: number;
}

export interface ReplayGame {
  id: string;
  date: string;
  label: string;
  short: string;
  classic: boolean;
  status: string;
  home: ReplayTeam;
  away: ReplayTeam;
  plays: ReplayPlay[];
  drives: { i: number; off: string; res: string; q: number }[];
  box: { label: string; a: string; h: string }[];
}

export interface ReplayIndexItem {
  id: string;
  date: string;
  label: string;
  short: string;
  classic: boolean;
  status: string;
  plays: number;
  home: string;
  away: string;
  hs: number;
  as: number;
}

export function isKeyPlay(p: ReplayPlay) {
  return p.sc || p.to || p.y >= 20 || /touchdown|field goal|interception|fumble/i.test(p.t);
}

export function dirOf(p: ReplayPlay) {
  return Math.abs(p.sd - p.sy) <= 1 ? -1 : 1;
}
