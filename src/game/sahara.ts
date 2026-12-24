import * as THREE from 'three';
import { createPilot, createPrince, createSheepBox, paint, softSpriteTexture } from './entities';
import {
  ExplorerInput,
  FlatWalker,
  FollowCamera,
  animateWalker,
  makeBeacon,
  nearestInteractable,
  raycastGround,
  type Interactable,
} from './explorer';
import {
  CRASH_START,
  HOLLOW,
  LIGHT_PATH,
  MEETING,
  SAHARA_WALK_SPEED,
  TOGETHER_PATH,
  WALK_LIMIT,
} from './journey';
import { createToonGradient } from './planet';
import { BloomComposer } from './postfx';
import { createTwilightSky, type TwilightSky } from './sky';

export type SaharaShot = 'drawing' | 'hat' | 'xray' | 'crash' | 'meet' | 'box' | 'starfly';
export type PrinceMood = 'idle' | 'inspect' | 'reject' | 'joy' | 'point' | 'wave';
export type JourneyMode = 'crash' | 'follow' | 'meet' | 'together' | 'draw' | 'box' | 'farewell';

interface CamShot {
  position: THREE.Vector3;
  look: THREE.Vector3;
}

const SHOTS: Record<SaharaShot, CamShot> = {
  drawing: { position: new THREE.Vector3(3.4, 4.15, 11.2), look: new THREE.Vector3(-0.6, 2.85, -3.6) },
  hat: { position: new THREE.Vector3(0.45, 1.35, 3.7), look: new THREE.Vector3(0, 0.92, 0) },
  xray: { position: new THREE.Vector3(0.25, 1.25, 3.05), look: new THREE.Vector3(0, 0.9, 0) },
  crash: { position: new THREE.Vector3(0.7, 3.35, 7.1), look: new THREE.Vector3(-1.7, 1.55, -1.7) },
  meet: { position: new THREE.Vector3(2.85, 3.25, 7.2), look: new THREE.Vector3(-0.7, 1.55, -1.15) },
  box: { position: new THREE.Vector3(1.15, 2.75, 5.35), look: new THREE.Vector3(-0.35, 1.15, -0.35) },
  starfly: { position: new THREE.Vector3(0.2, 9.2, 3.4), look: new THREE.Vector3(0.4, 7.1, -5.2) },
};

const SUN_DIR = new THREE.Vector3(-0.62, 0.18, -0.76).normalize();

function ridge(x: number, z: number, cx: number, cz: number, w: number, d: number, h: number, rot: number): number {
  const dx = x - cx;
  const dz = z - cz;
  const lx = dx * Math.cos(rot) + dz * Math.sin(rot);
  const lz = -dx * Math.sin(rot) + dz * Math.cos(rot);
  return h * Math.exp(-(lx * lx) / w - (lz * lz) / d);
}

function ridgeWave(x: number, z: number, freq: number, amp: number, phase: number, warp: number): number {
  const bent = x + Math.sin(z * warp + phase) * 2.4;
  const s = Math.sin(bent * freq + z * freq * 0.35 + phase);
  const crest = Math.pow(Math.max(0, s), 1.55);
  return crest * amp;
}

export function sandHeight(x: number, z: number): number {
  const dunes =
    ridgeWave(x, z, 0.105, 2.55, 0.2, 0.07) +
    ridgeWave(x, z, 0.168, 1.45, 1.8, 0.11) +
    ridgeWave(x * 0.72 + z * 0.28, z, 0.24, 0.72, 0.6, 0.16) +
    ridge(x, z, -8.2, -7.4, 18, 8, 2.2, 0.34) +
    ridge(x, z, 8.6, -6.6, 20, 7.2, 2.35, -0.28) +
    ridge(x, z, 0.2, -13.4, 28, 9, 2.8, 0.02) +
    ridge(x, z, -2.4, -1.55, 6.4, 3.6, 1.05, 0.42);
  const ripple = Math.sin(x * 0.72) * 0.03 + Math.cos(z * 0.58) * 0.025;
  const flatten = THREE.MathUtils.smoothstep(Math.hypot(x * 0.85, z * 0.7), 1.4, 4.8);
  const pad = 1 - THREE.MathUtils.smoothstep(Math.hypot(x + 2.35, z + 1.45), 0.7, 2.1);
  const height = (dunes + ripple) * (0.34 + 0.66 * flatten) + 0.12;
  return THREE.MathUtils.lerp(height, height * 0.72 + 0.55, pad * 0.55);
}

