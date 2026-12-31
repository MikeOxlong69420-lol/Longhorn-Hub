import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { CHECKLIST, LANDMARKS } from "./landmarks";
import { createWorld, type Collider, type MoveMode, type TimeOfDay, type WorldHandles } from "./createWorld";

const TIMES: TimeOfDay[] = ["morning", "afternoon", "dusk", "night"];

function blocked(colliders: Collider[], x: number, y: number, z: number, pad = 0) {
  return colliders.some((c) => y < c.h && Math.abs(x - c.x) < c.hw + pad && Math.abs(z - c.z) < c.hd + pad);
}

const clampX = (x: number) => Math.max(-180, Math.min(180, x));
const clampZ = (z: number) => Math.max(-170, Math.min(190, z));

/** Where a tap lands: the first building it hits, else the grass, else straight ahead. */
function tapTarget(world: WorldHandles, canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const rect = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(
    new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2),
    world.camera,
  );
  const from = world.avatar.position;
  const { origin, direction } = ray.ray;
  let hit: THREE.Vector3 | null = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
  for (const c of world.colliders) {
    const box = new THREE.Box3(new THREE.Vector3(c.x - c.hw, 0, c.z - c.hd), new THREE.Vector3(c.x + c.hw, c.h, c.z + c.hd));
    if (box.containsPoint(origin)) continue;
    const p = ray.ray.intersectBox(box, new THREE.Vector3());
    if (p && (!hit || p.distanceTo(origin) < hit.distanceTo(origin))) hit = p;
  }
  let dx = hit ? hit.x - from.x : direction.x;
  let dz = hit ? hit.z - from.z : direction.z;
  const len = Math.hypot(dx, dz) || 1;
  const reach = hit ? Math.min(len, 140) : 60;
  dx /= len;
  dz /= len;
  return { x: from.x + dx * reach, z: from.z + dz * reach };
}

/** Back a landing spot away from any building it falls inside. */
function openSpot(colliders: Collider[], from: { x: number; z: number }, to: { x: number; z: number }) {
  const x = clampX(to.x);
  const z = clampZ(to.z);
  if (!blocked(colliders, x, 0, z, 1.2)) return { x, z };
  const back = Math.atan2(from.x - x, from.z - z);
  for (let d = 1; d < 80; d += 1) {
    for (const turn of [0, 0.6, -0.6, 1.3, -1.3, 2.2, -2.2, Math.PI]) {
      const nx = clampX(x + Math.sin(back + turn) * d);
      const nz = clampZ(z + Math.cos(back + turn) * d);
      if (!blocked(colliders, nx, 0, nz, 1.2)) return { x: nx, z: nz };
    }
  }
  return { x: from.x, z: from.z };
}

function aimLevel(camera: WorldHandles["camera"], pitch: number, yaw: number) {
  camera.up.set(0, 1, 0);
  camera.rotation.order = "YXZ";
  camera.rotation.set(pitch, yaw, 0);
}

