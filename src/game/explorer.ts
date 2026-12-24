import * as THREE from 'three';

export interface Interactable {
  id: string;
  label: string;
  position: THREE.Vector3;
  radius: number;
  enabled: boolean;
}

export class ExplorerInput {
  moveX = 0;
  moveZ = 0;
  hopQueued = false;
  interactQueued = false;
  orbitDX = 0;
  orbitDY = 0;
  click: { x: number; y: number } | null = null;
  readonly joystick: HTMLElement;

  private keys = new Set<string>();
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private downX = 0;
  private downY = 0;
  private joyActive = false;
  private joyId: number | null = null;
  private enabled = false;
  private canvas: HTMLCanvasElement | null = null;

  constructor(host: HTMLElement) {
    this.joystick = document.createElement('div');
    this.joystick.className = 'joystick hidden';
    this.joystick.innerHTML = '<div class="joystick-knob"></div>';
    host.appendChild(this.joystick);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.joystick.addEventListener('pointerdown', this.onJoyDown);
    window.addEventListener('pointermove', this.onJoyMove);
    window.addEventListener('pointerup', this.onJoyUp);
  }

  attach(canvas: HTMLCanvasElement): void {
    if (this.canvas) this.detach();
    this.canvas = canvas;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
  }

  detach(): void {
    if (!this.canvas) return;
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas = null;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    const coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    this.joystick.classList.toggle('hidden', !enabled || !coarse);
    if (!enabled) {
      this.keys.clear();
      this.moveX = 0;
      this.moveZ = 0;
      this.dragging = false;
    }
  }

  consumeHop(): boolean {
    const value = this.hopQueued;
    this.hopQueued = false;
    return value;
  }

  consumeInteract(): boolean {
    const value = this.interactQueued;
    this.interactQueued = false;
    return value;
  }

  consumeClick(): { x: number; y: number } | null {
    const value = this.click;
    this.click = null;
    return value;
  }

  consumeOrbit(): { x: number; y: number } {
    const value = { x: this.orbitDX, y: this.orbitDY };
    this.orbitDX = 0;
    this.orbitDY = 0;
    return value;
  }

  axis(): { x: number; z: number } {
    let x = this.moveX;
    let z = this.moveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!this.enabled) return;
    this.keys.add(event.code);
    if (event.code === 'Space') {
      event.preventDefault();
      this.hopQueued = true;
    }
    if (event.code === 'KeyE') this.interactQueued = true;
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.enabled) return;
    this.dragging = true;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.downX = event.clientX;
    this.downY = event.clientY;
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.enabled || !this.dragging) return;
    this.orbitDX += event.clientX - this.lastX;
    this.orbitDY += event.clientY - this.lastY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
  };

  private onPointerUp = (event: PointerEvent): void => {
    if (!this.enabled) return;
    const dist = Math.hypot(event.clientX - this.downX, event.clientY - this.downY);
    this.dragging = false;
    if (dist < 8) this.click = { x: event.clientX, y: event.clientY };
  };

  private onJoyDown = (event: PointerEvent): void => {
    if (!this.enabled) return;
    this.joyActive = true;
    this.joyId = event.pointerId;
    this.joystick.setPointerCapture(event.pointerId);
    this.updateJoy(event);
  };

  private onJoyMove = (event: PointerEvent): void => {
    if (!this.joyActive || event.pointerId !== this.joyId) return;
    this.updateJoy(event);
  };

  private onJoyUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.joyId) return;
    this.joyActive = false;
    this.joyId = null;
    this.moveX = 0;
    this.moveZ = 0;
    const knob = this.joystick.querySelector('.joystick-knob') as HTMLElement;
    knob.style.transform = 'translate(-50%, -50%)';
  };

  private updateJoy(event: PointerEvent): void {
    const rect = this.joystick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (event.clientX - cx) / (rect.width * 0.42);
    let dy = (event.clientY - cy) / (rect.height * 0.42);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    this.moveX = dx;
    this.moveZ = dy;
    const knob = this.joystick.querySelector('.joystick-knob') as HTMLElement;
    knob.style.transform = `translate(calc(-50% + ${dx * 28}px), calc(-50% + ${dy * 28}px))`;
  }
}

export class FollowCamera {
  yaw = 0.35;
  pitch = 0.38;
  distance = 4.2;
  private current = new THREE.Vector3();

