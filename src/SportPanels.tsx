import type { BaseballData, BaseballStatic, BasketballData, SportGame, SportNewsItem } from "./types";

function ResultBadge({ r }: { r: SportGame["result"] }) {
  const cls = r === "W" ? "badge win" : r === "L" ? "badge loss" : r === "CANCELED" ? "badge cancel" : r === "RESCHEDULED" ? "badge resched" : "badge";
  const label = r === "UPCOMING" ? "NEXT" : r === "CANCELED" ? "Canceled" : r === "RESCHEDULED" ? "Rescheduled" : r;
  return <span className={cls}>{label}</span>;
}

function scoreText(g: SportGame): string {
  if (g.texasScore !== null && g.oppScore !== null) return `${g.texasScore}–${g.oppScore}`;
  return "";
}

function highlightSearch(g: SportGame, sport: string): string {
  const year = g.date.slice(0, 4);
  return "https://www.youtube.com/results?search_query=" + encodeURIComponent(`Texas vs ${g.opponent} ${year} ${sport} highlights`);
}

function SportGameRow({ g, sport }: { g: SportGame; sport: string }) {
  const prefix = g.location === "A" ? "@ " : g.location === "N" ? "vs " : "";
  const done = g.result === "W" || g.result === "L" || g.result === "T";
  return (
    <div className="stack-row game-row">
      <span className="meta game-date">
        {g.weekday ? `${g.weekday} · ` : ""}
        {g.date}
        {g.time ? ` · ${g.time}` : ""}
      </span>
      <div className="game-info">
        <span className="game-opp">
          {prefix}
          {g.oppRank ? `#${g.oppRank} ` : ""}
          {g.opponent}
        </span>
        {g.note ? <span className="pill orange">{g.note}</span> : null}
        {g.tv ? <span className="tv-pill">{g.tv}</span> : <span className="pill">{g.result === "UPCOMING" ? "TV TBD" : "TV —"}</span>}
        <ResultBadge r={g.result} />
        {scoreText(g) ? <span className="game-score">{scoreText(g)}</span> : null}
      </div>
      <span className="row-actions">
        {done ? (
          <a className="out-link" href={highlightSearch(g, sport)} target="_blank" rel="noopener noreferrer">
            Highlights ↗
          </a>
        ) : (
          <a
            className="out-link"
            href={sport === "baseball" ? "https://www.espn.com/college-baseball/scoreboard" : "https://www.espn.com/mens-college-basketball/scoreboard"}
            target="_blank"
            rel="noopener noreferrer"
          >
            ESPN ↗
          </a>
        )}
      </span>
    </div>
  );
}

function NewsList({ items }: { items: SportNewsItem[] }) {
  if (!items.length) return <div className="callout">Headlines will appear here after the next free data refresh.</div>;
  return (
    <div className="stack">
      {items.map((n, i) => (
        <div className="stack-row" key={`${n.d}-${i}`}>
          <div className="stack-top">
            <span className="meta">{n.d}</span>
            <span className="pill">{n.s}</span>
            <a className="out-link" href={n.u} target="_blank" rel="noopener noreferrer">
              Read ↗
            </a>
          </div>
          <div className="stack-body">{n.t}</div>
        </div>
      ))}
    </div>
  );
}

