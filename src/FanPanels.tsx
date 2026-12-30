import { useEffect, useMemo, useState } from "react";
import type { Game, Season } from "./types";

function rivalryRecord(seasons: Season[], pred: (g: Game) => boolean) {
  let w = 0;
  let l = 0;
  let t = 0;
  for (const s of seasons) {
    for (const g of s.g) {
      if (!pred(g)) continue;
      if (g.r === "W") w++;
      else if (g.r === "L") l++;
      else if (g.r === "T") t++;
    }
  }
  return t ? `${w}–${l}–${t}` : `${w}–${l}`;
}

function isOu(g: Game) {
  const o = (g.of || g.o).toLowerCase();
  return o.includes("oklahoma") && !o.includes("oklahoma state");
}

function isAm(g: Game) {
  const o = (g.of || g.o).toLowerCase();
  return o.includes("texas a&m");
}

export default function FanPanels({
  seasons,
  nextLabel,
  nextDate,
  nextTime,
  onOpenGameday,
}: {
  seasons: Season[];
  nextLabel: string;
  nextDate?: string;
  nextTime?: string;
  onOpenGameday: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const kickoff = useMemo(() => {
    if (!nextDate) return null;
    return new Date(`${nextDate}T19:00:00-06:00`);
  }, [nextDate, nextTime]);

  const remain = kickoff ? Math.max(0, kickoff.getTime() - now) : 0;
  const days = Math.floor(remain / 86400000);
  const hours = Math.floor((remain % 86400000) / 3600000);
  const mins = Math.floor((remain % 3600000) / 60000);
  const secs = Math.floor((remain % 60000) / 1000);

  const today = new Date();
  const md = `${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const history = useMemo(() => {
    const rows: { year: number; g: Game }[] = [];
    for (const s of seasons) {
      for (const g of s.g) {
        if (g.d.slice(5) === md) rows.push({ year: s.y, g });
      }
    }
    return rows.sort((a, b) => b.year - a.year);
  }, [seasons, md]);

  return (
    <>
      <section className="section">
        <div className="gameday-hero-card">
          <div>
            <div className="kicker">New · 3D campus</div>
            <h2>Gameday at Texas</h2>
            <p>Walk a stylized Forty Acres, throw Hook 'em, ride a scooter, and fly over the stadium. Works with touch or a keyboard.</p>
          </div>
          <button type="button" className="primary-btn gameday-launch" onClick={onOpenGameday}>
            Enter Gameday at Texas
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Kickoff countdown</h2>
          <p>{nextLabel}</p>
        </div>
        <div className="metrics">
          <div className="metric"><strong>{days}</strong><span>Days</span></div>
          <div className="metric"><strong>{hours}</strong><span>Hours</span></div>
          <div className="metric"><strong>{mins}</strong><span>Minutes</span></div>
          <div className="metric"><strong>{secs}</strong><span>Seconds</span></div>
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>This day in Texas football</h2>
          <p>Games from this site's 2000–2026 archive that were played on {today.toLocaleString("en-US", { month: "long", day: "numeric" })}.</p>
        </div>
        {history.length === 0 ? (
          <div className="callout">No archive game is listed for this calendar day. Check the Archive tab for nearby bowl dates.</div>
        ) : (
          <div className="stack">
            {history.map(({ year, g }) => (
              <div className="stack-row" key={`${year}-${g.d}-${g.o}`}>
                <div className="stack-top">
                  <span className="meta">{g.d}</span>
                  <span style={{ fontWeight: 800 }}>{g.n || `Texas vs ${g.o}`}</span>
                  <span className={g.r === "W" ? "badge win" : "badge loss"}>{g.r}</span>
                  {g.ts !== null && g.os !== null ? <span className="game-score">{g.ts}–{g.os}</span> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Traditions</h2>
          <p>Short notes from Texas Athletics. Song lyrics are left on the official page.</p>
        </div>
        <div className="stack">
          <div className="stack-row">
            <div className="stack-top"><strong>Hook 'em, Horns</strong></div>
            <div className="stack-body">The hand sign was created by head cheerleader Harley Clark in 1955. <a href="https://texaslonghorns.com/news/2016/9/12/texas-traditions-hook-em-horns" target="_blank" rel="noopener noreferrer">Official note ↗</a></div>
          </div>
          <div className="stack-row">
            <div className="stack-top"><strong>The Tower</strong></div>
            <div className="stack-body">The 27-story Main Building is bathed in orange to mark Longhorn success. <a href="https://texaslonghorns.com/news/2016/9/26/texas-traditions-tower" target="_blank" rel="noopener noreferrer">Official note ↗</a></div>
          </div>
          <div className="stack-row">
            <div className="stack-top"><strong>The Eyes of Texas</strong></div>
            <div className="stack-body">Sung before and after Texas Athletics events. Lyrics stay on the official traditions page. <a href="https://texaslonghorns.com/sports/2013/7/28/traditions_0728131333" target="_blank" rel="noopener noreferrer">Official page ↗</a></div>
          </div>
          <div className="stack-row">
            <div className="stack-top"><strong>Bevo, Smokey, Big Bertha</strong></div>
            <div className="stack-body">Texas Athletics lists Bevo, Texas Fight, Hook 'em, the Tower, burnt orange and white, Smokey the Cannon, and Big Bertha among the program traditions. <a href="https://texaslonghorns.com/sports/2013/7/31/traditions_0731133232" target="_blank" rel="noopener noreferrer">Traditions index ↗</a></div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Rivalry records in this archive</h2>
          <p>Counted only from Longhorn Land's 2000–2026 game log. All-time series totals are left to the official record book because public sources disagree.</p>
        </div>
        <div className="metrics">
          <div className="metric">
            <strong>{rivalryRecord(seasons, isOu)}</strong>
            <span>Texas vs Oklahoma, 2000–2026</span>
          </div>
          <div className="metric">
            <strong>{rivalryRecord(seasons, isAm)}</strong>
            <span>Texas vs Texas A&M, 2000–2026</span>
          </div>
        </div>
      </section>
    </>
  );
}
