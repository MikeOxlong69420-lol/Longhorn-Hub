import * as THREE from "three";
import type { ReplayGame, ReplayPlay, ReplayTeam } from "./types";
import { dirOf } from "./types";

export type CamName = "broadcast" | "stands" | "endzone" | "overhead";

function hex(c: string) {
  return new THREE.Color(`#${(c || "333333").replace("#", "")}`);
}

function fieldTexture(homeAbbr: string, awayAbbr: string, awayColor: string) {
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 910;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2f8a3c";
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 20; i++) {
    g.fillStyle = i % 2 ? "#2a7d36" : "#348f40";
    g.fillRect((i * c.width) / 20, 0, c.width / 20, c.height);
  }
  g.fillStyle = "#bf5700";
  g.fillRect(0, 0, c.width * 0.0833, c.height);
  g.fillStyle = `#${awayColor.replace("#", "") || "1d3f8a"}`;
  g.fillRect(c.width * 0.9167, 0, c.width * 0.0833, c.height);
  g.fillStyle = "#fff";
  g.font = "bold 78px sans-serif";
  g.textAlign = "center";
  g.save();
  g.translate(c.width * 0.042, c.height / 2);
  g.rotate(-Math.PI / 2);
  g.fillText("TEXAS", 0, 0);
  g.restore();
  g.save();
  g.translate(c.width * 0.958, c.height / 2);
  g.rotate(Math.PI / 2);
  g.fillText(awayAbbr, 0, 0);
  g.restore();
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 3;
  for (let yard = 0; yard <= 100; yard++) {
    const x = ((yard + 10) / 120) * c.width;
    if (yard % 5 === 0) {
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, c.height);
      g.stroke();
    } else {
      g.lineWidth = 3;
      for (const hy of [c.height * 0.36, c.height * 0.64]) {
        g.beginPath();
        g.moveTo(x, hy - 7);
        g.lineTo(x, hy + 7);
        g.stroke();
      }
    }
  }
  g.fillStyle = "#fff";
  g.font = "bold 46px sans-serif";
  for (let n = 10; n <= 50; n += 10) {
    for (const yard of [n, 100 - n]) {
      const x = ((yard + 10) / 120) * c.width;
      g.fillText(String(n), x, 78);
      g.fillText(String(n), x, c.height - 42);
    }
  }
  g.font = "bold 28px sans-serif";
  g.fillText(homeAbbr, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function numberTex(n: string, fg: string) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = fg;
  g.font = "bold 42px sans-serif";
  g.textAlign = "center";
  g.fillText(n, 32, 46);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function person(jersey: THREE.Color, pants: THREE.Color, helmet: THREE.Color, num: string) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9956a });
  const jMat = new THREE.MeshStandardMaterial({ color: jersey });
  const pMat = new THREE.MeshStandardMaterial({ color: pants });
  const hMat = new THREE.MeshStandardMaterial({ color: helmet });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.32), jMat);
  torso.position.y = 1.12;
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.22, 0.3), pMat);
  hips.position.y = 0.74;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.2), pMat);
  const legR = legL.clone();
  legL.position.set(-0.13, 0.34, 0);
  legR.position.set(0.13, 0.34, 0);
  legL.name = "legL";
  legR.name = "legR";
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.14), jMat);
  const armR = armL.clone();
  armL.position.set(-0.36, 1.12, 0);
  armR.position.set(0.36, 1.12, 0);
  armL.name = "armL";
  armR.name = "armR";
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), skin);
  head.position.y = 1.54;
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.4), hMat);
  helm.position.y = 1.68;
  const numMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.28),
    new THREE.MeshBasicMaterial({ map: numberTex(num, "#ffffff"), transparent: true }),
  );
  numMesh.position.set(0, 1.14, 0.17);
  g.add(torso, hips, legL, legR, armL, armR, head, helm, numMesh);
  g.scale.setScalar(1.55);
  g.userData.jersey = jMat;
  g.userData.pants = pMat;
  g.userData.helmet = hMat;
  return g;
}

