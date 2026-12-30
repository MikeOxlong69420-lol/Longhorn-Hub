import { useEffect, useMemo, useRef, useState } from "react";
import { createReplayScene, type CamName, type ReplayScene } from "./scene";
import { isKeyPlay, type ReplayGame, type ReplayIndexItem } from "./types";

const CAMS: CamName[] = ["broadcast", "stands", "endzone", "overhead"];

export default function ReplayApp({ startId, onClose }: { startId?: string; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneRef = useRef<ReplayScene | null>(null);
  const playRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef(1);
  const tRef = useRef(0);
  const gameRef = useRef<ReplayGame | null>(null);

  const [index, setIndex] = useState<ReplayIndexItem[]>([]);
  const [game, setGame] = useState<ReplayGame | null>(null);
  const [play, setPlay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [cam, setCam] = useState<CamName>("broadcast");
  const [keysOnly, setKeysOnly] = useState(false);
  const [stats, setStats] = useState(false);
  const [menu, setMenu] = useState(false);
  const [error, setError] = useState("");

  playRef.current = play;
  playingRef.current = playing;
  speedRef.current = speed;
  gameRef.current = game;

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/replays/index.json`)
      .then((r) => r.json())
      .then(setIndex)
      .catch(() => setError("Replay list could not load."));
  }, []);

  async function openGame(id: string) {
    setError("");
    const res = await fetch(`${import.meta.env.BASE_URL}data/replays/${id}.json`);
    if (!res.ok) {
      setError("That replay is not available.");
      return;
    }
    const data = (await res.json()) as ReplayGame;
    setGame(data);
    setPlay(0);
    setPlaying(data.plays.length > 0);
    tRef.current = 0;
  }

  useEffect(() => {
    if (startId) openGame(startId);
  }, [startId]);

  useEffect(() => {
    if (!game || game.status === "STATUS_FINAL") return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(
          `https://site.api.espn.com/apis/site/v2/sports/football/college-football/summary?event=${game.id}`,
        );
        if (!res.ok) return;
        const summary = await res.json();
        const drives = summary.drives?.previous || [];
        const plays = [];
        for (const d of drives) {
          for (const p of d.plays || []) {
            const start = p.start || {};
            const end = p.end || {};
            plays.push({
              t: p.type?.text || "Play",
              x: p.text || "",
              q: p.period?.number || 1,
              c: p.clock?.displayValue || "",
              y: Number(p.statYardage || 0),
              sc: !!p.scoringPlay,
              to: !!p.isTurnover,
              pen: !!p.isPenalty,
              off: String(start.team?.id || ""),
              sy: Number(start.yardLine ?? 50),
              ey: Number(end.yardLine ?? start.yardLine ?? 50),
              sd: Number(start.yardsToEndzone ?? 50),
              ed: Number(end.yardsToEndzone ?? 50),
              dn: start.shortDownDistanceText || "",
              spot: end.possessionText || start.possessionText || "",
              as: Number(p.awayScore || 0),
              hs: Number(p.homeScore || 0),
            });
          }
        }
        if (plays.length > game.plays.length) setGame({ ...game, plays, status: summary.header?.competitions?.[0]?.status?.type?.name || game.status });
      } catch {
        /* live feed can wait */
      }
    }, 20000);
    return () => window.clearInterval(id);
  }, [game]);

  useEffect(() => {
    if (!game || !canvasRef.current) return;
    const mobile = window.innerWidth < 820;
    const scene = createReplayScene(canvasRef.current, game, mobile);
    sceneRef.current = scene;
    scene.setCamera(cam);
    const onResize = () => scene.resize();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    requestAnimationFrame(onResize);
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = gameRef.current;
      const p = g?.plays[playRef.current];
      if (g && p) {
        if (playingRef.current) tRef.current += dt * speedRef.current * 0.45;
        if (tRef.current >= 1 && playingRef.current) {
          tRef.current = 0;
          setPlay((n) => {
            if (n >= g.plays.length - 1) {
              setPlaying(false);
              return n;
            }
            return n + 1;
          });
        }
        scene.showPlay(p, g, Math.min(1, tRef.current));
      }
      scene.render();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [game?.id]);

  useEffect(() => {
    sceneRef.current?.setCamera(cam);
  }, [cam]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        setPlaying((v) => !v);
      }
      if (e.key === "ArrowRight") setPlay((n) => n + 1);
      if (e.key === "ArrowLeft") setPlay((n) => Math.max(0, n - 1));
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const current = game?.plays[play];
  const keyIndexes = useMemo(() => (game ? game.plays.map((p, i) => (isKeyPlay(p) ? i : -1)).filter((i) => i >= 0) : []), [game]);

  function step(delta: number) {
    if (!game) return;
    tRef.current = 0;
    if (!keysOnly) {
      setPlay((n) => Math.max(0, Math.min(game.plays.length - 1, n + delta)));
      return;
    }
    const next = delta > 0 ? keyIndexes.find((i) => i > play) : [...keyIndexes].reverse().find((i) => i < play);
    if (next !== undefined) setPlay(next);
  }

  if (!game) {
    return (
      <div className="replay-root">
        <div className="replay-picker">
          <div className="replay-picker-head">
            <h2>Watch a replay</h2>
            <button type="button" className="link-btn" onClick={onClose}>Close</button>
          </div>
          {error ? <p>{error}</p> : null}
          <div className="replay-list">
            {index.map((g) => (
              <button key={g.id} type="button" className="replay-pick" onClick={() => openGame(g.id)} disabled={!g.plays}>
                <strong>{g.date}</strong>
                <span>{g.label}</span>
                <em>{g.plays ? g.short : "No plays yet"}</em>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const texScore = game.home.id === "251" ? current?.hs ?? game.home.score : current?.as ?? game.away.score;
  const oppScore = game.home.id === "251" ? current?.as ?? game.away.score : current?.hs ?? game.home.score;
  const opp = game.home.id === "251" ? game.away : game.home;
  const poss = current?.off === "251" ? "TEX" : opp.abbr;

  return (
    <div className="replay-root">
      <canvas ref={canvasRef} className="replay-canvas" />
      <div className="replay-bug">
        <div className="bug-team tex"><b>TEX</b><strong>{texScore}</strong></div>
        <div className="bug-mid">
          <span>Q{current?.q || 1} · {current?.c || "15:00"}</span>
          <span>{current?.dn || "Kickoff"} · {current?.spot || ""}</span>
          <span>{poss} ball</span>
        </div>
        <div className="bug-team opp" style={{ background: `#${opp.color}` }}><b>{opp.abbr}</b><strong>{oppScore}</strong></div>
      </div>
      <div className="replay-caption">{current?.x || (game.plays.length ? "" : "This game has not started. Plays will appear here when ESPN posts them.")}</div>
      <div className="replay-note">Player movement is illustrated from the play-by-play.</div>
      <div className="replay-controls">
        <button type="button" onClick={() => step(-1)}>Last play</button>
        <button type="button" className="replay-main" onClick={() => setPlaying((v) => !v)}>{playing ? "Pause" : "Play"}</button>
        <button type="button" onClick={() => step(1)}>Next play</button>
        <button type="button" className="replay-more" onClick={() => setMenu((v) => !v)}>More</button>
        <div className={menu ? "replay-extra open" : "replay-extra"}>
          <button type="button" onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}>{speed}x speed</button>
          <button type="button" onClick={() => setCam(CAMS[(CAMS.indexOf(cam) + 1) % CAMS.length])}>{cam}</button>
          <button type="button" onClick={() => setKeysOnly((v) => !v)}>{keysOnly ? "All plays" : "Key plays"}</button>
          <button type="button" onClick={() => setStats((v) => !v)}>Stats</button>
          <select
            aria-label="Jump to"
            defaultValue=""
            onChange={(e) => {
              const v = e.target.value;
              if (!v || !game) return;
              tRef.current = 0;
              if (v.startsWith("q")) setPlay(game.plays.findIndex((p) => p.q === Number(v.slice(1))));
              if (v.startsWith("d")) setPlay(Number(v.slice(1)));
              if (v.startsWith("s")) setPlay(game.plays.findIndex((p) => p.sc));
              e.target.value = "";
            }}
          >
            <option value="">Jump to…</option>
            {[1, 2, 3, 4].map((q) => <option key={q} value={`q${q}`}>Quarter {q}</option>)}
            <option value="s">First score</option>
            {game.drives.map((d, i) => <option key={i} value={`d${d.i}`}>Drive {i + 1}: {d.off} {d.res}</option>)}
          </select>
          <button type="button" onClick={() => { setGame(null); setPlaying(false); }}>Games</button>
          <button type="button" onClick={onClose}>Leave</button>
        </div>
      </div>
      {stats ? (
        <div className="replay-stats">
          <strong>{game.label}</strong>
          {game.box.map((row) => (
            <div key={row.label}>{row.label}: {game.away.abbr} {row.a} · {game.home.abbr} {row.h}</div>
          ))}
          <div>Quarters: {game.away.abbr} {game.away.lines.join("-")} · {game.home.abbr} {game.home.lines.join("-")}</div>
        </div>
      ) : null}
    </div>
  );
}
