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

export function placeOnPlanet(group: THREE.Group, lat: number, lon: number): void {
  const dir = sphericalToVector(lat, lon, 1);
  const radius = surfaceRadiusAt(dir);
  orientToSurface(group, dir.multiplyScalar(radius));
}

export function createPrince(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  group.name = 'prince';

  const skin = toon('#f3c7a4', gradient);
  const coat = toon('#3f6f8c', gradient);
  const pants = toon('#2d4a3e', gradient);
  const boot = toon('#5a3a28', gradient);
  const hair = toon('#f0d36a', gradient);
  const scarfMat = toon('#f2c14e', gradient);
  const eye = new THREE.MeshBasicMaterial({ color: '#2a2118' });

  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.1), boot);
  leftBoot.position.set(-0.045, 0.025, 0.01);
  const rightBoot = leftBoot.clone();
  rightBoot.position.x = 0.045;

  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.12, 6), pants);
  leftLeg.position.set(-0.04, 0.1, 0);
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.04;

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 7), coat);
  body.position.y = 0.26;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), skin);
  head.position.y = 0.43;

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), hair);
  hairCap.position.set(0, 0.47, -0.01);
  hairCap.scale.set(1.05, 0.72, 1.08);

  const bang = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), hair);
  bang.position.set(0.03, 0.46, 0.06);

  const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), eye);
  leftEye.position.set(-0.03, 0.435, 0.08);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.03;

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 6, 10), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.35;

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.02), scarfMat);
  scarfTail.position.set(0.06, 0.28, -0.05);
  scarfTail.rotation.z = 0.35;
  scarfTail.name = 'scarfTail';

  group.add(leftBoot, rightBoot, leftLeg, rightLeg, body, head, hairCap, bang, leftEye, rightEye, scarf, scarfTail);
  group.scale.setScalar(1.35);
  markPick(group, 'prince', 'prince');
  return group;
}

export function createRose(level: number, gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  group.name = 'rose';
  const stemMat = toon('#3f7a45', gradient);
  const leafMat = toon('#4f9a52', gradient);
  const petalMat = toon('#d4454a', gradient);
  const budMat = toon('#c45a62', gradient);
  const thornMat = toon('#6b3a2a', gradient);
  const soil = toon('#8a5a38', gradient);

  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.12, 7, 5), soil);
  mound.scale.set(1.2, 0.35, 1.2);
  mound.position.y = 0.02;
  group.add(mound);

  const stemHeight = 0.18 + level * 0.05;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, stemHeight, 6), stemMat);
  stem.position.y = stemHeight / 2;
  group.add(stem);

  const leafL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), leafMat);
  leafL.scale.set(1.4, 0.25, 0.7);
  leafL.position.set(-0.06, stemHeight * 0.45, 0.02);
  leafL.rotation.z = 0.5;
  const leafR = leafL.clone();
  leafR.position.x = 0.06;
  leafR.rotation.z = -0.5;
  group.add(leafL, leafR);

  if (level <= 1) {
    const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 6), leafMat);
    sprout.position.y = stemHeight + 0.03;
    group.add(sprout);
  } else if (level === 2) {
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), budMat);
    bud.scale.set(0.85, 1.25, 0.85);
    bud.position.y = stemHeight + 0.05;
    group.add(bud);
  } else {
    const bloom = new THREE.Group();
    bloom.position.y = stemHeight + 0.04;
    const petalCount = level >= 5 ? 8 : 6;
    for (let i = 0; i < petalCount; i += 1) {
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), petalMat);
      petal.scale.set(0.7, 1.15, 0.45);
      const angle = (i / petalCount) * Math.PI * 2;
      petal.position.set(Math.cos(angle) * 0.04, 0.02, Math.sin(angle) * 0.04);
      petal.lookAt(0, 0.08, 0);
      bloom.add(petal);
    }
    const heart = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), toon('#f0c36a', gradient));
    bloom.add(heart);
    group.add(bloom);
  }

  if (level >= 4) {
    for (let i = 0; i < 4; i += 1) {
      const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 5), thornMat);
      const y = 0.08 + i * 0.05;
      const side = i % 2 === 0 ? 1 : -1;
      thorn.position.set(side * 0.025, y, 0);
      thorn.rotation.z = side * -1.1;
      group.add(thorn);
    }
  }

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.28 + level * 0.015, 16, 12),
    new THREE.MeshLambertMaterial({
      color: '#e7f6ff',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  dome.position.y = 0.2;
  dome.name = 'dome';
  group.add(dome);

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
      size: 0.035,
      transparent: true,
      opacity: 0.85,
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
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.07, 0.22, 6),
    toon('#8a5a32', gradient),
  );
  trunk.position.y = 0.11;
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.11, 0),
    toon('#6f9a45', gradient),
  );
  crown.position.y = 0.26;
  crown.scale.set(1.15, 0.7, 1.15);
  group.add(trunk, crown);
  return group;
}

