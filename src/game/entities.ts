import * as THREE from 'three';
import { orientToSurface, sphericalToVector } from './math';
import { surfaceRadiusAt } from './planet';
import type { PickKind } from './types';

export interface SurfaceActor {
  group: THREE.Group;
  lat: number;
  lon: number;
}

function markPick(object: THREE.Object3D, kind: PickKind, id: string): void {
  object.traverse((child) => {
    child.userData.pickKind = kind;
    child.userData.pickId = id;
  });
}

function toon(color: string, _gradient: THREE.Texture, extras: THREE.MeshLambertMaterialParameters = {}) {
  return new THREE.MeshLambertMaterial({
    color,
    flatShading: true,
    ...extras,
  });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  return item;
}

let softTexture: THREE.CanvasTexture | null = null;

export function softSpriteTexture(): THREE.CanvasTexture {
  if (softTexture) return softTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  softTexture = new THREE.CanvasTexture(canvas);
  softTexture.needsUpdate = true;
  return softTexture;
}

export function placeOnPlanet(group: THREE.Group, lat: number, lon: number): void {
  const dir = sphericalToVector(lat, lon, 1);
  const radius = surfaceRadiusAt(dir);
  orientToSurface(group, dir.multiplyScalar(radius));
}

export function createPrince(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prince';

  const skin = toon('#f6d2b0', gradient);
  const blush = new THREE.MeshBasicMaterial({ color: '#f0a090' });
  const coat = toon('#3d7ea6', gradient);
  const coatDark = toon('#2f6486', gradient);
  const pants = toon('#3f6b4e', gradient);
  const boot = toon('#6a4330', gradient);
  const hair = toon('#f2d36b', gradient);
  const hairLite = toon('#ffe59a', gradient);
  const scarfMat = toon('#f0c14a', gradient);
  const eyeWhite = new THREE.MeshBasicMaterial({ color: '#fffaf2' });
  const eye = new THREE.MeshBasicMaterial({ color: '#2c241c' });

  const leftBoot = mesh(new THREE.BoxGeometry(0.07, 0.045, 0.11), boot, -0.045, 0.024, 0.02);
  const rightBoot = mesh(new THREE.BoxGeometry(0.07, 0.045, 0.11), boot, 0.045, 0.024, 0.02);
  leftBoot.rotation.y = 0.08;
  rightBoot.rotation.y = -0.08;

  const leftLeg = mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.13, 7), pants, -0.04, 0.11, 0);
  const rightLeg = mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.13, 7), pants, 0.04, 0.11, 0);

  const coatBody = mesh(new THREE.CylinderGeometry(0.1, 0.125, 0.22, 8), coat, 0, 0.28, 0);
  const hem = mesh(new THREE.CylinderGeometry(0.128, 0.132, 0.035, 8), coatDark, 0, 0.175, 0);
  const collar = mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 10), coatDark, 0, 0.385, 0.01);
  collar.rotation.x = Math.PI / 2;

  const leftArm = mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.16, 6), coat, -0.125, 0.29, 0.01);
  leftArm.rotation.z = 0.35;
  const rightArm = mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.16, 6), coat, 0.125, 0.29, 0.01);
  rightArm.rotation.z = -0.35;
  const leftHand = mesh(new THREE.SphereGeometry(0.026, 7, 6), skin, -0.15, 0.21, 0.02);
  const rightHand = mesh(new THREE.SphereGeometry(0.026, 7, 6), skin, 0.15, 0.21, 0.02);

  const head = mesh(new THREE.SphereGeometry(0.105, 10, 8), skin, 0, 0.5, 0.01);
  head.scale.set(1, 1.05, 0.96);

  const hairCap = mesh(new THREE.SphereGeometry(0.108, 10, 8), hair, 0, 0.55, -0.015);
  hairCap.scale.set(1.02, 0.7, 1.0);
  const tuftA = mesh(new THREE.ConeGeometry(0.028, 0.09, 5), hairLite, -0.045, 0.62, 0.01);
  tuftA.rotation.z = 0.35;
  const tuftB = mesh(new THREE.ConeGeometry(0.026, 0.1, 5), hair, 0.04, 0.63, 0.0);
  tuftB.rotation.z = -0.25;
  const tuftC = mesh(new THREE.ConeGeometry(0.024, 0.08, 5), hairLite, 0.0, 0.64, -0.03);
  tuftC.rotation.x = -0.35;
  const bang = mesh(new THREE.SphereGeometry(0.034, 7, 6), hair, 0.015, 0.548, 0.078);
  bang.scale.set(1.35, 0.55, 0.65);

  const leftEyeWhite = mesh(new THREE.SphereGeometry(0.02, 8, 6), eyeWhite, -0.035, 0.505, 0.09);
  const rightEyeWhite = mesh(new THREE.SphereGeometry(0.02, 8, 6), eyeWhite, 0.035, 0.505, 0.09);
  const leftEye = mesh(new THREE.SphereGeometry(0.011, 7, 6), eye, -0.033, 0.503, 0.104);
  const rightEye = mesh(new THREE.SphereGeometry(0.011, 7, 6), eye, 0.037, 0.503, 0.104);
  const leftBlush = mesh(new THREE.SphereGeometry(0.016, 6, 5), blush, -0.062, 0.478, 0.078);
  const rightBlush = mesh(new THREE.SphereGeometry(0.016, 6, 5), blush, 0.062, 0.478, 0.078);
  leftBlush.scale.set(1.2, 0.7, 0.5);
  rightBlush.scale.set(1.2, 0.7, 0.5);
  const smile = mesh(new THREE.TorusGeometry(0.018, 0.004, 5, 8, Math.PI), eye, 0, 0.468, 0.098);
  smile.rotation.x = Math.PI;

  const scarf = mesh(new THREE.TorusGeometry(0.078, 0.02, 7, 12), scarfMat, 0, 0.4, 0.01);
  scarf.rotation.x = Math.PI / 2.1;
  const scarfTail = mesh(new THREE.BoxGeometry(0.04, 0.2, 0.018), scarfMat, 0.055, 0.3, -0.07);
  scarfTail.rotation.z = 0.28;
  scarfTail.rotation.x = 0.25;
  scarfTail.name = 'scarfTail';
  const scarfTailB = mesh(new THREE.BoxGeometry(0.034, 0.16, 0.016), scarfMat, 0.02, 0.31, -0.085);
  scarfTailB.rotation.z = -0.15;
  scarfTailB.name = 'scarfTailB';

  group.add(
    leftBoot, rightBoot, leftLeg, rightLeg, coatBody, hem, collar,
    leftArm, rightArm, leftHand, rightHand, head, hairCap, tuftA, tuftB, tuftC, bang,
    leftEyeWhite, rightEyeWhite, leftEye, rightEye, leftBlush, rightBlush, smile,
    scarf, scarfTail, scarfTailB,
  );
  group.scale.setScalar(1.35);
  markPick(group, 'prince', 'prince');
  return group;
}

