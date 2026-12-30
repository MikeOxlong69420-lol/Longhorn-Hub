import * as THREE from "three";
import type { ReplayGame, ReplayPlay, ReplayTeam } from "./types";
import { dirOf } from "./types";

export type CamName = "broadcast" | "stands" | "endzone" | "overhead";

function hex(c: string) {
  return new THREE.Color(`#${(c || "333333").replace("#", "")}`);
}

function fieldTexture(homeAbbr: string, awayAbbr: string, homeEndAtZero: boolean, awayColor: string) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext("2d")!;
  g.fillStyle = "#1f7a34";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#1a6b2d";
  for (let i = 0; i < 12; i++) if (i % 2 === 0) g.fillRect((i * c.width) / 12, 0, c.width / 12, c.height);
  const left = homeEndAtZero ? homeAbbr : awayAbbr;
  const right = homeEndAtZero ? awayAbbr : homeAbbr;
  g.fillStyle = "#bf5700";
  g.fillRect(0, 0, c.width * 0.083, c.height);
  g.fillStyle = `#${awayColor.replace("#", "")}`;
  g.fillRect(c.width * 0.917, 0, c.width * 0.083, c.height);
  g.fillStyle = "#fff";
  g.font = "bold 92px sans-serif";
  g.textAlign = "center";
  g.save();
  g.translate(c.width * 0.042, c.height / 2);
  g.rotate(-Math.PI / 2);
  g.fillText(left, 0, 0);
  g.restore();
  g.save();
  g.translate(c.width * 0.958, c.height / 2);
  g.rotate(Math.PI / 2);
  g.fillText(right, 0, 0);
  g.restore();
  g.strokeStyle = "rgba(255,255,255,0.92)";
  g.lineWidth = 4;
  for (let y = 10; y <= 110; y += 5) {
    const x = (y / 120) * c.width;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, c.height);
    g.stroke();
  }
  g.font = "bold 54px sans-serif";
  g.fillStyle = "#fff";
  for (let n = 10; n <= 50; n += 10) {
    const leftYard = n;
    const rightYard = 100 - n;
    for (const yard of [leftYard, rightYard === leftYard ? -1 : rightYard]) {
      if (yard < 0) continue;
      const x = ((yard + 10) / 120) * c.width;
      g.fillText(String(n), x, 150);
      g.fillText(String(n), x, c.height - 110);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function person(color: THREE.Color, pants: number) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.55, 0.9), new THREE.MeshStandardMaterial({ color }));
  body.position.y = 1.9;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 0.75), new THREE.MeshStandardMaterial({ color: pants }));
  legs.position.y = 0.6;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.68, 0.78), new THREE.MeshStandardMaterial({ color: 0xf0d2b0 }));
  head.position.y = 3.05;
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.4, 0.92), new THREE.MeshStandardMaterial({ color: 0xf7f4ee }));
  helm.position.y = 3.5;
  g.add(body, legs, head, helm);
  return g;
}

export interface ReplayScene {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  setCamera: (name: CamName) => void;
  showPlay: (play: ReplayPlay, game: ReplayGame, t: number) => void;
  render: () => void;
  resize: () => void;
  dispose: () => void;
}