  constructor(
    private camera: THREE.PerspectiveCamera,
    distance = 4.2,
  ) {
    this.distance = distance;
    this.current.copy(camera.position);
  }

  update(target: THREE.Vector3, dt: number, orbitX: number, orbitY: number, minY: number): void {
    this.yaw -= orbitX * 0.005;
    this.pitch = THREE.MathUtils.clamp(this.pitch + orbitY * 0.004, 0.12, 1.15);
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance,
      Math.sin(this.pitch) * this.distance + 0.7,
      Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance,
    );
    const desired = target.clone().add(offset);
    desired.y = Math.max(desired.y, minY);
    this.current.lerp(desired, 1 - Math.pow(0.0008, dt));
    this.camera.position.copy(this.current);
    this.camera.lookAt(target.x, target.y + 0.85, target.z);
  }

  facing(): THREE.Vector3 {
    return new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
}

export class SphereCamera {
  yaw = 0.4;
  pitch = 0.42;
  distance = 3.8;
  private current = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera) {
    this.current.copy(camera.position);
  }

  update(target: THREE.Vector3, up: THREE.Vector3, dt: number, orbitX: number, orbitY: number): void {
    this.yaw -= orbitX * 0.005;
    this.pitch = THREE.MathUtils.clamp(this.pitch + orbitY * 0.004, 0.08, 1.05);
    const north = new THREE.Vector3(0, 1, 0);
    let east = new THREE.Vector3().crossVectors(north, up);
    if (east.lengthSq() < 1e-5) east = new THREE.Vector3(1, 0, 0);
    east.normalize();
    const northTan = new THREE.Vector3().crossVectors(up, east).normalize();
    const back = east
      .clone()
      .multiplyScalar(Math.sin(this.yaw))
      .add(northTan.clone().multiplyScalar(Math.cos(this.yaw)))
      .normalize();
    const offset = back
      .multiplyScalar(Math.cos(this.pitch) * this.distance)
      .add(up.clone().multiplyScalar(Math.sin(this.pitch) * this.distance + 0.55));
    const desired = target.clone().add(offset);
    this.current.lerp(desired, 1 - Math.pow(0.0007, dt));
    this.camera.position.copy(this.current);
    this.camera.up.copy(up);
    this.camera.lookAt(target.clone().add(up.clone().multiplyScalar(0.35)));
  }
}

export function animateWalker(group: THREE.Group, speed: number, time: number, hop: number): void {
  const swing = Math.sin(time * (speed > 2.2 ? 12 : 8.5)) * Math.min(1, speed * 0.55);
  const leftLeg = group.getObjectByName('leftLeg');
  const rightLeg = group.getObjectByName('rightLeg');
  const leftArm = group.getObjectByName('leftArm');
  const rightArm = group.getObjectByName('rightArm');
  if (leftLeg) leftLeg.rotation.x = swing;
  if (rightLeg) rightLeg.rotation.x = -swing;
  if (leftArm) leftArm.rotation.x = -swing * 0.7;
  if (rightArm) rightArm.rotation.x = swing * 0.7;
  const scarf = group.getObjectByName('scarfTail');
  const scarfB = group.getObjectByName('scarfTailB');
  if (scarf) scarf.rotation.x = 0.2 + Math.sin(time * 5 + speed) * (0.18 + speed * 0.08);
  if (scarfB) scarfB.rotation.x = Math.sin(time * 5.6 + 0.7) * (0.16 + speed * 0.07);
  group.userData.bob = Math.sin(time * 9) * Math.min(0.03, speed * 0.012) + hop;
}

export function nearestInteractable(
  items: Interactable[],
  position: THREE.Vector3,
): Interactable | null {
  let best: Interactable | null = null;
  let bestDist = Infinity;
  for (const item of items) {
    if (!item.enabled) continue;
    const dist = position.distanceTo(item.position);
    if (dist <= item.radius && dist < bestDist) {
      best = item;
      bestDist = dist;
    }
  }
  return best;
}

export function makeBeacon(color = '#ffe2a0'): THREE.Mesh {
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 10),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      toneMapped: false,
      depthWrite: false,
    }),
  );
  beacon.name = 'beacon';
  return beacon;
}

