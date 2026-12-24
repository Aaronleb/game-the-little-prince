import * as THREE from 'three';
import { createChild, paint } from './entities';
import {
  ExplorerInput,
  FlatWalker,
  FollowCamera,
  makeBeacon,
  nearestInteractable,
  raycastGround,
  type Interactable,
} from './explorer';
import { BloomComposer } from './postfx';
import { createTwilightSky, type TwilightSky } from './sky';

export type StudyShot = 'desk' | 'book' | 'draw' | 'xray' | 'window';

interface CamShot {
  position: THREE.Vector3;
  look: THREE.Vector3;
}

const SHOTS: Record<StudyShot, CamShot> = {
  desk: { position: new THREE.Vector3(0.55, 1.72, 3.55), look: new THREE.Vector3(-0.05, 1.12, -0.85) },
  book: { position: new THREE.Vector3(0.15, 1.48, 2.35), look: new THREE.Vector3(-0.15, 1.05, -0.35) },
  draw: { position: new THREE.Vector3(0.85, 1.62, 3.15), look: new THREE.Vector3(0.05, 1.08, -0.55) },
  xray: { position: new THREE.Vector3(0.15, 1.58, 2.15), look: new THREE.Vector3(0.08, 1.32, -0.12) },
  window: { position: new THREE.Vector3(0.1, 1.85, 1.15), look: new THREE.Vector3(0.05, 2.05, -3.4) },
};

const SUN_DIR = new THREE.Vector3(-0.72, 0.22, -0.66).normalize();