export default function GamedayApp({ onClose }: { onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<WorldHandles | null>(null);
  const keys = useRef<Record<string, boolean>>({});
  const held = useRef({ up: false, down: false, left: false, right: false });
  const yaw = useRef(0);
  const pitch = useRef(0.15);
  const zoom = useRef(12);
  const velY = useRef(0);
  const firstPerson = useRef(false);
  const mode = useRef<MoveMode>("walk");
  const timeRef = useRef<TimeOfDay>("afternoon");
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const press = useRef<{ x: number; y: number; at: number; moved: boolean; cruise: boolean } | null>(null);
  const flight = useRef<{ x: number; z: number; steer: boolean } | null>(null);
  const aerial = useRef(false);
  const pinch = useRef<number | null>(null);

  const [modeUi, setModeUi] = useState<MoveMode>("walk");
  const [firstUi, setFirstUi] = useState(false);
  const [aerialUi, setAerialUi] = useState(false);
  const [timeUi, setTimeUi] = useState<TimeOfDay>("afternoon");
  const [soundOn, setSoundOn] = useState(true);
  const [mapOpen, setMapOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [callout, setCallout] = useState("");
  const [done, setDone] = useState<Record<string, boolean>>({});
  const soundRef = useRef(true);
  soundRef.current = soundOn;

  function mark(id: string) {
    setDone((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }

  function travel(id: string) {
    const lm = LANDMARKS.find((l) => l.id === id);
    const world = worldRef.current;
    if (!lm || !world) return;
    flight.current = { ...openSpot(world.colliders, world.avatar.position, { x: lm.x, z: lm.z + 6 }), steer: true };
    setMapOpen(false);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const mobile = window.innerWidth < 900 || "ontouchstart" in window;
    const world = createWorld(canvas, mobile);
    worldRef.current = world;
    world.camera.up.set(0, 1, 0);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || window.innerWidth));
      const h = Math.max(1, Math.round(rect.height || window.innerHeight));
      world.camera.aspect = w / h;
      world.camera.updateProjectionMatrix();
      world.renderer.setSize(w, h, false);
    };
    resize();
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);

    const onKey = (e: KeyboardEvent, down: boolean) => {
      const key = e.key.toLowerCase();
      keys.current[key] = down;
      if (key.startsWith("arrow")) e.preventDefault();
      if (!down) return;
      if (key === "v") {
        firstPerson.current = !firstPerson.current;
        setFirstUi(firstPerson.current);
      }
      if (key === "m") setMapOpen((v) => !v);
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
      const turn = (held.current.right || k.arrowright || k.d ? 1 : 0) - (held.current.left || k.arrowleft || k.a ? 1 : 0);
      const walk = (held.current.up || k.arrowup || k.w ? 1 : 0) - (held.current.down || k.arrowdown || k.s ? 1 : 0);
      yaw.current -= turn * dt * 1.8;
      const here = world.avatar.position;
      const p = press.current;
      if (p && !p.moved && !p.cruise && now - p.at > 350) p.cruise = true;
      if (p?.cruise) {
        const ahead = { x: here.x - Math.sin(yaw.current) * 30, z: here.z - Math.cos(yaw.current) * 30 };
        flight.current = { x: clampX(ahead.x), z: clampZ(ahead.z), steer: false };
      }
      if (walk || turn) flight.current = null;
      const fly = flight.current;
      if (fly) {
        const dx = fly.x - here.x;
        const dz = fly.z - here.z;
        const left = Math.hypot(dx, dz);
        if (left < 0.4) {
          flight.current = null;
        } else {
          const step = Math.min(left, Math.min(aerial.current ? 60 : 38, left * 2.2 + 3) * dt);
          here.x += (dx / left) * step;
          here.z += (dz / left) * step;
          let lift = left > 10 ? 4 : 0;
          for (let d = 0; d <= Math.min(left, 20); d += 2) {
            for (const c of world.colliders) {
              const over = Math.abs(here.x + (dx / left) * d - c.x) < c.hw + 1 && Math.abs(here.z + (dz / left) * d - c.z) < c.hd + 1;
              if (over) lift = Math.max(lift, c.h + 2.5);
            }
          }
          if (mode.current === "jetpack") lift = Math.max(lift, here.y);
          here.y += (lift - here.y) * Math.min(1, dt * 5);
          velY.current = 0;
          if (fly.steer && left > 2) {
            const want = Math.atan2(-dx, -dz);
            const off = Math.atan2(Math.sin(want - yaw.current), Math.cos(want - yaw.current));
            yaw.current += off * Math.min(1, dt * 3);
          }
        }
      }
      const speed = mode.current === "scooter" ? 16 : mode.current === "jetpack" ? 12 : 8;
      const sin = Math.sin(yaw.current);
      const cos = Math.cos(yaw.current);
      const nextX = world.avatar.position.x - sin * walk * speed * dt;
      const nextZ = world.avatar.position.z - cos * walk * speed * dt;
      if (!blocked(world.colliders, nextX, world.avatar.position.y, world.avatar.position.z, 0.7)) world.avatar.position.x = nextX;
      if (!blocked(world.colliders, world.avatar.position.x, world.avatar.position.y, nextZ, 0.7)) world.avatar.position.z = nextZ;
      world.avatar.position.x = Math.max(-180, Math.min(180, world.avatar.position.x));
      world.avatar.position.z = Math.max(-170, Math.min(190, world.avatar.position.z));

      if (flight.current) {
        velY.current = 0;
      } else if (mode.current === "jetpack") {
        if (k[" "] || held.current.up) velY.current += 8 * dt;
        velY.current -= 5 * dt;
      } else {
        velY.current -= 18 * dt;
      }
      world.avatar.position.y = Math.max(0, world.avatar.position.y + velY.current * dt);
      if (world.avatar.position.y === 0) velY.current = 0;
      world.avatar.rotation.y = yaw.current;
      world.avatar.visible = aerial.current || !firstPerson.current;

      const target = world.avatar.position;
      if (aerial.current) {
        const high = zoom.current * 3.4;
        const back = high * 0.75;
        world.camera.position.set(target.x + Math.sin(yaw.current) * back, Math.max(high, target.y + 12), target.z + Math.cos(yaw.current) * back);
        aimLevel(world.camera, Math.atan2(-world.camera.position.y, back + 14), yaw.current);
      } else if (firstPerson.current) {
        let camX = target.x;
        let camZ = target.z;
        if (blocked(world.colliders, camX, target.y + 2.6, camZ, 0.2)) {
          camX += Math.sin(yaw.current) * 1.2;
          camZ += Math.cos(yaw.current) * 1.2;
        }
        world.camera.position.set(camX, target.y + 2.6, camZ);
        aimLevel(world.camera, pitch.current, yaw.current);
      } else {
        let dist = zoom.current;
        for (let i = 0; i < 8; i++) {
          const cx = target.x + Math.sin(yaw.current) * dist;
          const cz = target.z + Math.cos(yaw.current) * dist;
          const cy = target.y + 3.2 + dist * 0.28;
          if (!blocked(world.colliders, cx, cy, cz, 0.4)) break;
          dist = Math.max(3.2, dist - 1.2);
        }
        const camX = target.x + Math.sin(yaw.current) * dist;
        const camY = target.y + 3.4 + dist * 0.22;
        const camZ = target.z + Math.cos(yaw.current) * dist;
        world.camera.position.set(camX, camY, camZ);
        const dx = target.x - camX;
        const dy = target.y + 1.6 - camY;
        const dz = target.z - camZ;
        aimLevel(world.camera, Math.atan2(dy, Math.hypot(dx, dz) || 0.0001), Math.atan2(-dx, -dz));
      }
      world.camera.updateMatrixWorld();

      canvas.dataset.x = target.x.toFixed(2);
      canvas.dataset.y = target.y.toFixed(2);
      canvas.dataset.z = target.z.toFixed(2);
      canvas.dataset.yaw = yaw.current.toFixed(3);
      canvas.dataset.flying = flight.current ? "yes" : "no";
      canvas.dataset.view = aerial.current ? "aerial" : firstPerson.current ? "first" : "third";
      canvas.dataset.zoom = zoom.current.toFixed(1);
      canvas.dataset.roll = world.camera.matrixWorld.elements[1].toFixed(4);

      for (const lm of LANDMARKS) {
        if (Math.hypot(target.x - lm.x, target.z - lm.z) < 8) {
          if (lm.id === "southmall") mark("park");
          if (lm.id === "drag" || lm.id === "dirty") mark("taco");
          if (lm.id === "stadium" || lm.id === "gate") {
            mark("tailgate");
            mark("kickoff");
          }
          if (lm.id === "tower") mark("tower");
        }
      }
      world.renderer.render(world.scene, world.camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.visualViewport?.removeEventListener("resize", resize);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      world.dispose();
      worldRef.current = null;
    };
  }, []);

  function hold(name: keyof typeof held.current, on: boolean) {
    held.current[name] = on;
  }

  function dropJetpack() {
    mode.current = "walk";
    setModeUi("walk");
    if (worldRef.current) worldRef.current.avatar.position.y = 0;
    velY.current = 0;
  }

  const completed = CHECKLIST.filter((c) => done[c.id]).length;

  return (
    <div className="gameday-root" role="dialog" aria-label="Gameday at Texas">
      <canvas
        ref={canvasRef}
        className="gameday-canvas"
        onPointerDown={(e) => {
          if (drag.current) {
            press.current = null;
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          press.current = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false, cruise: false };
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={(e) => {
          if (!drag.current || drag.current.id !== e.pointerId) return;
          const p = press.current;
          if (p && !p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) p.moved = true;
          if (p && !p.moved && !p.cruise) return;
          if (flight.current) flight.current.steer = false;
          yaw.current -= (e.clientX - drag.current.x) * 0.005;
          pitch.current = Math.max(-0.4, Math.min(0.5, pitch.current - (e.clientY - drag.current.y) * 0.004));
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          const p = press.current;
          const world = worldRef.current;
          drag.current = null;
          press.current = null;
          if (!p || !world) return;
          const from = world.avatar.position;
          if (p.cruise) {
            const ahead = { x: from.x - Math.sin(yaw.current) * 5, z: from.z - Math.cos(yaw.current) * 5 };
            flight.current = { ...openSpot(world.colliders, from, ahead), steer: false };
          } else if (!p.moved) {
            flight.current = { ...openSpot(world.colliders, from, tapTarget(world, e.currentTarget, e.clientX, e.clientY)), steer: true };
          }
        }}
        onPointerCancel={() => {
          if (press.current?.cruise && worldRef.current) {
            const from = worldRef.current.avatar.position;
            flight.current = { ...openSpot(worldRef.current.colliders, from, from), steer: false };
          }
          drag.current = null;
          press.current = null;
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
            zoom.current = Math.max(6, Math.min(28, zoom.current + (pinch.current - dist) * 0.03));
            pinch.current = dist;
          }
        }}
      />

      <div className="gameday-task">
        <strong>Checklist · {completed}/{CHECKLIST.length}</strong>
        <p>{CHECKLIST.find((c) => !done[c.id])?.detail || "You made it to kickoff."}</p>
      </div>
      {callout ? <div className="gameday-callout">{callout}</div> : null}

      <div className="gameday-dpad" aria-label="Move">
        {(["up", "left", "right", "down"] as const).map((name) => (
          <button
            key={name}
            type="button"
            className={name}
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              hold(name, true);
            }}
            onPointerUp={() => hold(name, false)}
            onPointerCancel={() => hold(name, false)}
          >
            {name === "up" ? "▲" : name === "down" ? "▼" : name === "left" ? "◀" : "▶"}
          </button>
        ))}
      </div>

      <div className="gameday-zoom">
        <button type="button" onClick={() => { zoom.current = Math.max(6, zoom.current - 3); }}>Zoom +</button>
        <button type="button" onClick={() => { zoom.current = Math.min(28, zoom.current + 3); }}>Zoom -</button>
        <button type="button" onClick={() => { aerial.current = !aerial.current; setAerialUi(aerial.current); }}>
          {aerialUi ? "Ground view" : "Sky view"}
        </button>
        <button type="button" onClick={() => { aerial.current = false; setAerialUi(false); firstPerson.current = !firstPerson.current; setFirstUi(firstPerson.current); }}>
          {firstUi ? "Third person" : "First person"}
        </button>
      </div>

      {modeUi === "jetpack" ? (
        <div className="gameday-fly">
          <button type="button" onPointerDown={() => { velY.current = 7; }} onPointerUp={() => { velY.current = 0; }}>Climb</button>
          <button type="button" onPointerDown={() => { velY.current = -6; }} onPointerUp={() => { velY.current = 0; }}>Descend</button>
        </div>
      ) : null}

      <div className="gameday-bar">
        <button type="button" onClick={() => setMapOpen(true)}>Map</button>
        <button type="button" onClick={() => setMoreOpen((v) => !v)}>More</button>
        <button type="button" onClick={onClose}>Close</button>
      </div>

      {moreOpen ? (
        <div className="gameday-more">
          <button type="button" onClick={() => { worldRef.current?.setHookEm(true); mark("hookem"); setCallout("Hook 'em!"); window.setTimeout(() => setCallout(""), 1200); }}>Hook 'em</button>
          <button type="button" onClick={() => { mark("fight"); setCallout("Texas! Fight!"); window.setTimeout(() => setCallout(""), 1400); }}>Texas! Fight!</button>
          <button type="button" onClick={() => { const next = mode.current === "scooter" ? "walk" : "scooter"; mode.current = next; setModeUi(next); }}>{modeUi === "scooter" ? "Walk" : "Scooter"}</button>
          <button type="button" onClick={() => { if (mode.current === "jetpack") dropJetpack(); else { mode.current = "jetpack"; setModeUi("jetpack"); } }}>{modeUi === "jetpack" ? "Drop jetpack" : "Jetpack"}</button>
          <button type="button" onClick={() => { const next = TIMES[(TIMES.indexOf(timeRef.current) + 1) % TIMES.length]; timeRef.current = next; setTimeUi(next); worldRef.current?.setTimeOfDay(next); }}>Time: {timeUi}</button>
          <button type="button" onClick={() => setSoundOn((v) => !v)}>{soundOn ? "Sound off" : "Sound on"}</button>
          <button type="button" onClick={() => setHelpOpen(true)}>Help</button>
        </div>
      ) : null}

      {mapOpen ? (
        <div className="gameday-modal">
          <div className="gameday-modal-card">
            <div className="gameday-modal-head">
              <h2>Forty Acres and downtown</h2>
              <button type="button" className="link-btn" onClick={() => setMapOpen(false)}>Close</button>
            </div>
            <div className="gameday-fast">
              {LANDMARKS.map((lm) => (
                <button key={lm.id} type="button" className="link-btn" onClick={() => travel(lm.id)}>{lm.name}</button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {helpOpen ? (
        <div className="gameday-modal">
          <div className="gameday-modal-card">
            <h2>How to move</h2>
            <p>Tap anywhere to fly there. Press and hold to keep flying, and drag to steer. Sky view lets you fly around from above. The arrows still walk and turn, and + and − zoom.</p>
            <button type="button" className="link-btn" onClick={() => setHelpOpen(false)}>Close</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
