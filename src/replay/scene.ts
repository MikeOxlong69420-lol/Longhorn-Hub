import * as THREE from "three";
import type { ReplayGame, ReplayPlay, ReplayTeam } from "./types";
import type { ParsedPlay } from "./parse";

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
  showPlay: (play: ReplayPlay, parsed: ParsedPlay, game: ReplayGame, phase: "lineup" | "action" | "hold", u: number) => void;
  setZoom: (zoom: number) => void;
  nudgeZoom: (delta: number) => void;
  zoom: () => number;
  ballScreen: () => { x: number; y: number; visible: boolean };
  defenderTravel: () => number[];
  render: () => void;
  resize: () => void;
  dispose: () => void;
}

export function createReplayScene(canvas: HTMLCanvasElement, game: ReplayGame, mobile: boolean): ReplayScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87b4d4);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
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

  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.95, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xc4622d, emissive: 0x5a2208, roughness: 0.45 }),
  );
  ball.scale.set(1.35, 0.9, 0.9);
  scene.add(ball);
  const ballRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.05, 0.08, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff4d2 }),
  );
  ballRing.rotation.x = Math.PI / 2;
  scene.add(ballRing);

  const los = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 53.3), new THREE.MeshBasicMaterial({ color: 0x3aa0ff }));
  los.rotation.x = -Math.PI / 2;
  los.position.y = 0.04;
  scene.add(los);
  const fdLine = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 53.3), new THREE.MeshBasicMaterial({ color: 0xffe14a }));
  fdLine.rotation.x = -Math.PI / 2;
  fdLine.position.y = 0.05;
  scene.add(fdLine);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.2, 8), new THREE.MeshBasicMaterial({ color: 0xfff4d2 }));
  arrow.rotation.z = -Math.PI / 2;
  scene.add(arrow);

  const tagCanvas = document.createElement("canvas");
  tagCanvas.width = 256;
  tagCanvas.height = 64;
  const tagTex = new THREE.CanvasTexture(tagCanvas);
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false }));
  tag.scale.set(6.4, 1.6, 1);
  scene.add(tag);
  let tagText = "";

  const sparks: THREE.Mesh[] = [];
  for (let i = 0; i < (mobile ? 12 : 28); i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffc14d : 0xfff4d2 }));
    s.visible = false;
    sparks.push(s);
    scene.add(s);
  }

  let cam: CamName = "broadcast";
  let zoom = 1;
  let pull = 1;
  const focus = new THREE.Vector3();
  const camPos = new THREE.Vector3(0, 16, 22);
  const look = new THREE.Vector3();
  const ballNdc = new THREE.Vector3();

  function dress(group: THREE.Group, team: ReplayTeam) {
    (group.userData.jersey as THREE.MeshStandardMaterial).color = hex(team.color);
    (group.userData.pants as THREE.MeshStandardMaterial).color = hex(team.alt || "f4f1ea");
    (group.userData.helmet as THREE.MeshStandardMaterial).color = team.id === "251" ? new THREE.Color(0xf7f4ee) : hex(team.color);
  }

  function yardToX(yard: number) {
    return yard - 50;
  }

  function setNum(group: THREE.Group, num: string) {
    const mesh = group.children.find((c) => (c as THREE.Mesh).isMesh && ((c as THREE.Mesh).material as THREE.MeshBasicMaterial)?.map) as THREE.Mesh | undefined;
    if (!mesh || !num || group.userData.num === num) return;
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.map = numberTex(num, "#ffffff");
    mat.needsUpdate = true;
    group.userData.num = num;
  }

  function lane(side: ParsedPlay["side"], dir: number) {
    if (side === "left") return dir * 7;
    if (side === "right") return -dir * 7;
    return 0;
  }

  function holdBall(x: number, y: number, z: number) {
    ball.position.set(x, y, z);
    ballRing.position.set(x, 0.08, z);
  }

  function showTag(text: string, x: number, z: number) {
    if (text !== tagText) {
      const g = tagCanvas.getContext("2d")!;
      g.clearRect(0, 0, 256, 64);
      g.fillStyle = "rgba(8,8,8,0.78)";
      g.fillRect(0, 0, 256, 64);
      g.fillStyle = "#fff";
      g.font = "bold 36px sans-serif";
      g.textAlign = "center";
      g.fillText(text, 128, 44);
      tagTex.needsUpdate = true;
      tagText = text;
    }
    tag.visible = !!text;
    tag.position.set(x, 4.3, z);
  }

  function showPlay(play: ReplayPlay, parsed: ParsedPlay, gameNow: ReplayGame, phase: "lineup" | "action" | "hold", u: number) {
    const offTeam = play.off === gameNow.home.id ? gameNow.home : gameNow.away;
    const defTeam = offTeam.id === gameNow.home.id ? gameNow.away : gameNow.home;
    offense.forEach((p) => dress(p, offTeam));
    defense.forEach((p) => dress(p, defTeam));
    const dir = parsed.dir;
    const startX = yardToX(parsed.start);
    const endX = yardToX(parsed.end);
    const catchX = yardToX(parsed.catchAt ?? parsed.end);
    const t = phase === "lineup" ? 0 : phase === "hold" ? 1 : Math.min(1, Math.max(0, u));
    const oForm = [[0, 0], [-1.1, -1.1], [-1.1, 1.1], [-1.1, -2.6], [-1.1, 2.6], [-1.1, -4.2], [-1.1, 4.2], [-3.4, 0], [-5.4, 0], [-4.6, -7.2], [-4.6, 7.2]];
    const dForm = [[1.3, -1.6], [1.3, 0], [1.3, 1.6], [1.3, -3.4], [2.4, -5.4], [2.4, 5.4], [3.2, 0], [6.2, -8], [6.2, 8], [8.2, -3], [8.2, 3]];
    const kick = parsed.outcome === "kickoff" || parsed.outcome === "punt" || parsed.outcome === "touchback" || parsed.outcome === "fg_good" || parsed.outcome === "fg_miss";

    offense.forEach((p, i) => {
      p.position.set(startX + oForm[i][0] * dir, 0, oForm[i][1] * 1.7);
      p.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      pose(p, t, "idle");
    });
    defense.forEach((p, i) => {
      p.position.set(startX + dForm[i][0] * dir, 0, dForm[i][1] * 1.7);
      p.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      pose(p, t, "idle");
      if (phase === "lineup") {
        p.userData.snapX = p.position.x;
        p.userData.snapZ = p.position.z;
      }
    });
    refs[0].position.set(startX - 5 * dir, 0, 9);
    refs[1].position.set(startX + 7 * dir, 0, -11);

    const qb = offense[7];
    const rb = offense[8];
    const wrL = offense[9];
    const wrR = offense[10];
    const wr = parsed.side === "left" ? wrL : wrR;
    if (parsed.passer?.num) setNum(qb, parsed.passer.num);
    if (parsed.carrier?.num) setNum(parsed.outcome === "run" || parsed.outcome === "fumble" ? rb : wr, parsed.carrier.num);
    if (parsed.tacklers[0]?.num) setNum(defense[2], parsed.tacklers[0].num);

    los.position.x = startX;
    const downYards = /goal/i.test(play.dn) ? Math.abs((dir === 1 ? 100 : 0) - parsed.start) : Number((play.dn.match(/&\s*(\d+)/) || [])[1] || 10);
    fdLine.position.x = yardToX(parsed.start + dir * downYards);
    fdLine.visible = !parsed.card && !kick;
    los.visible = !parsed.card;
    arrow.position.set(startX + dir * 3.2, 0.4, -16);
    arrow.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    arrow.visible = !parsed.card;

    let carrier = qb;
    let ballX = startX;
    let ballZ = 0;
    let ballY = 1.15;
    const zLane = lane(parsed.side, dir);
    pull = kick || Math.abs(parsed.end - parsed.start) >= 20 ? 1.35 : 1;

    if (parsed.card) {
      holdBall(startX, 0.8, 0);
      showTag("", startX, 0);
      focus.lerp(new THREE.Vector3(startX, 0, 0), 0.08);
      sparks.forEach((s) => { s.visible = false; });
      return;
    }

    if (kick) {
      const kicker = offense[8];
      const recv = defense[8];
      carrier = t < 0.18 ? kicker : t < 0.72 ? kicker : recv;
      if (t < 0.18) {
        kicker.position.x = startX - 8 * dir;
        holdBall(kicker.position.x + 0.4 * dir, 1.2, 0);
        pose(kicker, t, "idle");
      } else if (t < 0.72) {
        const k = (t - 0.18) / 0.54;
        const land = parsed.outcome === "touchback" ? yardToX(dir === 1 ? 100 : 0) : catchX;
        ballX = THREE.MathUtils.lerp(startX - 7 * dir, land, k);
        ballY = 1.1 + Math.sin(k * Math.PI) * 8;
        holdBall(ballX, ballY, 0);
        recv.position.set(land, 0, 0);
        pose(kicker, t, "throw");
      } else {
        const k = (t - 0.72) / 0.28;
        recv.position.set(THREE.MathUtils.lerp(catchX, endX, parsed.outcome === "kickoff" || parsed.outcome === "punt" ? k : 1), 0, 0);
        pose(recv, t, parsed.outcome === "touchback" || parsed.outcome === "fg_good" || parsed.outcome === "fg_miss" ? "idle" : "run");
        carrier = recv;
        holdBall(recv.position.x, 1.2, 0);
      }
    } else if (parsed.outcome === "pass" || parsed.outcome === "incomplete") {
      const drop = Math.min(1, t / 0.22);
      qb.position.x = startX - (3.2 + drop * 2.2) * dir;
      wr.position.set(THREE.MathUtils.lerp(startX + 1.5 * dir, catchX, Math.min(1, t / 0.55)), 0, zLane || 7);
      pose(wr, t, "run");
      if (t < 0.28) {
        pose(qb, t, "idle");
        carrier = qb;
        holdBall(qb.position.x + 0.35 * dir, 1.25, 0);
      } else if (t < 0.58) {
        pose(qb, t, "throw");
        const k = (t - 0.28) / 0.3;
        ballX = THREE.MathUtils.lerp(qb.position.x, wr.position.x, k);
        ballZ = THREE.MathUtils.lerp(0, wr.position.z, k);
        ballY = 1.3 + Math.sin(k * Math.PI) * (parsed.depth === "deep" ? 5.2 : 3.4);
        holdBall(ballX, ballY, ballZ);
        carrier = wr;
      } else if (parsed.outcome === "incomplete") {
        wr.position.set(catchX, 0, zLane || 7);
        pose(wr, t, "idle");
        holdBall(catchX, 0.7, zLane || 7);
        carrier = wr;
      } else {
        const k = (t - 0.58) / 0.42;
        wr.position.set(THREE.MathUtils.lerp(catchX, endX, k), 0, THREE.MathUtils.lerp(zLane || 7, parsed.outOfBounds ? 18 : 2, k));
        pose(wr, t, "run");
        carrier = wr;
        holdBall(wr.position.x + 0.3 * dir, 1.25, wr.position.z);
        defense[2].position.set(wr.position.x + 1.1 * dir, 0, wr.position.z);
        pose(defense[2], t, "run");
      }
    } else if (parsed.outcome === "sack") {
      const drop = Math.min(1, t / 0.35);
      qb.position.x = startX - 3.2 * dir - drop * Math.abs(parsed.end - parsed.start) * dir;
      if (t > 0.45) qb.position.x = THREE.MathUtils.lerp(startX - 4 * dir, endX, (t - 0.45) / 0.55);
      defense[1].position.x = THREE.MathUtils.lerp(startX + 2 * dir, qb.position.x, Math.min(1, t / 0.7));
      pose(defense[1], t, "run");
      pose(qb, t, t > 0.75 ? "idle" : "run");
      carrier = qb;
      holdBall(qb.position.x, t > 0.8 ? 0.7 : 1.2, 0);
    } else if (parsed.outcome === "fumble") {
      rb.position.set(THREE.MathUtils.lerp(startX, catchX || endX, Math.min(1, t / 0.45)), 0, 0);
      pose(rb, t, "run");
      if (t < 0.5) {
        carrier = rb;
        holdBall(rb.position.x + 0.3 * dir, 1.2, 0);
      } else {
        const rec = parsed.turnover ? defense[3] : offense[6];
        rec.position.set(THREE.MathUtils.lerp(catchX || endX, endX, (t - 0.5) / 0.5), 0, 1.2);
        pose(rec, t, "run");
        carrier = rec;
        holdBall(rec.position.x, 1.15, rec.position.z);
      }
    } else {
      const runner = parsed.keeper ? qb : rb;
      if (t < 0.16) {
        qb.position.x = startX - 2.4 * dir;
        holdBall(qb.position.x, 1.2, 0);
        carrier = qb;
      } else {
        const k = (t - 0.16) / 0.84;
        runner.position.set(THREE.MathUtils.lerp(startX - 1.2 * dir, endX, k), 0, zLane * Math.sin(Math.min(1, k * 1.4)));
        pose(runner, t, "run");
        carrier = runner;
        holdBall(runner.position.x + 0.35 * dir, 1.25, runner.position.z);
        defense[2].position.set(THREE.MathUtils.lerp(startX + 2 * dir, endX + 0.8 * dir, k), 0, runner.position.z);
        pose(defense[2], t, k > 0.82 ? "block" : "run");
        offense.slice(0, 7).forEach((p) => {
          p.position.x += Math.min(k, 0.7) * 1.6 * dir;
          pose(p, t, "block");
        });
        defense.forEach((p, i) => {
          if (i !== 2) p.position.x += Math.min(k, 0.8) * 1.1 * dir;
        });
      }
    }

    playDefense(parsed, dir, startX, endX, t, kick);

    if (phase === "hold" && parsed.touchdown) {
      pose(carrier, t, "celebrate");
      sparks.forEach((s, i) => {
        s.visible = true;
        const a = (i / sparks.length) * Math.PI * 2;
        s.position.set(endX + Math.cos(a) * 4, 2.2, Math.sin(a) * 4);
      });
    } else sparks.forEach((s) => { s.visible = false; });

    const label = parsed.carrier?.last || parsed.passer?.last || "";
    showTag(label ? `${parsed.carrier?.num || parsed.passer?.num || ""} ${label}`.trim() : "", ball.position.x, ball.position.z);
    const target = new THREE.Vector3(ball.position.x, 0, ball.position.z);
    if (phase === "lineup" && focus.distanceTo(target) > 12) focus.copy(target);
    else focus.lerp(target, phase === "lineup" ? 0.22 : 0.32);
  }

  function stepTo(p: THREE.Group, x: number, z: number, t: number, face: number) {
    p.position.x = x;
    p.position.z = z;
    p.rotation.y = face;
    pose(p, t, "run");
  }

  function playDefense(parsed: ParsedPlay, dir: number, startX: number, endX: number, t: number, kick: boolean) {
    const faceD = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
    const faceO = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const ballX = ball.position.x;
    const ballZ = ball.position.z;
    const pass = parsed.outcome === "pass" || parsed.outcome === "incomplete" || parsed.outcome === "sack" || parsed.outcome === "interception";
    const possessed = !kick && t > 0.58 || parsed.outcome === "run" && t > 0.16 || parsed.outcome === "sack" && t > 0.5 || kick && t > 0.72;
    if (parsed.tacklers[0]?.num) setNum(defense[parsed.outcome === "sack" ? 1 : 4], parsed.tacklers[0].num);
    if (parsed.tacklers[1]?.num) setNum(defense[5], parsed.tacklers[1].num);

    offense.forEach((p, i) => {
      if (i <= 6) {
        const blockX = startX + (-1.1 + Math.min(t, 0.7) * 0.8) * dir;
        stepTo(p, blockX, p.position.z || (i - 3) * 1.3, t, faceO);
      } else if (i >= 9 && p !== (parsed.side === "left" ? offense[9] : offense[10])) {
        const routeZ = i === 9 ? 8 : -8;
        stepTo(p, startX + (2 + t * 12) * dir, routeZ, t, faceO);
      } else if (i === 8 && parsed.outcome !== "run" && parsed.outcome !== "fumble" && !kick) {
        stepTo(p, startX + (-4 + t * 3) * dir, 1.5, t, faceO);
      }
    });

    defense.forEach((p, i) => {
      const laneZ = (i - 5) * 1.15;
      if (kick) {
        if (i < 8) stepTo(offense[Math.min(i, 6)], startX + dir * (2 + t * 22), laneZ, t, faceO);
        stepTo(p, THREE.MathUtils.lerp(startX - dir * 8, endX, t * 0.85), laneZ * 0.7, t, faceD);
        return;
      }
      if (i <= 3) {
        const rush = parsed.outcome === "sack" && (i === 1 || i === 2) ? t : Math.min(t, 0.45);
        const hold = parsed.outcome === "sack" && (i === 1 || i === 2) ? 0 : 0.55;
        stepTo(p, startX + dir * (1.3 - rush * (1.1 - hold)), (i - 1.5) * 1.5, t, faceD);
        return;
      }
      if (!possessed && pass && i >= 7) {
        const man = i % 2 === 0 ? offense[10] : offense[9];
        const close = parsed.outcome === "incomplete" && t > 0.7 && i === (parsed.side === "left" ? 7 : 8);
        stepTo(p, man.position.x + (close ? 0.8 * dir : 1.6 * dir), man.position.z + (close ? 0.6 : 1.4), t, faceD);
        return;
      }
      if (!possessed && pass && i >= 4 && i <= 6) {
        stepTo(p, startX - dir * (1 + t * 5), (i - 5) * 3.2, t, faceD);
        return;
      }
      if (!possessed && !pass) {
        stepTo(p, startX + dir * (2 + t * 4), laneZ, t, faceD);
        return;
      }
      const tackler = i === 4 || i === 5;
      const gap = parsed.touchdown ? 5.5 : tackler ? 1.8 : 4.2 + (i % 3) * 0.6;
      const chase = parsed.touchdown ? Math.min(t, 0.82) : tackler ? Math.min(1, t * 1.05) : t * 0.9;
      const tx = THREE.MathUtils.lerp(p.position.x, ballX - dir * gap, chase);
      const tz = THREE.MathUtils.lerp(p.position.z, ballZ + laneZ * 0.25, chase);
      stepTo(p, tx, tz, t, faceD);
    });
    if (parsed.outcome === "sack" && parsed.tacklers[0]) {
      const sacker = defense[1];
      setNum(sacker, parsed.tacklers[0].num);
      if (t > 0.55) stepTo(sacker, offense[7].position.x + 0.9 * dir, 0.4, t, faceD);
    }
    const bodies = [...offense, ...defense];
    for (let pass = 0; pass < 3; pass++) {
      for (let a = 0; a < bodies.length; a++) {
        for (let b = a + 1; b < bodies.length; b++) {
          const dx = bodies[b].position.x - bodies[a].position.x;
          const dz = bodies[b].position.z - bodies[a].position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 2.2) {
            const push = (2.2 - dist) * 0.5 + 0.05;
            const nx = dist < 0.01 ? 0 : dx / dist;
            const nz = dist < 0.01 ? 1 : dz / dist;
            bodies[a].position.x -= nx * push;
            bodies[a].position.z -= nz * push;
            bodies[b].position.x += nx * push;
            bodies[b].position.z += nz * push;
          }
        }
      }
    }
  }

  function setCamera(name: CamName) {
    cam = name;
  }

  function setZoom(next: number) {
    zoom = Math.max(0.7, Math.min(2.3, next));
  }

  function render() {
    const wide = camera.aspect < 0.8 ? 1.25 : 1;
    const dist = zoom * pull * wide;
    const want = new THREE.Vector3();
    if (cam === "overhead") want.set(focus.x, 58 * dist, 0.1);
    else if (cam === "endzone") want.set(focus.x - 30 * dist, 14 * dist, 1);
    else if (cam === "stands") want.set(focus.x - 2, 18 * dist, 32 * dist);
    else want.set(focus.x - 4, 16 * dist, 22 * dist);
    if (zoom >= 2.15) want.set(0, 58, 20);
    want.z = Math.min(want.z, 26);
    camPos.lerp(want, 0.16);
    look.lerp(new THREE.Vector3(zoom <= 0.58 ? 0 : focus.x, 0.6, focus.z), 0.2);
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    renderer.render(scene, camera);
  }

  function ballScreen() {
    ballNdc.copy(ball.position).project(camera);
    return { x: ballNdc.x, y: ballNdc.y, visible: ballNdc.z < 1 && Math.abs(ballNdc.x) < 1.05 && Math.abs(ballNdc.y) < 1.05 };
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
  return {
    renderer,
    camera,
    setCamera,
    showPlay,
    setZoom,
    nudgeZoom: (delta: number) => setZoom(zoom + delta),
    zoom: () => zoom,
    ballScreen,
    defenderTravel: () => defense.map((p) => Math.hypot(p.position.x - (p.userData.snapX ?? p.position.x), p.position.z - (p.userData.snapZ ?? p.position.z))),
    render,
    resize,
    dispose: () => renderer.dispose(),
  };
}