export class StudyScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly scene = new THREE.Scene();
  readonly canvas: HTMLCanvasElement;

  private composer: BloomComposer;
  private sky: TwilightSky;
  private book = new THREE.Group();
  private bookGlow: THREE.Mesh;
  private lampLight: THREE.PointLight;
  private lampFlame: THREE.Mesh;
  private dust: THREE.Points;
  private planeModel = new THREE.Group();
  private xray = new THREE.Group();
  private elephant = new THREE.Group();
  private look = SHOTS.desk.look.clone();
  private transition = 0;
  private transitioning = false;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private planeHome = new THREE.Vector3(2.72, 0.92, -0.72);
  private floor!: THREE.Mesh;
  private walker!: FlatWalker;
  private follow!: FollowCamera;
  private exploring = true;
  private paused = false;
  private windowDust: THREE.Points | null = null;
  private interactables: Interactable[] = [];
  private beacons = new Map<string, THREE.Mesh>();
  private globe = new THREE.Group();
  private shelfSpot = new THREE.Vector3(-2.45, 0, -2.35);
  private windowSpot = new THREE.Vector3(0.15, 0, -2.45);

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'none';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.08,
      140,
    );
    this.camera.fov = 52;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0.4, 2.1, 4.4);

    this.sky = createTwilightSky({
      radius: 78,
      sunDirection: SUN_DIR,
      night: 0.46,
      sunDisc: true,
      starCount: 1600,
    });
    this.scene.add(this.sky.group);

    this.buildRoom();
    this.bookGlow = this.book.getObjectByName('bookGlow') as THREE.Mesh;
    this.lampLight = this.scene.getObjectByName('lampLight') as THREE.PointLight;
    this.lampFlame = this.scene.getObjectByName('lampFlame') as THREE.Mesh;
    this.dust = this.makeDust();
    this.scene.add(this.dust);
    this.xray = this.makeXray();
    this.xray.visible = false;
    this.scene.add(this.xray);

    this.composer = new BloomComposer(
      this.renderer,
      this.scene,
      this.camera,
      container.clientWidth,
      container.clientHeight,
    );

    const child = createChild();
    this.walker = new FlatWalker(child, 0.15, 1.85);
    this.scene.add(child);
    this.scene.add(this.walker.marker);
    this.follow = new FollowCamera(this.camera, 4.4);
    this.follow.yaw = 0.08;
    this.follow.pitch = 0.26;
    this.setupInteractables();

    window.addEventListener('resize', this.handleResize);
  }

  setActive(active: boolean): void {
    this.canvas.style.display = active ? 'block' : 'none';
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  resetExplore(): void {
    this.exploring = true;
    this.transitioning = false;
    this.transition = 0;
    this.walker.position.set(0.15, 0, 1.85);
    this.walker.clickTarget = null;
    this.resetFlight();
    this.xray.visible = false;
    this.setWindowReady(false);
  }

  setInteractEnabled(id: string, enabled: boolean): void {
    const item = this.interactables.find((entry) => entry.id === id);
    if (item) item.enabled = enabled;
    const beacon = this.beacons.get(id);
    if (beacon) beacon.visible = enabled;
  }

  setWindowReady(ready: boolean): void {
    this.setInteractEnabled('window', ready);
    if (this.windowDust) this.windowDust.visible = ready;
  }

  nearest(): Interactable | null {
    return nearestInteractable(this.interactables, this.walker.position);
  }

  playerPosition(): THREE.Vector3 {
    return this.walker.position.clone();
  }

  clickWorld(clientX: number, clientY: number): void {
    const hit = raycastGround(this.canvas, this.camera, clientX, clientY, [this.floor]);
    if (hit) this.walker.setClickTarget(hit);
  }

  updateExplore(dt: number, time: number, input: ExplorerInput): void {
    if (!this.exploring || this.transitioning) return;
    const orbit = input.consumeOrbit();
    this.walker.update({
      dt,
      time,
      axis: this.paused ? { x: 0, z: 0 } : input.axis(),
      hop: !this.paused && input.consumeHop(),
      cameraForward: this.follow.facing(),
      sampleY: () => 0,
      collide: (x, z) => this.collide(x, z),
      walkSpeed: 2.35,
    });
    const target = this.walker.position.clone();
    target.y = 0.55;
    this.follow.update(target, dt, this.paused ? 0 : orbit.x, this.paused ? 0 : orbit.y, 0.7);
    this.camera.position.x = THREE.MathUtils.clamp(this.camera.position.x, -3.7, 3.7);
    this.camera.position.z = THREE.MathUtils.clamp(this.camera.position.z, -2.9, 3.2);
    this.camera.position.y = THREE.MathUtils.clamp(this.camera.position.y, 0.85, 3.6);
    for (const beacon of this.beacons.values()) {
      if (!beacon.visible) continue;
      beacon.position.y = 0.42 + Math.sin(time * 2.6) * 0.05;
      beacon.scale.setScalar(1 + Math.sin(time * 3.1) * 0.12);
    }
    if (this.windowDust?.visible) {
      (this.windowDust.material as THREE.PointsMaterial).opacity = 0.45 + Math.sin(time * 3) * 0.2;
    }
  }

  setShot(shot: StudyShot): void {
    this.xray.visible = shot === 'xray';
    this.bookGlow.visible = shot === 'desk' || shot === 'book' || shot === 'draw';
  }

  revealXray(): void {
    this.xray.visible = true;
    this.setInteractEnabled('xray', true);
  }

  beginWindowFlight(): void {
    this.transitioning = true;
    this.exploring = false;
    this.transition = 0;
    this.setShot('window');
  }

  flightProgress(): number {
    return this.transitioning ? this.transition : 0;
  }

  resetFlight(): void {
    this.transitioning = false;
    this.transition = 0;
    this.planeModel.position.copy(this.planeHome);
    this.planeModel.rotation.set(0, -0.4, 0);
    this.planeModel.scale.setScalar(1);
  }

  pickBook(clientX: number, clientY: number): boolean {
    return this.pickObject(clientX, clientY, this.book);
  }

  captureFrame(): string {
    this.composer.render();
    return this.canvas.toDataURL('image/jpeg', 0.78);
  }

  update(dt: number, time: number): void {
    if (this.transitioning) {
      const target = SHOTS.window;
      this.camera.position.lerp(target.position, 1 - Math.pow(0.001, dt));
      this.look.lerp(target.look, 1 - Math.pow(0.0012, dt));
      this.camera.lookAt(this.look);
    }

    this.sky.setNight(0.46);
    this.sky.setSunDirection(SUN_DIR);
    this.sky.update(time);

    this.lampLight.intensity = 2.7 + Math.sin(time * 2.4) * 0.16;
    this.lampFlame.scale.setScalar(1 + Math.sin(time * 6.5) * 0.06);
    (this.dust.material as THREE.ShaderMaterial).uniforms.time.value = time;

    if (this.bookGlow.visible) {
      const pulse = 1 + Math.sin(time * 2.8) * 0.06;
      this.bookGlow.scale.setScalar(pulse);
      (this.bookGlow.material as THREE.MeshBasicMaterial).opacity = 0.28 + Math.sin(time * 2.8) * 0.12;
    }

    if (this.xray.visible) {
      this.xray.rotation.y = Math.sin(time * 0.6) * 0.18;
      this.elephant.position.y = 0.18 + Math.sin(time * 1.4) * 0.01;
    }

    const prop = this.planeModel.getObjectByName('propeller');
    if (prop) prop.rotation.x = time * (this.transitioning ? 14 : 0.4);

    if (this.transitioning) {
      this.transition = Math.min(1, this.transition + dt * 0.28);
      const t = this.transition;
      this.planeModel.position.set(
        this.planeHome.x + t * 0.15,
        this.planeHome.y + t * 1.35,
        this.planeHome.z - t * 2.6,
      );
      this.planeModel.rotation.x = -t * 0.35;
      this.planeModel.scale.setScalar(1 + t * 0.35);
    }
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

  private pickObject(clientX: number, clientY: number, object: THREE.Object3D): boolean {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObject(object, true).length > 0;
  }

  private buildRoom(): void {
    this.scene.fog = new THREE.FogExp2('#4a3040', 0.008);

    const wood = paint('#b07a48', { roughness: 0.68 });
    const woodDark = paint('#7a4e32', { roughness: 0.74 });
    const wall = paint('#8a5a42', { roughness: 0.88 });
    const plaster = paint('#d4b08a', { roughness: 0.86 });

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 8.2), paint('#9a6840', { roughness: 0.82 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = 'studyFloor';
    this.floor = floor;
    this.scene.add(floor);

    for (let i = 0; i < 11; i += 1) {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(9.1, 0.012, 0.68),
        paint(i % 2 === 0 ? '#a56f42' : '#8d5a36', { roughness: 0.78 }),
      );
      board.position.set(0, 0.008, -3.4 + i * 0.7);
      board.receiveShadow = true;
      this.scene.add(board);
    }

    const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.03, 28), paint('#8a3e42', { roughness: 0.9 }));
    rug.position.set(0.1, 0.02, 1.15);
    rug.receiveShadow = true;
    this.scene.add(rug);
    const rugRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.04, 8, 28), paint('#d7b07a', { roughness: 0.7 }));
    rugRing.rotation.x = Math.PI / 2;
    rugRing.position.set(0.1, 0.04, 1.15);
    this.scene.add(rugRing);

    const backLeft = new THREE.Mesh(new THREE.BoxGeometry(3.0, 4.2, 0.16), wall);
    backLeft.position.set(-2.7, 2.1, -3.35);
    const backRight = new THREE.Mesh(new THREE.BoxGeometry(2.7, 4.2, 0.16), wall);
    backRight.position.set(2.85, 2.1, -3.35);
    const backTop = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.05, 0.16), wall);
    backTop.position.set(0.15, 3.67, -3.35);
    const backBottom = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.15, 0.16), wall);
    backBottom.position.set(0.15, 0.57, -3.35);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.2, 7.2), plaster);
    left.position.set(-4.1, 2.1, 0.1);
    const right = left.clone();
    right.position.x = 4.1;
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.12, 7.2), paint('#4a3028', { roughness: 0.92 }));
    ceiling.position.set(0, 4.15, 0.1);
    this.scene.add(backLeft, backRight, backTop, backBottom, left, right, ceiling);

    const windowFrame = new THREE.Group();
    const frameMat = paint('#d7b07a', { roughness: 0.55 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 0.12), frameMat);
    top.position.set(0.15, 3.15, -3.22);
    const bottom = top.clone();
    bottom.position.y = 1.15;
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 0.12), frameMat);
    sideL.position.set(-1.05, 2.15, -3.22);
    const sideR = sideL.clone();
    sideR.position.x = 1.35;
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, 0.08), frameMat);
    mullion.position.set(0.15, 2.15, -3.2);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 0.28), wood);
    sill.position.set(0.15, 1.12, -3.08);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.06, 8, 24, Math.PI), frameMat);
    arch.position.set(0.15, 3.15, -3.2);
    windowFrame.add(top, bottom, sideL, sideR, mullion, sill, arch);
    this.scene.add(windowFrame);

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 1.9),
      new THREE.MeshBasicMaterial({
        color: '#c47868',
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
      }),
    );
    glass.position.set(0.15, 2.15, -3.24);
    this.scene.add(glass);

    const desk = new THREE.Group();
    const topDesk = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 1.15), wood);
    topDesk.position.set(0, 0.96, -0.15);
    topDesk.castShadow = true;
    topDesk.receiveShadow = true;
    const legGeo = new THREE.BoxGeometry(0.08, 0.92, 0.08);
    const legs: Array<[number, number]> = [
      [-1.05, -0.62],
      [1.05, -0.62],
      [-1.05, 0.32],
      [1.05, 0.32],
    ];
    desk.add(topDesk);
    for (const [x, z] of legs) {
      const leg = new THREE.Mesh(legGeo, woodDark);
      leg.position.set(x, 0.46, z);
      leg.castShadow = true;
      desk.add(leg);
    }
    this.scene.add(desk);

    this.book = this.makeBook();
    this.book.position.set(-0.28, 1.02, -0.18);
    this.scene.add(this.book);

    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), paint('#f4ead4', { roughness: 0.9 }));
    paper.rotation.x = -Math.PI / 2;
    paper.position.set(0.42, 1.01, 0.08);
    paper.rotation.z = 0.18;
    this.scene.add(paper);

    const pencilColors = ['#c45c3e', '#e0a14a', '#6f9a45', '#3f6f8c', '#5a3a28'];
    pencilColors.forEach((color, i) => {
      const pencil = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 8), paint(color, { roughness: 0.55 }));
      pencil.rotation.z = Math.PI / 2;
      pencil.rotation.y = 0.4 + i * 0.08;
      pencil.position.set(0.18 + i * 0.05, 1.02, 0.28);
      pencil.castShadow = true;
      this.scene.add(pencil);
    });

    const lamp = this.makeLamp();
    lamp.position.set(-0.92, 1.0, -0.42);
    this.scene.add(lamp);

    const sideTable = new THREE.Group();
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.07, 0.7), wood);
    tableTop.position.y = 0.72;
    tableTop.castShadow = true;
    sideTable.add(tableTop);
    for (const [x, z] of [
      [-0.46, -0.26],
      [0.46, -0.26],
      [-0.46, 0.26],
      [0.46, 0.26],
    ] as Array<[number, number]>) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), woodDark);
      leg.position.set(x, 0.35, z);
      sideTable.add(leg);
    }
    sideTable.position.set(2.72, 0, -0.72);
    this.scene.add(sideTable);

    this.planeModel = this.makeMiniPlane();
    this.planeModel.position.copy(this.planeHome);
    this.planeModel.rotation.y = -0.4;
    this.scene.add(this.planeModel);

    this.globe = this.makeGlobe();
    this.globe.position.set(0.95, 1.12, -0.48);
    this.scene.add(this.globe);

    const shelf = new THREE.Group();
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.2, 0.28), woodDark);
    shelfBack.position.set(0, 1.2, 0);
    shelf.add(shelfBack);
    for (let row = 0; row < 3; row += 1) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.05, 0.26), wood);
      plank.position.set(0, 0.45 + row * 0.62, 0.02);
      shelf.add(plank);
      for (let i = 0; i < 6; i += 1) {
        const tome = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.28 + ((i + row) % 3) * 0.05, 0.2),
          paint((i + row) % 2 === 0 ? '#8a3e32' : '#3f5a48', { roughness: 0.7 }),
        );
        tome.position.set(-0.62 + i * 0.22, 0.62 + row * 0.62, 0.04);
        shelf.add(tome);
      }
    }
    shelf.position.set(-2.55, 0, -3.05);
    this.scene.add(shelf);

    const sketches: Array<[number, number, string]> = [
      [-3.55, 2.55, '#f0d7a8'],
      [3.45, 2.45, '#e7c48a'],
      [3.45, 1.55, '#f3e2bc'],
    ];
    for (const [x, y, color] of sketches) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.52), paint('#6a432c'));
      frame.position.set(x, y, x < 0 ? -0.4 : 0.2);
      frame.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
      const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.58), paint(color, { roughness: 0.9 }));
      paper.position.copy(frame.position);
      paper.position.x += x < 0 ? 0.05 : -0.05;
      paper.rotation.y = frame.rotation.y;
      this.scene.add(frame, paper);
    }

    this.windowDust = this.makeWindowDust();
    this.windowDust.visible = false;
    this.scene.add(this.windowDust);

    this.scene.add(new THREE.HemisphereLight('#f0d8c0', '#8a5438', 0.78));
    const windowLight = new THREE.DirectionalLight('#ffb56b', 1.15);
    windowLight.position.set(0.2, 2.6, -4.2);
    this.scene.add(windowLight);
    const rim = new THREE.DirectionalLight('#b9a6ff', 0.42);
    rim.position.set(2.4, 2.2, 2.2);
    this.scene.add(rim);
    const fill = new THREE.AmbientLight('#8a6458', 0.28);
    this.scene.add(fill);
    const deskFill = new THREE.PointLight('#ffd7a0', 0.7, 4.5, 1.8);
    deskFill.position.set(0.2, 1.8, 0.6);
    this.scene.add(deskFill);
  }

  private makeBook(): THREE.Group {
    const group = new THREE.Group();
    const cover = paint('#7a2e2a', { roughness: 0.62 });
    const page = paint('#f6edd8', { roughness: 0.88 });
    const leftCover = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.46), cover);
    leftCover.position.set(-0.18, 0, 0);
    leftCover.rotation.z = 0.18;
    const rightCover = leftCover.clone();
    rightCover.position.x = 0.18;
    rightCover.rotation.z = -0.18;
    const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.012, 0.43), page);
    leftPage.position.set(-0.16, 0.02, 0);
    leftPage.rotation.z = 0.16;
    const rightPage = leftPage.clone();
    rightPage.position.x = 0.16;
    rightPage.rotation.z = -0.16;

    const art = this.makeBookArt();
    const leftArt = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.38), new THREE.MeshBasicMaterial({ map: art }));
    leftArt.position.set(-0.16, 0.03, 0);
    leftArt.rotation.x = -Math.PI / 2;
    leftArt.rotation.z = 0.16;
    const rightArt = leftArt.clone();
    rightArt.position.x = 0.16;
    rightArt.rotation.z = -0.16;

    const glow = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.012, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.4, toneMapped: false }),
    );
    glow.rotation.x = Math.PI / 2;
    glow.position.y = 0.04;
    glow.name = 'bookGlow';

    group.add(leftCover, rightCover, leftPage, rightPage, leftArt, rightArt, glow);
    group.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return group;
  }

  private makeBookArt(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#f3e6c8';
      ctx.fillRect(0, 0, 256, 320);
      ctx.fillStyle = '#3f6a3a';
      ctx.fillRect(18, 28, 220, 150);
      ctx.fillStyle = '#2c4a2c';
      for (let i = 0; i < 7; i += 1) {
        ctx.beginPath();
        ctx.moveTo(30 + i * 30, 178);
        ctx.lineTo(48 + i * 30, 70 + (i % 2) * 18);
        ctx.lineTo(66 + i * 30, 178);
        ctx.fill();
      }
      ctx.strokeStyle = '#5a3a28';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.ellipse(128, 230, 70, 28, 0.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#6a4630';
      ctx.font = '18px serif';
      ctx.fillText('真实的故事', 72, 292);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  private makeLamp(): THREE.Group {
    const group = new THREE.Group();
    const brass = paint('#c9a15a', { metalness: 0.55, roughness: 0.32 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.04, 16), brass);
    base.position.y = 0.02;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.42, 10), brass);
    stem.position.y = 0.24;
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.16, 0.16, 16, 1, true),
      paint('#e8c27a', { roughness: 0.4, side: THREE.DoubleSide }),
    );
    shade.position.y = 0.5;
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 10),
      new THREE.MeshBasicMaterial({ color: '#ffe2a0', toneMapped: false }),
    );
    flame.position.y = 0.46;
    flame.name = 'lampFlame';
    const light = new THREE.PointLight('#ffbf6a', 2.8, 6.5, 1.4);
    light.position.set(0, 0.48, 0);
    light.name = 'lampLight';
    light.castShadow = true;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 0.9, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffd089',
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    cone.position.y = 0.08;
    cone.rotation.x = Math.PI;
    group.add(base, stem, shade, flame, light, cone);
    return group;
  }

  private makeMiniPlane(): THREE.Group {
    const group = new THREE.Group();
    const body = paint('#c4533c', { roughness: 0.5 });
    const wing = paint('#f3e2bc', { roughness: 0.6 });
    const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.22, 4, 8), body);
    fuselage.rotation.z = Math.PI / 2;
    const wingMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.34), wing);
    wingMesh.position.y = 0.03;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 0.12), wing);
    tail.position.set(-0.14, 0.02, 0);
    const propeller = new THREE.Group();
    propeller.name = 'propeller';
    propeller.position.set(0.16, 0, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.12, 0.018), paint('#5c3a2c'));
    propeller.add(blade);
    group.add(fuselage, wingMesh, tail, propeller);
    group.scale.setScalar(1.15);
    group.traverse((child) => {
      child.castShadow = true;
    });
    return group;
  }

  private makeGlobe(): THREE.Group {
    const group = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.04, 12), paint('#c9a15a', { metalness: 0.4, roughness: 0.4 }));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), paint('#3f6f8c', { roughness: 0.45 }));
    ball.position.y = 0.14;
    const land = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10), paint('#6f9a45', { roughness: 0.6 }));
    land.scale.set(0.7, 0.45, 0.55);
    land.position.set(0.03, 0.16, 0.04);
    group.add(stand, ball, land);
    return group;
  }

  private makeXray(): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0.08, 1.18, -0.12);
    const shell = new THREE.MeshBasicMaterial({
      color: '#ffe6b8',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const brim = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0.18, 0.02),
          new THREE.Vector2(0.42, 0.025),
          new THREE.Vector2(0.5, 0.05),
          new THREE.Vector2(0.46, 0.08),
          new THREE.Vector2(0.2, 0.09),
        ],
        36,
      ),
      shell,
    );
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), shell);
    crown.scale.set(1.05, 0.95, 1);
    crown.position.y = 0.2;
    this.elephant = new THREE.Group();
    const skin = paint('#c9a57a', { roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 12), skin);
    body.scale.set(1.3, 0.95, 1);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), skin);
    head.position.set(0.11, 0.02, 0);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.12, 8), skin);
    trunk.position.set(0.17, -0.04, 0);
    trunk.rotation.z = 0.7;
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), skin);
    ear.scale.set(0.3, 1, 1.1);
    ear.position.set(0.08, 0.04, 0.07);
    this.elephant.add(body, head, trunk, ear);
    this.elephant.position.y = 0.18;
    const outline = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.012, 8, 36),
      new THREE.MeshBasicMaterial({ color: '#f0c27a', toneMapped: false }),
    );
    outline.rotation.x = Math.PI / 2;
    outline.position.y = 0.05;
    const glow = new THREE.PointLight('#ffe2a0', 0.7, 2.2);
    glow.position.y = 0.22;
    group.add(brim, crown, outline, this.elephant, glow);
    group.scale.setScalar(1.35);
    return group;
  }

  private makeDust(): THREE.Points {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = -0.92 + (Math.random() - 0.5) * 0.7;
      positions[i * 3 + 1] = 1.05 + Math.random() * 0.7;
      positions[i * 3 + 2] = -0.42 + (Math.random() - 0.5) * 0.7;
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
            p.y += sin(time * 0.7 + phase) * 0.04;
            p.x += cos(time * 0.4 + phase) * 0.03;
            vAlpha = 0.25 + 0.55 * (0.5 + 0.5 * sin(time * 1.8 + phase));
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = 3.4 * (10.0 / max(1.0, -mv.z));
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          varying float vAlpha;
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            if (d > 0.5) discard;
            gl_FragColor = vec4(1.0, 0.86, 0.55, smoothstep(0.5, 0.0, d) * vAlpha);
          }
        `,
      }),
    );
  }

  private setupInteractables(): void {
    this.interactables = [
      { id: 'book', label: '[E / 点击] 翻开《真实的故事》', position: new THREE.Vector3(-0.2, 0, 0.82), radius: 1.15, enabled: true },
      { id: 'desk', label: '[E / 点击] 在桌上画画', position: new THREE.Vector3(0.28, 0, 0.88), radius: 1.05, enabled: false },
      { id: 'xray', label: '[E / 点击] 给大人看剖面图', position: new THREE.Vector3(0.08, 0, 0.78), radius: 1.1, enabled: false },
      { id: 'globe', label: '[E / 点击] 摸摸小地球仪', position: new THREE.Vector3(0.95, 0, 0.82), radius: 0.85, enabled: true },
      { id: 'shelf', label: '[E / 点击] 看看书架', position: this.shelfSpot.clone(), radius: 1.05, enabled: true },
      { id: 'plane', label: '[E / 点击] 摸摸小飞机', position: new THREE.Vector3(2.55, 0, 0.05), radius: 1.05, enabled: true },
      { id: 'window', label: '[E / 点击] 让小飞机飞向星空', position: this.windowSpot.clone(), radius: 1.15, enabled: false },
    ];
    const spots: Array<[string, THREE.Vector3]> = [
      ['book', new THREE.Vector3(-0.28, 1.18, -0.18)],
      ['desk', new THREE.Vector3(0.42, 1.16, 0.08)],
      ['xray', new THREE.Vector3(0.08, 1.42, -0.12)],
      ['globe', new THREE.Vector3(0.95, 1.38, -0.48)],
      ['shelf', new THREE.Vector3(-2.55, 1.7, -2.85)],
      ['plane', new THREE.Vector3(2.72, 1.12, -0.72)],
      ['window', new THREE.Vector3(0.15, 1.55, -2.95)],
    ];
    for (const [id, pos] of spots) {
      const beacon = makeBeacon();
      beacon.position.copy(pos);
      this.scene.add(beacon);
      this.beacons.set(id, beacon);
    }
  }

  private collide(x: number, z: number): { x: number; z: number } {
    let nx = THREE.MathUtils.clamp(x, -3.65, 3.65);
    let nz = THREE.MathUtils.clamp(z, -2.95, 3.15);
    const boxes: Array<[number, number, number, number]> = [
      [-1.4, 1.4, -0.95, 0.58],
      [-3.5, -1.55, -3.25, -2.55],
      [2.1, 3.4, -1.2, -0.22],
    ];
    for (const [minX, maxX, minZ, maxZ] of boxes) {
      if (nx > minX && nx < maxX && nz > minZ && nz < maxZ) {
        const left = nx - minX;
        const right = maxX - nx;
        const near = nz - minZ;
        const far = maxZ - nz;
        const smallest = Math.min(left, right, near, far);
        if (smallest === left) nx = minX;
        else if (smallest === right) nx = maxX;
        else if (smallest === near) nz = minZ;
        else nz = maxZ;
      }
    }
    return { x: nx, z: nz };
  }

  private makeWindowDust(): THREE.Points {
    const count = 48;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = 0.15 + (Math.random() - 0.5) * 1.4;
      positions[i * 3 + 1] = 1.2 + Math.random() * 1.4;
      positions[i * 3 + 2] = -2.7 + Math.random() * 0.4;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: '#ffe2a0',
        size: 0.06,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
  }
}

