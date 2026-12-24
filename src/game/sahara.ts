import * as THREE from 'three';
import { createPrince, createSheepBox, paint, softSpriteTexture } from './entities';
import { createToonGradient } from './planet';

export type SaharaShot = 'drawing' | 'hat' | 'xray' | 'crash' | 'meet' | 'box' | 'starfly';
export type PrinceMood = 'idle' | 'inspect' | 'reject' | 'joy' | 'point' | 'wave';

interface CamShot {
  position: THREE.Vector3;
  look: THREE.Vector3;
}

const SHOTS: Record<SaharaShot, CamShot> = {
  drawing: { position: new THREE.Vector3(0.2, 1.7, 4.8), look: new THREE.Vector3(0, 0.85, -0.4) },
  hat: { position: new THREE.Vector3(0.35, 0.95, 3.5), look: new THREE.Vector3(0, 0.78, 0) },
  xray: { position: new THREE.Vector3(0.2, 0.9, 2.9), look: new THREE.Vector3(0, 0.78, 0) },
  crash: { position: new THREE.Vector3(-0.4, 1.5, 4.4), look: new THREE.Vector3(-0.7, 0.55, -0.2) },
  meet: { position: new THREE.Vector3(1.55, 1.45, 4.1), look: new THREE.Vector3(0.05, 0.75, -0.2) },
  box: { position: new THREE.Vector3(0.1, 1.35, 3.15), look: new THREE.Vector3(0.12, 0.55, 0.1) },
  starfly: { position: new THREE.Vector3(0.2, 8.5, 3.2), look: new THREE.Vector3(0.4, 6.2, -4) },
};

function sandHeight(x: number, z: number): number {
  const ridge = (cx: number, cz: number, w: number, d: number, h: number, rot: number) => {
    const dx = x - cx;
    const dz = z - cz;
    const lx = dx * Math.cos(rot) + dz * Math.sin(rot);
    const lz = -dx * Math.sin(rot) + dz * Math.cos(rot);
    return h * Math.exp(-(lx * lx) / w - (lz * lz) / d);
  };
  const dunes =
    ridge(-6.2, -5.6, 14, 6, 2.1, 0.28) +
    ridge(6.8, -5.2, 15, 5.5, 2.25, -0.22) +
    ridge(0.2, -9.4, 22, 7, 2.6, 0.02) +
    ridge(-5.2, 6.8, 10, 4.5, 1.4, 0.55) +
    ridge(5.8, 6.2, 9, 4, 1.2, -0.4);
  const ripple = Math.sin(x * 0.48) * 0.04 + Math.cos(z * 0.36) * 0.035;
  const flatten = THREE.MathUtils.smoothstep(Math.hypot(x, z * 0.7), 2.8, 6.4);
  return (dunes + ripple) * (0.04 + 0.96 * flatten);
}

