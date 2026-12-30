import { useEffect, useMemo, useRef, useState } from "react";
import { parseGame, type ParsedPlay } from "./parse";
import { createReplayScene, type CamName, type ReplayScene } from "./scene";
import { isKeyPlay, type ReplayGame, type ReplayIndexItem } from "./types";

const CAMS: CamName[] = ["broadcast", "stands", "endzone", "overhead"];
const SPEEDS = [0.5, 1, 2, 4];
const LINEUP = 2;
const HOLD = 2;

export default function ReplayApp({ startId, onClose }: { startId?: string; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ReplayScene | null>(null);
  const playRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef(1);
  const tRef = useRef(0);
  const gameRef = useRef<ReplayGame | null>(null);
  const parsedRef = useRef<ParsedPlay[]>([]);
  const pinch = useRef<number | null>(null);

  const [index, setIndex] = useState<ReplayIndexItem[]>([]);
  const [game, setGame] = useState<ReplayGame | null>(null);
  const [play, setPlay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [cam, setCam] = useState<CamName>("broadcast");
  const [keysOnly, setKeysOnly] = useState(false);
  const [stats, setStats] = useState(false);
  const [menu, setMenu] = useState(false);
  const [raw, setRaw] = useState(false);
  const [error, setError] = useState("");
  const [idle, setIdle] = useState(false);
  const [banner, setBanner] = useState("");
  const [phase, setPhase] = useState<"lineup" | "action" | "hold">("lineup");
  const [score, setScore] = useState({ home: 0, away: 0 });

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
    parsedRef.current = parseGame(data);
    setGame(data);
    setPlay(0);
    setPlaying(data.plays.length > 0);
    tRef.current = 0;
    setScore({ home: 0, away: 0 });
  }

  useEffect(() => {
    if (startId) openGame(startId);
  }, [startId]);

  useEffect(() => {
    if (!game || !canvasRef.current) return;
    const mobile = window.innerWidth < 820;
    const scene = createReplayScene(canvasRef.current, game, mobile);
    sceneRef.current = scene;
    scene.setCamera(cam);
    const onResize = () => scene.resize();
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    requestAnimationFrame(onResize);
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const g = gameRef.current;
      const p = g?.plays[playRef.current];
      const parsed = parsedRef.current[playRef.current];
      if (g && p && parsed) {
        const action = parsed.card ? 0 : parsed.actionSec;
        const total = LINEUP + action + HOLD;
        if (playingRef.current) tRef.current += dt * speedRef.current;
        if (tRef.current >= total && playingRef.current) {
          tRef.current = 0;
          setPlay((n) => {
            if (n >= g.plays.length - 1) {
              setPlaying(false);
              return n;
            }
            return n + 1;
          });
        }
        const t = tRef.current;
        const nextPhase = t < LINEUP ? "lineup" : t < LINEUP + action ? "action" : "hold";
        const u = action ? Math.min(1, Math.max(0, (t - LINEUP) / action)) : 1;
        scene.showPlay(p, parsed, g, nextPhase, u);
        const scored = nextPhase === "hold" || (parsed.touchdown && u > 0.92);
        const home = parsed.scoreHome - (scored ? 0 : parsed.pointsHome);
        const away = parsed.scoreAway - (scored ? 0 : parsed.pointsAway);
        setPhase((cur) => (cur === nextPhase ? cur : nextPhase));
        setScore((cur) => (cur.home === home && cur.away === away ? cur : { home, away }));
        setBanner((cur) => {
          const next = nextPhase === "hold" ? parsed.banner : "";
          return cur === next ? cur : next;
        });
        const canvas = canvasRef.current;
        if (canvas) {
          canvas.dataset.play = String(playRef.current);
          canvas.dataset.phase = nextPhase;
          canvas.dataset.outcome = parsed.outcome;
          canvas.dataset.caption = parsed.caption;
          canvas.dataset.t = t.toFixed(2);
          const ball = scene.ballScreen();
          canvas.dataset.ball = ball.visible ? "1" : "0";
          canvas.dataset.def = scene.defenderTravel().map((n) => n.toFixed(2)).join(",");
        }
      }
      scene.render();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const onVis = () => {
      last = performance.now();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [game?.id]);

  useEffect(() => {
    sceneRef.current?.setCamera(cam);
  }, [cam]);

  useEffect(() => {
    tRef.current = 0;
    setPhase("lineup");
    setBanner("");
  }, [play]);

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

  useEffect(() => {
    if (window.innerWidth < 900) return;
    let timer = 0;
    const wake = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 3000);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("mousedown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("mousedown", wake);
    };
  }, [game?.id]);

  const current = game?.plays[play];
  const parsed = parsedRef.current[play];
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

  const texHome = game.home.id === "251";
  const texScore = texHome ? score.home : score.away;
  const oppScore = texHome ? score.away : score.home;
  const opp = texHome ? game.away : game.home;
  const poss = current?.off === "251" ? "TEX" : opp.abbr;
  const caption = phase === "hold" && parsed?.result && parsed.result !== "Touchdown" ? `${parsed.caption} ${parsed.result}` : parsed?.caption || current?.x || "";

  return (
    <div className={`replay-root${idle && playing ? " idle" : ""}${menu ? " menu-open" : ""}`} ref={rootRef}>
      <canvas
        ref={canvasRef}
        className="replay-canvas"
        onWheel={(e) => {
          e.preventDefault();
          sceneRef.current?.nudgeZoom(e.deltaY > 0 ? 0.08 : -0.08);
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            pinch.current = Math.hypot(dx, dy);
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinch.current) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            sceneRef.current?.nudgeZoom((pinch.current - dist) * 0.004);
            pinch.current = dist;
          }
        }}
      />
      <div className="replay-bug">
        <div className="bug-team tex"><b>TEX</b><strong>{texScore}</strong></div>
        <div className="bug-mid">
          <span>Q{current?.q || 1} · {current?.c || "15:00"}</span>
          <span>{parsed?.down || "Kickoff"} · {parsed?.los || ""}</span>
          <span>{poss} ball</span>
        </div>
        <div className="bug-team opp" style={{ background: `#${opp.color}` }}><b>{opp.abbr}</b><strong>{oppScore}</strong></div>
      </div>
      {banner ? <div className="replay-banner">{banner}</div> : null}
      <div className="replay-caption">{caption}</div>
      {raw ? <div className="replay-raw">{current?.x}</div> : null}
      <div className="replay-zoom">
        <button type="button" onClick={() => sceneRef.current?.nudgeZoom(-0.18)}>Zoom +</button>
        <button type="button" onClick={() => sceneRef.current?.nudgeZoom(0.18)}>Zoom -</button>
      </div>
      <div className="replay-controls">
        <button type="button" onClick={() => step(-1)}>Last play</button>
        <button type="button" className="replay-main" onClick={() => setPlaying((v) => !v)}>{playing ? "Pause" : "Play"}</button>
        <button type="button" onClick={() => step(1)}>Next play</button>
        <button type="button" onClick={() => rootRef.current?.requestFullscreen?.()}>Full screen</button>
        <button type="button" className="replay-more" onClick={() => setMenu((v) => !v)}>More</button>
        <div className={menu ? "replay-extra open" : "replay-extra"}>
          <button type="button" onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])}>{speed}x speed</button>
          <button type="button" onClick={() => setCam(CAMS[(CAMS.indexOf(cam) + 1) % CAMS.length])}>{cam}</button>
          <button type="button" onClick={() => setKeysOnly((v) => !v)}>{keysOnly ? "All plays" : "Key plays"}</button>
          <button type="button" onClick={() => setStats((v) => !v)}>Stats</button>
          <button type="button" onClick={() => setRaw((v) => !v)}>{raw ? "Hide original" : "Original text"}</button>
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
