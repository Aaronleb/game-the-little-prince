import * as THREE from 'three';
import { PLANET_RADIUS } from './constants';
import { fbm } from './math';

export function createToonGradient(): THREE.DataTexture {
  const data = new Uint8Array([70, 140, 210, 255]);
  const texture = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createPlanet(gradient: THREE.Texture): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(PLANET_RADIUS, 72, 48);
  const position = geometry.attributes.position;
  const colors: number[] = [];
  const ochre = new THREE.Color('#d7a15a');
  const terracotta = new THREE.Color('#b85a3a');
  const sand = new THREE.Color('#e8c48a');
  const dusk = new THREE.Color('#8d4a38');

  for (let i = 0; i < position.count; i += 1) {
    const vertex = new THREE.Vector3().fromBufferAttribute(position, i);
    const n = vertex.clone().normalize();
    const height = fbm(n.x * 2.4, n.y * 2.4, n.z * 2.4);
    const ridge = fbm(n.x * 5.1 + 8, n.y * 5.1, n.z * 5.1);
    const displace = (height - 0.48) * 0.11 + (ridge - 0.5) * 0.035;
    vertex.copy(n.multiplyScalar(PLANET_RADIUS + displace));
    position.setXYZ(i, vertex.x, vertex.y, vertex.z);

    const color = sand.clone().lerp(ochre, height);
    color.lerp(terracotta, Math.max(0, ridge - 0.42) * 1.1);
    if (height < 0.38) color.lerp(dusk, 0.28);
    colors.push(color.r, color.g, color.b);
  }

  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    flatShading: false,
  });
  void gradient;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'planet';
  return mesh;
}

export function createAtmosphere(): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(PLANET_RADIUS * 1.08, 32, 24);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      glowColor: { value: new THREE.Color('#f0c27a') },
    },
    vertexShader: `
      varying vec3 vNormal;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      uniform vec3 glowColor;
      void main() {
        float intensity = pow(0.72 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.2);
        gl_FragColor = vec4(glowColor, intensity * 0.55);
      }
    `,
  });
  return new THREE.Mesh(geometry, material);
}

export function createStarfield(): { sky: THREE.Mesh; stars: THREE.Points } {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(70, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#070614') },
        bottomColor: { value: new THREE.Color('#1a1230') },
        glowColor: { value: new THREE.Color('#3a2458') },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = normalize(world.xyz);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        varying vec3 vWorld;
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 glowColor;
        void main() {
          float h = vWorld.y * 0.5 + 0.5;
          vec3 color = mix(bottomColor, topColor, h);
          float band = smoothstep(0.15, 0.85, 1.0 - abs(vWorld.y));
          color += glowColor * band * 0.18;
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    }),
  );

  const count = 1400;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const r = 48 + Math.random() * 16;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    sizes[i] = 0.6 + Math.random() * 1.8;
    phases[i] = Math.random() * Math.PI * 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      time: { value: 0 },
    },
    vertexShader: `
      attribute float size;
      attribute float phase;
      uniform float time;
      varying float vTwinkle;
      void main() {
        vTwinkle = 0.45 + 0.55 * sin(time * 1.7 + phase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (180.0 / -mv.z) * (0.7 + vTwinkle * 0.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vTwinkle;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.05, d) * vTwinkle;
        gl_FragColor = vec4(1.0, 0.93, 0.78, alpha);
      }
    `,
  });

  return { sky, stars: new THREE.Points(geometry, material) };
}

export function createStarlightParticles(): THREE.Points {
  const count = 140;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const r = PLANET_RADIUS + 0.35 + Math.random() * 2.4;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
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
        p.y += sin(time * 0.6 + phase) * 0.08;
        vAlpha = 0.25 + 0.55 * (0.5 + 0.5 * sin(time * 1.4 + phase));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 2.4 * (28.0 / -mv.z);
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
  });
  return new THREE.Points(geometry, material);
}

export function surfaceRadiusAt(direction: THREE.Vector3): number {
  const n = direction.clone().normalize();
  const height = fbm(n.x * 2.4, n.y * 2.4, n.z * 2.4);
  const ridge = fbm(n.x * 5.1 + 8, n.y * 5.1, n.z * 5.1);
  const displace = (height - 0.48) * 0.11 + (ridge - 0.5) * 0.035;
  return PLANET_RADIUS + displace + 0.01;
}
