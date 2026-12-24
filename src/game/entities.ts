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

export function paint(
  color: string,
  extras: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.68,
    metalness: 0.03,
    ...extras,
  });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const item = new THREE.Mesh(geometry, material);
  item.position.set(x, y, z);
  item.castShadow = true;
  item.receiveShadow = true;
  return item;
}

function lathe(points: Array<[number, number]>, material: THREE.Material, segments = 18): THREE.Mesh {
  const profile = points.map(([x, y]) => new THREE.Vector2(x, y));
  return mesh(new THREE.LatheGeometry(profile, segments), material);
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

export function createPrince(_gradient?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prince';

  const skin = paint('#f3c7a4', { roughness: 0.55 });
  const blush = new THREE.MeshBasicMaterial({ color: '#ef9a8c' });
  const coat = paint('#3f86b5');
  const coatDark = paint('#2d658c');
  const pants = paint('#3d6a4c');
  const boot = paint('#6d4632', { roughness: 0.8 });
  const hair = paint('#f0c85a', { roughness: 0.48 });
  const hairLite = paint('#ffe29a', { roughness: 0.42 });
  const scarfMat = paint('#f2c14e', { roughness: 0.5 });
  const eyeWhite = new THREE.MeshBasicMaterial({ color: '#fffaf3' });
  const eye = new THREE.MeshBasicMaterial({ color: '#2a211c' });
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const leftBoot = mesh(new THREE.SphereGeometry(0.042, 12, 10), boot, -0.048, 0.038, 0.018);
  leftBoot.scale.set(1.05, 0.72, 1.45);
  const rightBoot = leftBoot.clone();
  rightBoot.position.x = 0.048;

  const leftLeg = mesh(new THREE.CapsuleGeometry(0.028, 0.08, 4, 8), pants, -0.042, 0.12, 0);
  leftLeg.name = 'leftLeg';
  const rightLeg = mesh(new THREE.CapsuleGeometry(0.028, 0.08, 4, 8), pants, 0.042, 0.12, 0);
  rightLeg.name = 'rightLeg';

  const coatBody = lathe(
    [
      [0.02, 0.16],
      [0.118, 0.175],
      [0.128, 0.24],
      [0.108, 0.33],
      [0.072, 0.375],
      [0.02, 0.388],
    ],
    coat,
    20,
  );
  const hem = mesh(new THREE.TorusGeometry(0.118, 0.016, 8, 18), coatDark, 0, 0.178, 0);
  hem.rotation.x = Math.PI / 2;
  const collar = mesh(new THREE.TorusGeometry(0.058, 0.014, 8, 16), coatDark, 0, 0.372, 0.006);
  collar.rotation.x = Math.PI / 2.15;

  const leftArm = mesh(new THREE.CapsuleGeometry(0.024, 0.11, 4, 8), coat, -0.132, 0.29, 0.01);
  leftArm.rotation.z = 0.42;
  leftArm.name = 'leftArm';
  const rightArm = mesh(new THREE.CapsuleGeometry(0.024, 0.11, 4, 8), coat, 0.132, 0.29, 0.01);
  rightArm.rotation.z = -0.42;
  rightArm.name = 'rightArm';
  const leftHand = mesh(new THREE.SphereGeometry(0.03, 10, 8), skin, -0.162, 0.205, 0.02);
  const rightHand = mesh(new THREE.SphereGeometry(0.03, 10, 8), skin, 0.162, 0.205, 0.02);

  const neck = mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.05, 10), skin, 0, 0.4, 0.01);
  const head = mesh(new THREE.SphereGeometry(0.128, 18, 14), skin, 0, 0.51, 0.012);
  head.scale.set(1, 1.04, 0.96);

  const hairCap = mesh(new THREE.SphereGeometry(0.13, 16, 12), hair, 0, 0.555, -0.01);
  hairCap.scale.set(1.04, 0.72, 1.02);
  const locks: Array<[number, number, number, number, THREE.Material]> = [
    [-0.07, 0.6, 0.02, 0.055, hairLite],
    [0.055, 0.61, 0.0, 0.05, hair],
    [0.0, 0.63, -0.04, 0.058, hairLite],
    [-0.03, 0.6, -0.07, 0.048, hair],
    [0.08, 0.57, -0.05, 0.046, hairLite],
    [-0.09, 0.55, -0.02, 0.042, hair],
    [0.02, 0.575, 0.07, 0.04, hairLite],
  ];
  const hairBits = locks.map(([x, y, z, r, mat]) => {
    const bit = mesh(new THREE.SphereGeometry(r, 10, 8), mat, x, y, z);
    bit.scale.set(1.15, 0.85, 1);
    return bit;
  });
  const bang = mesh(new THREE.SphereGeometry(0.046, 10, 8), hair, 0.01, 0.575, 0.09);
  bang.scale.set(1.45, 0.55, 0.7);

  const leftEyeWhite = mesh(new THREE.SphereGeometry(0.028, 10, 8), eyeWhite, -0.042, 0.512, 0.108);
  leftEyeWhite.scale.set(1, 1.15, 0.7);
  const rightEyeWhite = leftEyeWhite.clone();
  rightEyeWhite.position.x = 0.046;
  const leftEye = mesh(new THREE.SphereGeometry(0.015, 8, 8), eye, -0.038, 0.508, 0.126);
  const rightEye = mesh(new THREE.SphereGeometry(0.015, 8, 8), eye, 0.05, 0.508, 0.126);
  const leftShine = mesh(new THREE.SphereGeometry(0.006, 6, 6), shine, -0.033, 0.514, 0.136);
  const rightShine = mesh(new THREE.SphereGeometry(0.006, 6, 6), shine, 0.055, 0.514, 0.136);
  const leftBlush = mesh(new THREE.SphereGeometry(0.02, 8, 6), blush, -0.078, 0.478, 0.09);
  const rightBlush = mesh(new THREE.SphereGeometry(0.02, 8, 6), blush, 0.08, 0.478, 0.09);
  leftBlush.scale.set(1.25, 0.7, 0.45);
  rightBlush.scale.set(1.25, 0.7, 0.45);
  const smile = mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 10, Math.PI), eye, 0, 0.468, 0.116);
  smile.rotation.x = Math.PI;

  const scarf = mesh(new THREE.TorusGeometry(0.078, 0.022, 8, 16), scarfMat, 0, 0.392, 0.012);
  scarf.rotation.x = Math.PI / 2.05;
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.38, -0.05),
    new THREE.Vector3(0.07, 0.28, -0.09),
    new THREE.Vector3(0.05, 0.16, -0.11),
    new THREE.Vector3(0.08, 0.08, -0.08),
  ]);
  const scarfTail = mesh(new THREE.TubeGeometry(tailCurve, 12, 0.016, 6, false), scarfMat);
  scarfTail.name = 'scarfTail';
  const tailCurveB = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.01, 0.38, -0.06),
    new THREE.Vector3(-0.01, 0.27, -0.1),
    new THREE.Vector3(0.02, 0.17, -0.12),
  ]);
  const scarfTailB = mesh(new THREE.TubeGeometry(tailCurveB, 10, 0.013, 6, false), scarfMat);
  scarfTailB.name = 'scarfTailB';

  group.add(
    leftBoot,
    rightBoot,
    leftLeg,
    rightLeg,
    coatBody,
    hem,
    collar,
    leftArm,
    rightArm,
    leftHand,
    rightHand,
    neck,
    head,
    hairCap,
    ...hairBits,
    bang,
    leftEyeWhite,
    rightEyeWhite,
    leftEye,
    rightEye,
    leftShine,
    rightShine,
    leftBlush,
    rightBlush,
    smile,
    scarf,
    scarfTail,
    scarfTailB,
  );
  markPick(group, 'prince', 'prince');
  return group;
}