export function makeClickMarker(): THREE.Mesh {
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.2, 24),
    new THREE.MeshBasicMaterial({
      color: '#ffe2a0',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  marker.name = 'clickMarker';
  return marker;
}

export class FlatWalker {
  readonly position = new THREE.Vector3();
  heading = 0;
  speed = 0;
  hopY = 0;
  private hopVel = 0;
  clickTarget: THREE.Vector3 | null = null;
  readonly marker = makeClickMarker();
  private markerLife = 0;

  constructor(
    readonly group: THREE.Group,
    x: number,
    z: number,
  ) {
    this.position.set(x, 0, z);
  }

  setClickTarget(point: THREE.Vector3): void {
    this.clickTarget = point.clone();
    this.marker.position.copy(point);
    this.marker.visible = true;
    this.markerLife = 1.6;
  }

  hop(): void {
    if (this.hopY <= 0.001) this.hopVel = 3.4;
  }

  update(opts: {
    dt: number;
    time: number;
    axis: { x: number; z: number };
    hop: boolean;
    cameraForward: THREE.Vector3;
    sampleY: (x: number, z: number) => number;
    collide?: (x: number, z: number) => { x: number; z: number };
    walkSpeed?: number;
  }): void {
    const dt = opts.dt;
    if (opts.hop) this.hop();
    this.hopVel -= 11 * dt;
    this.hopY = Math.max(0, this.hopY + this.hopVel * dt);
    if (this.hopY === 0) this.hopVel = 0;

    const forward = opts.cameraForward.clone();
    forward.y = 0;
    if (forward.lengthSq() < 1e-5) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    let wish = new THREE.Vector3();
    const axisLen = Math.hypot(opts.axis.x, opts.axis.z);
    if (axisLen > 0.08) {
      this.clickTarget = null;
      wish.addScaledVector(right, opts.axis.x);
      wish.addScaledVector(forward, -opts.axis.z);
    } else if (this.clickTarget) {
      wish.set(this.clickTarget.x - this.position.x, 0, this.clickTarget.z - this.position.z);
      if (wish.length() < 0.18) {
        this.clickTarget = null;
        wish.set(0, 0, 0);
      }
    }

    const walkSpeed = opts.walkSpeed ?? 2.7;
    const run = axisLen > 0.92 ? 1.28 : 1;
    if (wish.lengthSq() > 1e-5) {
      wish.normalize();
      this.heading = Math.atan2(wish.x, wish.z);
      this.position.x += wish.x * walkSpeed * run * dt;
      this.position.z += wish.z * walkSpeed * run * dt;
      this.speed = THREE.MathUtils.lerp(this.speed, walkSpeed * run, 1 - Math.pow(0.002, dt));
    } else {
      this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.pow(0.0004, dt));
    }

    if (opts.collide) {
      const fixed = opts.collide(this.position.x, this.position.z);
      this.position.x = fixed.x;
      this.position.z = fixed.z;
    }

    const ground = opts.sampleY(this.position.x, this.position.z);
    this.position.y = ground;
    animateWalker(this.group, this.speed, opts.time, this.hopY);
    this.group.position.set(this.position.x, ground + this.hopY + (this.group.userData.bob ?? 0), this.position.z);
    this.group.rotation.y = this.heading;

    this.markerLife = Math.max(0, this.markerLife - dt);
    const mat = this.marker.material as THREE.MeshBasicMaterial;
    mat.opacity = this.markerLife > 0 ? 0.35 + Math.sin(opts.time * 8) * 0.2 : 0;
    this.marker.visible = this.markerLife > 0;
    this.marker.scale.setScalar(1 + (1.6 - this.markerLife) * 0.35);
    if (this.clickTarget) {
      this.marker.position.y = opts.sampleY(this.clickTarget.x, this.clickTarget.z) + 0.04;
    }
  }
}

export class SphereWalker {
  lat: number;
  lon: number;
  heading = 0.4;
  speed = 0;
  hop = 0;
  private hopVel = 0;
  target: { lat: number; lon: number } | null = null;
  readonly marker = makeClickMarker();
  private markerLife = 0;

  constructor(
    readonly group: THREE.Group,
    lat: number,
    lon: number,
  ) {
    this.lat = lat;
    this.lon = lon;
  }

  setTarget(lat: number, lon: number): void {
    this.target = { lat, lon };
    this.markerLife = 1.6;
    this.marker.visible = true;
  }