export class SaharaScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly scene = new THREE.Scene();
  readonly canvas: HTMLCanvasElement;

  private gradient = createToonGradient();
  private hat = new THREE.Group();
  private elephant = new THREE.Group();
  private easel = new THREE.Group();
  private prince: THREE.Group;
  private plane = new THREE.Group();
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
  private dusk = 0;
  private starMarker = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#ffe9a8' }),
  );
  private wrenchGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.02, 8, 24),
    new THREE.MeshBasicMaterial({ color: '#ffe29a', transparent: true, opacity: 0.85 }),
  );
  private skyUniforms: {
    top: { value: THREE.Color };
    mid: { value: THREE.Color };
    bot: { value: THREE.Color };
  } | null = null;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(40, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 80);
    this.camera.position.copy(SHOTS.drawing.position);

    this.buildWorld();
    this.prince = createPrince(this.gradient);
    this.prince.position.set(1.05, sandHeight(1.05, 0.28), 0.28);
    this.prince.scale.setScalar(1.85);
    this.prince.rotation.y = -0.55;
    this.scene.add(this.prince);

    this.box = createSheepBox(this.gradient, 0);
    this.box.position.set(-0.15, sandHeight(-0.15, 0.25), 0.25);
    this.box.scale.setScalar(2.15);
    this.box.visible = false;
    this.scene.add(this.box);

    this.boxMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 8, 28),
      new THREE.MeshBasicMaterial({ color: '#ffe29a', transparent: true, opacity: 0.9 }),
    );
    this.boxMarker.rotation.x = Math.PI / 2;
    this.boxMarker.position.set(-0.15, 0.04, 0.25);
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

    this.starMarker.position.set(1.8, 5.4, -6.2);
    this.starMarker.visible = false;
    this.scene.add(this.starMarker);
    this.wrenchGlow.rotation.y = Math.PI / 2;
    this.wrenchGlow.visible = false;
    this.scene.add(this.wrenchGlow);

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
    this.setShot('drawing');
  }

  setActive(active: boolean): void {
    this.canvas.style.display = active ? 'block' : 'none';
  }

  setShot(shot: SaharaShot): void {
    this.shot = shot;
    this.easel.visible = shot === 'drawing';
    this.hat.visible = shot === 'hat' || shot === 'xray';
    this.plane.visible = shot === 'crash' || shot === 'meet' || shot === 'box' || shot === 'starfly';
    this.prince.visible = shot === 'meet' || shot === 'box' || shot === 'starfly';
    if (shot === 'box') this.prince.position.set(0.85, sandHeight(0.85, 0.05), 0.05);
    else if (shot === 'starfly') this.prince.position.set(0.55, sandHeight(0.55, 0.2), 0.2);
    else this.prince.position.set(1.05, sandHeight(1.05, 0.28), 0.28);
    this.box.visible = shot === 'box';
    this.boxMarker.visible = shot === 'box' && this.holes < 3;
    this.smoke.visible = shot === 'crash' || shot === 'meet';
    this.starMarker.visible = shot === 'starfly';
    this.wrenchGlow.visible = shot === 'crash';
    if (shot === 'crash') {
      this.wrenchGlow.position.set(-0.35, sandHeight(-1.15, -0.35) + 0.55, -0.1);
      this.dusk = Math.max(this.dusk, 0.2);
    }
    if (shot === 'starfly') this.dusk = 1;
    if (shot !== 'meet' && shot !== 'box') this.card.visible = false;
    if (shot !== 'xray') this.xray = 0;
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
      this.card.visible = true;
    };
    image.src = dataUrl;
  }

  resetBox(): void {
    this.holes = 0;
    this.boxSpin = 0;
    const extras = this.box.children.filter((child) => child.name.startsWith('hole-'));
    for (const hole of extras) this.box.remove(hole);
  }

  punchHole(): number {
    if (this.holes >= 3) return this.holes;
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.03, 16),
      new THREE.MeshBasicMaterial({ color: '#ffe6a0' }),
    );
    hole.position.set(-0.09 + this.holes * 0.09, 0.15, 0.138);
    hole.name = `hole-${this.holes}`;
    this.box.add(hole);
    this.holes += 1;
    this.boxMarker.visible = this.shot === 'box' && this.holes < 3;
    return this.holes;
  }

  pickBox(clientX: number, clientY: number): boolean {
    if (this.shot !== 'box') return false;
    return this.pickObject(clientX, clientY, this.box);
  }

  pickPlane(clientX: number, clientY: number): boolean {
    if (this.shot !== 'crash') return false;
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
    const target = SHOTS[this.shot];
    const camSpeed = this.shot === 'starfly' ? 0.35 : 1;
    this.camera.position.lerp(target.position, 1 - Math.pow(0.001, dt * camSpeed));
    this.look.lerp(target.look, 1 - Math.pow(0.001, dt * camSpeed));
    this.camera.lookAt(this.look);

    if (this.shot === 'crash' || this.shot === 'starfly') {
      this.dusk = Math.min(1, this.dusk + dt * (this.shot === 'starfly' ? 0.35 : 0.18));
    } else if (this.shot === 'meet' || this.shot === 'box') {
      this.dusk = Math.min(0.55, Math.max(0.25, this.dusk));
    } else {
      this.dusk = Math.max(0, this.dusk - dt * 0.2);
    }
    if (this.skyUniforms) {
      this.skyUniforms.top.value.copy(new THREE.Color('#4a3568').lerp(new THREE.Color('#0c1028'), this.dusk));
      this.skyUniforms.mid.value.copy(new THREE.Color('#f0a06e').lerp(new THREE.Color('#3a2a58'), this.dusk * 0.85));
      this.skyUniforms.bot.value.copy(new THREE.Color('#ffe2b0').lerp(new THREE.Color('#1a1430'), this.dusk * 0.7));
    }
    if (this.scene.fog) {
      (this.scene.fog as THREE.Fog).color.copy(new THREE.Color('#e8b07a').lerp(new THREE.Color('#1a1438'), this.dusk));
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

    this.box.rotation.y = this.boxSpin;
    const glow = this.box.getObjectByName('boxGlow') as THREE.PointLight | undefined;
    if (glow) glow.intensity = this.holes >= 3 ? 0.4 + Math.sin(time * 2.4) * 0.18 : 0.12;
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

    const now = time;
    if (now > this.moodUntil && this.mood !== 'idle' && this.mood !== 'point') {
      this.mood = 'idle';
    }
    const bob = Math.sin(time * 2.2) * 0.015;
    if (this.prince.visible) {
      const baseY = sandHeight(this.prince.position.x, this.prince.position.z);
      let y = baseY + bob;
      let rotY = -0.55;
      let rotX = 0;
      let rotZ = 0;
      if (this.mood === 'inspect') {
        rotX = -0.18;
        rotY = -0.35 + Math.sin(time * 2) * 0.08;
      } else if (this.mood === 'reject') {
        rotZ = Math.sin(time * 10) * 0.18;
        this.prince.position.x = 1.05 + Math.sin(time * 8) * 0.04;
      } else if (this.mood === 'joy') {
        y = baseY + 0.08 + Math.abs(Math.sin(time * 8)) * 0.12;
        rotY = -0.55 + Math.sin(time * 6) * 0.25;
      } else if (this.mood === 'point' || this.mood === 'wave') {
        rotY = -1.1;
        rotX = -0.25;
      }
      this.prince.position.y = y;
      this.prince.rotation.set(rotX, rotY, rotZ);
      const scarf = this.prince.getObjectByName('scarfTail');
      const scarfB = this.prince.getObjectByName('scarfTailB');
      if (scarf) scarf.rotation.x = 0.2 + Math.sin(time * (this.mood === 'joy' ? 9 : 4)) * 0.35;
      if (scarfB) scarfB.rotation.x = Math.sin(time * (this.mood === 'joy' ? 10 : 5) + 0.6) * 0.28;
    }

    const positions = this.smoke.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i += 1) {
      let y = positions.getY(i) + dt * 0.16;
      if (y > 1.7) y = 0.7;
      positions.setY(i, y);
    }
    positions.needsUpdate = true;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private handleResize = (): void => {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    this.resize(parent.clientWidth, parent.clientHeight);
  };

  private buildWorld(): void {
    this.scene.fog = new THREE.Fog('#e8b07a', 14, 38);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(42, 28, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color('#4a3568') },
          mid: { value: new THREE.Color('#f0a06e') },
          bot: { value: new THREE.Color('#ffe2b0') },
        },
        vertexShader: `
          varying vec3 vP;
          void main() {
            vP = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vP;
          uniform vec3 top;
          uniform vec3 mid;
          uniform vec3 bot;
          void main() {
            float h = vP.y * 0.5 + 0.5;
            vec3 color = mix(bot, mid, smoothstep(0.08, 0.48, h));
            color = mix(color, top, smoothstep(0.5, 0.95, h));
            gl_FragColor = vec4(color, 1.0);
          }
        `,
      }),
    );
    this.skyUniforms = (sky.material as THREE.ShaderMaterial).uniforms as typeof this.skyUniforms;
    this.scene.add(sky);

    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 24, 16),
      new THREE.MeshBasicMaterial({ color: '#ffd27a', fog: false }),
    );
    sun.position.set(-7.2, 3.4, -15);
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 20, 14),
      new THREE.MeshBasicMaterial({ color: '#ffb15a', transparent: true, opacity: 0.28, depthWrite: false, fog: false }),
    );
    halo.position.copy(sun.position);
    this.scene.add(sun, halo);

    const sandGeo = new THREE.PlaneGeometry(36, 36, 80, 80);
    const pos = sandGeo.attributes.position;
    const colors: number[] = [];
    const sandA = new THREE.Color('#f3d09a');
    const sandB = new THREE.Color('#e0a45c');
    const sandC = new THREE.Color('#c47840');
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const z = -pos.getY(i);
      const h = sandHeight(x, z);
      pos.setZ(i, h);
      const c = sandA.clone().lerp(sandB, Math.min(1, h * 0.7));
      if (h > 0.7) c.lerp(sandC, Math.min(1, (h - 0.7) * 0.6));
      colors.push(c.r, c.g, c.b);
    }
    sandGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    sandGeo.computeVertexNormals();
    const sand = new THREE.Mesh(
      sandGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
    );
    sand.rotation.x = -Math.PI / 2;
    sand.receiveShadow = true;
    this.scene.add(sand);

    const rockMat = paint('#b08968', { roughness: 0.95 });
    const rocks: Array<[number, number, number]> = [
      [-2.8, 1.8, 0.28],
      [3.1, -1.6, 0.22],
      [-2.2, -2.6, 0.2],
      [3.6, 2.1, 0.26],
    ];
    for (const [x, z, s] of rocks) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
      rock.position.set(x, sandHeight(x, z) + s * 0.35, z);
      rock.rotation.set(0.4, x, 0.2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }

    this.scene.add(new THREE.HemisphereLight('#ffe7c4', '#8a4e34', 0.85));
    const key = new THREE.DirectionalLight('#ffd7a0', 1.7);
    key.position.set(-5, 8, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 24;
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    key.shadow.bias = -0.0008;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight('#f0b48a', 0.35);
    fill.position.set(4, 3, 2);
    this.scene.add(fill);

    this.easel = this.makeEasel();
    this.scene.add(this.easel);
    this.hat = this.makeHat();
    this.scene.add(this.hat);
    this.plane = this.makePlane();
    this.plane.position.set(-1.15, sandHeight(-1.15, -0.35), -0.35);
    this.plane.rotation.y = 0.35;
    this.plane.rotation.z = -0.06;
    this.scene.add(this.plane);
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
    group.scale.setScalar(1.45);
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
    group.scale.setScalar(1.15);
    group.traverse((child) => {
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return group;
  }

  private makeSmoke(): THREE.Points {
    const count = 18;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = -1.85 + Math.random() * 0.16;
      positions[i * 3 + 1] = 0.7 + Math.random() * 0.5;
      positions[i * 3 + 2] = -0.45 + Math.random() * 0.14;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        color: '#f6efe6',
        size: 0.2,
        map: softSpriteTexture(),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    );
  }
}