export function createRose(level: number, gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  group.name = 'rose';
  const stemMat = toon('#3d7a48', gradient);
  const leafMat = toon('#5aa35c', gradient);
  const petalMat = toon('#d64555', gradient);
  const petalLite = toon('#ef6d78', gradient);
  const budMat = toon('#c45162', gradient);
  const thornMat = toon('#6b3a2a', gradient);
  const soil = toon('#8a5a38', gradient);

  const mound = mesh(new THREE.SphereGeometry(0.13, 8, 6), soil, 0, 0.02, 0);
  mound.scale.set(1.25, 0.38, 1.25);
  group.add(mound);

  const stemHeight = 0.2 + level * 0.055;
  group.add(mesh(new THREE.CylinderGeometry(0.014, 0.02, stemHeight, 7), stemMat, 0, stemHeight / 2, 0));

  const leafL = mesh(new THREE.SphereGeometry(0.055, 7, 5), leafMat, -0.065, stemHeight * 0.42, 0.02);
  leafL.scale.set(1.5, 0.22, 0.75);
  leafL.rotation.z = 0.55;
  const leafR = leafL.clone();
  leafR.position.x = 0.065;
  leafR.rotation.z = -0.55;
  group.add(leafL, leafR);

  if (level <= 1) {
    const sprout = mesh(new THREE.ConeGeometry(0.032, 0.09, 6), leafMat, 0, stemHeight + 0.04, 0);
    const bud = mesh(new THREE.SphereGeometry(0.028, 7, 6), budMat, 0, stemHeight + 0.08, 0);
    group.add(sprout, bud);
  } else if (level === 2) {
    const bud = mesh(new THREE.SphereGeometry(0.06, 8, 7), budMat, 0, stemHeight + 0.06, 0);
    bud.scale.set(0.82, 1.3, 0.82);
    const tip = mesh(new THREE.ConeGeometry(0.03, 0.05, 6), petalLite, 0, stemHeight + 0.12, 0);
    group.add(bud, tip);
  } else {
    const bloom = new THREE.Group();
    bloom.position.y = stemHeight + 0.05;
    const petalCount = level >= 5 ? 10 : 7;
    for (let i = 0; i < petalCount; i += 1) {
      const petal = mesh(new THREE.SphereGeometry(0.048, 7, 6), i % 2 === 0 ? petalMat : petalLite);
      petal.scale.set(0.62, 1.25, 0.38);
      const angle = (i / petalCount) * Math.PI * 2;
      petal.position.set(Math.cos(angle) * 0.045, 0.02, Math.sin(angle) * 0.045);
      petal.lookAt(0, 0.1, 0);
      bloom.add(petal);
    }
    bloom.add(mesh(new THREE.SphereGeometry(0.028, 7, 6), toon('#f0c36a', gradient)));
    group.add(bloom);
  }

  if (level >= 4) {
    for (let i = 0; i < 4; i += 1) {
      const thorn = mesh(new THREE.ConeGeometry(0.012, 0.048, 5), thornMat);
      const side = i % 2 === 0 ? 1 : -1;
      thorn.position.set(side * 0.026, 0.08 + i * 0.055, 0);
      thorn.rotation.z = side * -1.15;
      group.add(thorn);
    }
  }

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.3 + level * 0.016, 18, 14),
    new THREE.MeshLambertMaterial({
      color: '#eaf7ff',
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  dome.position.y = 0.22;
  dome.name = 'dome';
  const rim = mesh(
    new THREE.TorusGeometry(0.2, 0.012, 6, 16),
    toon('#d7c39a', gradient),
    0,
    0.03,
    0,
  );
  rim.rotation.x = Math.PI / 2;
  group.add(dome, rim);

  const sparkleCount = 18 + level * 4;
  const positions = new Float32Array(sparkleCount * 3);
  for (let i = 0; i < sparkleCount; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 0.4;
    positions[i * 3 + 1] = 0.08 + Math.random() * 0.38;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const sparkles = new THREE.Points(
    sparkleGeo,
    new THREE.PointsMaterial({
      color: '#ffe6a0',
      size: 0.04,
      map: softSpriteTexture(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sparkles.name = 'roseSparkles';
  group.add(sparkles);

  markPick(group, 'rose', 'rose');
  return group;
}

export function createBaobab(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const bark = toon('#8d5a34', gradient);
  const barkDark = toon('#6e4428', gradient);
  const leaf = toon('#6f9a45', gradient);
  const trunk = mesh(new THREE.CylinderGeometry(0.05, 0.085, 0.24, 7), bark, 0, 0.12, 0);
  const belly = mesh(new THREE.SphereGeometry(0.08, 7, 6), barkDark, 0, 0.12, 0);
  belly.scale.set(1.05, 1.15, 1.05);
  const branchL = mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.1, 5), bark, -0.05, 0.26, 0);
  branchL.rotation.z = 0.7;
  const branchR = mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.1, 5), bark, 0.05, 0.26, 0.01);
  branchR.rotation.z = -0.65;
  const crown = mesh(new THREE.IcosahedronGeometry(0.1, 0), leaf, 0, 0.32, 0);
  crown.scale.set(1.25, 0.72, 1.15);
  const crownB = mesh(new THREE.IcosahedronGeometry(0.07, 0), toon('#86b255', gradient), 0.06, 0.3, 0.03);
  group.add(trunk, belly, branchL, branchR, crown, crownB);
  return group;
}

export function createVolcano(extinct: boolean, gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const rock = toon(extinct ? '#746860' : '#8a4a38', gradient);
  const dark = toon(extinct ? '#4e4642' : '#5a2e26', gradient);
  const base = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.08, 8), dark, 0, 0.04, 0);
  const cone = mesh(new THREE.ConeGeometry(0.2, 0.3, 8), rock, 0, 0.2, 0);
  const rim = mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 10), dark, 0, 0.33, 0);
  rim.rotation.x = Math.PI / 2;
  const crater = mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.04, 8), toon(extinct ? '#3d3834' : '#2a1814', gradient), 0, 0.32, 0);
  group.add(base, cone, rim, crater);
  if (!extinct) {
    const lava = mesh(new THREE.CircleGeometry(0.045, 10), new THREE.MeshBasicMaterial({ color: '#ff8a3a' }), 0, 0.325, 0);
    lava.rotation.x = -Math.PI / 2;
    group.add(lava);
    const smokeCount = 22;
    const positions = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 0.05;
      positions[i * 3 + 1] = 0.34 + Math.random() * 0.25;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.05;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const smoke = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: '#efe6dc',
        size: 0.08,
        map: softSpriteTexture(),
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
    );
    smoke.name = 'smoke';
    group.add(smoke);
  }
  return group;
}

