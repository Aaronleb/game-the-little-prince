import * as THREE from 'three';

export interface TwilightSkyOptions {
  radius: number;
  sunDirection: THREE.Vector3;
  night?: number;
  sunDisc?: boolean;
  starCount?: number;
}

export interface TwilightSky {
  group: THREE.Group;
  sky: THREE.Mesh;
  stars: THREE.Points;
  milkyWay: THREE.Points;
  shooting: THREE.Group;
  setNight: (night: number) => void;
  setSunDirection: (direction: THREE.Vector3) => void;
  update: (time: number) => void;
}

const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = `
  varying vec3 vDir;
  uniform float time;
  uniform float night;
  uniform float sunDisc;
  uniform vec3 sunDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.07 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;

    vec3 zenith = vec3(0.039, 0.063, 0.161);
    vec3 violet = vec3(0.169, 0.118, 0.329);
    vec3 rose = vec3(0.776, 0.345, 0.392);
    vec3 amber = vec3(1.0, 0.710, 0.420);
    vec3 duskAmber = vec3(0.28, 0.14, 0.22);

    vec3 color = mix(amber, rose, smoothstep(-0.04, 0.12, h));
    color = mix(color, violet, smoothstep(0.06, 0.34, h));
    color = mix(color, zenith, smoothstep(0.26, 0.78, h));

    vec3 nightColor = mix(duskAmber, violet, smoothstep(-0.02, 0.22, h));
    nightColor = mix(nightColor, zenith, smoothstep(0.16, 0.82, h));
    color = mix(color, nightColor, night);

    float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
    float halo = pow(sunDot, 28.0) * 0.62 + pow(sunDot, 7.0) * 0.16;
    vec3 haloColor = mix(vec3(1.0, 0.72, 0.38), vec3(0.95, 0.48, 0.42), night * 0.45);
    color += haloColor * halo * (1.0 - night * 0.28);

    float disc = smoothstep(0.9988, 0.99945, sunDot);
    float discCore = smoothstep(0.99935, 0.99978, sunDot);
    color += vec3(1.0, 0.86, 0.55) * disc * 1.15 * sunDisc;
    color += vec3(1.0, 0.96, 0.82) * discCore * 1.45 * sunDisc;

    vec2 cloudUv = vec2(atan(dir.z, dir.x) * 1.4, dir.y * 3.4);
    float clouds = fbm(cloudUv + vec2(time * 0.012, 0.0));
    float band = smoothstep(0.18, 0.42, h) * (1.0 - smoothstep(0.52, 0.78, h));
    float cloudMask = smoothstep(0.48, 0.74, clouds) * band;
    vec3 cloudLit = mix(vec3(1.0, 0.78, 0.62), vec3(0.72, 0.52, 0.78), night);
    color = mix(color, cloudLit, cloudMask * 0.38);

    float horizonGlow = pow(1.0 - abs(dir.y), 5.0);
    color += mix(amber, rose, 0.35) * horizonGlow * 0.12 * (1.0 - night * 0.45);

    color = pow(max(color, vec3(0.0)), vec3(2.2));
    gl_FragColor = vec4(color, 1.0);
  }
`;

function starGeometry(count: number, radius: number, milky: boolean): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const warmth = new Float32Array(count);
  const band = new THREE.Vector3(0.42, 0.18, 0.89).normalize();

  for (let i = 0; i < count; i += 1) {
    let dir: THREE.Vector3;
    if (milky) {
      const along = (Math.random() - 0.5) * Math.PI * 1.6;
      const spread = (Math.random() - 0.5) * 0.42;
      const tangent = new THREE.Vector3(-band.z, 0.15, band.x).normalize();
      const bitangent = new THREE.Vector3().crossVectors(band, tangent).normalize();
      dir = band
        .clone()
        .multiplyScalar(Math.cos(along))
        .add(tangent.multiplyScalar(Math.sin(along)))
        .add(bitangent.multiplyScalar(spread))
        .normalize();
      if (dir.y < -0.08) dir.y = Math.abs(dir.y) * 0.4 + 0.04;
      dir.normalize();
    } else {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(THREE.MathUtils.clamp(Math.random() * 1.15 - 0.08, -1, 1));
      dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      );
    }
    const r = radius * (0.86 + Math.random() * 0.1);
    positions[i * 3] = dir.x * r;
    positions[i * 3 + 1] = dir.y * r;
    positions[i * 3 + 2] = dir.z * r;
    sizes[i] = milky ? 0.45 + Math.random() * 1.1 : 0.7 + Math.random() * 2.2;
    phases[i] = Math.random() * Math.PI * 2;
    warmth[i] = Math.random();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('phase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('warmth', new THREE.BufferAttribute(warmth, 1));
  return geometry;
}