export function BasketballPanel({ data }: { data: BasketballData | undefined }) {
  if (!data) {
    return (
      <section className="section">
        <div className="callout">
          <strong>Texas Basketball data is loading from the last good refresh.</strong>
          Check ESPN or TexasLonghorns.com if this box stays empty.
        </div>
      </section>
    );
  }
  const completed = data.games.filter((g) => g.result === "W" || g.result === "L" || g.result === "T");
  const upcoming = data.games.filter((g) => g.result === "UPCOMING" || g.result === "RESCHEDULED");
  const quadish = upcoming.filter((g) => (g.oppRank !== null && g.oppRank <= 25) || /florida|lsu|alabama|kentucky|tennessee|texas a&m|vanderbilt|auburn|arkansas|oklahoma|ole miss/i.test(g.opponent));

  return (
    <>
      <section className="section">
        <div className="section-title">
          <h2>Texas Men's Basketball · {data.seasonLabel}</h2>
          <p>Head coach {data.coach}. Records, rankings, and scores from ESPN public data; NET from NCAA.com when available.</p>
        </div>
        <div className="metrics">
          <div className="metric">
            <strong>{data.record || "TBD"}</strong>
            <span>Overall Record</span>
          </div>
          <div className="metric">
            <strong>{data.apRank ? `No. ${data.apRank}` : data.coachesRank ? `No. ${data.coachesRank}` : "NR"}</strong>
            <span>{data.apRank ? "AP Top 25" : data.coachesRank ? "Coaches Poll" : "Ranking TBD"}</span>
          </div>
          <div className="metric">
            <strong>{data.netRank ? `NET ${data.netRank}` : "NET TBD"}</strong>
            <span>NCAA NET</span>
          </div>
          <div className="metric">
            <strong>{data.conferenceRecord || "0-0"}</strong>
            <span>{data.secStanding || "SEC"}</span>
          </div>
        </div>
        {data.nextGameLabel ? (
          <div className="callout" style={{ marginTop: 12 }}>
            <strong>Next tip</strong>
            {data.nextGameLabel}
          </div>
        ) : null}
        <div className="link-row" style={{ marginTop: 12 }}>
          <a className="primary-btn" href="https://texaslonghorns.com/sports/mens-basketball" target="_blank" rel="noopener noreferrer">
            TexasLonghorns.com Basketball ↗
          </a>
          <a className="link-btn" href="https://www.espn.com/mens-college-basketball/team/_/id/251/texas-longhorns" target="_blank" rel="noopener noreferrer">
            ESPN Texas Basketball ↗
          </a>
          <a className="link-btn" href="https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-net-rankings" target="_blank" rel="noopener noreferrer">
            NCAA NET Rankings ↗
          </a>
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>March Madness Watch</h2>
          <p>Seed projection only from a free public bracketology source. Quad 1 / SEC games listed from the remaining schedule.</p>
        </div>
        {data.marchMadness ? (
          <div className="callout">
            <strong>
              Projected {data.marchMadness.seed} seed · {data.marchMadness.region}
            </strong>
            {data.marchMadness.note}{" "}
            <a href={data.marchMadness.url} target="_blank" rel="noopener noreferrer">
              {data.marchMadness.source}
            </a>{" "}
            · updated {data.marchMadness.updated}.
          </div>
        ) : (
          <div className="callout">
            <strong>Seed projection TBD / check official site</strong>
            No free public bracketology snapshot is stored yet.
          </div>
        )}
        <div className="sub-label">Key upcoming SEC / ranked games</div>
        <div className="stack">
          {(quadish.length ? quadish : upcoming).slice(0, 8).map((g) => (
            <SportGameRow key={g.id} g={g} sport="basketball" />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Schedule & Results</h2>
          <p>Completed games show final scores and W/L pills. Upcoming times are Central. TV TBD means ESPN has not posted a network yet.</p>
        </div>
        <div className="sub-label">Results ({completed.length})</div>
        <div className="stack">
          {completed.map((g) => (
            <SportGameRow key={g.id} g={g} sport="basketball" />
          ))}
        </div>
        <div className="sub-label">Upcoming ({upcoming.length})</div>
        <div className="stack">
          {upcoming.map((g) => (
            <SportGameRow key={g.id} g={g} sport="basketball" />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Key Rotation & Roster</h2>
          <p>Season leaders from ESPN team stats. Full 2026-27 roster from Texas Athletics / ESPN.</p>
        </div>
        {data.leaders.length ? (
          <div className="metrics">
            {data.leaders.map((l) => (
              <div className="metric" key={l.label}>
                <strong>{l.value}</strong>
                <span>
                  {l.label}: {l.name}
                </span>
              </div>
            ))}
          </div>
        ) : null}
        <div className="stack" style={{ marginTop: 12 }}>
          {data.roster.map((p) => (
            <div className="stack-row" key={`${p.jersey}-${p.name}`}>
              <div className="stack-top">
                <span style={{ fontWeight: 800, color: "#ff8a2a", minWidth: 36 }}>#{p.jersey}</span>
                <span style={{ fontWeight: 800 }}>{p.name}</span>
                <span className="pill">{p.pos}</span>
                <span className="meta">
                  {p.year} · {p.height}
                </span>
                {p.ppg ? <span className="pill orange">{p.ppg} PPG</span> : null}
                {p.rpg ? <span className="pill">{p.rpg} RPG</span> : null}
                {p.apg ? <span className="pill">{p.apg} APG</span> : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Basketball Headlines</h2>
          <p>Free public headlines from ESPN and Google News. Paywalled On3 links are left out.</p>
        </div>
        <NewsList items={data.news} />
      </section>
    </>
  );
}

export function BaseballPanel({ live, info }: { live: BaseballData | undefined; info: BaseballStatic }) {
  const games = live?.games ?? [];
  const upcoming = games.filter((g) => g.result === "UPCOMING" || g.result === "RESCHEDULED");
  const completed = games.filter((g) => g.result === "W" || g.result === "L" || g.result === "T");
  const opening = upcoming.slice(0, 8);

  return (
    <>
      <section className="section">
        <div className="section-title">
          <h2>Texas Baseball · {info.seasonLabel} Outlook</h2>
          <p>Head coach {info.coach}. Season has not started; scores will fill in from the free ESPN refresh once games are played.</p>
        </div>
        <div className="metrics">
          <div className="metric">
            <strong>{info.lastSeason.record}</strong>
            <span>{info.lastSeason.year} Final Record</span>
          </div>
          <div className="metric">
            <strong>{live?.record || "0-0"}</strong>
            <span>{info.seasonLabel} Record</span>
          </div>
          <div className="metric">
            <strong>Feb 19</strong>
            <span>Opening Day vs Clemson</span>
          </div>
          <div className="metric">
            <strong>SEC</strong>
            <span>Race starts at LSU</span>
          </div>
        </div>
        <div className="callout" style={{ marginTop: 12 }}>
          <strong>Season outlook</strong>
          {info.outlook}
        </div>
        <div className="callout" style={{ marginTop: 12 }}>
          <strong>2026 finish</strong>
          {info.lastSeason.note}{" "}
          <a href={info.lastSeason.source} target="_blank" rel="noopener noreferrer">
            Texas Athletics recap
          </a>
        </div>
        <div className="link-row" style={{ marginTop: 12 }}>
          {info.links.map((l) => (
            <a key={l.href} className={l.label.includes("TexasLonghorns") ? "primary-btn" : "link-btn"} href={l.href} target="_blank" rel="noopener noreferrer">
              {l.label} ↗
            </a>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Opening Weekend & Key Dates</h2>
          <p>{info.openingWeekend}</p>
        </div>
        {live?.nextGameLabel ? (
          <div className="callout">
            <strong>Next up</strong>
            {live.nextGameLabel}
          </div>
        ) : null}
        <div className="stack" style={{ marginTop: 12 }}>
          {opening.map((g) => (
            <SportGameRow key={g.id} g={{ ...g }} sport="baseball" />
          ))}
        </div>
        {completed.length ? (
          <>
            <div className="sub-label">Results</div>
            <div className="stack">
              {completed.map((g) => (
                <SportGameRow key={g.id} g={g} sport="baseball" />
              ))}
            </div>
          </>
        ) : null}
        <div className="sub-label">Full 2027 schedule ({games.length || upcoming.length} games)</div>
        <div className="stack">
          {(games.length ? games : upcoming).map((g) => (
            <SportGameRow key={`all-${g.id}`} g={g} sport="baseball" />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>SEC Race Notes</h2>
          <p>{info.secNotes}</p>
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Key Returners</h2>
          <p>Names confirmed on the official 2027 Texas baseball roster.</p>
        </div>
        <div className="stack">
          {info.returners.map((p) => (
            <div className="stack-row" key={p.name}>
              <div className="stack-top">
                <span style={{ fontWeight: 800, color: "#ff8a2a" }}>{p.pos}</span>
                <span style={{ fontWeight: 800 }}>{p.name}</span>
                <span className="pill">{p.year}</span>
              </div>
              <div className="stack-body">{p.note}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Notable Newcomers</h2>
          <p>Transfers and signees listed on the official 2027 roster and Burnt Orange Nation's free preview.</p>
        </div>
        <div className="stack">
          {info.newcomers.map((p) => (
            <div className="stack-row" key={p.name}>
              <div className="stack-top">
                <span style={{ fontWeight: 800, color: "#ff8a2a" }}>{p.pos}</span>
                <span style={{ fontWeight: 800 }}>{p.name}</span>
                <span className="pill">{p.year}</span>
              </div>
              <div className="stack-body">{p.note}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-title">
          <h2>Baseball Headlines</h2>
          <p>Free public headlines. Paywalled On3 articles are left out.</p>
        </div>
        <NewsList items={live?.news ?? []} />
      </section>
    </>
  );
}