function recolorWalker(group: THREE.Group, coat: string, pants: string, scarf: string, hair?: string): void {
  group.traverse((child) => {
    const meshChild = child as THREE.Mesh;
    const material = meshChild.material as THREE.MeshStandardMaterial | undefined;
    if (!material || !('color' in material)) return;
    const hex = `#${material.color.getHexString()}`;
    if (hex === '#3f86b5' || hex === '#2d658c') material.color.set(coat);
    if (hex === '#3d6a4c') material.color.set(pants);
    if (hex === '#f2c14e') material.color.set(scarf);
    if (hair && (hex === '#f0c85a' || hex === '#ffe29a')) material.color.set(hair);
  });
}

export function createChild(): THREE.Group {
  const group = createPrince();
  group.name = 'child';
  recolorWalker(group, '#c46a4a', '#5a4638', '#e8d2a0', '#5a3a28');
  group.scale.setScalar(1.55);
  return group;
}

export function createPilot(): THREE.Group {
  const group = createPrince();
  group.name = 'pilot';
  recolorWalker(group, '#6a5340', '#3d4654', '#d8c08a', '#3a2a22');
  group.scale.setScalar(1.85);
  return group;
}

export function createRose(level: number, _gradient?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  group.name = 'rose';
  const stemMat = paint('#3d7a48');
  const leafMat = paint('#5aa35c');
  const petalMat = paint('#d64555', { roughness: 0.5 });
  const petalLite = paint('#f07a84', { roughness: 0.48 });
  const budMat = paint('#c45162');
  const thornMat = paint('#6b3a2a');
  const soil = paint('#8a5a38', { roughness: 0.9 });

  const mound = mesh(new THREE.SphereGeometry(0.14, 12, 8), soil, 0, 0.02, 0);
  mound.scale.set(1.3, 0.4, 1.3);
  group.add(mound);

  const stemHeight = 0.28 + level * 0.06;
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0),
    new THREE.Vector3(0.012, stemHeight * 0.45, 0.01),
    new THREE.Vector3(-0.006, stemHeight, 0),
  ]);
  group.add(mesh(new THREE.TubeGeometry(stemCurve, 10, 0.016, 6, false), stemMat));

  const leafL = mesh(new THREE.SphereGeometry(0.06, 10, 8), leafMat, -0.07, stemHeight * 0.42, 0.02);
  leafL.scale.set(1.55, 0.22, 0.78);
  leafL.rotation.z = 0.5;
  const leafR = leafL.clone();
  leafR.position.set(0.075, stemHeight * 0.58, -0.01);
  leafR.rotation.z = -0.55;
  group.add(leafL, leafR);

  if (level <= 1) {
    const sprout = mesh(new THREE.SphereGeometry(0.045, 10, 8), leafMat, 0, stemHeight + 0.05, 0);
    sprout.scale.set(0.7, 1.35, 0.7);
    const bud = mesh(new THREE.SphereGeometry(0.034, 10, 8), budMat, 0, stemHeight + 0.1, 0);
    group.add(sprout, bud);
  } else if (level === 2) {
    const bud = mesh(new THREE.SphereGeometry(0.07, 12, 10), budMat, 0, stemHeight + 0.07, 0);
    bud.scale.set(0.82, 1.28, 0.82);
    const tip = mesh(new THREE.SphereGeometry(0.03, 8, 6), petalLite, 0, stemHeight + 0.14, 0);
    group.add(bud, tip);
  } else {
    const bloom = new THREE.Group();
    bloom.position.y = stemHeight + 0.06;
    const petalCount = level >= 5 ? 12 : 8;
    for (let ring = 0; ring < 2; ring += 1) {
      for (let i = 0; i < petalCount; i += 1) {
        const petal = mesh(
          new THREE.SphereGeometry(0.05, 10, 8),
          (i + ring) % 2 === 0 ? petalMat : petalLite,
        );
        petal.scale.set(0.55, 1.2 - ring * 0.15, 0.32);
        const angle = (i / petalCount) * Math.PI * 2 + ring * 0.3;
        const radius = 0.04 + ring * 0.018;
        petal.position.set(Math.cos(angle) * radius, 0.02 + ring * 0.01, Math.sin(angle) * radius);
        petal.lookAt(0, 0.12, 0);
        bloom.add(petal);
      }
    }
    bloom.add(mesh(new THREE.SphereGeometry(0.03, 10, 8), paint('#f0c36a')));
    group.add(bloom);
  }

  if (level >= 4) {
    for (let i = 0; i < 4; i += 1) {
      const thorn = mesh(new THREE.ConeGeometry(0.012, 0.05, 6), thornMat);
      const side = i % 2 === 0 ? 1 : -1;
      thorn.position.set(side * 0.028, 0.1 + i * 0.06, 0);
      thorn.rotation.z = side * -1.15;
      group.add(thorn);
    }
  }

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.34 + level * 0.018, 24, 16),
    new THREE.MeshStandardMaterial({
      color: '#eaf7ff',
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.05,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  dome.position.y = 0.26;
  dome.name = 'dome';
  dome.raycast = () => undefined;
  const rim = mesh(new THREE.TorusGeometry(0.22, 0.014, 8, 20), paint('#d7c39a'), 0, 0.035, 0);
  rim.rotation.x = Math.PI / 2;
  group.add(dome, rim);

  const sparkleCount = 18 + level * 4;
  const positions = new Float32Array(sparkleCount * 3);
  for (let i = 0; i < sparkleCount; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 0.42;
    positions[i * 3 + 1] = 0.08 + Math.random() * 0.42;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 0.42;
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const sparkles = new THREE.Points(
    sparkleGeo,
    new THREE.PointsMaterial({
      color: '#ffe6a0',
      size: 0.055,
      map: softSpriteTexture(),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  sparkles.name = 'roseSparkles';
  group.add(sparkles);

  markPick(group, 'rose', 'rose');
  return group;
}

export function createBaobab(_gradient?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const bark = paint('#8d5a34', { roughness: 0.86 });
  const barkDark = paint('#6e4428', { roughness: 0.88 });
  const leaf = paint('#6f9a45');
  const leafLite = paint('#86b255');
  const trunk = lathe(
    [
      [0.02, 0],
      [0.09, 0.02],
      [0.11, 0.1],
      [0.08, 0.2],
      [0.045, 0.28],
      [0.02, 0.3],
    ],
    bark,
    12,
  );
  const belly = mesh(new THREE.SphereGeometry(0.09, 10, 8), barkDark, 0, 0.12, 0);
  belly.scale.set(1.05, 1.2, 1.05);
  const branchL = mesh(new THREE.CapsuleGeometry(0.014, 0.08, 3, 6), bark, -0.055, 0.3, 0);
  branchL.rotation.z = 0.75;
  const branchR = mesh(new THREE.CapsuleGeometry(0.014, 0.08, 3, 6), bark, 0.055, 0.3, 0.01);
  branchR.rotation.z = -0.7;
  const crown = mesh(new THREE.SphereGeometry(0.11, 10, 8), leaf, 0, 0.36, 0);
  crown.scale.set(1.3, 0.75, 1.15);
  const crownB = mesh(new THREE.SphereGeometry(0.07, 8, 6), leafLite, 0.07, 0.33, 0.03);
  const crownC = mesh(new THREE.SphereGeometry(0.06, 8, 6), leaf, -0.06, 0.34, -0.02);
  group.add(trunk, belly, branchL, branchR, crown, crownB, crownC);
  return group;
}

export function createVolcano(extinct: boolean, _gradient?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const rock = paint(extinct ? '#746860' : '#8a4a38', { roughness: 0.9 });
  const dark = paint(extinct ? '#4e4642' : '#5a2e26', { roughness: 0.92 });
  const cone = lathe(
    [
      [0.02, 0],
      [0.26, 0.02],
      [0.24, 0.08],
      [0.18, 0.18],
      [0.12, 0.28],
      [0.08, 0.34],
      [0.05, 0.33],
    ],
    rock,
    14,
  );
  const rim = mesh(new THREE.TorusGeometry(0.078, 0.02, 8, 14), dark, 0, 0.33, 0);
  rim.rotation.x = Math.PI / 2;
  const crater = mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.04, 12), dark, 0, 0.32, 0);
  group.add(cone, rim, crater);
  if (!extinct) {
    const lava = mesh(
      new THREE.CircleGeometry(0.046, 14),
      new THREE.MeshBasicMaterial({ color: '#ffb15a', toneMapped: false }),
      0,
      0.328,
      0,
    );
    lava.rotation.x = -Math.PI / 2;
    const ember = new THREE.PointLight('#ff8a3a', 0.85, 1.4, 1.8);
    ember.position.set(0, 0.38, 0);
    ember.name = 'ember';
    group.add(lava, ember);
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
        size: 0.09,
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

export function createWheat(_gradient?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const stalkMat = paint('#d7b14a');
  const headMat = paint('#f0d36a');
  for (let i = 0; i < 18; i += 1) {
    const x = (Math.random() - 0.5) * 0.32;
    const z = (Math.random() - 0.5) * 0.26;
    const h = 0.16 + Math.random() * 0.07;
    group.add(mesh(new THREE.CylinderGeometry(0.005, 0.008, h, 5), stalkMat, x, h / 2, z));
    const head = mesh(new THREE.SphereGeometry(0.018, 6, 5), headMat, x, h + 0.02, z);
    head.scale.set(0.65, 1.8, 0.65);
    group.add(head);
  }
  markPick(group, 'prop', 'fox');
  return group;
}

export function createStreetlamp(_gradient?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const metal = paint('#3a3844', { metalness: 0.35, roughness: 0.45 });
  group.add(mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.045, 10), metal, 0, 0.022, 0));
  group.add(mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.42, 8), metal, 0, 0.24, 0));
  const arm = mesh(new THREE.BoxGeometry(0.09, 0.016, 0.016), metal, 0.035, 0.45, 0);
  const lamp = mesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe2a0' }), 0.07, 0.43, 0);
  const cap = mesh(new THREE.ConeGeometry(0.052, 0.032, 8), metal, 0.07, 0.47, 0);
  const glow = new THREE.PointLight('#ffd27a', 0.7, 1.6);
  glow.position.set(0.07, 0.43, 0);
  group.add(arm, lamp, cap, glow);
  markPick(group, 'prop', 'lamplighter');
  return group;
}

export function createWell(_gradient?: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const stone = paint('#a39480', { roughness: 0.9 });
  const wood = paint('#7a5436');
  const ring = mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.13, 14), stone, 0, 0.065, 0);
  const lip = mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 16), paint('#8d7d6a'), 0, 0.13, 0);
  lip.rotation.x = Math.PI / 2;
  const water = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 14), new THREE.MeshBasicMaterial({ color: '#6eb7d6' }), 0, 0.11, 0);
  const postL = mesh(new THREE.BoxGeometry(0.024, 0.22, 0.024), wood, -0.11, 0.22, 0);
  const postR = mesh(new THREE.BoxGeometry(0.024, 0.22, 0.024), wood, 0.11, 0.22, 0);
  const beam = mesh(new THREE.BoxGeometry(0.26, 0.022, 0.022), wood, 0, 0.33, 0);
  const roof = mesh(new THREE.ConeGeometry(0.17, 0.1, 4), paint('#b85a3a'), 0, 0.39, 0);
  roof.rotation.y = Math.PI / 4;
  group.add(ring, lip, water, postL, postR, beam, roof);
  markPick(group, 'prop', 'desert');
  return group;
}