function pose(p: THREE.Group, run: number, action: "idle" | "run" | "throw" | "catch" | "block" | "celebrate") {
  const legL = p.getObjectByName("legL");
  const legR = p.getObjectByName("legR");
  const armL = p.getObjectByName("armL");
  const armR = p.getObjectByName("armR");
  const swing = Math.sin(run * 10) * 0.55;
  if (legL && legR) {
    legL.rotation.x = action === "run" ? swing : 0;
    legR.rotation.x = action === "run" ? -swing : 0;
  }
  if (armL && armR) {
    armL.rotation.x = action === "run" ? -swing : action === "celebrate" ? -2.4 : action === "block" ? -1.1 : 0;
    armR.rotation.x = action === "throw" ? -2.2 : action === "catch" ? -1.8 : action === "run" ? swing : action === "celebrate" ? -2.4 : 0;
  }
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
  scene.background = new THREE.Color(0x87b4d4);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3d5a32, 0.95));
  const sun = new THREE.DirectionalLight(0xfff4dc, 1.25);
  sun.position.set(20, 40, 16);
  scene.add(sun);
  for (const [x, z] of [[-40, -32], [40, -32], [-40, 32], [40, 32]] as const) {
    const lamp = new THREE.PointLight(0xfff1d0, 0.35, 70);
    lamp.position.set(x, 22, z);
    scene.add(lamp);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 22, 6), new THREE.MeshStandardMaterial({ color: 0x888888 }));
    pole.position.set(x, 11, z);
    scene.add(pole);
  }

  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 53.3),
    new THREE.MeshStandardMaterial({ map: fieldTexture(game.home.abbr, game.away.abbr, game.away.color), roughness: 0.9 }),
  );
  field.rotation.x = -Math.PI / 2;
  scene.add(field);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(150, 86), new THREE.MeshStandardMaterial({ color: 0x1d6a30 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.04;
  scene.add(apron);

  const crowdCanvas = document.createElement("canvas");
  crowdCanvas.width = 1024;
  crowdCanvas.height = 256;
  const cg = crowdCanvas.getContext("2d")!;
  cg.fillStyle = "#8a3d12";
  cg.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 1800; i++) {
    cg.fillStyle = i % 9 === 0 ? "#f4efe8" : i % 6 === 0 ? `#${game.away.color}` : "#bf5700";
    cg.fillRect((i * 17) % 1024, (i * 11) % 256, 8, 12);
  }
  const crowdTex = new THREE.CanvasTexture(crowdCanvas);
  crowdTex.wrapS = THREE.RepeatWrapping;
  crowdTex.repeat.set(4, 1);
  const standMat = new THREE.MeshStandardMaterial({ color: 0x6e675f });
  const seatMat = new THREE.MeshStandardMaterial({ map: crowdTex });
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(136, 22, 18), standMat);
    wall.position.set(0, 11, side * 40);
    scene.add(wall);
    for (let row = 0; row < 12; row++) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(132, 1.15, 1.7), seatMat);
      deck.position.set(0, 1.3 + row * 1.2, side * (28.6 + row * 1.35));
      scene.add(deck);
    }
  }
  for (const end of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(16, 14, 78), standMat);
    wall.position.set(end * 72, 7, 0);
    scene.add(wall);
    for (let row = 0; row < 8; row++) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.15, 70), seatMat);
      deck.position.set(end * (62.5 + row * 1.35), 1.3 + row * 1.2, 0);
      scene.add(deck);
    }
  }

  const crowdN = mobile ? 5000 : 11000;
  const crowd = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.95, 1.15, 0.62),
    new THREE.MeshStandardMaterial({ color: 0xbf5700 }),
    crowdN,
  );
  const dummy = new THREE.Object3D();
  const opp = hex(game.away.color);
  const orange = new THREE.Color(0xbf5700);
  const white = new THREE.Color(0xf3efe8);
  for (let i = 0; i < crowdN; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 220) % 12;
    dummy.position.set(-64 + (i % 220) * 0.58, 2.2 + row * 1.2, side * (28.7 + row * 1.35));
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    const awaySection = side > 0 && (i % 220) > 150;
    crowd.setColorAt(i, i % 15 === 0 ? white : awaySection ? opp : orange);
  }
  scene.add(crowd);

  const board = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 1), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x331100 }));
  board.position.set(0, 16, -46);
  scene.add(board);

  const postMat = new THREE.MeshStandardMaterial({ color: 0xf0c43a });
  for (const x of [-60, 60]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 6, 8), postMat);
    base.position.set(x, 3, 0);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 7.4), postMat);
    cross.position.set(x, 6, 0);
    const upL = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 8, 8), postMat);
    const upR = upL.clone();
    upL.position.set(x, 10, -3.6);
    upR.position.set(x, 10, 3.6);
    scene.add(base, cross, upL, upR);
  }

  const offense: THREE.Group[] = [];
  const defense: THREE.Group[] = [];
  for (let i = 0; i < 11; i++) {
    offense.push(person(hex(game.home.color), hex(game.home.alt), new THREE.Color(0xf4f1ea), String(10 + i)));
    defense.push(person(hex(game.away.color), hex(game.away.alt), hex(game.away.color), String(20 + i)));
    scene.add(offense[i], defense[i]);
  }
  const refs = [person(new THREE.Color(0x111111), new THREE.Color(0x111111), new THREE.Color(0x111111), ""), person(new THREE.Color(0xeeeeee), new THREE.Color(0x111111), new THREE.Color(0xffffff), "")];
  refs.forEach((r) => scene.add(r));

  const benchN = mobile ? 16 : 28;
  for (let i = 0; i < benchN; i++) {
    const homeSide = i < benchN / 2;
    const staff = i % 4 === 0;
    const p = person(
      staff ? new THREE.Color(0xf4f1ea) : hex(homeSide ? game.home.color : game.away.color),
      new THREE.Color(0x222222),
      new THREE.Color(0xf4f1ea),
      "",
    );
    p.position.set(-22 + (i % (benchN / 2)) * 1.55, 0, homeSide ? -27.2 : 27.2);
    p.scale.setScalar(1.15);
    scene.add(p);
  }

  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshStandardMaterial({ color: 0x7a3e1d }));
  ball.scale.set(1.3, 0.8, 0.8);
  scene.add(ball);

  const sparks: THREE.Mesh[] = [];
  for (let i = 0; i < (mobile ? 12 : 28); i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffc14d : 0xfff4d2 }));
    s.visible = false;
    sparks.push(s);
    scene.add(s);
  }

  let cam: CamName = "broadcast";
  const focus = new THREE.Vector3();
  const camPos = new THREE.Vector3(0, 28, 34);
  const look = new THREE.Vector3();

  function dress(group: THREE.Group, team: ReplayTeam) {
    (group.userData.jersey as THREE.MeshStandardMaterial).color = hex(team.color);
    (group.userData.pants as THREE.MeshStandardMaterial).color = hex(team.alt || "f4f1ea");
    (group.userData.helmet as THREE.MeshStandardMaterial).color = team.id === "251" ? new THREE.Color(0xf7f4ee) : hex(team.color);
  }

  function yardToX(yard: number) {
    return yard - 50;
  }

  function showPlay(play: ReplayPlay, gameNow: ReplayGame, t: number) {
    const offTeam = play.off === gameNow.home.id ? gameNow.home : gameNow.away;
    const defTeam = offTeam.id === gameNow.home.id ? gameNow.away : gameNow.home;
    offense.forEach((p) => dress(p, offTeam));
    defense.forEach((p) => dress(p, defTeam));
    const dir = dirOf(play);
    const startX = yardToX(play.sy);
    const endX = yardToX(play.ey);
    const kind = play.t.toLowerCase();
    const u = Math.min(1, Math.max(0, t));
    const oForm = [[0, 0], [-1.1, -1.1], [-1.1, 1.1], [-1.1, -2.6], [-1.1, 2.6], [-1.1, -4.2], [-1.1, 4.2], [-3.4, 0], [-5.4, 0], [-4.6, -7.2], [-4.6, 7.2]];
    const dForm = [[1.3, -1.6], [1.3, 0], [1.3, 1.6], [1.3, -3.4], [2.4, -5.4], [2.4, 5.4], [3.2, 0], [6.2, -8], [6.2, 8], [8.2, -3], [8.2, 3]];

    offense.forEach((p, i) => {
      p.position.set(startX + oForm[i][0] * dir, 0, oForm[i][1]);
      p.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      pose(p, u, i < 7 ? "block" : "idle");
    });
    defense.forEach((p, i) => {
      p.position.set(startX + dForm[i][0] * dir, 0, dForm[i][1]);
      p.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      pose(p, u, "idle");
    });
    refs[0].position.set(startX - 5 * dir, 0, 9);
    refs[1].position.set(startX + 7 * dir, 0, -11);

    const qb = offense[7];
    const rb = offense[8];
    const wr = offense[10];
    let ballX = startX;
    let ballZ = 0;
    let ballY = 0.35;
    const progress = THREE.MathUtils.lerp(startX, endX, u);

    if (kind.includes("kickoff") || kind.includes("punt")) {
      ballX = progress;
      ballY = 0.4 + Math.sin(u * Math.PI) * 9;
    } else if (kind.includes("field goal") || kind.includes("extra point")) {
      ballX = THREE.MathUtils.lerp(startX - 7 * dir, dir > 0 ? 60 : -60, u);
      ballY = 0.4 + Math.sin(u * Math.PI) * 7;
    } else if (kind.includes("incomplete")) {
      qb.position.x = startX - 3.2 * dir;
      pose(qb, u, u < 0.4 ? "throw" : "idle");
      wr.position.set(THREE.MathUtils.lerp(startX + 2 * dir, startX + 14 * dir, u), 0, 7);
      pose(wr, u, "run");
      ballX = THREE.MathUtils.lerp(qb.position.x, wr.position.x, u);
      ballZ = THREE.MathUtils.lerp(0, 7, u);
      ballY = 0.5 + Math.sin(u * Math.PI) * 3.4;
      if (u > 0.88) ballY = 0.25;
    } else if (kind.includes("interception")) {
      qb.position.x = startX - 3 * dir;
      pose(qb, u, "throw");
      const pick = defense[8];
      ballX = THREE.MathUtils.lerp(startX, pick.position.x, Math.min(1, u * 1.3));
      ballZ = THREE.MathUtils.lerp(0, pick.position.z, Math.min(1, u * 1.3));
      ballY = 0.6 + Math.sin(Math.min(1, u * 1.3) * Math.PI) * 3;
      if (u > 0.65) {
        pick.position.x += (u - 0.65) * 10 * -dir;
        pose(pick, u, "run");
      }
    } else if (kind.includes("sack")) {
      qb.position.x = THREE.MathUtils.lerp(startX, startX - 5 * dir, u);
      defense[1].position.x = THREE.MathUtils.lerp(startX + 2 * dir, qb.position.x, u);
      pose(defense[1], u, "run");
      ballX = qb.position.x;
      ballY = 0.9;
    } else if (kind.includes("pass") || kind.includes("reception") || kind.includes("touchdown") && kind.includes("pass")) {
      qb.position.x = startX - 3.2 * dir;
      pose(qb, u, u < 0.35 ? "throw" : "idle");
      wr.position.set(u < 0.4 ? startX + 8 * dir : progress, 0, THREE.MathUtils.lerp(7, 3, u));
      pose(wr, u, u < 0.4 ? "run" : "catch");
      if (u < 0.4) {
        ballX = THREE.MathUtils.lerp(qb.position.x, wr.position.x, u / 0.4);
        ballZ = THREE.MathUtils.lerp(0, wr.position.z, u / 0.4);
        ballY = 0.6 + Math.sin((u / 0.4) * Math.PI) * 3.6;
      } else {
        ballX = wr.position.x;
        ballZ = wr.position.z;
        ballY = 1.15;
      }
    } else if (kind.includes("fumble")) {
      rb.position.x = progress;
      pose(rb, u, "run");
      ballX = rb.position.x + Math.sin(u * 14) * 0.7;
      ballY = 0.35 + Math.abs(Math.sin(u * 12)) * 0.7;
    } else {
      rb.position.x = THREE.MathUtils.lerp(startX - 4.5 * dir, endX, u);
      pose(rb, u, "run");
      defense[2].position.x = THREE.MathUtils.lerp(startX + 2 * dir, endX + dir, u);
      pose(defense[2], u, u > 0.75 ? "block" : "run");
      offense.slice(0, 7).forEach((p) => {
        p.position.x += Math.min(u, 0.7) * 1.4 * dir;
        pose(p, u, "block");
      });
      ballX = rb.position.x;
      ballZ = 0.15;
      ballY = 1.05;
    }

    if (play.sc && u > 0.8) {
      const star = kind.includes("pass") ? wr : rb;
      pose(star, u, "celebrate");
      star.position.y = Math.abs(Math.sin(u * 16)) * 0.25;
      sparks.forEach((s, i) => {
        s.visible = true;
        const a = (i / sparks.length) * Math.PI * 2;
        const r = (u - 0.8) * 18;
        s.position.set(endX + Math.cos(a) * r, 2 + Math.sin(a * 2) * r * 0.6, Math.sin(a) * r);
      });
    } else {
      sparks.forEach((s) => {
        s.visible = false;
      });
    }

    ball.position.set(ballX, ballY, ballZ);
    focus.set(THREE.MathUtils.lerp(focus.x || ballX, ballX, 0.18), 0, THREE.MathUtils.lerp(focus.z, ballZ, 0.12));
  }

  function setCamera(name: CamName) {
    cam = name;
  }

  function render() {
    const want = new THREE.Vector3();
    if (cam === "overhead") want.set(focus.x, 52, 0.1);
    else if (cam === "endzone") want.set(focus.x - 26, 12, 1);
    else if (cam === "stands") want.set(focus.x - 2, 16, 26);
    else want.set(focus.x - 6, 22, 24);
    camPos.lerp(want, 0.22);
    look.lerp(new THREE.Vector3(focus.x, 0.5, -4), 0.25);
    camera.position.copy(camPos);
    camera.lookAt(look);
    renderer.render(scene, camera);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || canvas.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || canvas.clientHeight || window.innerHeight));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  resize();
  return { renderer, camera, setCamera, showPlay, render, resize, dispose: () => renderer.dispose() };
}
