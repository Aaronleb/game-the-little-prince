import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  PROP_SPOTS,
  PRINCE_START,
  ROSE_SPOT,
  SHEEP_BOX_SPOT,
  SUN_ORBIT_SECONDS,
} from './constants';
import {
  createBaobab,
  createBird,
  createPrince,
  createRose,
  createSheepBox,
  createStreetlamp,
  createSunVisual,
  createVolcano,
  createWell,
  createWheat,
  placeOnPlanet,
  puffBurst,
  updatePuff,
} from './entities';
import { clamp, sphericalToVector } from './math';
import {
  createAtmosphere,
  createCloudWisps,
  createPlanet,
  createStarlightParticles,
  createToonGradient,
  surfaceRadiusAt,
} from './planet';
import { BloomComposer } from './postfx';
import { createTwilightSky, type TwilightSky } from './sky';
import type { GameState } from './state';
import type { PickHit } from './types';

interface Burst {
  points: THREE.Points;
}

export class PlanetScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly scene = new THREE.Scene();
  readonly canvas: HTMLCanvasElement;

  private controls: OrbitControls;
  private composer: BloomComposer;
  private sky: TwilightSky;
  private clouds: THREE.Group;
  private gradient = createToonGradient();
  private planet: THREE.Mesh;
  private starlight: THREE.Points;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private sunVisual: THREE.Group;
  private prince: THREE.Group;
  private rose: THREE.Group;
  private birds: THREE.Group[] = [];
  private baobabMeshes = new Map<string, THREE.Group>();
  private volcanoMeshes = new Map<string, THREE.Group>();
  private propMeshes = new Map<string, THREE.Group>();
  private sheepBox: THREE.Group | null = null;
  private bursts: Burst[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private princeLat = PRINCE_START.lat;
  private princeLon = PRINCE_START.lon;
  private princeHeading = 0.4;
  private roseLevelShown = 0;
  private lastSunsetSide = 1;
  private sunsetArmed = true;
  private travelVisual = false;
  private clock = new THREE.Clock();
  private popAnims: Array<{ group: THREE.Group; t: number }> = [];

  onSunset: (() => void) | null = null;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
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
      120,
    );
    this.camera.position.set(1.6, 1.55, 7.3);
    this.camera.far = 160;
    this.camera.updateProjectionMatrix();

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 4.4;
    this.controls.maxDistance = 11.5;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI - 0.35;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.7;
    this.controls.target.set(0, 0, 0);

    this.sky = createTwilightSky({
      radius: 96,
      sunDirection: new THREE.Vector3(0.82, 0.18, 0.28),
      night: 0.78,
      sunDisc: false,
      starCount: 1800,
    });
    this.scene.add(this.sky.group);

    this.planet = createPlanet(this.gradient);
    this.scene.add(this.planet);
    this.scene.add(createAtmosphere());
    this.clouds = createCloudWisps();
    this.scene.add(this.clouds);

    this.starlight = createStarlightParticles();
    this.scene.add(this.starlight);

    const hemi = new THREE.HemisphereLight('#d7c4ff', '#6a3a32', 0.7);
    this.scene.add(hemi);
    const fill = new THREE.AmbientLight('#6a4a78', 0.16);
    this.scene.add(fill);

    this.sunLight = new THREE.DirectionalLight('#ffd089', 1.85);
    this.rimLight = new THREE.DirectionalLight('#b9a6ff', 0.72);
    this.rimLight.position.set(-5, 2.2, -4);
    this.scene.add(this.rimLight);
    this.sunLight.position.set(6, 1.4, 2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 18;
    this.sunLight.shadow.camera.left = -6;
    this.sunLight.shadow.camera.right = 6;
    this.sunLight.shadow.camera.top = 6;
    this.sunLight.shadow.camera.bottom = -6;
    this.scene.add(this.sunLight);

    this.sunVisual = createSunVisual();
    this.scene.add(this.sunVisual);

    this.prince = createPrince(this.gradient);
    this.prince.scale.setScalar(1.45);
    this.scene.add(this.prince);
    this.rose = createRose(1, this.gradient);
    placeOnPlanet(this.rose, ROSE_SPOT.lat, ROSE_SPOT.lon);
    this.rose.scale.setScalar(1.2);
    this.scene.add(this.rose);
    this.roseLevelShown = 1;

    for (let i = 0; i < 6; i += 1) {
      const bird = createBird();
      bird.visible = false;
      this.birds.push(bird);
      this.scene.add(bird);
    }

    this.composer = new BloomComposer(
      this.renderer,
      this.scene,
      this.camera,
      container.clientWidth,
      container.clientHeight,
    );

    window.addEventListener('resize', this.handleResize);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height, this.renderer.getPixelRatio());
  }

  pick(clientX: number, clientY: number): PickHit | null {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.scene.children, true);
    const found: PickHit[] = [];
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        if (obj.userData.pickKind) {
          found.push({ kind: obj.userData.pickKind, id: obj.userData.pickId });
          break;
        }
        obj = obj.parent;
      }
    }
    const preferred = found.find((h) => h.kind === 'baobab' || h.kind === 'volcano' || h.kind === 'sheepbox');
    return preferred ?? found[0] ?? null;
  }

  burstAt(object: THREE.Object3D, color: string): void {
    const puff = puffBurst(color);
    puff.position.copy(object.position);
    puff.quaternion.copy(object.quaternion);
    this.scene.add(puff);
    this.bursts.push({ points: puff });
  }

  popBaobab(id: string): void {
    const mesh = this.baobabMeshes.get(id);
    if (!mesh) return;
    this.burstAt(mesh, '#d7c08a');
    this.popAnims.push({ group: mesh, t: 0 });
    this.baobabMeshes.delete(id);
  }

  pulseRose(): void {
    this.rose.scale.setScalar(1.3);
    this.burstAt(this.rose, '#ffe6a0');
  }

  burstVolcano(id: string): void {
    const mesh = this.volcanoMeshes.get(id);
    if (mesh) this.burstAt(mesh, '#d8cfc6');
  }

  sync(state: GameState, dt: number, time: number): void {
    this.syncBaobabs(state);
    this.syncVolcanoes(state, time);
    this.syncProps(state);
    this.syncSheepBox(state, time);
    this.syncRose(state);
    this.updatePrince(state, dt, time);
    this.updateSun(time);
    this.updateBursts(dt);
    this.updatePops(dt);
    this.updateSmoke(time);
    this.rose.scale.lerp(new THREE.Vector3(1.2, 1.2, 1.2), 0.12);

    this.sky.update(time);
    this.sky.setSunDirection(this.sunLight.position);
    this.updateClouds(time);
    const lightMat = this.starlight.material as THREE.ShaderMaterial;
    lightMat.uniforms.time.value = time;
  }

  render(): void {
    this.controls.update();
    this.composer.render();
    this.detectSunset();
  }

  setActive(active: boolean): void {
    this.canvas.style.display = active ? 'block' : 'none';
    this.controls.enabled = active;
  }

  captureFrame(): HTMLCanvasElement {
    this.composer.render();
    const copy = document.createElement('canvas');
    copy.width = this.canvas.width;
    copy.height = this.canvas.height;
    const ctx = copy.getContext('2d');
    if (ctx) ctx.drawImage(this.canvas, 0, 0);
    return copy;
  }

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.renderer.dispose();
  }

  getDelta(): number {
    return Math.min(0.05, this.clock.getDelta());
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    this.resize(parent.clientWidth, parent.clientHeight);
  };

  private syncRose(state: GameState): void {
    if (state.save.roseLevel === this.roseLevelShown) return;
    this.scene.remove(this.rose);
    this.rose = createRose(state.save.roseLevel, this.gradient);
    placeOnPlanet(this.rose, ROSE_SPOT.lat, ROSE_SPOT.lon);
    this.rose.scale.setScalar(1.2);
    this.scene.add(this.rose);
    this.roseLevelShown = state.save.roseLevel;
  }

  private syncBaobabs(state: GameState): void {
    const live = new Set(state.save.baobabs.map((b) => b.id));
    for (const [id, mesh] of this.baobabMeshes) {
      if (!live.has(id)) {
        this.scene.remove(mesh);
        this.baobabMeshes.delete(id);
      }
    }
    for (const baobab of state.save.baobabs) {
      if (this.baobabMeshes.has(baobab.id)) continue;
      const mesh = createBaobab(this.gradient);
      mesh.userData.pickKind = 'baobab';
      mesh.userData.pickId = baobab.id;
      mesh.traverse((child) => {
        child.userData.pickKind = 'baobab';
        child.userData.pickId = baobab.id;
      });
      placeOnPlanet(mesh, baobab.lat, baobab.lon);
      mesh.scale.setScalar(0.01);
      this.scene.add(mesh);
      this.baobabMeshes.set(baobab.id, mesh);
    }
    for (const mesh of this.baobabMeshes.values()) {
      mesh.scale.lerp(new THREE.Vector3(1.2, 1.2, 1.2), 0.08);
    }
  }

  private syncVolcanoes(state: GameState, time: number): void {
    for (const volcano of state.save.volcanoes) {
      let mesh = this.volcanoMeshes.get(volcano.id);
      if (!mesh) {
        mesh = createVolcano(volcano.extinct, this.gradient);
        mesh.traverse((child) => {
          child.userData.pickKind = 'volcano';
          child.userData.pickId = volcano.id;
        });
        placeOnPlanet(mesh, volcano.lat, volcano.lon);
        mesh.scale.setScalar(1.25);
        this.scene.add(mesh);
        this.volcanoMeshes.set(volcano.id, mesh);
      }
      const smoke = mesh.getObjectByName('smoke') as THREE.Points | undefined;
      if (smoke) {
        smoke.visible = volcano.ash > 0.08;
        const mat = smoke.material as THREE.PointsMaterial;
        mat.opacity = 0.2 + volcano.ash * 0.6;
        mat.size = 0.04 + volcano.ash * 0.05;
        smoke.position.y = Math.sin(time * 1.4) * 0.01;
      }
    }
  }

  private syncSheepBox(state: GameState, time: number): void {
    if (!state.save.sheepBoxOnPlanet) return;
    if (!this.sheepBox) {
      this.sheepBox = createSheepBox(this.gradient, 3);
      placeOnPlanet(this.sheepBox, SHEEP_BOX_SPOT.lat, SHEEP_BOX_SPOT.lon);
      this.sheepBox.scale.setScalar(1.15);
      this.scene.add(this.sheepBox);
    }
    const glow = this.sheepBox.getObjectByName('boxGlow') as THREE.PointLight | undefined;
    if (glow) glow.intensity = 0.28 + Math.sin(time * 2.2) * 0.12;
  }

  private syncProps(state: GameState): void {
    const wanted: Array<{ id: 'fox' | 'lamplighter' | 'desert'; make: () => THREE.Group }> = [
      { id: 'fox', make: () => createWheat(this.gradient) },
      { id: 'lamplighter', make: () => createStreetlamp(this.gradient) },
      { id: 'desert', make: () => createWell(this.gradient) },
    ];
    for (const item of wanted) {
      const unlocked = state.save.completedDestinations.includes(item.id);
      const existing = this.propMeshes.get(item.id);
      if (unlocked && !existing) {
        const mesh = item.make();
        const spot = PROP_SPOTS[item.id];
        placeOnPlanet(mesh, spot.lat, spot.lon);
        this.scene.add(mesh);
        this.propMeshes.set(item.id, mesh);
      }
    }
  }

  private updatePrince(state: GameState, dt: number, time: number): void {
    const traveling = state.traveling;
    if (traveling && !this.travelVisual) {
      this.travelVisual = true;
      this.prince.visible = false;
      for (const bird of this.birds) bird.visible = true;
    }
    if (!traveling && this.travelVisual) {
      this.travelVisual = false;
      this.prince.visible = true;
      for (const bird of this.birds) bird.visible = false;
    }

    if (traveling) {
      this.birds.forEach((bird, i) => {
        const t = time * 0.7 + i * 0.55;
        const radius = 3.3 + Math.sin(t * 0.6) * 0.25;
        bird.position.set(Math.cos(t) * radius, 0.8 + Math.sin(t * 1.3) * 0.35, Math.sin(t) * radius);
        bird.lookAt(Math.cos(t + 0.2) * radius, bird.position.y, Math.sin(t + 0.2) * radius);
        const wingL = bird.getObjectByName('wingL');
        const wingR = bird.getObjectByName('wingR');
        if (wingL && wingR) {
          wingL.rotation.z = Math.sin(time * 10 + i) * 0.6;
          wingR.rotation.z = -Math.sin(time * 10 + i) * 0.6;
        }
      });
      return;
    }

    this.princeHeading += Math.sin(time * 0.35) * 0.25 * dt;
    this.princeLat += Math.sin(this.princeHeading) * 0.08 * dt;
    this.princeLon += Math.cos(this.princeHeading) * 0.11 * dt;
    this.princeLat = clamp(this.princeLat, -0.85, 0.85);
    const dir = sphericalToVector(this.princeLat, this.princeLon, 1);
    const radius = surfaceRadiusAt(dir);
    const pos = dir.clone().multiplyScalar(radius);
    const up = dir.clone().normalize();
    const north = new THREE.Vector3(0, 1, 0);
    let east = new THREE.Vector3().crossVectors(north, up);
    if (east.lengthSq() < 1e-5) east = new THREE.Vector3(1, 0, 0);
    east.normalize();
    const northTan = new THREE.Vector3().crossVectors(up, east).normalize();
    const walk = east
      .clone()
      .multiplyScalar(Math.cos(this.princeHeading))
      .add(northTan.multiplyScalar(Math.sin(this.princeHeading)))
      .normalize();
    const right = new THREE.Vector3().crossVectors(up, walk).normalize();
    const basis = new THREE.Matrix4().makeBasis(right, up, walk);
    this.prince.position.copy(pos);
    this.prince.quaternion.setFromRotationMatrix(basis);
    const bob = Math.sin(time * 7) * 0.012;
    this.prince.position.addScaledVector(up, bob);
    const scarf = this.prince.getObjectByName('scarfTail');
    if (scarf) scarf.rotation.x = 0.25 + Math.sin(time * 5) * 0.22;
    const scarfB = this.prince.getObjectByName('scarfTailB');
    if (scarfB) scarfB.rotation.x = Math.sin(time * 5 + 0.8) * 0.2;
  }

  private updateSun(time: number): void {
    const angle = (time / SUN_ORBIT_SECONDS) * Math.PI * 2;
    const x = Math.cos(angle) * 7.2;
    const y = Math.sin(angle * 0.35) * 1.1;
    const z = Math.sin(angle) * 7.2;
    this.sunLight.position.set(x, y, z);
    this.sunVisual.position.set(x * 1.15, y * 1.15, z * 1.15);
    this.rimLight.position.set(-x * 0.7, 2.4, -z * 0.7);
  }

  private updateClouds(time: number): void {
    for (const child of this.clouds.children) {
      const wisp = child as THREE.Mesh;
      const orbit = (wisp.userData.orbit as number) + time * (wisp.userData.speed as number);
      const radius = wisp.userData.radius as number;
      wisp.position.set(Math.cos(orbit) * radius, (wisp.userData.height as number) + Math.sin(time * 0.4 + orbit) * 0.04, Math.sin(orbit) * radius);
      wisp.lookAt(0, wisp.position.y, 0);
    }
  }

  private detectSunset(): void {
    const camDir = this.camera.position.clone().normalize();
    const sunDir = this.sunLight.position.clone().normalize();
    const side = camDir.dot(sunDir);
    if (this.lastSunsetSide > 0.08 && side <= 0.08 && side > -0.22 && this.sunsetArmed) {
      this.sunsetArmed = false;
      this.onSunset?.();
    }
    if (side > 0.28) this.sunsetArmed = true;
    this.lastSunsetSide = side;
  }

  private updateBursts(dt: number): void {
    this.bursts = this.bursts.filter((burst) => {
      const alive = updatePuff(burst.points, dt);
      if (!alive) this.scene.remove(burst.points);
      return alive;
    });
  }

  private updatePops(dt: number): void {
    this.popAnims = this.popAnims.filter((anim) => {
      anim.t += dt;
      const k = anim.t / 0.28;
      if (k < 0.35) {
        anim.group.scale.setScalar(1.2 + k * 0.8);
      } else {
        anim.group.scale.setScalar(Math.max(0, 1.48 - (k - 0.35) * 2.2));
      }
      if (k >= 1) {
        this.scene.remove(anim.group);
        return false;
      }
      return true;
    });
  }

  private updateSmoke(time: number): void {
    for (const mesh of this.volcanoMeshes.values()) {
      const smoke = mesh.getObjectByName('smoke') as THREE.Points | undefined;
      if (!smoke || !smoke.visible) continue;
      const positions = smoke.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i += 1) {
        let y = positions.getY(i) + 0.004;
        if (y > 0.62) y = 0.3;
        positions.setY(i, y);
        positions.setX(i, Math.sin(time * 1.5 + i) * 0.03);
      }
      positions.needsUpdate = true;
    }
  }
}