export function createWheat(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const stalkMat = toon('#d7b14a', gradient);
  const headMat = toon('#f0d36a', gradient);
  for (let i = 0; i < 16; i += 1) {
    const x = (Math.random() - 0.5) * 0.3;
    const z = (Math.random() - 0.5) * 0.24;
    const h = 0.14 + Math.random() * 0.06;
    group.add(mesh(new THREE.CylinderGeometry(0.005, 0.008, h, 4), stalkMat, x, h / 2, z));
    const head = mesh(new THREE.SphereGeometry(0.016, 5, 4), headMat, x, h + 0.02, z);
    head.scale.set(0.65, 1.8, 0.65);
    group.add(head);
  }
  markPick(group, 'prop', 'fox');
  return group;
}

export function createStreetlamp(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const metal = toon('#3a3844', gradient);
  group.add(mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.04, 8), metal, 0, 0.02, 0));
  group.add(mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.4, 7), metal, 0, 0.22, 0));
  const arm = mesh(new THREE.BoxGeometry(0.08, 0.016, 0.016), metal, 0.03, 0.42, 0);
  const lamp = mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe2a0' }), 0.06, 0.4, 0);
  const cap = mesh(new THREE.ConeGeometry(0.05, 0.03, 6), metal, 0.06, 0.44, 0);
  const glow = new THREE.PointLight('#ffd27a', 0.6, 1.5);
  glow.position.set(0.06, 0.4, 0);
  group.add(arm, lamp, cap, glow);
  markPick(group, 'prop', 'lamplighter');
  return group;
}