function starMaterial(nightBias: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      time: { value: 0 },
      night: { value: nightBias },
    },
    vertexShader: `
      attribute float size;
      attribute float phase;
      attribute float warmth;
      uniform float time;
      uniform float night;
      varying float vTwinkle;
      varying float vWarmth;
      void main() {
        vTwinkle = 0.42 + 0.58 * sin(time * 1.85 + phase);
        vWarmth = warmth;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float vis = mix(0.28, 1.0, night);
        gl_PointSize = size * vis * (210.0 / max(1.0, -mv.z)) * (0.65 + vTwinkle * 0.55);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vTwinkle;
      varying float vWarmth;
      uniform float night;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.04, d) * vTwinkle * mix(0.35, 1.0, night);
        vec3 cool = vec3(0.78, 0.86, 1.0);
        vec3 warm = vec3(1.0, 0.9, 0.7);
        gl_FragColor = vec4(mix(cool, warm, vWarmth), alpha);
      }
    `,
  });
}

function makeShootingStars(radius: number): {
  group: THREE.Group;
  update: (time: number) => void;
} {
  const group = new THREE.Group();
  const streaks: Array<{
    mesh: THREE.Mesh;
    period: number;
    offset: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
  }> = [];

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createLinearGradient(0, 8, 128, 8);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.55, 'rgba(255, 214, 160, 0.15)');
    gradient.addColorStop(0.86, 'rgba(255, 236, 200, 0.95)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 16);
  }
  const texture = new THREE.CanvasTexture(canvas);

  for (let i = 0; i < 3; i += 1) {
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.frustumCulled = false;
    group.add(mesh);

    const elev = 0.28 + i * 0.12;
    const az = -0.8 + i * 1.15;
    const from = new THREE.Vector3(
      Math.cos(az) * radius * 0.72,
      radius * elev,
      Math.sin(az) * radius * 0.72,
    );
    const to = from.clone().add(new THREE.Vector3(radius * 0.28, -radius * 0.12, radius * 0.08 * (i - 1)));
    streaks.push({
      mesh,
      period: 7.4 + i * 2.3,
      offset: i * 2.6,
      from,
      to,
    });
  }

  return {
    group,
    update: (time: number) => {
      for (const streak of streaks) {
        const local = (time + streak.offset) % streak.period;
        const duration = 1.15;
        const material = streak.mesh.material as THREE.MeshBasicMaterial;
        if (local > duration) {
          material.opacity = 0;
          streak.mesh.visible = false;
          continue;
        }
        streak.mesh.visible = true;
        const t = local / duration;
        const pos = streak.from.clone().lerp(streak.to, t);
        const dir = streak.to.clone().sub(streak.from).normalize();
        streak.mesh.position.copy(pos);
        streak.mesh.scale.set(radius * 0.16, radius * 0.012, 1);
        streak.mesh.lookAt(pos.clone().add(dir));
        streak.mesh.rotateY(Math.PI / 2);
        material.opacity = Math.sin(t * Math.PI) * 0.95;
      }
    },
  };
}

export function createTwilightSky(options: TwilightSkyOptions): TwilightSky {
  const radius = options.radius;
  const nightStart = options.night ?? 0.18;
  const group = new THREE.Group();
  group.name = 'twilightSky';

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        time: { value: 0 },
        night: { value: nightStart },
        sunDisc: { value: options.sunDisc === false ? 0 : 1 },
        sunDir: { value: options.sunDirection.clone().normalize() },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
    }),
  );
  sky.frustumCulled = false;
  group.add(sky);

  const starCount = options.starCount ?? 1600;
  const stars = new THREE.Points(starGeometry(starCount, radius, false), starMaterial(nightStart));
  stars.frustumCulled = false;
  const milkyWay = new THREE.Points(
    starGeometry(Math.round(starCount * 0.7), radius, true),
    starMaterial(nightStart),
  );
  milkyWay.frustumCulled = false;
  group.add(stars, milkyWay);

  const shooting = makeShootingStars(radius * 0.92);
  group.add(shooting.group);

  const skyMat = sky.material as THREE.ShaderMaterial;
  const starMat = stars.material as THREE.ShaderMaterial;
  const milkyMat = milkyWay.material as THREE.ShaderMaterial;

  return {
    group,
    sky,
    stars,
    milkyWay,
    shooting: shooting.group,
    setNight: (night: number) => {
      const value = THREE.MathUtils.clamp(night, 0, 1);
      skyMat.uniforms.night.value = value;
      starMat.uniforms.night.value = value;
      milkyMat.uniforms.night.value = value;
    },
    setSunDirection: (direction: THREE.Vector3) => {
      skyMat.uniforms.sunDir.value.copy(direction).normalize();
    },
    update: (time: number) => {
      skyMat.uniforms.time.value = time;
      starMat.uniforms.time.value = time;
      milkyMat.uniforms.time.value = time;
      shooting.update(time);
    },
  };
}