  hopOnce(): void {
    if (this.hop <= 0.001) this.hopVel = 2.2;
  }

  update(opts: {
    dt: number;
    time: number;
    axis: { x: number; z: number };
    hop: boolean;
    camera: THREE.Camera;
    sample: (lat: number, lon: number) => { pos: THREE.Vector3; up: THREE.Vector3 };
  }): { pos: THREE.Vector3; up: THREE.Vector3 } {
    const dt = opts.dt;
    if (opts.hop) this.hopOnce();
    this.hopVel -= 8 * dt;
    this.hop = Math.max(0, this.hop + this.hopVel * dt);
    if (this.hop === 0) this.hopVel = 0;

    const sample = opts.sample(this.lat, this.lon);
    const up = sample.up;
    const camForward = new THREE.Vector3();
    opts.camera.getWorldDirection(camForward);
    camForward.addScaledVector(up, -camForward.dot(up));
    if (camForward.lengthSq() < 1e-5) camForward.set(1, 0, 0).addScaledVector(up, -up.x);
    camForward.normalize();
    const right = new THREE.Vector3().crossVectors(camForward, up).normalize();

    let wish = new THREE.Vector3();
    const axisLen = Math.hypot(opts.axis.x, opts.axis.z);
    if (axisLen > 0.08) {
      this.target = null;
      wish.addScaledVector(right, opts.axis.x);
      wish.addScaledVector(camForward, -opts.axis.z);
    } else if (this.target) {
      const dest = opts.sample(this.target.lat, this.target.lon).pos;
      wish.copy(dest).sub(sample.pos);
      wish.addScaledVector(up, -wish.dot(up));
      if (wish.length() < 0.12) {
        this.target = null;
        wish.set(0, 0, 0);
      }
    }

    if (wish.lengthSq() > 1e-5) {
      wish.normalize();
      const step = 0.55 * (axisLen > 0.92 ? 1.25 : 1) * dt;
      const next = sample.pos.clone().addScaledVector(wish, step).normalize();
      this.lat = Math.asin(THREE.MathUtils.clamp(next.y, -0.92, 0.92));
      this.lon = Math.atan2(next.z, next.x);
      this.heading = Math.atan2(wish.dot(right), wish.dot(camForward));
      this.speed = THREE.MathUtils.lerp(this.speed, 2.2, 1 - Math.pow(0.002, dt));
    } else {
      this.speed = THREE.MathUtils.lerp(this.speed, 0, 1 - Math.pow(0.0004, dt));
    }

    const placed = opts.sample(this.lat, this.lon);
    const north = new THREE.Vector3(0, 1, 0);
    let east = new THREE.Vector3().crossVectors(north, placed.up);
    if (east.lengthSq() < 1e-5) east = new THREE.Vector3(1, 0, 0);
    east.normalize();
    const northTan = new THREE.Vector3().crossVectors(placed.up, east).normalize();
    const face = east
      .clone()
      .multiplyScalar(Math.sin(this.heading))
      .add(northTan.multiplyScalar(Math.cos(this.heading)))
      .normalize();
    const basisRight = new THREE.Vector3().crossVectors(placed.up, face).normalize();
    const basis = new THREE.Matrix4().makeBasis(basisRight, placed.up, face);
    animateWalker(this.group, this.speed, opts.time, this.hop);
    this.group.position.copy(placed.pos).addScaledVector(placed.up, this.hop + (this.group.userData.bob ?? 0));
    this.group.quaternion.setFromRotationMatrix(basis);

    this.markerLife = Math.max(0, this.markerLife - dt);
    const mat = this.marker.material as THREE.MeshBasicMaterial;
    mat.opacity = this.markerLife > 0 ? 0.4 : 0;
    this.marker.visible = this.markerLife > 0;
    if (this.target) {
      const dest = opts.sample(this.target.lat, this.target.lon);
      this.marker.position.copy(dest.pos).addScaledVector(dest.up, 0.04);
      this.marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dest.up);
    }
    return placed;
  }
}

export function raycastGround(
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  clientX: number,
  clientY: number,
  objects: THREE.Object3D[],
): THREE.Vector3 | null {
  const rect = canvas.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(objects, true);
  return hits[0]?.point.clone() ?? null;
}