export function createVolcano(extinct: boolean, gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const rock = toon(extinct ? '#6d625c' : '#7a4638', gradient);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.28, 7), rock);
  cone.position.y = 0.14;
  const crater = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.09, 0.04, 7),
    toon(extinct ? '#4a433f' : '#3a221c', gradient),
  );
  crater.position.y = 0.27;
  group.add(cone, crater);

  if (!extinct) {
    const smokeCount = 24;
    const positions = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 0.05;
      positions[i * 3 + 1] = 0.3 + Math.random() * 0.25;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.05;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const smoke = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: '#cfc6be',
        size: 0.06,
        transparent: true,
        opacity: 0.55,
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
  for (let i = 0; i < 14; i += 1) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.16, 4), stalkMat);
    const x = (Math.random() - 0.5) * 0.28;
    const z = (Math.random() - 0.5) * 0.22;
    stalk.position.set(x, 0.08, z);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), headMat);
    head.scale.set(0.7, 1.6, 0.7);
    head.position.set(x, 0.17, z);
    group.add(stalk, head);
  }
  markPick(group, 'prop', 'fox');
  return group;
}

export function createStreetlamp(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.02, 0.38, 6),
    toon('#3d3a45', gradient),
  );
  pole.position.y = 0.19;
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#ffe2a0' }),
  );
  lamp.position.y = 0.4;
  const glow = new THREE.PointLight('#ffd27a', 0.55, 1.4);
  glow.position.y = 0.4;
  group.add(pole, lamp, glow);
  markPick(group, 'prop', 'lamplighter');
  return group;
}

export function createWell(gradient: THREE.Texture): THREE.Group {
  const group = new THREE.Group();
  const stone = toon('#9a8b78', gradient);
  const wood = toon('#7a5436', gradient);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.1, 8), stone);
  ring.position.y = 0.05;
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.02, 8),
    new THREE.MeshBasicMaterial({ color: '#6eb7d6' }),
  );
  water.position.y = 0.09;
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.02), wood);
  postL.position.set(-0.09, 0.16, 0);
  const postR = postL.clone();
  postR.position.x = 0.09;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.08, 4), toon('#b85a3a', gradient));
  roof.position.y = 0.28;
  roof.rotation.y = Math.PI / 4;
  group.add(ring, water, postL, postR, roof);
  markPick(group, 'prop', 'desert');
  return group;
}

export function createSheepBox(gradient: THREE.Texture, holes = 3): THREE.Group {
  const group = new THREE.Group();
  group.name = 'sheepBox';
  const wood = toon('#c48a4a', gradient);
  const dark = toon('#8a5a32', gradient);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.22), wood);
  body.position.y = 0.1;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.24), dark);
  lid.position.y = 0.22;
  lid.name = 'lid';
  group.add(body, lid);
  const holeMat = new THREE.MeshBasicMaterial({ color: '#ffe6a0' });
  for (let i = 0; i < holes; i += 1) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.025, 10), holeMat);
    hole.position.set(-0.07 + i * 0.07, 0.12, 0.112);
    hole.name = `hole-${i}`;
    group.add(hole);
  }
  const glow = new THREE.PointLight('#ffd27a', 0.35, 0.8);
  glow.position.set(0, 0.12, 0.05);
  glow.name = 'boxGlow';
  group.add(glow);
  markPick(group, 'sheepbox', 'sheepbox');
  return group;
}

export function createBird(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: '#f4efe4' });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), mat);
  body.scale.set(1.4, 0.7, 0.8);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.01, 0.04), mat);
  wingL.position.set(-0.07, 0.01, 0);
  wingL.name = 'wingL';
  const wingR = wingL.clone();
  wingR.position.x = 0.07;
  wingR.name = 'wingR';
  group.add(body, wingL, wingR);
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
      size: 0.07,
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