export function createWell(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const stone = toon('#a39480', gradient);
  const wood = toon('#7a5436', gradient);
  const ring = mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 10), stone, 0, 0.06, 0);
  const lip = mesh(new THREE.TorusGeometry(0.11, 0.016, 6, 12), toon('#8d7d6a', gradient), 0, 0.12, 0);
  lip.rotation.x = Math.PI / 2;
  const water = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 10), new THREE.MeshBasicMaterial({ color: '#6eb7d6' }), 0, 0.1, 0);
  const postL = mesh(new THREE.BoxGeometry(0.022, 0.2, 0.022), wood, -0.1, 0.2, 0);
  const postR = mesh(new THREE.BoxGeometry(0.022, 0.2, 0.022), wood, 0.1, 0.2, 0);
  const beam = mesh(new THREE.BoxGeometry(0.24, 0.02, 0.02), wood, 0, 0.3, 0);
  const roof = mesh(new THREE.ConeGeometry(0.16, 0.09, 4), toon('#b85a3a', gradient), 0, 0.36, 0);
  roof.rotation.y = Math.PI / 4;
  group.add(ring, lip, water, postL, postR, beam, roof);
  markPick(group, 'prop', 'desert');
  return group;
}

export function createSheepBox(gradient: THREE.Texture, holes = 3): THREE.Group {
  const group = new THREE.Group();
  group.name = 'sheepBox';
  const wood = toon('#c99252', gradient);
  const dark = toon('#8a5a32', gradient);
  const plank = toon('#b67d42', gradient);
  const body = mesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), wood, 0, 0.11, 0);
  const lid = mesh(new THREE.BoxGeometry(0.34, 0.035, 0.26), dark, 0, 0.235, 0);
  lid.name = 'lid';
  lid.rotation.x = -0.08;
  group.add(body, lid);
  for (let i = 0; i < 3; i += 1) {
    group.add(mesh(new THREE.BoxGeometry(0.3, 0.01, 0.008), plank, 0, 0.045 + i * 0.04, 0.118));
  }
  const handleL = mesh(new THREE.TorusGeometry(0.03, 0.008, 6, 10), dark, -0.17, 0.14, 0);
  handleL.rotation.y = Math.PI / 2;
  const handleR = handleL.clone();
  handleR.position.x = 0.17;
  group.add(handleL, handleR);

  const rimMat = toon('#6e4528', gradient);
  const holeMat = new THREE.MeshBasicMaterial({ color: '#ffe7a8' });
  for (let i = 0; i < holes; i += 1) {
    const x = -0.08 + i * 0.08;
    const rim = mesh(new THREE.TorusGeometry(0.028, 0.007, 6, 12), rimMat, x, 0.145, 0.124);
    const hole = mesh(new THREE.CircleGeometry(0.024, 14), holeMat, x, 0.145, 0.126);
    hole.name = `hole-${i}`;
    group.add(rim, hole);
  }
  const glow = new THREE.PointLight('#ffd27a', 0.4, 0.9);
  glow.position.set(0, 0.12, 0.06);
  glow.name = 'boxGlow';
  group.add(glow);
  markPick(group, 'sheepbox', 'sheepbox');
  return group;
}

