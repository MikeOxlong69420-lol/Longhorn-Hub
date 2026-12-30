import * as THREE from "three";
import { LANDMARKS } from "./landmarks";

export type TimeOfDay = "morning" | "afternoon" | "dusk" | "night";
export type MoveMode = "walk" | "scooter" | "jetpack";

export interface Collider {
  x: number;
  z: number;
  hw: number;
  hd: number;
  h: number;
}

export interface WorldHandles {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  avatar: THREE.Group;
  towerLight: THREE.PointLight;
  towerMat: THREE.MeshStandardMaterial;
  crowd: THREE.InstancedMesh;
  colliders: Collider[];
  setTimeOfDay: (t: TimeOfDay) => void;
  setHookEm: (on: boolean) => void;
  dispose: () => void;
}

function mat(color: number, extras: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.05, ...extras });
}

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

function addBuilding(scene: THREE.Scene, colliders: Collider[], x: number, z: number, w: number, h: number, d: number, color: number) {
  scene.add(box(w, h, d, color, x, h / 2, z));
  scene.add(box(w + 0.3, 0.4, d + 0.3, 0x6d6258, x, h + 0.1, z));
  colliders.push({ x, z, hw: w / 2 + 0.6, hd: d / 2 + 0.6, h });
}

export function createWorld(canvas: HTMLCanvasElement, mobile: boolean): WorldHandles {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9eb6c9, 80, 260);

  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 500);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.75));
  renderer.shadowMap.enabled = false;

  const hemi = new THREE.HemisphereLight(0xfff1dc, 0x3b4a32, 1.05);
  const sun = new THREE.DirectionalLight(0xfff3d6, 1.15);
  sun.position.set(40, 80, 20);
  scene.add(hemi, sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), mat(0x5f8a45));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  scene.add(box(8, 0.1, 140, 0xd8c7a4, 16, 0.05, -12));
  scene.add(box(14, 0.08, 220, 0x3f3f3f, -78, 0.04, 40));
  scene.add(box(12, 0.08, 180, 0x3f3f3f, 0, 0.04, 120));
  scene.add(box(160, 0.08, 10, 0x3f3f3f, 0, 0.04, 168));

  const colliders: Collider[] = [];

  // Stadium bowl
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(34, 38, 10, 28, 1, true), mat(0x8a8178));
  bowl.position.set(0, 5, -78);
  scene.add(bowl);
  const field = new THREE.Mesh(new THREE.CircleGeometry(26, 28), mat(0x2f7a3a));
  field.rotation.x = -Math.PI / 2;
  field.position.set(0, 0.12, -78);
  scene.add(field);
  scene.add(box(52, 1.2, 2.2, 0xbf5700, 0, 10.4, -112));
  scene.add(box(52, 1.2, 2.2, 0xbf5700, 0, 10.4, -44));

  const crowdCount = mobile ? 700 : 1600;
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.9, 0.45), mat(0xbf5700), crowdCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < crowdCount; i++) {
    const ring = 30 + (i % 5) * 1.15;
    const a = (i / crowdCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * ring, 3.2 + (i % 5) * 1.15, -78 + Math.sin(a) * ring);
    dummy.rotation.y = -a;
    dummy.updateMatrix();
    crowd.setMatrixAt(i, dummy.matrix);
    crowd.setColorAt(i, new THREE.Color(i % 7 === 0 ? 0xf4f0ea : 0xbf5700));
  }
  scene.add(crowd);

  // Tower
  const towerMat = mat(0xd9c7a4, { emissive: 0x000000 });
  const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 36, 8), towerMat);
  tower.position.set(0, 18, 8);
  scene.add(tower);
  colliders.push({ x: 0, z: 8, hw: 4.8, hd: 4.8, h: 36 });
  scene.add(box(10, 3, 10, 0xc4b08a, 0, 37.5, 8));
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16), mat(0xf6efe8));
  clock.position.set(0, 30, 12.05);
  scene.add(clock);
  const towerLight = new THREE.PointLight(0xff7a1a, 0, 60);
  towerLight.position.set(0, 28, 8);
  scene.add(towerLight);

  // Campus buildings
  addBuilding(scene, colliders, 28, 18, 16, 10, 12, 0xc4b49a);
  addBuilding(scene, colliders, -26, 22, 14, 9, 12, 0xb7a48c);
  addBuilding(scene, colliders, 36, 48, 12, 8, 10, 0xa89884);
  addBuilding(scene, colliders, 42, 8, 14, 7, 12, 0xcbbba4);
  addBuilding(scene, colliders, -86, 8, 8, 5, 8, 0x8b3e00);
  addBuilding(scene, colliders, 58, 36, 12, 6, 10, 0x7a5a32);
  addBuilding(scene, colliders, 0, 118, 22, 16, 16, 0xc9a27a);
  addBuilding(scene, colliders, -10, 158, 10, 12, 10, 0xb08968);
  addBuilding(scene, colliders, 18, 168, 28, 7, 8, 0x6d6258);

  // Fountain
  const fountain = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 1.1, 16), mat(0x8aa0b5));
  fountain.position.set(0, 0.55, 42);
  scene.add(fountain);

  // Skyline blocks
  for (let i = 0; i < 10; i++) {
    addBuilding(scene, colliders, -50 + i * 11, -150, 7, 10 + (i % 4) * 4, 7, 0x6d7c8a);
  }

  // Landmark markers
  for (const lm of LANDMARKS) {
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.8, 6), mat(0xbf5700));
    pin.position.set(lm.x, 2.2, lm.z);
    scene.add(pin);
  }

  // Avatar: original low-poly fan, jersey 26, cowboy hat
  const avatar = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.7), mat(0xbf5700));
  body.position.y = 1.55;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.55), mat(0x1d2a44));
  legs.position.y = 0.55;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), mat(0xe0b089));
  head.position.y = 2.6;
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 10), mat(0x6b4423));
  hatBrim.position.y = 2.98;
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.45, 10), mat(0x6b4423));
  hatTop.position.y = 3.22;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 0.28), mat(0xbf5700));
  armL.position.set(-0.75, 1.6, 0);
  const armR = armL.clone();
  armR.position.x = 0.75;
  armR.name = "armR";
  avatar.add(body, legs, head, hatBrim, hatTop, armL, armR);
  avatar.position.set(16, 0, 58);
  scene.add(avatar);

  const sky = {
    morning: 0xb9d4ea,
    afternoon: 0x8fb4d4,
    dusk: 0xd9895a,
    night: 0x0d1420,
  };

  function setTimeOfDay(t: TimeOfDay) {
    scene.background = new THREE.Color(sky[t]);
    scene.fog = new THREE.Fog(sky[t], t === "night" ? 50 : 80, t === "night" ? 180 : 260);
    sun.intensity = t === "night" ? 0.15 : t === "dusk" ? 0.55 : 1.15;
    hemi.intensity = t === "night" ? 0.35 : 1.05;
    const night = t === "night";
    towerMat.emissive = new THREE.Color(night ? 0xbf5700 : 0x000000);
    towerMat.emissiveIntensity = night ? 0.85 : 0;
    towerLight.intensity = night ? 2.4 : 0;
  }

  function setHookEm(on: boolean) {
    const arm = avatar.getObjectByName("armR");
    if (arm) arm.rotation.z = on ? -1.1 : 0;
  }

  setTimeOfDay("afternoon");

  function dispose() {
    renderer.dispose();
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((m) => m.dispose());
      else if (material) material.dispose();
    });
  }

  return { scene, camera, renderer, avatar, towerLight, towerMat, crowd, colliders, setTimeOfDay, setHookEm, dispose };
}
