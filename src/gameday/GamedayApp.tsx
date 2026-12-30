import { useEffect, useRef, useState } from "react";
import { CHECKLIST, LANDMARKS } from "./landmarks";
import { createWorld, type MoveMode, type TimeOfDay, type WorldHandles } from "./createWorld";

const TIMES: TimeOfDay[] = ["morning", "afternoon", "dusk", "night"];

function beep(enabled: boolean, freq: number) {
  if (!enabled) return;
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => ctx.close();
  } catch {
    /* audio may be blocked */
  }
}

export default function GamedayApp({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<WorldHandles | null>(null);
  const keys = useRef<Record<string, boolean>>({});
  const stick = useRef({ x: 0, y: 0 });
  const yaw = useRef(0);
  const pitch = useRef(0.35);
  const velY = useRef(0);
  const firstPerson = useRef(false);
  const mode = useRef<MoveMode>("walk");
  const timeRef = useRef<TimeOfDay>("afternoon");
  const soundRef = useRef(true);
  const doneRef = useRef<Record<string, boolean>>({});
  const hudRef = useRef({ place: "", altitude: -1, goalDist: -1 });

  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [modeUi, setModeUi] = useState<MoveMode>("walk");
  const [timeUi, setTimeUi] = useState<TimeOfDay>("afternoon");
  const [soundOn, setSoundOn] = useState(true);
  const [mapOpen, setMapOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [callout, setCallout] = useState("");
  const [place, setPlace] = useState("South Mall");
  const [altitude, setAltitude] = useState(0);
  const [goalDist, setGoalDist] = useState(0);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const mobile = typeof window !== "undefined" && (window.innerWidth < 900 || "ontouchstart" in window);

  soundRef.current = soundOn;
  doneRef.current = done;

  function mark(id: string) {
    setDone((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }

  function travel(id: string) {
    const lm = LANDMARKS.find((l) => l.id === id);
    const world = worldRef.current;
    if (!lm || !world) return;
    world.avatar.position.set(lm.x, 0, lm.z + 4);
    velY.current = 0;
    setMapOpen(false);
    setPlace(lm.name);
    if (id === "drag" || id === "dirty") mark("taco");
    if (id === "stadium" || id === "gate") {
      mark("tailgate");
      mark("kickoff");
    }
    if (id === "tower") mark("tower");
    if (id === "southmall") mark("park");
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let world: WorldHandles;
    try {
      world = createWorld(canvas, mobile);
      worldRef.current = world;
      setReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "WebGL could not start");
      return;
    }

    const resize = () => {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      world.camera.aspect = w / Math.max(h, 1);
      world.camera.updateProjectionMatrix();
      world.renderer.setSize(w, h, false);
    };
    resize();
    window.addEventListener("resize", resize);

    const onKey = (e: KeyboardEvent, down: boolean) => {
      keys.current[e.key.toLowerCase()] = down;
      if (!down) return;
      if (e.key === " ") {
        e.preventDefault();
        velY.current = mode.current === "jetpack" ? 8 : 6;
      }
      if (e.key.toLowerCase() === "c") {
        mode.current = "walk";
        setModeUi("walk");
      }
      if (e.key.toLowerCase() === "j") hookEm();
      if (e.key.toLowerCase() === "v") firstPerson.current = !firstPerson.current;
      if (e.key.toLowerCase() === "t") cycleTime();
      if (e.key.toLowerCase() === "m") setMapOpen((v) => !v);
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = keys.current;
      const inputX = (k["d"] || k["arrowright"] ? 1 : 0) - (k["a"] || k["arrowleft"] ? 1 : 0) + stick.current.x;
      const inputZ = (k["s"] || k["arrowdown"] ? 1 : 0) - (k["w"] || k["arrowup"] ? 1 : 0) + stick.current.y;
      if (k["q"]) yaw.current += dt * 1.6;
      if (k["e"]) yaw.current -= dt * 1.6;
      const speed = mode.current === "scooter" ? 18 : mode.current === "jetpack" ? 14 : 9;
      const boost = k["shift"] ? 1.55 : 1;
      const sin = Math.sin(yaw.current);
      const cos = Math.cos(yaw.current);
      world.avatar.position.x += (inputX * cos + inputZ * sin) * speed * boost * dt;
      world.avatar.position.z += (inputZ * cos - inputX * sin) * speed * boost * dt;
      world.avatar.position.x = Math.max(-180, Math.min(180, world.avatar.position.x));
      world.avatar.position.z = Math.max(-170, Math.min(190, world.avatar.position.z));
      if (mode.current === "jetpack") {
        if (k[" "] || stick.current.y < -0.7) velY.current += 10 * dt;
        velY.current -= 6 * dt;
      } else {
        velY.current -= 18 * dt;
      }
      world.avatar.position.y = Math.max(0, world.avatar.position.y + velY.current * dt);
      if (world.avatar.position.y === 0) velY.current = 0;
      world.avatar.rotation.y = yaw.current;

      const target = world.avatar.position;
      if (firstPerson.current) {
        world.camera.position.set(target.x, target.y + 2.7, target.z);
        world.camera.rotation.set(pitch.current, yaw.current + Math.PI, 0);
      } else {
        world.camera.position.set(target.x - Math.sin(yaw.current) * 10, target.y + 6.2, target.z - Math.cos(yaw.current) * 10);
        world.camera.lookAt(target.x, target.y + 1.8, target.z);
      }

      let nearest = LANDMARKS[0];
      let best = Infinity;
      for (const lm of LANDMARKS) {
        const d = Math.hypot(target.x - lm.x, target.z - lm.z);
        if (d < best) {
          best = d;
          nearest = lm;
        }
      }
      if (best < 8) {
        if (hudRef.current.place !== nearest.name) {
          hudRef.current.place = nearest.name;
          setPlace(nearest.name);
        }
        if (nearest.id === "southmall") mark("park");
        if (nearest.id === "drag" || nearest.id === "dirty") mark("taco");
        if (nearest.id === "stadium" || nearest.id === "gate") {
          mark("tailgate");
          mark("kickoff");
        }
        if (nearest.id === "tower") mark("tower");
      }
      const nextAlt = Math.round(target.y * 3);
      if (hudRef.current.altitude !== nextAlt) {
        hudRef.current.altitude = nextAlt;
        setAltitude(nextAlt);
      }
      const stadium = LANDMARKS[0];
      const nextGoal = Math.round(Math.hypot(target.x - stadium.x, target.z - stadium.z));
      if (hudRef.current.goalDist !== nextGoal) {
        hudRef.current.goalDist = nextGoal;
        setGoalDist(nextGoal);
      }
      world.renderer.render(world.scene, world.camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      world.dispose();
      worldRef.current = null;
    };
    // Start once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function hookEm() {
    worldRef.current?.setHookEm(true);
    mark("hookem");
    setCallout("Hook 'em!");
    beep(soundRef.current, 520);
    window.setTimeout(() => worldRef.current?.setHookEm(false), 900);
    window.setTimeout(() => setCallout(""), 1400);
  }

  function fight() {
    mark("fight");
    setCallout("Texas! 100,000 people yell back: Fight!");
    beep(soundRef.current, 360);
    window.setTimeout(() => beep(soundRef.current, 480), 160);
    window.setTimeout(() => setCallout(""), 2200);
  }

  function cycleTime() {
    const next = TIMES[(TIMES.indexOf(timeRef.current) + 1) % TIMES.length];
    timeRef.current = next;
    setTimeUi(next);
    worldRef.current?.setTimeOfDay(next);
    if (next === "night") mark("tower");
  }

  function setMove(next: MoveMode) {
    mode.current = next;
    setModeUi(next);
  }

  const completed = CHECKLIST.filter((c) => done[c.id]).length;

  return (
    <div className="gameday-root" role="dialog" aria-label="Gameday at Texas">
      <canvas ref={canvasRef} className="gameday-canvas" />
      {!ready && !error ? <div className="gameday-loading">Loading the Forty Acres…</div> : null}
      {error ? (
        <div className="gameday-fallback">
          <h2>Gameday map</h2>
          <p>3D could not start on this device. Use fast travel and the checklist instead.</p>
          <div className="gameday-fast">
            {LANDMARKS.map((lm) => (
              <button key={lm.id} type="button" className="link-btn" onClick={() => setPlace(lm.name)}>
                {lm.name}
              </button>
            ))}
          </div>
          <button type="button" className="primary-btn" onClick={onClose}>
            Close
          </button>
        </div>
      ) : null}

      <div className="gameday-task">
        <strong>
          Gameday checklist · {completed}/{CHECKLIST.length}
        </strong>
        <div className="gameday-progress">
          <span style={{ width: `${(completed / CHECKLIST.length) * 100}%` }} />
        </div>
        <p>{CHECKLIST.find((c) => !done[c.id])?.detail || "You made it to kickoff. Hook 'em!"}</p>
      </div>

      <div className="gameday-mini">
        <div className="gameday-mini-disk" />
        <span>{Math.max(0, 40 + altitude)} ft up · {place}</span>
        <span>Stadium {goalDist} yd</span>
      </div>

      {callout ? <div className="gameday-callout">{callout}</div> : null}

      <div className="gameday-bar">
        <button type="button" onClick={() => setMapOpen(true)}>Map</button>
        <button type="button" onClick={hookEm}>Hook 'em</button>
        <button type="button" onClick={fight}>Texas! Fight!</button>
        <button type="button" onClick={() => setMove(modeUi === "scooter" ? "walk" : "scooter")}>
          {modeUi === "scooter" ? "Walk" : "Scooter"}
        </button>
        <button type="button" onClick={() => setMove(modeUi === "jetpack" ? "walk" : "jetpack")}>
          {modeUi === "jetpack" ? "Drop jetpack" : "Jetpack"}
        </button>
        <button type="button" onClick={cycleTime}>Time: {timeUi}</button>
        <button type="button" onClick={() => setSoundOn((v) => !v)}>{soundOn ? "Sound off" : "Sound on"}</button>
        <button type="button" onClick={() => setHelpOpen(true)}>Help</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>

      {mobile ? (
        <div className="gameday-touch">
          <div
            className="gameday-stick"
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (e.buttons === 0 && e.pointerType === "mouse") return;
              const r = e.currentTarget.getBoundingClientRect();
              stick.current = {
                x: Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (r.width / 2))),
                y: Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (r.height / 2))),
              };
            }}
            onPointerUp={() => {
              stick.current = { x: 0, y: 0 };
            }}
          />
          <div className="gameday-touch-btns">
            <button type="button" onClick={() => { velY.current = mode.current === "jetpack" ? 8 : 6; }}>Climb</button>
            <button type="button" onClick={() => { yaw.current += 0.4; }}>Look</button>
            <button type="button" onClick={() => { firstPerson.current = !firstPerson.current; }}>View</button>
          </div>
        </div>
      ) : null}

      {mapOpen ? (
        <div className="gameday-modal">
          <div className="gameday-modal-card">
            <div className="gameday-modal-head">
              <h2>Forty Acres and downtown</h2>
              <button type="button" className="link-btn" onClick={() => setMapOpen(false)}>Close</button>
            </div>
            <div className="gameday-mapgrid">
              <svg viewBox="0 0 220 280" className="gameday-svg" aria-hidden="true">
                <rect width="220" height="280" fill="#6f8f4e" />
                <rect x="96" y="150" width="28" height="110" fill="#cfcfcf" />
                <rect x="20" y="70" width="18" height="140" fill="#cfcfcf" />
                {LANDMARKS.map((lm) => (
                  <g key={lm.id}>
                    <circle cx={110 + lm.x * 0.7} cy={150 + lm.z * 0.7} r="4" fill="#bf5700" />
                  </g>
                ))}
              </svg>
              <div className="gameday-fast">
                {LANDMARKS.map((lm) => (
                  <button key={lm.id} type="button" className="link-btn" onClick={() => travel(lm.id)}>
                    {lm.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {helpOpen ? (
        <div className="gameday-modal">
          <div className="gameday-modal-card">
            <div className="gameday-modal-head">
              <h2>How to play</h2>
              <button type="button" className="link-btn" onClick={() => setHelpOpen(false)}>Close</button>
            </div>
            <p>Desktop or TV: WASD or arrows to walk, Q/E to turn, Space to climb or jump, Shift to boost, J for Hook 'em, V for first person, T for time of day, M for the map, C to drop the jetpack.</p>
            <p>Phone or iPad: use the left stick to walk and the on-screen buttons to climb, look, and change view.</p>
            <p>This is an unofficial Longhorn Land fan scene, not affiliated with the University of Texas.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