export function createBird(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: '#f7f1e4', flatShading: true });
  const body = mesh(new THREE.SphereGeometry(0.038, 7, 6), mat);
  body.scale.set(1.5, 0.75, 0.85);
  const wingL = mesh(new THREE.BoxGeometry(0.13, 0.012, 0.045), mat, -0.075, 0.01, 0);
  wingL.name = 'wingL';
  const wingR = mesh(new THREE.BoxGeometry(0.13, 0.012, 0.045), mat, 0.075, 0.01, 0);
  wingR.name = 'wingR';
  const beak = mesh(new THREE.ConeGeometry(0.012, 0.03, 5), new THREE.MeshBasicMaterial({ color: '#e0a14a' }), 0.055, 0, 0);
  beak.rotation.z = -Math.PI / 2;
  group.add(body, wingL, wingR, beak);
  return group;
}

export function createSunVisual(): THREE.Group {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 16, 12),
    new THREE.MeshBasicMaterial({ color: '#ffd27a' }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 16, 12),
    new THREE.MeshBasicMaterial({
      color: '#ffb347',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  group.add(core, halo);
  return group;
}

export function puffBurst(color: string, count = 16): THREE.Points {
  const positions = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color,
      size: 0.08,
      map: softSpriteTexture(),
      transparent: true,
      opacity: 1,
      depthWrite: false,
    }),
  );
  points.userData.life = 0.55;
  points.userData.velocities = Array.from({ length: count }, () => new THREE.Vector3(
    (Math.random() - 0.5) * 0.8,
    Math.random() * 0.7,
    (Math.random() - 0.5) * 0.8,
  ));
  return points;
}

export function updatePuff(points: THREE.Points, dt: number): boolean {
  points.userData.life -= dt;
  const positions = points.geometry.attributes.position as THREE.BufferAttribute;
  const velocities = points.userData.velocities as THREE.Vector3[];
  for (let i = 0; i < velocities.length; i += 1) {
    positions.setXYZ(
      i,
      positions.getX(i) + velocities[i].x * dt,
      positions.getY(i) + velocities[i].y * dt,
      positions.getZ(i) + velocities[i].z * dt,
    );
  }
  positions.needsUpdate = true;
  const material = points.material as THREE.PointsMaterial;
  material.opacity = Math.max(0, points.userData.life / 0.55);
  return points.userData.life > 0;
}
