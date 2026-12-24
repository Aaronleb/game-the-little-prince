import * as THREE from 'three';
import { createPrince, createSheepBox } from './entities';
import { createToonGradient } from './planet';

export type SaharaShot = 'drawing' | 'xray' | 'meet' | 'box';

interface CamShot {
  position: THREE.Vector3;
  look: THREE.Vector3;
}

const SHOTS: Record<SaharaShot, CamShot> = {
  drawing: { position: new THREE.Vector3(0.2, 1.7, 4.4), look: new THREE.Vector3(0, 0.7, 0) },
  xray: { position: new THREE.Vector3(0.1, 1.35, 2.6), look: new THREE.Vector3(0, 0.75, 0) },
  meet: { position: new THREE.Vector3(2.8, 1.8, 4.6), look: new THREE.Vector3(0.4, 0.7, 0) },
  box: { position: new THREE.Vector3(0.1, 1.15, 2.15), look: new THREE.Vector3(0, 0.42, 0.15) },
};

export class SaharaScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly scene = new THREE.Scene();
  readonly canvas: HTMLCanvasElement;

  private gradient = createToonGradient();
  private hat = new THREE.Group();
  private elephant = new THREE.Group();
  private prince: THREE.Group;
  private plane = new THREE.Group();
  private box: THREE.Group;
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

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.canvas = this.renderer.domElement;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(42, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 80);
    this.camera.position.copy(SHOTS.drawing.position);

    this.buildWorld();
    this.prince = createPrince(this.gradient);
    this.prince.position.set(1.15, 0.12, 0.35);
    this.prince.scale.setScalar(1.7);
    this.prince.rotation.y = -0.6;
    this.scene.add(this.prince);

    this.box = createSheepBox(this.gradient, 0);
    this.box.position.set(0, 0.02, 0.2);
    this.box.scale.setScalar(2.3);
    this.box.visible = false;
    this.scene.add(this.box);

    this.card = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.48),
      new THREE.MeshBasicMaterial({ color: '#f6edd8' }),
    );
    this.card.position.set(1.7, 1.05, 0.55);
    this.card.visible = false;
    this.scene.add(this.card);

    this.smoke = this.makeSmoke();
    this.scene.add(this.smoke);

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
  }

  setActive(active: boolean): void {
    this.canvas.style.display = active ? 'block' : 'none';
  }

  setShot(shot: SaharaShot): void {
    this.shot = shot;
    this.hat.visible = shot === 'drawing' || shot === 'xray';
    this.plane.visible = shot === 'meet';
    this.prince.visible = shot === 'meet' || shot === 'box';
    if (shot === 'box') this.prince.position.set(1.15, 0.12, 0.05);
    else this.prince.position.set(1.15, 0.12, 0.35);
    this.box.visible = shot === 'box';
    this.smoke.visible = shot === 'meet' || shot === 'box';
    if (shot !== 'meet') this.card.visible = false;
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
    const extras = this.box.children.filter((child) => child instanceof THREE.Mesh && child.geometry instanceof THREE.CircleGeometry);
    for (const hole of extras) this.box.remove(hole);
  }

  punchHole(): number {
    if (this.holes >= 3) return this.holes;
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.028, 12),
      new THREE.MeshBasicMaterial({ color: '#ffe6a0' }),
    );
    hole.position.set(-0.07 + this.holes * 0.07, 0.12, 0.112);
    this.box.add(hole);
    this.holes += 1;
    return this.holes;
  }

  pickBox(clientX: number, clientY: number): boolean {
    if (this.shot !== 'box') return false;
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    return this.raycaster.intersectObject(this.box, true).length > 0;
  }

  update(dt: number, time: number): void {
    const target = SHOTS[this.shot];
    this.camera.position.lerp(target.position, 1 - Math.pow(0.001, dt));
    this.look.lerp(target.look, 1 - Math.pow(0.001, dt));
    this.camera.lookAt(this.look);

    if (this.xray > 0 && this.xray < 1) this.xray = Math.min(1, this.xray + dt * 0.7);
    this.hat.traverse((child) => {
      if (child === this.elephant || child.parent === this.elephant) return;
      const mesh = child as THREE.Mesh;
      const material = mesh.material as THREE.MeshLambertMaterial | undefined;
      if (material && 'opacity' in material) {
        material.transparent = true;
        material.opacity = 1 - this.xray * 0.72;
      }
    });
    this.elephant.visible = this.xray > 0.15;
    this.elephant.scale.setScalar(0.7 + this.xray * 0.3);

    this.box.rotation.y = this.boxSpin;
    const glow = this.box.getObjectByName('boxGlow') as THREE.PointLight | undefined;
    if (glow) glow.intensity = this.holes >= 3 ? 0.35 + Math.sin(time * 2.4) * 0.18 : 0.1;

    const positions = this.smoke.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i += 1) {
      let y = positions.getY(i) + dt * 0.18;
      if (y > 1.6) y = 0.55;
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
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new THREE.Color('#1a1430') },
          mid: { value: new THREE.Color('#c46a4a') },
          bot: { value: new THREE.Color('#f0c27a') },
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
            vec3 color = mix(bot, mid, smoothstep(0.15, 0.55, h));
            color = mix(color, top, smoothstep(0.55, 0.95, h));
            gl_FragColor = vec4(color, 1.0);
          }
        `,
      }),
    );
    this.scene.add(sky);

    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28, 28, 28),
      new THREE.MeshLambertMaterial({ color: '#d7a15a', flatShading: true }),
    );
    sand.rotation.x = -Math.PI / 2;
    const pos = sand.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(x * 0.35) * 0.12 + Math.cos(y * 0.28) * 0.1);
    }
    sand.geometry.computeVertexNormals();
    this.scene.add(sand);

    this.scene.add(new THREE.HemisphereLight('#ffe2b0', '#8a4a32', 0.9));
    const sun = new THREE.DirectionalLight('#ffd089', 1.6);
    sun.position.set(-4, 6, 3);
    this.scene.add(sun);

    this.hat = this.makeHat();
    this.scene.add(this.hat);
    this.plane = this.makePlane();
    this.plane.position.set(-0.8, 0.05, -0.4);
    this.plane.rotation.z = -0.18;
    this.scene.add(this.plane);
  }

  private makeHat(): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: '#6b4a32', flatShading: true });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.06, 10), mat);
    brim.position.y = 0.55;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.42, 10), mat);
    crown.position.y = 0.78;
    group.add(brim, crown);

    this.elephant = new THREE.Group();
    this.elephant.name = 'elephant';
    const skin = new THREE.MeshLambertMaterial({ color: '#c9b7a4', flatShading: true });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), skin);
    body.scale.set(1.2, 0.9, 0.9);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), skin);
    head.position.set(0.24, 0.04, 0);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), skin);
    ear.scale.set(0.4, 1, 1.2);
    ear.position.set(0.2, 0.06, 0.12);
    this.elephant.add(body, head, ear);
    this.elephant.position.y = 0.72;
    this.elephant.visible = false;
    group.add(this.elephant);
    return group;
  }

  private makePlane(): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: '#c45c3e', flatShading: true });
    const wingMat = new THREE.MeshLambertMaterial({ color: '#e8d3a2', flatShading: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.28, 0.32), bodyMat);
    body.position.y = 0.28;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 1.5), wingMat);
    wing.position.set(0.05, 0.42, 0);
    const wing2 = wing.clone();
    wing2.position.y = 0.18;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.4), wingMat);
    tail.position.set(-0.62, 0.42, 0);
    const prop = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.06), wingMat);
    prop.position.set(0.7, 0.28, 0);
    group.add(body, wing, wing2, tail, prop);
    return group;
  }

  private makeSmoke(): THREE.Points {
    const count = 18;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = -1.3 + Math.random() * 0.2;
      positions[i * 3 + 1] = 0.55 + Math.random() * 0.6;
      positions[i * 3 + 2] = -0.4 + Math.random() * 0.2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: '#efe6dc', size: 0.12, transparent: true, opacity: 0.55, depthWrite: false }),
    );
  }
}