export class SaharaScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly scene = new THREE.Scene();
  readonly canvas: HTMLCanvasElement;

  private composer: BloomComposer;
  private sky: TwilightSky;
  private gradient = createToonGradient();
  private hat = new THREE.Group();
  private elephant = new THREE.Group();
  private easel = new THREE.Group();
  private prince: THREE.Group;
  private plane = new THREE.Group();
  private lantern = new THREE.Group();
  private dust: THREE.Points;
  private box: THREE.Group;
  private boxMarker: THREE.Mesh;
  private smoke: THREE.Points;
  private card: THREE.Mesh;
  private holes = 0;
  private xray = 0;
  private shot: SaharaShot = 'drawing';
  private look = SHOTS.drawing.look.clone();
  private boxSpin = 0;
  private dragging = false;
  private lastX = 0;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private mood: PrinceMood = 'idle';
  private moodUntil = 0;
  private dusk = 0.12;
  private lanternLight: THREE.PointLight;
  private starMarker = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false }),
  );
  private wrenchGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.02, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#ffe29a', transparent: true, opacity: 0.85, toneMapped: false }),
  );
  private sand!: THREE.Mesh;
  private walker!: FlatWalker;
  private follow!: FollowCamera;
  private exploring = true;
  private paused = false;
  private interactables: Interactable[] = [];
  private beacons = new Map<string, THREE.Mesh>();
  private footprints: THREE.Mesh[] = [];
  private lastPrint = new THREE.Vector3();
  private mapProp = new THREE.Group();
  private canteen = new THREE.Group();
  private starBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.12, 7.2, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ffe9a8',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  private princeHome = new THREE.Vector3(MEETING.x, 0, MEETING.z);
  private journeyMode: JourneyMode = 'crash';
  private lightTrail = new THREE.Group();
  private lightMotes: THREE.Points | null = null;
  private distantGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: softSpriteTexture(),
      color: '#ffd089',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  private distantLight = new THREE.PointLight('#ffc078', 2.4, 28, 1.4);
  private companionGlow = new THREE.PointLight('#ffe2a0', 0.85, 8, 1.6);
  private farewellMotes: THREE.Points | null = null;
  private princeSpeed = 0;
  private princeHeading = 0;
  private togetherIndex = 1;
  private lookBack = 0;
  private boxNearTime = 0;
  private farewellTime = 0;
  private keyLight: THREE.DirectionalLight | null = null;
  private crashTime = 0;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      260,
    );
    this.camera.fov = 54;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(1.2, 3.4, 6.2);

    this.sky = createTwilightSky({
      radius: 148,
      sunDirection: SUN_DIR,
      night: 0.16,
      sunDisc: true,
      starCount: 1500,
    });
    this.scene.add(this.sky.group);

    this.buildWorld();
    this.prince = createPrince(this.gradient);
    this.princeHome.y = sandHeight(this.princeHome.x, this.princeHome.z);
    this.prince.position.copy(this.princeHome);
    this.prince.scale.setScalar(1.85);
    this.prince.rotation.y = 2.4;
    this.scene.add(this.prince);

    const pilot = createPilot();
    const startX = CRASH_START.x;
    const startZ = CRASH_START.z;
    this.walker = new FlatWalker(pilot, startX, startZ);
    this.scene.add(pilot);
    this.scene.add(this.walker.marker);
    this.follow = new FollowCamera(this.camera, 5.4);
    this.follow.yaw = 0.04;
    this.follow.pitch = 0.3;

    this.box = createSheepBox(this.gradient, 0);
    this.box.position.set(-0.05, sandHeight(-0.05, 0.18), 0.18);
    this.box.scale.setScalar(2.15);
    this.box.visible = false;
    this.scene.add(this.box);

    this.boxMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#ffe29a', transparent: true, opacity: 0.9, toneMapped: false }),
    );
    this.boxMarker.rotation.x = Math.PI / 2;
    this.boxMarker.position.set(-0.05, sandHeight(-0.05, 0.18) + 0.05, 0.18);
    this.boxMarker.visible = false;
    this.scene.add(this.boxMarker);

    this.card = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.5),
      new THREE.MeshBasicMaterial({ color: '#f6edd8' }),
    );
    this.card.position.set(1.55, 1.15, 0.7);
    this.card.visible = false;
    this.scene.add(this.card);

    this.smoke = this.makeSmoke();
    this.scene.add(this.smoke);

    this.dust = this.makeDust();
    this.scene.add(this.dust);

    this.lantern = this.makeLantern();
    this.scene.add(this.lantern);
    this.lanternLight = this.lantern.getObjectByName('lanternLight') as THREE.PointLight;

    this.starMarker.position.set(1.8, 5.8, -6.6);
    this.starMarker.visible = false;
    this.scene.add(this.starMarker);
    this.starBeam.position.set(1.8, 4.2, -6.6);
    this.starBeam.visible = false;
    this.scene.add(this.starBeam);
    this.wrenchGlow.rotation.y = Math.PI / 2;
    this.wrenchGlow.visible = false;
    this.wrenchGlow.position.set(-1.05, sandHeight(-2.15, -1.25) + 0.62, -0.95);
    this.scene.add(this.wrenchGlow);

    this.buildLightTrail();
    this.scene.add(this.lightTrail);
    this.distantGlow.position.set(MEETING.x, sandHeight(MEETING.x, MEETING.z) + 1.55, MEETING.z);
    this.distantGlow.scale.set(2.8, 2.8, 1);
    this.distantLight.position.copy(this.distantGlow.position);
    this.companionGlow.position.set(0, 1.1, 0);
    this.prince.add(this.companionGlow);
    this.scene.add(this.distantGlow, this.distantLight);
    this.farewellMotes = this.makeFarewellMotes();
    this.farewellMotes.visible = false;
    this.scene.add(this.farewellMotes);

    this.mapProp = this.makeMap();
    this.canteen = this.makeCanteen();
    this.scene.add(this.mapProp, this.canteen);
    this.setupInteractables();
    this.hideStoryBeacons();

    this.composer = new BloomComposer(
      this.renderer,
      this.scene,
      this.camera,
      container.clientWidth,
      container.clientHeight,
    );

    this.canvas.addEventListener('pointerdown', (event) => {
      this.dragging = true;
      this.lastX = event.clientX;
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging || this.shot !== 'box') return;
      this.boxSpin += (event.clientX - this.lastX) * 0.01;
      this.lastX = event.clientX;
    });
    this.canvas.addEventListener('pointerup', () => {
      this.dragging = false;
    });

    window.addEventListener('resize', this.handleResize);
    this.hat.visible = false;
    this.easel.visible = false;
    this.setShot('crash');
  }

  setActive(active: boolean): void {
    this.canvas.style.display = active ? 'block' : 'none';
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  resetExplore(): void {
    this.exploring = true;
    this.walker.position.set(CRASH_START.x, 0, CRASH_START.z);
    this.walker.clickTarget = null;
    this.princeHome.set(MEETING.x, sandHeight(MEETING.x, MEETING.z), MEETING.z);
    this.prince.position.copy(this.princeHome);
    this.prince.rotation.set(0, 2.4, 0);
    this.box.visible = false;
    this.boxMarker.visible = false;
    this.starMarker.visible = false;
    this.starBeam.visible = false;
    this.card.visible = false;
    this.journeyMode = 'crash';
    this.togetherIndex = 1;
    this.lookBack = 0;
    this.boxNearTime = 0;
    this.farewellTime = 0;
    this.crashTime = 0;
    this.princeSpeed = 0;
    this.lightTrail.visible = true;
    this.distantGlow.visible = true;
    this.distantLight.visible = true;
    if (this.farewellMotes) this.farewellMotes.visible = false;
    this.hideStoryBeacons();
    this.setInteractEnabled('box', false);
    this.setInteractEnabled('star', false);
    this.setInteractEnabled('prince', false);
    this.follow.yaw = 0.04;
    this.follow.pitch = 0.3;
  }

  hideStoryBeacons(): void {
    for (const beacon of this.beacons.values()) beacon.visible = false;
    for (const item of this.interactables) item.enabled = false;
    this.boxMarker.visible = false;
    this.wrenchGlow.visible = false;
  }

  setJourneyMode(mode: JourneyMode): void {
    this.journeyMode = mode;
    this.exploring = true;
    this.hideStoryBeacons();
    const showTrail = mode === 'crash' || mode === 'follow' || mode === 'meet';
    this.lightTrail.visible = showTrail;
    this.distantGlow.visible = mode === 'crash' || mode === 'follow';
    this.distantLight.visible = mode === 'crash' || mode === 'follow';
    if (mode === 'meet' || mode === 'together' || mode === 'draw' || mode === 'box') {
      this.lightTrail.visible = mode === 'meet';
      this.distantGlow.visible = false;
      this.distantLight.visible = false;
    }
    if (mode === 'box' || mode === 'farewell') this.showBox();
    if (mode === 'farewell') this.beginFarewell();
    if (mode === 'meet' || mode === 'draw') this.setPrinceMood('inspect', 2.4);
    if (mode === 'together') this.togetherIndex = 1;
  }

  restoreJourney(beat: string): void {
    this.resetExplore();
    if (beat === 'crash') {
      this.setJourneyMode('crash');
      return;
    }
    if (beat === 'follow-light') {
      this.setJourneyMode('follow');
      return;
    }
    if (beat === 'meet') {
      this.placePlayerNear(MEETING.x - 1.6, MEETING.z + 2.2);
      this.setJourneyMode('meet');
      return;
    }
    if (beat === 'together') {
      this.placePlayerNear(MEETING.x - 1.2, MEETING.z + 1.4);
      this.prince.position.set(MEETING.x + 0.8, sandHeight(MEETING.x + 0.8, MEETING.z - 1.2), MEETING.z - 1.2);
      this.setJourneyMode('together');
      return;
    }
    if (beat.startsWith('draw-sheep') || beat.startsWith('react-sheep')) {
      this.placePlayerNear(HOLLOW.x + 1.1, HOLLOW.z + 1.6);
      this.prince.position.set(HOLLOW.x - 0.7, sandHeight(HOLLOW.x - 0.7, HOLLOW.z + 0.2), HOLLOW.z + 0.2);
      this.setJourneyMode('draw');
      return;
    }
    if (beat === 'make-box') {
      this.placePlayerNear(HOLLOW.x + 1.1, HOLLOW.z + 1.6);
      this.prince.position.set(HOLLOW.x - 0.7, sandHeight(HOLLOW.x - 0.7, HOLLOW.z + 0.2), HOLLOW.z + 0.2);
      this.setJourneyMode('box');
      return;
    }
    if (beat === 'farewell' || beat === 'done') {
      this.placePlayerNear(HOLLOW.x + 1.1, HOLLOW.z + 1.6);
      this.prince.position.set(HOLLOW.x - 0.7, sandHeight(HOLLOW.x - 0.7, HOLLOW.z + 0.2), HOLLOW.z + 0.2);
      this.setJourneyMode('farewell');
    }
  }

  lightWaypoints(): Array<{ x: number; z: number }> {
    return LIGHT_PATH.map(([x, z]) => ({ x, z }));
  }

  togetherWaypoints(): Array<{ x: number; z: number }> {
    return TOGETHER_PATH.map(([x, z]) => ({ x, z }));
  }

  princePosition(): THREE.Vector3 {
    return this.prince.position.clone();
  }

  distanceToPrince(): number {
    return Math.hypot(this.walker.position.x - this.prince.position.x, this.walker.position.z - this.prince.position.z);
  }

  nearMeeting(radius = 3.4): boolean {
    return Math.hypot(this.walker.position.x - MEETING.x, this.walker.position.z - MEETING.z) <= radius;
  }

  nearHollow(radius = 3.6): boolean {
    const playerNear = Math.hypot(this.walker.position.x - HOLLOW.x, this.walker.position.z - HOLLOW.z) <= radius;
    const princeNear = Math.hypot(this.prince.position.x - HOLLOW.x, this.prince.position.z - HOLLOW.z) <= radius + 1.4;
    return playerNear && princeNear;
  }

  nearBox(radius = 3.0): boolean {
    if (!this.box.visible) return false;
    return Math.hypot(this.walker.position.x - this.box.position.x, this.walker.position.z - this.box.position.z) <= radius;
  }

  walkedFromCrash(): number {
    return Math.hypot(this.walker.position.x - CRASH_START.x, this.walker.position.z - CRASH_START.z);
  }

  crashElapsed(): number {
    return this.crashTime;
  }

  companionWaiting(): boolean {
    return this.lookBack > 0.15;
  }

  boxHoles(): number {
    return this.holes;
  }

  farewellProgress(): number {
    return Math.min(1, this.farewellTime / 9.5);
  }

  walkToward(x: number, z: number): void {
    this.walker.setClickTarget(new THREE.Vector3(x, sandHeight(x, z), z));
  }

  private placePlayerNear(x: number, z: number): void {
    this.walker.position.set(x, sandHeight(x, z), z);
    this.walker.clickTarget = null;
  }

  setInteractEnabled(id: string, enabled: boolean): void {
    const item = this.interactables.find((entry) => entry.id === id);
    if (item) item.enabled = enabled;
    const beacon = this.beacons.get(id);
    if (beacon) beacon.visible = false;
  }

  nearest(): Interactable | null {
    return nearestInteractable(this.interactables, this.walker.position);
  }

  playerPosition(): THREE.Vector3 {
    return this.walker.position.clone();
  }

  clickWorld(clientX: number, clientY: number): void {
    const hit = raycastGround(this.canvas, this.camera, clientX, clientY, [this.sand]);
    if (hit) this.walker.setClickTarget(hit);
  }

  showBox(): void {
    this.box.visible = true;
    const midX = (this.walker.position.x + this.prince.position.x) * 0.5;
    const midZ = (this.walker.position.z + this.prince.position.z) * 0.5;
    const x = midX - Math.sin(this.follow.yaw) * 1.45 + Math.cos(this.follow.yaw) * 0.55;
    const z = midZ - Math.cos(this.follow.yaw) * 1.45 - Math.sin(this.follow.yaw) * 0.55;
    this.box.position.set(x, sandHeight(x, z), z);
    this.faceBoxToCamera();
    this.boxMarker.position.set(this.box.position.x, this.box.position.y + 0.05, this.box.position.z);
    this.boxMarker.visible = false;
    this.setInteractEnabled('box', false);
    const boxItem = this.interactables.find((item) => item.id === 'box');
    if (boxItem) boxItem.position.set(this.box.position.x, 0, this.box.position.z);
  }

  beginFarewell(): void {
    this.journeyMode = 'farewell';
    this.farewellTime = 0;
    this.dusk = Math.max(this.dusk, 0.55);
    this.showBox();
    this.starMarker.visible = true;
    this.starBeam.visible = false;
    this.starMarker.position.set(HOLLOW.x + 1.4, sandHeight(HOLLOW.x, HOLLOW.z) + 7.4, HOLLOW.z - 6.2);
    this.starBeam.position.set(HOLLOW.x + 1.4, sandHeight(HOLLOW.x, HOLLOW.z) + 4.1, HOLLOW.z - 6.2);
    if (this.farewellMotes) {
      this.farewellMotes.visible = true;
      this.farewellMotes.position.set(HOLLOW.x, sandHeight(HOLLOW.x, HOLLOW.z), HOLLOW.z);
    }
    this.setPrinceMood('wave', 8);
    this.lightTrail.visible = false;
    this.distantGlow.visible = false;
    this.distantLight.visible = false;
  }

  bringPrinceNear(): void {
    const x = this.walker.position.x + 1.1;
    const z = this.walker.position.z - 0.4;
    this.prince.position.set(x, sandHeight(x, z), z);
    const princeItem = this.interactables.find((item) => item.id === 'prince');
    if (princeItem) princeItem.position.set(x, 0, z);
  }

  showStarBeam(): void {
    this.starMarker.visible = true;
    this.starBeam.visible = true;
    this.setInteractEnabled('star', true);
    this.dusk = 1;
  }

  updateExplore(dt: number, time: number, input: ExplorerInput): void {
    if (!this.exploring) return;
    const orbit = input.consumeOrbit();
    const before = this.walker.position.clone();
    this.walker.update({
      dt,
      time,
      axis: this.paused ? { x: 0, z: 0 } : input.axis(),
      hop: !this.paused && input.consumeHop(),
      cameraForward: this.follow.facing(),
      sampleY: (x, z) => sandHeight(x, z),
      collide: (x, z) => {
        const len = Math.hypot(x, z);
        if (len > WALK_LIMIT) return { x: (x / len) * WALK_LIMIT, z: (z / len) * WALK_LIMIT };
        return { x, z };
      },
      walkSpeed: SAHARA_WALK_SPEED,
    });
    this.crashTime += dt;
    this.updateCompanion(dt, time);
    this.sky.group.position.set(this.walker.position.x, 0, this.walker.position.z);
    if (this.keyLight) {
      this.keyLight.position.set(
        this.walker.position.x + SUN_DIR.x * 16,
        10,
        this.walker.position.z + SUN_DIR.z * 16,
      );
      this.keyLight.target.position.copy(this.walker.position);
      this.keyLight.target.updateMatrixWorld();
    }
    if (this.walker.position.distanceTo(this.lastPrint) > 0.42 && this.walker.speed > 0.4) {
      this.spawnFootprint(this.walker.position);
      this.lastPrint.copy(this.walker.position);
    }
    const target = this.walker.position.clone();
    target.y += 0.7;
    this.follow.update(target, dt, this.paused ? 0 : orbit.x, this.paused ? 0 : orbit.y, sandHeight(this.camera.position.x, this.camera.position.z) + 0.85);
    this.camera.position.y = Math.max(this.camera.position.y, sandHeight(this.camera.position.x, this.camera.position.z) + 0.7);
    for (const print of this.footprints) {
      const mat = print.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, mat.opacity - dt * 0.18);
      print.visible = mat.opacity > 0.02;
    }
    const princeItem = this.interactables.find((item) => item.id === 'prince');
    if (princeItem) princeItem.position.set(this.prince.position.x, 0, this.prince.position.z);
    this.updateLightTrail(time);
    if (this.journeyMode === 'box' && this.nearBox() && this.holes < 3) {
      this.boxNearTime += dt;
      if (this.boxNearTime > 1.15) {
        this.punchHole();
        this.boxNearTime = 0;
      }
    } else if (this.journeyMode === 'box') {
      this.boxNearTime = Math.max(0, this.boxNearTime - dt * 0.4);
    }
    if (this.journeyMode === 'farewell') this.farewellTime += dt;
    void before;
  }

  setShot(shot: SaharaShot): void {
    this.shot = shot;
    this.easel.visible = false;
    this.hat.visible = false;
    this.plane.visible = true;
    this.lantern.visible = true;
    this.prince.visible = true;
    this.smoke.visible = true;
    this.wrenchGlow.visible = false;
    if (shot === 'box') this.showBox();
    if (shot === 'starfly') {
      this.showStarBeam();
      this.exploring = false;
    } else {
      this.exploring = true;
    }
    if (shot !== 'meet' && shot !== 'box') this.card.visible = false;
    if (shot === 'meet' || shot === 'box') this.setPrinceMood('idle');
  }

  setPrinceMood(mood: PrinceMood, seconds = 1.6): void {
    this.mood = mood;
    this.moodUntil = performance.now() / 1000 + seconds;
  }

  beginStarFly(): void {
    this.setShot('starfly');
    this.setPrinceMood('point', 4);
  }

  starFlyProgress(): number {
    if (this.shot !== 'starfly') return 0;
    const start = SHOTS.box.position;
    const end = SHOTS.starfly.position;
    const dist = start.distanceTo(end);
    const done = start.distanceTo(this.camera.position);
    return Math.min(1, done / Math.max(0.001, dist));
  }

  revealXray(): void {
    this.xray = 0.001;
  }

  showDrawing(dataUrl: string): void {
    const image = new Image();
    image.onload = () => {
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      const material = this.card.material as THREE.MeshBasicMaterial;
      material.map = texture;
      material.needsUpdate = true;
      this.card.visible = false;
    };
    image.src = dataUrl;
    this.card.position.set(
      this.prince.position.x + 1.15,
      sandHeight(this.prince.position.x, this.prince.position.z) + 1.2,
      this.prince.position.z + 0.55,
    );
  }

  resetBox(): void {
    this.holes = 0;
    this.boxSpin = 0;
    const extras = this.box.children.filter((child) => child.name.startsWith('hole-'));
    for (const hole of extras) this.box.remove(hole);
  }

  punchHole(): number {
    if (this.holes >= 3) return this.holes;
    const x = -0.09 + this.holes * 0.09;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.042, 0.008, 6, 16),
      new THREE.MeshStandardMaterial({ color: '#6e4528', roughness: 0.8 }),
    );
    rim.position.set(x, 0.15, 0.134);
    rim.name = `hole-rim-${this.holes}`;
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.046, 18),
      new THREE.MeshBasicMaterial({ color: '#fff6d2', toneMapped: false }),
    );
    hole.position.set(x, 0.15, 0.14);
    hole.name = `hole-${this.holes}`;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softSpriteTexture(),
        color: '#ffe7a8',
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    halo.position.set(x, 0.15, 0.16);
    halo.scale.set(0.16, 0.16, 1);
    halo.name = `hole-halo-${this.holes}`;
    this.box.add(rim, hole, halo);
    this.holes += 1;
    this.boxMarker.visible = false;
    return this.holes;
  }

  pickBox(clientX: number, clientY: number): boolean {
    if (!this.box.visible) return false;
    return this.pickObject(clientX, clientY, this.box);
  }

  pickPlane(clientX: number, clientY: number): boolean {
    return this.pickObject(clientX, clientY, this.plane) || this.pickObject(clientX, clientY, this.wrenchGlow);
  }

  private pickObject(clientX: number, clientY: number, object: THREE.Object3D): boolean {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObject(object, true).length > 0;
  }

  update(dt: number, time: number): void {
    if (!this.exploring) {
      const target = SHOTS[this.shot];
      const camSpeed = this.shot === 'starfly' ? 0.35 : 1;
      this.camera.position.lerp(target.position, 1 - Math.pow(0.001, dt * camSpeed));
      this.look.lerp(target.look, 1 - Math.pow(0.001, dt * camSpeed));
      this.camera.lookAt(this.look);
    }

    if (this.journeyMode === 'farewell') {
      this.dusk = Math.min(1, this.dusk + dt * 0.22);
    } else if (this.journeyMode === 'crash' || this.journeyMode === 'follow') {
      this.dusk = Math.min(0.42, this.dusk + dt * 0.035);
    } else {
      this.dusk = Math.min(0.58, Math.max(0.28, this.dusk + dt * 0.02));
    }

    this.sky.setNight(0.22 + this.dusk * 0.7);
    this.sky.setSunDirection(SUN_DIR.clone().setY(0.18 - this.dusk * 0.16));
    this.sky.update(time);

    if (this.scene.fog) {
      (this.scene.fog as THREE.FogExp2).color.copy(
        new THREE.Color('#d4846a').lerp(new THREE.Color('#2a1a3c'), this.dusk),
      );
      (this.scene.fog as THREE.FogExp2).density = 0.009 + this.dusk * 0.006;
    }

    if (this.xray > 0 && this.xray < 1) this.xray = Math.min(1, this.xray + dt * 0.7);
    this.hat.traverse((child) => {
      if (child === this.elephant || child.parent === this.elephant) return;
      const mesh = child as THREE.Mesh;
      const material = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (material && 'opacity' in material) {
        material.transparent = true;
        material.opacity = 1 - this.xray * 0.78;
        material.depthWrite = this.xray < 0.2;
      }
    });
    this.elephant.visible = this.xray > 0.12;
    this.elephant.scale.setScalar(0.75 + this.xray * 0.28);

    if (this.box.visible) this.faceBoxToCamera();
    const glow = this.box.getObjectByName('boxGlow') as THREE.PointLight | undefined;
    if (glow) glow.intensity = this.holes >= 3 ? 0.85 + Math.sin(time * 2.4) * 0.28 : 0.18;
    for (let i = 0; i < this.holes; i += 1) {
      const breath = 1 + Math.sin(time * 2.2 + i * 0.7) * 0.12;
      const hole = this.box.getObjectByName(`hole-${i}`);
      const halo = this.box.getObjectByName(`hole-halo-${i}`);
      if (hole) hole.scale.setScalar(breath);
      if (halo) halo.scale.setScalar(0.16 * breath);
    }
    if (this.boxMarker.visible) {
      const pulse = 1 + Math.sin(time * 3.2) * 0.08;
      this.boxMarker.scale.setScalar(pulse);
      (this.boxMarker.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(time * 3.2) * 0.3;
    }

    const prop = this.plane.getObjectByName('propeller');
    if (prop) {
      const spin = this.shot === 'crash' ? 1.2 + Math.sin(time * 9) * 0.8 : 8;
      prop.rotation.x = time * spin;
    }
    if (this.wrenchGlow.visible) {
      this.wrenchGlow.scale.setScalar(1 + Math.sin(time * 3.4) * 0.1);
      (this.wrenchGlow.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(time * 3.4) * 0.35;
    }
    if (this.starMarker.visible) {
      this.starMarker.scale.setScalar(1 + Math.sin(time * 4) * 0.18);
    }

    if (this.lantern.visible) {
      this.lanternLight.intensity = 1.55 + Math.sin(time * 3.1) * 0.22;
      const flame = this.lantern.getObjectByName('lanternFlame');
      if (flame) flame.scale.setScalar(1 + Math.sin(time * 7.2) * 0.08);
    }

    this.dust.position.set(this.walker.position.x, 0, this.walker.position.z);
    this.updateDust(time);
    this.updateFarewellMotes(time);

    const now = time;
    if (now > this.moodUntil && this.mood !== 'idle' && this.mood !== 'point') {
      this.mood = 'idle';
    }
    const bob = Math.sin(time * 2.2) * 0.015;
    if (this.prince.visible) {
      const baseY = sandHeight(this.prince.position.x, this.prince.position.z);
      let y = baseY + bob;
      let rotX = 0;
      let rotZ = 0;
      if (this.mood === 'inspect') {
        rotX = -0.18;
      } else if (this.mood === 'reject') {
        rotZ = Math.sin(time * 10) * 0.18;
      } else if (this.mood === 'joy') {
        y = baseY + 0.08 + Math.abs(Math.sin(time * 8)) * 0.12;
      } else if (this.mood === 'point' || this.mood === 'wave') {
        rotX = -0.25;
      }
      this.prince.position.y = y;
      if (this.princeSpeed < 0.2) {
        this.prince.rotation.set(rotX, this.prince.rotation.y, rotZ);
      }
      animateWalker(this.prince, this.princeSpeed, time, 0);
      const scarf = this.prince.getObjectByName('scarfTail');
      const scarfB = this.prince.getObjectByName('scarfTailB');
      const scarfSpeed = 4.4 + this.princeSpeed * 1.8;
      if (scarf) scarf.rotation.x = 0.2 + Math.sin(time * (this.mood === 'joy' ? 9 : scarfSpeed)) * (0.42 + this.princeSpeed * 0.06);
      if (scarfB) scarfB.rotation.x = Math.sin(time * (this.mood === 'joy' ? 10 : scarfSpeed + 0.8) + 0.6) * (0.34 + this.princeSpeed * 0.05);
    }

    const positions = this.smoke.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i += 1) {
      let y = positions.getY(i) + dt * 0.16;
      if (y > sandHeight(-2.4, -1.4) + 1.9) y = sandHeight(-2.4, -1.4) + 0.75;
      positions.setY(i, y);
    }
    positions.needsUpdate = true;
  }

  render(): void {
    this.composer.render();
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height, this.renderer.getPixelRatio());
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    this.resize(parent.clientWidth, parent.clientHeight);
  };

  private buildWorld(): void {
    this.scene.fog = new THREE.FogExp2('#c46a62', 0.011);

    const sandGeo = new THREE.PlaneGeometry(280, 280, 168, 168);
    const pos = sandGeo.attributes.position;
    const colors: number[] = [];
    const crest = new THREE.Color('#ffd089');
    const warm = new THREE.Color('#e8a85a');
    const mid = new THREE.Color('#c47840');
    const shadow = new THREE.Color('#6a3d62');
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = -pos.getY(i);
      const h = sandHeight(x, z);
      pos.setZ(i, h);
      const hx = sandHeight(x + 0.35, z) - sandHeight(x - 0.35, z);
      const hz = sandHeight(x, z + 0.35) - sandHeight(x, z - 0.35);
      const slope = Math.min(1, Math.hypot(hx, hz) * 0.55);
      const sunLit = THREE.MathUtils.clamp(0.42 - hx * 0.55 - hz * 0.18, 0, 1);
      const c = warm.clone().lerp(crest, Math.min(1, h * 0.42 + sunLit * 0.5));
      c.lerp(mid, Math.min(1, slope * 0.55));
      c.lerp(shadow, Math.min(0.72, (1 - sunLit) * 0.62 + (h < 0.4 ? 0.16 : 0)));
      colors.push(c.r, c.g, c.b);
    }
    sandGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    sandGeo.computeVertexNormals();
    const sandMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04,
    });
    sandMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        float sparkle = pow(max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 22.0);
        float ridge = smoothstep(0.42, 0.92, vColor.r);
        gl_FragColor.rgb += vec3(1.0, 0.88, 0.58) * sparkle * ridge * 0.22;
        #include <dithering_fragment>
        `,
      );
    };
    const sand = new THREE.Mesh(sandGeo, sandMat);
    sand.rotation.x = -Math.PI / 2;
    sand.receiveShadow = true;
    sand.name = 'saharaSand';
    this.sand = sand;
    this.scene.add(sand);

    const farGeo = new THREE.PlaneGeometry(120, 36, 48, 16);
    const farPos = farGeo.attributes.position;
    for (let i = 0; i < farPos.count; i += 1) {
      const x = farPos.getX(i);
      const z = -farPos.getY(i);
      farPos.setZ(i, 1.6 + Math.sin(x * 0.08) * 1.4 + Math.cos(x * 0.03 + 1.2) * 1.1 + Math.sin(z * 0.2) * 0.3);
    }
    farGeo.computeVertexNormals();
    const far = new THREE.Mesh(
      farGeo,
      new THREE.MeshStandardMaterial({ color: '#8a4a58', roughness: 1, metalness: 0 }),
    );
    far.rotation.x = -Math.PI / 2;
    far.position.set(0, -0.4, -132);
    this.scene.add(far);

    const rockMat = paint('#8d5a62', { roughness: 0.95 });
    const rocks: Array<[number, number, number]> = [
      [-3.4, 2.1, 0.28],
      [3.6, -1.8, 0.22],
      [-2.6, -2.8, 0.2],
      [4.1, 2.4, 0.26],
    ];
    for (const [x, z, s] of rocks) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.position.set(x, sandHeight(x, z) + s * 0.35, z);
      rock.rotation.set(0.4, x, 0.2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }

    this.scene.add(new THREE.HemisphereLight('#8f7ad4', '#a85a38', 0.48));
    const key = new THREE.DirectionalLight('#ffc078', 2.15);
    key.position.copy(SUN_DIR).multiplyScalar(16);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 36;
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.bias = -0.0008;
    this.scene.add(key);
    this.scene.add(key.target);
    this.keyLight = key;
    const rim = new THREE.DirectionalLight('#b9a6ff', 0.78);
    rim.position.set(6, 3.2, 5);
    this.scene.add(rim);
    const fill = new THREE.DirectionalLight('#f0b48a', 0.28);
    fill.position.set(4, 2.4, 3);
    this.scene.add(fill);

    this.easel = this.makeEasel();
    this.easel.position.set(-1.6, sandHeight(-1.6, 0.8), 0.8);
    this.scene.add(this.easel);
    this.hat = this.makeHat();
    this.hat.position.y = sandHeight(0, 0);
    this.scene.add(this.hat);

    const planeX = -2.35;
    const planeZ = -1.35;
    this.plane = this.makePlane();
    const planeY = Math.max(
      sandHeight(planeX, planeZ),
      sandHeight(planeX + 0.6, planeZ),
      sandHeight(planeX - 0.6, planeZ),
      sandHeight(planeX, planeZ + 0.5),
    );
    this.plane.position.set(planeX, planeY + 0.06, planeZ);
    this.plane.rotation.y = 0.72;
    this.plane.rotation.z = -0.1;
    this.plane.rotation.x = 0.06;
    this.scene.add(this.plane);
  }

  private setupInteractables(): void {
    const planePos = new THREE.Vector3(-2.35, 0, -1.35);
    const lanternPos = new THREE.Vector3(-1.55, 0, -0.55);
    this.interactables = [
      { id: 'plane', label: '[E / 点击] 查看故障发动机', position: planePos, radius: 2.1, enabled: true },
      { id: 'lantern', label: '[E / 点击] 看看营地灯', position: lanternPos, radius: 1.5, enabled: true },
      { id: 'map', label: '[E / 点击] 展开飞行地图', position: new THREE.Vector3(-1.15, 0, 0.15), radius: 1.35, enabled: true },
      { id: 'canteen', label: '[E / 点击] 拿起水壶', position: new THREE.Vector3(-0.85, 0, -0.35), radius: 1.25, enabled: true },
      { id: 'prince', label: '[E / 点击] 和小王子说话', position: new THREE.Vector3(this.princeHome.x, 0, this.princeHome.z), radius: 2.2, enabled: true },
      { id: 'box', label: '[E / 点击] 在木盒上点气孔', position: new THREE.Vector3(-0.05, 0, 0.18), radius: 1.6, enabled: false },
      { id: 'star', label: '[E / 点击] 跟着星光回家', position: new THREE.Vector3(1.8, 0, -6.6), radius: 2.4, enabled: false },
    ];
    const spots: Array<[string, THREE.Vector3]> = [
      ['plane', new THREE.Vector3(-2.35, sandHeight(-2.35, -1.35) + 1.15, -1.35)],
      ['lantern', new THREE.Vector3(-1.55, sandHeight(-1.55, -0.55) + 0.85, -0.55)],
      ['map', new THREE.Vector3(-1.15, sandHeight(-1.15, 0.15) + 0.35, 0.15)],
      ['canteen', new THREE.Vector3(-0.85, sandHeight(-0.85, -0.35) + 0.4, -0.35)],
      ['prince', new THREE.Vector3(this.princeHome.x, this.princeHome.y + 1.35, this.princeHome.z)],
      ['box', new THREE.Vector3(-0.05, sandHeight(-0.05, 0.18) + 0.55, 0.18)],
      ['star', new THREE.Vector3(1.8, sandHeight(1.8, -6.6) + 1.2, -6.6)],
    ];
    for (const [id, pos] of spots) {
      const beacon = makeBeacon();
      beacon.position.copy(pos);
      beacon.userData.baseY = pos.y;
      beacon.visible = false;
      this.scene.add(beacon);
      this.beacons.set(id, beacon);
    }
  }

  private spawnFootprint(pos: THREE.Vector3): void {
    const print = new THREE.Mesh(
      new THREE.CircleGeometry(0.12, 10),
      new THREE.MeshBasicMaterial({ color: '#c48a4a', transparent: true, opacity: 0.28, depthWrite: false }),
    );
    print.rotation.x = -Math.PI / 2;
    print.position.set(pos.x, sandHeight(pos.x, pos.z) + 0.03, pos.z);
    this.scene.add(print);
    this.footprints.push(print);
    if (this.footprints.length > 36) {
      const old = this.footprints.shift();
      if (old) this.scene.remove(old);
    }
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#f0c27a', transparent: true, opacity: 0.28, depthWrite: false }),
    );
    puff.position.set(pos.x, sandHeight(pos.x, pos.z) + 0.08, pos.z);
    this.scene.add(puff);
    window.setTimeout(() => this.scene.remove(puff), 420);
  }

  private makeMap(): THREE.Group {
    const group = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.38), paint('#f3e2bc', { roughness: 0.9 }));
    paper.rotation.x = -Math.PI / 2;
    paper.rotation.z = 0.3;
    group.add(paper);
    group.position.set(-1.15, sandHeight(-1.15, 0.15) + 0.03, 0.15);
    return group;
  }

  private makeCanteen(): THREE.Group {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 12), paint('#6a7a58', { roughness: 0.55 }));
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.08;
    group.add(body);
    group.position.set(-0.85, sandHeight(-0.85, -0.35), -0.35);
    return group;
  }

  private makeLantern(): THREE.Group {
    const group = new THREE.Group();
    const metal = paint('#5a3a28', { metalness: 0.35, roughness: 0.45 });
    const x = -1.55;
    const z = -0.55;
    group.position.set(x, sandHeight(x, z), z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.06, 10), metal);
    base.position.y = 0.03;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.36, 8), metal);
    stem.position.y = 0.22;
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.2, 10), metal);
    cage.position.y = 0.48;
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }),
    );
    glass.position.y = 0.48;
    glass.name = 'lanternFlame';
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.09, 8), metal);
    cap.position.y = 0.62;
    const light = new THREE.PointLight('#ffbf6a', 2.1, 9, 1.5);
    light.position.set(0, 0.5, 0);
    light.name = 'lanternLight';
    light.castShadow = true;
    group.add(base, stem, cage, glass, cap, light);
    group.traverse((child) => {
      child.castShadow = true;
    });
    return group;
  }

  private makeDust(): THREE.Points {
    const count = 180;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = 0.4 + Math.random() * 3.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 22;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 } },
      vertexShader: `
        attribute float phase;
        uniform float time;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(time * 0.25 + phase) * 0.35;
          p.y += sin(time * 0.4 + phase * 1.7) * 0.18;
          vAlpha = 0.25 + 0.55 * (0.5 + 0.5 * sin(time * 1.6 + phase));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = 3.2 * (18.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float glow = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(1.0, 0.84, 0.52, glow * vAlpha);
        }
      `,
    });
    return new THREE.Points(geometry, material);
  }

  private updateDust(time: number): void {
    (this.dust.material as THREE.ShaderMaterial).uniforms.time.value = time;
  }

  private makeEasel(): THREE.Group {
    const group = new THREE.Group();
    const wood = paint('#8a5a36', { roughness: 0.8 });
    const paper = paint('#f7edd8', { roughness: 0.9 });
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.15, 8), wood);
    legL.position.set(-0.28, 0.55, 0.05);
    legL.rotation.z = 0.12;
    const legR = legL.clone();
    legR.position.x = 0.28;
    legR.rotation.z = -0.12;
    const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.05, 8), wood);
    legB.position.set(0, 0.5, -0.28);
    legB.rotation.x = -0.28;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.04), paper);
    board.position.set(0, 0.95, 0.02);
    board.rotation.x = -0.08;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.76, 0.03), wood);
    frame.position.set(0, 0.95, -0.01);
    frame.rotation.x = -0.08;
    group.add(legL, legR, legB, frame, board);
    group.scale.setScalar(1.2);
    group.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return group;
  }

  private makeHat(): THREE.Group {
    const group = new THREE.Group();
    const felt = paint('#4e3428', { roughness: 0.82 });
    const band = paint('#d2b06a', { roughness: 0.55 });
    const brim = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.4, 0.4),
          new THREE.Vector2(0.72, 0.39),
          new THREE.Vector2(0.84, 0.42),
          new THREE.Vector2(0.8, 0.46),
          new THREE.Vector2(0.42, 0.48),
          new THREE.Vector2(0.4, 0.4),
        ],
        40,
      ),
      felt,
    );
    const crown = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.38, 0.46),
          new THREE.Vector2(0.37, 0.7),
          new THREE.Vector2(0.35, 0.98),
          new THREE.Vector2(0.32, 1.08),
          new THREE.Vector2(0.18, 1.14),
          new THREE.Vector2(0.02, 1.16),
        ],
        40,
      ),
      felt,
    );
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.39, 0.07, 32), band);
    ribbon.position.y = 0.54;
    brim.material.side = THREE.DoubleSide;
    crown.material.side = THREE.DoubleSide;
    group.add(brim, crown, ribbon);
    group.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });

    this.elephant = new THREE.Group();
    this.elephant.name = 'elephant';
    const skin = paint('#e0d0c0', { roughness: 0.7 });
    const skinDark = paint('#c4b09c', { roughness: 0.72 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), skin);
    body.scale.set(1.3, 0.95, 1);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), skin);
    head.position.set(0.2, 0.04, 0);
    const trunk = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.28, 0.02, 0),
          new THREE.Vector3(0.36, -0.06, 0.02),
          new THREE.Vector3(0.34, -0.16, 0.04),
        ]),
        10,
        0.032,
        8,
        false,
      ),
      skinDark,
    );
    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), skinDark);
    earL.scale.set(0.28, 1.05, 1.15);
    earL.position.set(0.16, 0.06, 0.12);
    const earR = earL.clone();
    earR.position.z = -0.12;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: '#2c241c' }));
    eye.position.set(0.28, 0.07, 0.06);
    const legF = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.06, 3, 6), skinDark);
    legF.position.set(0.06, -0.16, 0.07);
    const legB = legF.clone();
    legB.position.set(-0.08, -0.16, -0.06);
    this.elephant.add(body, head, trunk, earL, earR, eye, legF, legB);
    this.elephant.position.y = 0.74;
    this.elephant.visible = false;
    group.add(this.elephant);
    group.scale.setScalar(1.15);
    return group;
  }

  private makePlane(): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = paint('#c4533c', { roughness: 0.5 });
    const wingMat = paint('#f3e2bc', { roughness: 0.62 });
    const dark = paint('#5c3a2c', { roughness: 0.7 });
    const metal = paint('#e4d3ae', { metalness: 0.35, roughness: 0.4 });
    const glass = paint('#9fd4ea', { roughness: 0.15, metalness: 0.05, transparent: true, opacity: 0.72 });

    const fuselage = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.02, -0.72),
          new THREE.Vector2(0.12, -0.62),
          new THREE.Vector2(0.18, -0.2),
          new THREE.Vector2(0.2, 0.15),
          new THREE.Vector2(0.16, 0.55),
          new THREE.Vector2(0.04, 0.78),
        ],
        16,
      ),
      bodyMat,
    );
    fuselage.rotation.z = Math.PI / 2;
    fuselage.position.y = 0.34;

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bodyMat);
    nose.scale.set(0.7, 1, 1);
    nose.position.set(0.78, 0.34, 0);

    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), glass);
    cockpit.position.set(0.08, 0.5, 0);
    cockpit.scale.set(1.15, 0.7, 0.85);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(-0.16, -0.95);
    wingShape.lineTo(0.18, -0.92);
    wingShape.quadraticCurveTo(0.28, 0, 0.16, 0.92);
    wingShape.lineTo(-0.16, 0.95);
    wingShape.quadraticCurveTo(-0.24, 0, -0.16, -0.95);
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1,
    });
    const wing = new THREE.Mesh(wingGeo, wingMat);
    wing.rotation.x = Math.PI / 2;
    wing.position.set(0.02, 0.54, 0);
    const wingLow = wing.clone();
    wingLow.position.y = 0.2;

    const strutL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), dark);
    strutL.position.set(0.04, 0.37, 0.48);
    const strutR = strutL.clone();
    strutR.position.z = -0.48;

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.62), wingMat);
    tail.position.set(-0.7, 0.36, 0);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.03), bodyMat);
    fin.position.set(-0.74, 0.54, 0);

    const propeller = new THREE.Group();
    propeller.name = 'propeller';
    propeller.position.set(0.98, 0.34, 0);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), metal);
    const bladeA = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.5, 0.06), dark);
    const bladeB = bladeA.clone();
    bladeB.rotation.x = Math.PI / 2;
    propeller.add(hub, bladeA, bladeB);

    const wheelL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.045, 12), dark);
    wheelL.rotation.x = Math.PI / 2;
    wheelL.position.set(0.18, 0.09, 0.24);
    const wheelR = wheelL.clone();
    wheelR.position.z = -0.24;
    const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), dark);
    gear.position.set(0.18, 0.18, 0.24);
    const gearR = gear.clone();
    gearR.position.z = -0.24;

    group.add(fuselage, nose, cockpit, wing, wingLow, strutL, strutR, tail, fin, propeller, wheelL, wheelR, gear, gearR);
    group.scale.setScalar(1.28);
    group.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return group;
  }

  private makeSmoke(): THREE.Points {
    const count = 18;
    const positions = new Float32Array(count * 3);
    const base = sandHeight(-2.55, -1.45);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = -2.7 + Math.random() * 0.16;
      positions[i * 3 + 1] = base + 0.75 + Math.random() * 0.5;
      positions[i * 3 + 2] = -1.5 + Math.random() * 0.14;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: '#f6efe6',
        size: 0.22,
        map: softSpriteTexture(),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
  }

  private buildLightTrail(): void {
    const points = LIGHT_PATH.map(([x, z]) => new THREE.Vector3(x, sandHeight(x, z) + 0.52, z));
    const curve = new THREE.CatmullRomCurve3(points);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 180, 0.028, 7, false),
      new THREE.MeshBasicMaterial({
        color: '#ffd089',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    tube.name = 'lightRibbon';
    this.lightTrail.add(tube);

    const glow = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 120, 0.09, 6, false),
      new THREE.MeshBasicMaterial({
        color: '#ffe2a0',
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.lightTrail.add(glow);

    const count = 96;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const p = curve.getPoint(t);
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y + 0.18;
      positions[i * 3 + 2] = p.z;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
    this.lightMotes = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { time: { value: 0 } },
        vertexShader: `
          attribute float phase;
          uniform float time;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            p.x += sin(time * 0.7 + phase) * 0.22;
            p.y += 0.12 + sin(time * 1.1 + phase * 1.4) * 0.28;
            p.z += cos(time * 0.55 + phase) * 0.18;
            vAlpha = 0.35 + 0.55 * (0.5 + 0.5 * sin(time * 2.2 + phase));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = 7.5 * (18.0 / max(1.0, -mv.z));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            float glow = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(1.0, 0.86, 0.52, glow * vAlpha);
          }
        `,
      }),
    );
    this.lightTrail.add(this.lightMotes);
  }

  private updateLightTrail(time: number): void {
    if (this.lightMotes) {
      (this.lightMotes.material as THREE.ShaderMaterial).uniforms.time.value = time;
    }
    const meetDist = Math.hypot(this.walker.position.x - MEETING.x, this.walker.position.z - MEETING.z);
    const showGlow = (this.journeyMode === 'crash' || this.journeyMode === 'follow') && meetDist > 12;
    this.distantGlow.visible = showGlow;
    this.distantLight.visible = showGlow;
    if (showGlow) {
      const pulse = 2.6 + Math.sin(time * 2.1) * 0.28;
      this.distantGlow.scale.set(pulse, pulse, 1);
      (this.distantGlow.material as THREE.SpriteMaterial).opacity = 0.58 + Math.sin(time * 2.1) * 0.12;
      this.distantLight.intensity = 1.6 + Math.sin(time * 2.4) * 0.35;
    }
    const ribbon = this.lightTrail.getObjectByName('lightRibbon') as THREE.Mesh | undefined;
    if (ribbon) {
      (ribbon.material as THREE.MeshBasicMaterial).opacity = 0.58 + Math.sin(time * 1.8) * 0.16;
    }
  }

  private makeFarewellMotes(): THREE.Points {
    const count = 70;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 6;
      positions[i * 3 + 1] = Math.random() * 1.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 6;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
    return new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { time: { value: 0 } },
        vertexShader: `
          attribute float phase;
          uniform float time;
          varying float vAlpha;
          void main() {
            vec3 p = position;
            p.y += mod(time * 0.55 + phase, 6.5);
            p.x += sin(time * 0.6 + phase) * 0.35;
            vAlpha = 0.25 + 0.7 * (0.5 + 0.5 * sin(time * 2.0 + phase));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = 8.0 * (16.0 / max(1.0, -mv.z));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            float glow = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(1.0, 0.9, 0.62, glow * vAlpha);
          }
        `,
      }),
    );
  }

  private updateFarewellMotes(time: number): void {
    if (!this.farewellMotes?.visible) return;
    (this.farewellMotes.material as THREE.ShaderMaterial).uniforms.time.value = time;
  }

  private updateCompanion(dt: number, time: number): void {
    const player = this.walker.position;
    const dist = this.distanceToPrince();
    this.lookBack = Math.max(0, this.lookBack - dt);

    if (this.journeyMode === 'crash' || this.journeyMode === 'follow' || this.journeyMode === 'meet') {
      this.princeSpeed = THREE.MathUtils.lerp(this.princeSpeed, 0, 1 - Math.pow(0.002, dt));
      if (dist < 22) this.faceToward(player.x, player.z, dt);
      else this.prince.rotation.y = 2.4;
      return;
    }

    if (this.journeyMode === 'draw' || this.journeyMode === 'box' || this.journeyMode === 'farewell') {
      this.princeSpeed = THREE.MathUtils.lerp(this.princeSpeed, 0, 1 - Math.pow(0.002, dt));
      this.faceToward(player.x, player.z, dt);
      const hx = HOLLOW.x - 0.55;
      const hz = HOLLOW.z + 0.15;
      this.prince.position.x = THREE.MathUtils.lerp(this.prince.position.x, hx, 1 - Math.pow(0.02, dt));
      this.prince.position.z = THREE.MathUtils.lerp(this.prince.position.z, hz, 1 - Math.pow(0.02, dt));
      return;
    }

    if (this.journeyMode !== 'together') return;

    const dest = TOGETHER_PATH[Math.min(this.togetherIndex, TOGETHER_PATH.length - 1)];
    const destDist = Math.hypot(this.prince.position.x - dest[0], this.prince.position.z - dest[1]);
    if (destDist < 1.15 && this.togetherIndex < TOGETHER_PATH.length - 1) {
      this.togetherIndex += 1;
    }

    if (dist > 6.8) {
      this.lookBack = 0.8;
      this.princeSpeed = THREE.MathUtils.lerp(this.princeSpeed, 0, 1 - Math.pow(0.001, dt));
      this.faceToward(player.x, player.z, dt);
      return;
    }

    const runAhead = dist < 2.8 ? 1.22 : 1;
    const speed = (dist > 4.6 ? 1.55 : 2.05) * runAhead;
    this.movePrinceToward(dest[0], dest[1], speed, dt);
    this.princeSpeed = speed;
    void time;
  }

  private movePrinceToward(x: number, z: number, speed: number, dt: number): void {
    const dx = x - this.prince.position.x;
    const dz = z - this.prince.position.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    this.princeHeading = Math.atan2(dx, dz);
    this.prince.rotation.y = this.princeHeading;
    this.prince.position.x += (dx / len) * speed * dt;
    this.prince.position.z += (dz / len) * speed * dt;
  }

  private faceBoxToCamera(): void {
    this.box.rotation.y = Math.atan2(
      this.camera.position.x - this.box.position.x,
      this.camera.position.z - this.box.position.z,
    );
  }

  private faceToward(x: number, z: number, dt: number): void {
    const dx = x - this.prince.position.x;
    const dz = z - this.prince.position.z;
    const target = Math.atan2(dx, dz);
    let delta = target - this.prince.rotation.y;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.prince.rotation.y += delta * (1 - Math.pow(0.002, dt));
  }
}