export function createSheepBox(_gradient?: THREE.Texture, holes = 3): THREE.Group {
  const group = new THREE.Group();
  group.name = 'sheepBox';
  const wood = paint('#c99252', { roughness: 0.78 });
  const dark = paint('#8a5a32', { roughness: 0.8 });
  const plank = paint('#d7a86a', { roughness: 0.74 });
  const body = mesh(new THREE.BoxGeometry(0.34, 0.24, 0.26), wood, 0, 0.12, 0);
  const lid = mesh(new THREE.BoxGeometry(0.36, 0.04, 0.28), dark, 0, 0.255, -0.01);
  lid.name = 'lid';
  lid.rotation.x = -0.12;
  const inner = mesh(
    new THREE.BoxGeometry(0.28, 0.04, 0.2),
    new THREE.MeshBasicMaterial({ color: '#ffe2a0' }),
    0,
    0.22,
    0,
  );
  group.add(body, lid, inner);
  for (let i = 0; i < 4; i += 1) {
    group.add(mesh(new THREE.BoxGeometry(0.345, 0.012, 0.01), plank, 0, 0.04 + i * 0.05, 0.132));
  }
  const handleL = mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), dark, -0.18, 0.15, 0);
  handleL.rotation.y = Math.PI / 2;
  const handleR = handleL.clone();
  handleR.position.x = 0.18;
  group.add(handleL, handleR);

  const rimMat = paint('#6e4528');
  const holeMat = new THREE.MeshBasicMaterial({ color: '#fff1c2', toneMapped: false });
  for (let i = 0; i < holes; i += 1) {
    const x = -0.09 + i * 0.09;
    const rim = mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 14), rimMat, x, 0.15, 0.134);
    const hole = mesh(new THREE.CircleGeometry(0.026, 16), holeMat, x, 0.15, 0.136);
    hole.name = `hole-${i}`;
    group.add(rim, hole);
  }
  const glow = new THREE.PointLight('#ffd27a', 0.85, 1.6);
  glow.position.set(0, 0.14, 0.08);
  glow.name = 'boxGlow';
  group.add(glow);
  markPick(group, 'sheepbox', 'sheepbox');
  return group;
}

export function createBird(): THREE.Group {
  const group = new THREE.Group();
  const mat = paint('#f7f1e4', { roughness: 0.55 });
  const body = mesh(new THREE.SphereGeometry(0.04, 10, 8), mat);
  body.scale.set(1.55, 0.78, 0.9);
  const wingL = mesh(new THREE.SphereGeometry(0.04, 8, 6), mat, -0.07, 0.01, 0);
  wingL.scale.set(1.6, 0.18, 0.7);
  wingL.name = 'wingL';
  const wingR = wingL.clone();
  wingR.position.x = 0.07;
  wingR.name = 'wingR';
  const beak = mesh(new THREE.ConeGeometry(0.012, 0.032, 6), new THREE.MeshBasicMaterial({ color: '#e0a14a' }), 0.058, 0, 0);
  beak.rotation.z = -Math.PI / 2;
  group.add(body, wingL, wingR, beak);
  return group;
}

export function createSunVisual(): THREE.Group {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 20, 16),
    new THREE.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }),
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.78, 20, 16),
    new THREE.MeshBasicMaterial({
      color: '#ffb347',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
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