export function createReplayScene(canvas: HTMLCanvasElement, game: ReplayGame, mobile: boolean): ReplayScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8eb6d4);
  scene.fog = new THREE.Fog(0x8eb6d4, 90, 180);
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 300);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.2 : 1.6));

  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x2d4a28, 1.05));
  const sun = new THREE.DirectionalLight(0xfff1d2, 1.15);
  sun.position.set(30, 50, 20);
  scene.add(sun);

  const homeAttacksZero = true;
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 53.3),
    new THREE.MeshStandardMaterial({ map: fieldTexture(game.home.abbr, game.away.abbr, homeAttacksZero, game.away.color) }),
  );
  field.rotation.x = -Math.PI / 2;
  scene.add(field);

  const standMat = new THREE.MeshStandardMaterial({ color: 0x8a3d12 });
  for (const z of [-36, 36]) {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(132, 10, 16), standMat);
    lower.position.set(0, 5, z);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(132, 14, 14), standMat);
    upper.position.set(0, 16, z + Math.sign(z) * 9);
    scene.add(lower, upper);
  }
  for (const x of [-68, 68]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(12, 12, 70), standMat);
    end.position.set(x, 6, 0);
    scene.add(end);
  }

  const crowdN = mobile ? 2200 : 5200;
  const crowd = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.85, 1.05, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xbf5700 }),
    crowdN,
  );
  const dummy = new THREE.Object3D();
  const opp = hex(game.away.color);
  for (let i = 0; i < crowdN; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 140) % 12;
    dummy.position.set(-64 + (i % 140) * 0.92, 8.2 + row * 1.15, side * (30.2 + row * 0.95));
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, i % 13 === 0 ? new THREE.Color(0xf4efe8) : i % 7 === 0 ? opp : new THREE.Color(0xbf5700));
  }
  scene.add(crowd);

  for (let i = 0; i < (mobile ? 8 : 16); i++) {
    const bench = person(hex(i < 8 ? game.home.color : game.away.color), 0xf4f1ea);
    bench.position.set(-20 + i * 2.4, 0, i < 8 ? -28.5 : 28.5);
    scene.add(bench);
  }

  const post = new THREE.MeshStandardMaterial({ color: 0xf2c14e });
  for (const x of [-60, 60]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.2, 8, 0.2), post);
    upright.position.set(x, 4, 0);
    scene.add(upright);
  }

  const offense: THREE.Group[] = [];
  const defense: THREE.Group[] = [];
  for (let i = 0; i < 11; i++) {
    offense.push(person(hex(game.home.color), 0xf4f1ea));
    defense.push(person(hex(game.away.color), 0x222222));
    scene.add(offense[i], defense[i]);
  }
  const refs = [person(new THREE.Color(0x111111), 0x111111), person(new THREE.Color(0x111111), 0x111111)];
  refs.forEach((r) => scene.add(r));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), new THREE.MeshStandardMaterial({ color: 0x6b3a1f }));
  scene.add(ball);

  let cam: CamName = "broadcast";
  let focus = new THREE.Vector3(0, 0, 0);

  function placeSide(teamId: string, gameNow: ReplayGame) {
    const offTeam = teamId === gameNow.home.id ? gameNow.home : gameNow.away;
    const defTeam = offTeam.id === gameNow.home.id ? gameNow.away : gameNow.home;
    offense.forEach((p) => tint(p, offTeam));
    defense.forEach((p) => tint(p, defTeam));
  }

  function tint(group: THREE.Group, team: ReplayTeam) {
    const body = group.children[0] as THREE.Mesh;
    (body.material as THREE.MeshStandardMaterial).color = hex(team.color);
  }

  function yardToX(yard: number) {
    return yard - 50;
  }

  function showPlay(play: ReplayPlay, gameNow: ReplayGame, t: number) {
    placeSide(play.off, gameNow);
    const dir = dirOf(play);
    const startX = yardToX(play.sy);
    const endX = yardToX(play.ey);
    const los = startX;
    const kind = play.t.toLowerCase();
    const u = Math.min(1, Math.max(0, t));

    const oForm = [
      [0, 0], [-1.2, -1.2], [-1.2, 1.2], [-1.2, -3], [-1.2, 3], [-1.2, -5], [-1.2, 5],
      [-3.2, 0], [-5.2, 0], [-4.2, -7], [-4.2, 7],
    ];
    const dForm = [
      [1.4, -2], [1.4, 0], [1.4, 2], [1.4, -4], [2.6, -6], [2.6, 6], [3.4, 0],
      [6, -8], [6, 8], [8, -3], [8, 3],
    ];
    offense.forEach((p, i) => {
      const [dx, dz] = oForm[i];
      p.position.set(los + dx * dir, 0, dz);
      p.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    });
    defense.forEach((p, i) => {
      const [dx, dz] = dForm[i];
      p.position.set(los + dx * dir, 0, dz);
      p.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    });
    refs[0].position.set(los - 6 * dir, 0, 10);
    refs[1].position.set(los + 8 * dir, 0, -12);

    const carrier = offense[8];
    const qb = offense[7];
    const receiver = offense[10];
    let ballX = los;
    let ballZ = 0;
    let ballY = 0.4;

    if (kind.includes("kickoff") || kind.includes("punt")) {
      ballX = THREE.MathUtils.lerp(startX, endX, u);
      ballY = 0.4 + Math.sin(u * Math.PI) * 8;
      carrier.position.x = ballX;
    } else if (kind.includes("field goal") || kind.includes("extra point")) {
      const goal = dir > 0 ? 60 : -60;
      ballX = THREE.MathUtils.lerp(los - 7 * dir, goal, u);
      ballY = 0.4 + Math.sin(u * Math.PI) * 6;
    } else if (kind.includes("incomplete")) {
      qb.position.x = los - 3 * dir;
      ballX = THREE.MathUtils.lerp(los - 2 * dir, los + 12 * dir, u);
      ballZ = THREE.MathUtils.lerp(0, 6, u);
      ballY = 0.5 + Math.sin(u * Math.PI) * 3.2;
      if (u > 0.85) ballY = 0.3;
    } else if (kind.includes("interception")) {
      qb.position.x = los - 3 * dir;
      const pick = defense[8];
      ballX = THREE.MathUtils.lerp(los, pick.position.x, Math.min(1, u * 1.4));
      ballZ = THREE.MathUtils.lerp(0, pick.position.z, Math.min(1, u * 1.4));
      ballY = 0.6 + Math.sin(Math.min(1, u * 1.4) * Math.PI) * 3;
      if (u > 0.7) pick.position.x += (u - 0.7) * 8 * -dir;
    } else if (kind.includes("sack")) {
      qb.position.x = THREE.MathUtils.lerp(los, los - 6 * dir, u);
      defense[1].position.x = THREE.MathUtils.lerp(los + 2 * dir, qb.position.x, u);
      ballX = qb.position.x;
    } else if (kind.includes("pass") || kind.includes("reception")) {
      qb.position.x = los - 3 * dir;
      receiver.position.set(THREE.MathUtils.lerp(los + 2 * dir, endX, u), 0, THREE.MathUtils.lerp(7, 4, u));
      if (u < 0.45) {
        ballX = THREE.MathUtils.lerp(qb.position.x, receiver.position.x, u / 0.45);
        ballZ = THREE.MathUtils.lerp(0, receiver.position.z, u / 0.45);
        ballY = 0.6 + Math.sin((u / 0.45) * Math.PI) * 3.4;
      } else {
        ballX = receiver.position.x;
        ballZ = receiver.position.z;
        ballY = 1.1;
      }
    } else if (kind.includes("fumble")) {
      carrier.position.x = THREE.MathUtils.lerp(los, endX, u);
      ballX = carrier.position.x + Math.sin(u * 12) * 0.8;
      ballY = 0.4 + Math.abs(Math.sin(u * 10)) * 0.8;
    } else {
      carrier.position.x = THREE.MathUtils.lerp(los - 4 * dir, endX, u);
      defense[2].position.x = THREE.MathUtils.lerp(los + 2 * dir, endX + 1.2 * dir, u);
      ballX = carrier.position.x;
      ballZ = 0.3;
      ballY = 1.05;
    }

    if (play.sc && u > 0.82) {
      carrier.position.y = Math.abs(Math.sin(u * 20)) * 0.45;
    } else {
      carrier.position.y = 0;
    }

    ball.position.set(ballX, ballY, ballZ);
    focus.set(THREE.MathUtils.lerp(startX, endX, u * 0.7), 0, 0);
  }

  function setCamera(name: CamName) {
    cam = name;
  }

  function render() {
    if (cam === "overhead") camera.position.set(focus.x, 58, 0.1);
    else if (cam === "endzone") camera.position.set(focus.x - 22, 14, 2);
    else if (cam === "stands") camera.position.set(focus.x - 2, 20, 24);
    else camera.position.set(focus.x - 8, 16, 18);
    camera.lookAt(focus.x + 12, 1, -10);
    renderer.render(scene, camera);
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function dispose() {
    renderer.dispose();
  }

  resize();
  return { renderer, camera, setCamera, showPlay, render, resize, dispose };
}
