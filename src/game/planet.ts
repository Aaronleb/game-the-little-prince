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
  const geometry = new THREE.SphereGeometry(PLANET_RADIUS * 1.09, 48, 32);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      glowGold: { value: new THREE.Color('#ffd089') },
      glowLavender: { value: new THREE.Color('#c9b6ff') },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPosition = world.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;
      uniform vec3 glowGold;
      uniform vec3 glowLavender;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPosition);
        float fresnel = pow(1.0 - abs(dot(normalize(vWorldNormal), viewDir)), 3.4);
        vec3 glow = mix(glowGold, glowLavender, fresnel);
        gl_FragColor = vec4(glow, fresnel * 0.46);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'atmosphere';
  return mesh;
}

export function createCloudWisps(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'cloudWisps';
  const material = new THREE.MeshBasicMaterial({
    color: '#f6e4d8',
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  for (let i = 0; i < 7; i += 1) {
    const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.38 + (i % 3) * 0.06, 12, 8), material.clone());
    wisp.scale.set(2.9, 0.055, 0.26);
    const angle = (i / 7) * Math.PI * 2;
    const radius = PLANET_RADIUS + 0.38;
    wisp.position.set(Math.cos(angle) * radius, 0.35 + (i % 2) * 0.28, Math.sin(angle) * radius);
    wisp.lookAt(0, wisp.position.y, 0);
    wisp.userData.orbit = angle;
    wisp.userData.speed = 0.08 + (i % 3) * 0.025;
    wisp.userData.radius = radius;
    wisp.userData.height = wisp.position.y;
    group.add(wisp);
  }
  return group;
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
  const count = 220;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const r = PLANET_RADIUS + 0.28 + Math.random() * 2.8;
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
      varying float vWarm;
      void main() {
        vec3 p = position;
        float spin = time * 0.18 + phase;
        float cs = cos(spin * 0.15);
        float sn = sin(spin * 0.15);
        p.xz = mat2(cs, -sn, sn, cs) * p.xz;
        p.y += sin(time * 0.7 + phase) * 0.1;
        vAlpha = 0.28 + 0.62 * (0.5 + 0.5 * sin(time * 1.6 + phase));
        vWarm = 0.5 + 0.5 * sin(phase * 1.7);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 3.1 * (30.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vWarm;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.0, d);
        vec3 color = mix(vec3(1.0, 0.78, 0.48), vec3(0.86, 0.78, 1.0), vWarm);
        gl_FragColor = vec4(color, glow * vAlpha);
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
