import * as THREE from 'three';
import type { TimeOfDayPreset } from '../types';
import { getTerrainHeight, WORLD_HALF_EXTENT } from './terrain';

export interface AtmosphereSystem {
  setPreset(preset: TimeOfDayPreset): void;
  getPreset(): TimeOfDayPreset;
  buildEnvironment(renderer: THREE.WebGLRenderer): void;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  sunLight: THREE.DirectionalLight;
  setShadows(enabled: boolean): void;
  update(dt: number, time: number, focusPos: THREE.Vector3): void;
}

function mood(
  x: number, y: number, sun: number, sky: number, horizon: number, density: number,
  direct: number, ambient: number, mist: number, envIntensity: number, sandBounce: number
) {
  return {
    dir: new THREE.Vector3(x, y, -1).normalize(),
    sun: new THREE.Color(sun), sky: new THREE.Color(sky), fog: new THREE.Color(horizon),
    sandBounce: new THREE.Color(sandBounce),
    density, direct, ambient, mist, envIntensity
  };
}

const moods = {
  golden: mood(-0.15, 0.145, 0xffd49d, 0xaac7e2, 0xfce0cb, 0.0085, 3.2, 1.65, 0.44, 0.88, 0xdcb98f),
  morning: mood(0.39, 0.21, 0xffe1cf, 0xb5cce4, 0xf5dfda, 0.013, 2.45, 1.76, 0.66, 0.78, 0xd6bfa6),
  twilight: mood(0.17, 0.044, 0xfabd98, 0x5f7dab, 0x99a4c6, 0.0098, 1.45, 0.82, 0.42, 0.52, 0x7d7a8c)
};

const skyFragment = /* glsl */ `
  varying vec3 vRay;
  uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
  uniform float uTime, uMist;

  float hash(vec2 p) {
    vec3 h = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    return fract((h.x + h.y) * h.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
               mix(hash(i+vec2(0,1)), hash(i+1.0), f.x), f.y);
  }
  float cirrus(vec2 p) {
    float n = 0.0, a = 0.52;
    for (int i = 0; i < 5; i++) {
      n += a * noise(p);
      p = mat2(1.82, 0.93, -0.93, 1.82) * p + 8.53;
      a *= 0.48;
    }
    return n;
  }
  float starField(vec2 st, float threshold, float time) {
    vec2 id = floor(st);
    vec2 f = fract(st) - 0.5;
    float rnd = hash(id + 51.7);
    if (rnd < threshold) return 0.0;
    vec2 jitter = (vec2(hash(id), hash(id + 19.3)) - 0.5) * 0.62;
    float d = length(f - jitter);
    float pinpoint = smoothstep(0.16, 0.015, d);
    float twinkle = 0.60 + 0.40 * sin(time * (1.7 + 3.4 * fract(rnd * 43.1)) + rnd * 62.8318);
    float mag = smoothstep(threshold, 1.0, rnd);
    return pinpoint * twinkle * (0.45 + 0.55 * mag);
  }
  void main() {
    vec3 ray = normalize(vRay);
    float h = max(0.0, ray.y);
    float mu = clamp(dot(ray,uSunDir),0.0,1.0);
    vec3 sky = mix(uFogColor, uSkyColor, 1.0-exp(-h*4.8));
    sky *= 1.0-0.27*h;
    // Blue hour: warmth gathers around the sun and leaves the rest of the sky blue
    float dusk = 1.0 - smoothstep(0.044, 0.12, uSunDir.y);
    float warmth = mix(1.0, 0.12 + 0.88 * mu * mu * mu, dusk);
    // Subtle volumetric low-sun horizon haze & twilight afterglow
    float lowSun = smoothstep(0.42, 0.04, uSunDir.y);
    float horizonBand = exp(-h * 11.5);
    vec3 warmGlow = mix(uSunColor, vec3(1.0, 0.54, 0.36), smoothstep(0.15, 0.044, uSunDir.y) * 0.58);
    sky += warmGlow * horizonBand * lowSun * (0.10 + (0.24 + 0.3 * dusk) * pow(mu, 2.2)) * warmth;
    // Forward scattering and a soft aureole around a sharply resolved disc.
    float g = 0.82;
    float mie = (1.0-g*g) / pow(1.0+g*g-2.0*g*mu,1.5);
    float angle = length(ray-uSunDir);
    float disc = 1.0-smoothstep(0.012,0.015+fwidth(angle),angle);
    float above = smoothstep(-0.016,0.032,ray.y);
    sky += above*uSunColor*(0.006*mie + 0.43*exp(-angle*32.0));
    float cloud = 0.0;
    if (ray.y > 0.0) {
      vec2 p = ray.xz * vec2(1.6,3.8)/(h+0.085) - uTime*vec2(0.018,0.006);
      float warp = 0.46*noise(p*0.68);
      float n = cirrus(p + warp);
      vec2 sunStep = normalize(uSunDir.xz + vec2(0.0001)) * 0.16;
      float nSun = cirrus(p + warp + sunStep);
      cloud = smoothstep(0.32,0.75,n)*smoothstep(0.015,0.19,h)*uMist;
      float rimDepth = clamp((n - nSun) * 2.1 + 0.35, 0.0, 1.0);
      float underCatch = smoothstep(0.42, 0.04, h) * lowSun;
      vec3 duskRim = mix(uSunColor, vec3(1.0, 0.56, 0.34), smoothstep(0.18, 0.044, uSunDir.y) * 0.65);
      vec3 silver = uSkyColor*mix(0.54, 1.0, dusk) + uSunColor*(0.30+0.48*n+pow(mu,9.0)*0.44)*warmth;
      silver += duskRim * (0.14 + 0.28 * rimDepth) * underCatch * (0.55 + 0.45 * pow(mu, 1.6)) * warmth;
      sky = mix(sky,silver,cloud);
    }
    // Subtle twinkling zenith stars during Nordic blue-hour twilight.
    if (uSunDir.y < 0.08 && h > 0.18) {
      float twilightMask = smoothstep(0.08, 0.044, uSunDir.y) * smoothstep(0.18, 0.46, h);
      vec2 gnomonic = ray.xz / (h + 0.28);
      float s1 = starField(gnomonic * 82.0, 0.968, uTime);
      float s2 = starField(gnomonic * 146.0 + 13.7, 0.976, uTime * 1.15) * 0.62;
      float stars = (s1 + s2) * twilightMask * (1.0 - cloud * 0.85);
      vec3 starTint = mix(vec3(0.78, 0.88, 1.0), vec3(1.0, 0.95, 0.84), hash(floor(gnomonic * 82.0) + 7.1));
      sky += starTint * stars * 1.7;
    }
    sky = pow(max(sky, vec3(0.0)), vec3(2.2));
    sky += above * disc * pow(max(uSunColor, vec3(0.0)), vec3(2.2)) * 4.2;
    gl_FragColor = vec4(sky,1.0);
  }
`;

const iblFragment = /* glsl */ `
  varying vec3 vRay;
  uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor, uSandBounce;

  void main() {
    vec3 ray = normalize(vRay);
    float y = ray.y;
    vec3 col;
    if (y >= 0.0) {
      float h = y;
      col = mix(uFogColor, uSkyColor, 1.0 - exp(-h * 4.2));
      col *= 1.0 - 0.18 * h;
      float mu = clamp(dot(ray, uSunDir), 0.0, 1.0);
      col += uSunColor * (0.45 * pow(mu, 10.0) + 3.2 * pow(mu, 96.0));
    } else {
      float down = clamp(-y, 0.0, 1.0);
      float seaSide = smoothstep(-0.15, 0.45, -ray.z);
      vec3 seaBounce = mix(uSkyColor * 0.48, uFogColor * 0.62, 0.45);
      vec3 groundBounce = mix(uSandBounce, seaBounce, seaSide * 0.55);
      col = mix(uFogColor * 0.86, groundBounce, 1.0 - exp(-down * 3.4));
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

function createSeabirds(
  scene: THREE.Scene,
  shared: Record<string, THREE.IUniform>
) {
  const count = 12;
  // Minimalist swept coastal gull/tern silhouette (body keel + cambered swept wings)
  const positions = new Float32Array([
    // Left inner wing
    0.0, 0.03, 0.24,   -0.42, 0.05, 0.06,   0.0, 0.0, -0.20,
    -0.42, 0.05, 0.06,  -0.44, 0.02, -0.14,  0.0, 0.0, -0.20,
    // Left outer swept wingtip
    -0.42, 0.05, 0.06,  -0.84, 0.01, -0.24, -0.44, 0.02, -0.14,
    // Right inner wing
    0.0, 0.03, 0.24,    0.0, 0.0, -0.20,    0.42, 0.05, 0.06,
    0.42, 0.05, 0.06,   0.0, 0.0, -0.20,    0.44, 0.02, -0.14,
    // Right outer swept wingtip
    0.42, 0.05, 0.06,   0.44, 0.02, -0.14,  0.84, 0.01, -0.24,
    // Slender tail wedge
    0.0, 0.0, -0.14,   -0.11, 0.01, -0.44,  0.11, 0.01, -0.44
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();

  let seed = 4129;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const orbit = new Float32Array(count * 4);
  const flight = new Float32Array(count * 4);
  const flap = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const rx = 7.5 + rand() * 11.5;
    const rz = 5.5 + rand() * 9.0;
    const cx = (rand() * 2 - 1) * (46 - rx);
    const cz = -18 - rz - rand() * Math.max(2, 38 - 2 * rz);
    const y = 8.5 + rand() * 10.0;
    const dir = rand() < 0.5 ? 1 : -1;
    const speed = (0.095 + rand() * 0.095) * dir;
    const phase = rand() * Math.PI * 2;
    const scale = 0.86 + rand() * 0.42;
    const freq = 4.4 + rand() * 2.4;
    const flapPhase = rand() * Math.PI * 2;

    orbit.set([cx, cz, rx, rz], i * 4);
    flight.set([y, speed, phase, scale], i * 4);
    flap.set([freq, flapPhase], i * 2);
  }

  geo.setAttribute('aOrbit', new THREE.InstancedBufferAttribute(orbit, 4));
  geo.setAttribute('aFlight', new THREE.InstancedBufferAttribute(flight, 4));
  geo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(flap, 2));

  const mat = new THREE.ShaderMaterial({
    uniforms: shared,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aOrbit;
      attribute vec4 aFlight;
      attribute vec2 aFlap;
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vWingSpan;

      void main() {
        float theta = aFlight.z + uTime * aFlight.y;
        float ct = cos(theta);
        float st = sin(theta);

        // Smooth wheeling ellipse over ocean & shoreline
        float bob = sin(uTime * 0.55 + aFlight.z * 2.3) * 0.75;
        vec3 center = vec3(
          aOrbit.x + aOrbit.z * ct,
          aFlight.x + bob,
          aOrbit.y + aOrbit.w * st
        );

        vec3 vel = vec3(
          -aOrbit.z * st * aFlight.y,
          cos(uTime * 0.55 + aFlight.z * 2.3) * 0.41,
          aOrbit.w * ct * aFlight.y
        );
        vec3 fwd = normalize(vel);
        vec3 worldUp = vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(worldUp, fwd));
        vec3 up = normalize(cross(fwd, right));

        // Bank gently into the circling turn
        float bank = clamp(aFlight.y * 2.4, -0.34, 0.34);
        vec3 bankedRight = right * cos(bank) + up * sin(bank);
        vec3 bankedUp = up * cos(bank) - right * sin(bank);

        // Alternate gentle wingbeats with brief coastal glides
        float glide = 0.32 + 0.68 * smoothstep(-0.2, 0.55, sin(uTime * 0.48 + aFlap.y));
        vec3 local = position * aFlight.w;
        float wingLift = abs(position.x) * sin(uTime * aFlap.x + aFlap.y) * 0.34 * glide;
        local.y += wingLift * aFlight.w;
        local.y += abs(position.x) * abs(position.x) * 0.08 * aFlight.w;

        vWingSpan = abs(position.x);
        vWorldPos = center + bankedRight * local.x + bankedUp * local.y + fwd * local.z;
        vNormalW = normalize(bankedRight * normal.x + bankedUp * normal.y + fwd * normal.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vWingSpan;

      void main() {
        vec3 N = normalize(gl_FrontFacing ? vNormalW : -vNormalW);
        float ndotl = dot(N, uSunDir) * 0.5 + 0.5;
        float tipMask = smoothstep(0.46, 0.78, vWingSpan);
        vec3 plumage = mix(vec3(0.93, 0.93, 0.92), vec3(0.28, 0.32, 0.38), tipMask * 0.85);
        vec3 col = plumage * (uSkyColor * 0.52 + uSunColor * (0.28 + 0.68 * ndotl));

        vec3 view = cameraPosition - vWorldPos;
        float clear = exp(-dot(view, view) * uFogDensity * uFogDensity);
        vec3 outCol = pow(max(mix(uFogColor, col, clear), vec3(0.0)), vec3(2.2));
        gl_FragColor = vec4(outCol, 1.0);
      }
    `
  });

  const flock = new THREE.InstancedMesh(geo, mat, count);
  flock.name = 'North Sea seabirds';
  flock.frustumCulled = false;
  flock.raycast = () => {};
  const id = new THREE.Matrix4();
  for (let i = 0; i < count; i++) flock.setMatrixAt(i, id);
  flock.instanceMatrix.needsUpdate = true;
  scene.add(flock);
  return flock;
}

function createSandVeils(
  scene: THREE.Scene,
  shared: Record<string, THREE.IUniform>
) {
  // ~26 low, stretched translucent shader strips hugging dune crests
  const stripCount = 26;
  const segsX = 14;
  const segsZ = 2;
  const vertsPerStrip = (segsX + 1) * (segsZ + 1);
  const trisPerStrip = segsX * segsZ * 2;

  const positions = new Float32Array(stripCount * vertsPerStrip * 3);
  const uvs = new Float32Array(stripCount * vertsPerStrip * 2);
  const seeds = new Float32Array(stripCount * vertsPerStrip);
  const indices = new Uint32Array(stripCount * trisPerStrip * 3);

  let rng = 9187;
  const rand = () => (rng = (rng * 16807) % 2147483647) / 2147483647;

  // Prevailing West Jutland coastal wind direction (matches marram grass gust)
  const windAngleBase = Math.atan2(0.41, 0.89);

  let placed = 0;
  let attempts = 0;
  let vCursor = 0;
  let iCursor = 0;

  while (placed < stripCount && attempts < 500) {
    attempts++;
    const inner = placed < 15;
    const cx = inner ? (rand() * 2 - 1) * 34 : (rand() * 2 - 1) * 58;
    const cz = inner ? -14 + rand() * 48 : -20 + rand() * 64;
    const centerH = getTerrainHeight(cx, cz);
    if (centerH < 1.35) continue;

    // Prefer dune crests and elevated slopes where sand blows freely
    const hAvg =
      (getTerrainHeight(cx + 2.5, cz) +
        getTerrainHeight(cx - 2.5, cz) +
        getTerrainHeight(cx, cz + 2.5) +
        getTerrainHeight(cx, cz - 2.5)) *
      0.25;
    if (centerH < hAvg - 0.15 && rand() < 0.72) continue;

    const len = 7.0 + rand() * 7.5;
    const width = 1.2 + rand() * 1.4;
    const liftBase = 0.20 + rand() * 0.38;
    const liftArch = 0.08 + rand() * 0.24; // keeps crest elevation in 0.18..0.85m above terrain
    const angle = windAngleBase + (rand() - 0.5) * 0.36;
    const dirX = Math.cos(angle);
    const dirZ = Math.sin(angle);
    const sideX = -dirZ;
    const sideZ = dirX;
    const stripSeed = rand();

    const baseVertex = vCursor;
    const plane = new THREE.PlaneGeometry(len, width, segsX, segsZ);
    const pAttr = plane.attributes.position;
    const uvAttr = plane.attributes.uv;

    for (let k = 0; k < pAttr.count; k++) {
      const lx = pAttr.getX(k);
      const lz = pAttr.getY(k);
      const u = uvAttr.getX(k);
      const v = uvAttr.getY(k);

      const wx = cx + dirX * lx + sideX * lz;
      const wz = cz + dirZ * lx + sideZ * lz;
      const arch = Math.sin(u * Math.PI);
      const crossTilt = (v - 0.5) * 0.14;
      const lift = THREE.MathUtils.clamp(liftBase + arch * liftArch + crossTilt, 0.18, 0.85);
      const wy = getTerrainHeight(wx, wz) + lift;

      positions[vCursor * 3] = wx;
      positions[vCursor * 3 + 1] = wy;
      positions[vCursor * 3 + 2] = wz;
      uvs[vCursor * 2] = u;
      uvs[vCursor * 2 + 1] = v;
      seeds[vCursor] = stripSeed;
      vCursor++;
    }

    const idx = plane.index!;
    for (let k = 0; k < idx.count; k++) {
      indices[iCursor++] = baseVertex + idx.getX(k);
    }
    plane.dispose();
    placed++;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, vCursor * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs.subarray(0, vCursor * 2), 2));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds.subarray(0, vCursor), 1));
  geo.setIndex(new THREE.BufferAttribute(indices.subarray(0, iCursor), 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vSeed;

      void main() {
        vUv = uv;
        vSeed = aSeed;
        vec3 p = position;
        float billow = sin(uTime * (1.45 + aSeed * 0.65) - uv.x * 5.2 + aSeed * 21.0);
        p.y += billow * 0.065 * sin(uv.x * 3.1415926);
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFogDensity;
      uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vSeed;

      float hash(vec2 p) {
        vec3 h = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
        h += dot(h, h.yzx + 33.33);
        return fract((h.x + h.y) * h.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.84, 0.54, -0.54, 0.84);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.03 + vec2(11.7, 5.3);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        float speed = 0.42 + vSeed * 0.18;
        vec2 flow = vec2(vUv.x * 3.1 - uTime * speed + vSeed * 19.0, vUv.y * 1.9 + vSeed * 7.0);
        float n1 = fbm(flow);
        float n2 = fbm(vec2(vUv.x * 6.4 - uTime * speed * 1.55 + n1 * 0.6, vUv.y * 3.2 - uTime * 0.08));
        float wisp = smoothstep(0.32, 0.82, n1 * 0.62 + n2 * 0.48);

        float edgeU = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.74, vUv.x);
        float edgeV = smoothstep(0.0, 0.36, vUv.y) * smoothstep(1.0, 0.64, vUv.y);
        float mask = wisp * edgeU * edgeV;

        vec3 view = cameraPosition - vWorldPos;
        float dist = length(view);
        float nearFade = smoothstep(1.4, 4.6, dist);
        float back = max(0.0, dot(-view / max(dist, 0.001), uSunDir));

        vec3 sandBase = vec3(0.87, 0.79, 0.65);
        vec3 lit = sandBase * (uSkyColor * 0.42 + uSunColor * 0.68)
          + uSunColor * vec3(1.0, 0.89, 0.68) * (0.14 + 0.58 * pow(back, 2.6));

        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 1.85));
        vec3 finalCol = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));
        float alpha = mask * nearFade * (0.14 + 0.12 * pow(back, 2.0)) * (1.0 - fogFactor * 0.65);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(pow(max(finalCol, vec3(0.0)), vec3(2.2)), alpha);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Wind-blown sand veils';
  mesh.raycast = () => {};
  mesh.renderOrder = 3;
  scene.add(mesh);
  return mesh;
}

function createTwilightFireflies(
  scene: THREE.Scene,
  shared: Record<string, THREE.IUniform>
) {
  // 45 soft warm golden-amber drifting fireflies around Workshop, Projects & The Loom
  const clusters: [number, number, number][] = [
    [-28, -4, 15], // Workshop dune ridge
    [30, -2, 15],  // Projects / Astas Orangeri basin
    [2, -14, 15],  // The Loom amphitheatre
  ];
  const totalCount = clusters.reduce((acc, c) => acc + c[2], 0);
  const positions = new Float32Array(totalCount * 3);
  const seeds = new Float32Array(totalCount * 4);

  let rng = 6421;
  const rand = () => (rng = (rng * 16807) % 2147483647) / 2147483647;

  let idx = 0;
  for (const [cx, cz, count] of clusters) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.65;
      const radius = 3.2 + rand() * 8.2;
      const wx = cx + Math.cos(angle) * radius;
      const wz = cz + Math.sin(angle) * radius;
      const wy = getTerrainHeight(wx, wz) + 0.65 + rand() * 2.35;

      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = wy;
      positions[idx * 3 + 2] = wz;

      // x: drift phase, y: gentle glow cadence, z: size seed, w: wander amplitude
      seeds[idx * 4] = rand() * Math.PI * 2;
      seeds[idx * 4 + 1] = 0.55 + rand() * 0.72;
      seeds[idx * 4 + 2] = rand();
      seeds[idx * 4 + 3] = 0.55 + rand() * 0.95;
      idx++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const mat = new THREE.ShaderMaterial({
    uniforms: shared,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec3 uSunDir;
      varying float vAlpha;
      varying float vPulse;
      varying float vTint;

      void main() {
        // Gently fade in as sun drops toward Nordic blue-hour twilight
        float twilightFade = smoothstep(0.125, 0.052, uSunDir.y);

        float ph = aSeed.x;
        float amp = aSeed.w;
        float t = uTime * (0.42 + aSeed.z * 0.26);

        vec3 drifted = position + vec3(
          sin(t * 1.15 + ph) * 0.85 * amp + cos(t * 0.52 + ph * 1.7) * 0.35,
          sin(t * 1.45 + ph * 2.1) * 0.42 + cos(t * 0.68 + ph) * 0.18,
          cos(t * 0.96 + ph * 1.3) * 0.85 * amp
        );

        vec4 mvPos = viewMatrix * vec4(drifted, 1.0);
        float dist = max(-mvPos.z, 0.8);

        // Smooth, unhurried warm ember sparkle without harsh flickering
        float breath = 0.52
          + 0.34 * sin(uTime * aSeed.y + ph * 3.1)
          + 0.14 * sin(uTime * aSeed.y * 0.53 + ph * 1.7);
        vPulse = smoothstep(0.05, 0.98, breath);
        vTint = aSeed.z;

        float distFade = (1.0 - smoothstep(42.0, 78.0, dist)) * smoothstep(0.6, 1.8, dist);
        vAlpha = twilightFade * distFade * (0.42 + 0.58 * vPulse);

        gl_Position = projectionMatrix * mvPos;
        float baseSize = mix(42.0, 66.0, aSeed.z) * (0.82 + 0.28 * vPulse);
        gl_PointSize = twilightFade > 0.002 ? clamp(baseSize / dist, 2.5, 18.0) : 0.0;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vPulse;
      varying float vTint;

      void main() {
        if (vAlpha < 0.004) discard;
        float r = length(gl_PointCoord - 0.5);
        if (r > 0.5) discard;

        // Soft glowing ember core + airy golden halo
        float core = exp(-r * r * 26.0);
        float halo = smoothstep(0.5, 0.02, r) * 0.55;
        float mask = clamp(core + halo, 0.0, 1.0);

        // Linear HDR golden-amber (> 1.3) to catch subtle selective bloom at twilight
        vec3 warmGold = mix(vec3(1.0, 0.52, 0.12), vec3(1.0, 0.72, 0.26), vTint);
        vec3 ember = warmGold * (1.42 + 0.78 * vPulse) + vec3(0.42, 0.28, 0.1) * core;
        gl_FragColor = vec4(ember, mask * vAlpha);
      }
    `
  });

  const points = new THREE.Points(geo, mat);
  points.name = 'Twilight golden fireflies';
  points.frustumCulled = false;
  points.raycast = () => {};
  points.renderOrder = 4;
  scene.add(points);
  return points;
}

function createCoastalButterflies(
  scene: THREE.Scene,
  shared: Record<string, THREE.IUniform>
) {
  // 14 delicate cream-and-amber daytime dune butterflies around Astas Orangeri & marram hollows
  const count = 14;

  // Double-wing silhouette (forewings + hindwings + slender thorax), symmetric across X = 0
  const positions = new Float32Array([
    // Left forewing
    -0.005, 0.0, 0.028,   -0.082, 0.008, 0.048,  -0.068, 0.002, -0.006,
    -0.005, 0.0, 0.028,   -0.068, 0.002, -0.006, -0.005, 0.0, -0.008,
    // Left hindwing
    -0.005, 0.0, -0.002,  -0.058, 0.0, -0.012,   -0.036, 0.0, -0.062,
    -0.005, 0.0, -0.002,  -0.036, 0.0, -0.062,   -0.004, 0.0, -0.044,
    // Right forewing
    0.005, 0.0, 0.028,    0.068, 0.002, -0.006,   0.082, 0.008, 0.048,
    0.005, 0.0, 0.028,    0.005, 0.0, -0.008,     0.068, 0.002, -0.006,
    // Right hindwing
    0.005, 0.0, -0.002,   0.036, 0.0, -0.062,     0.058, 0.0, -0.012,
    0.005, 0.0, -0.002,   0.004, 0.0, -0.044,     0.036, 0.0, -0.062,
    // Tiny dark thorax centerline (abs(x) <= 0.0035 so it stays rigid while wings flap)
    0.0, 0.003, 0.034,   -0.0035, 0.0, -0.036,    0.0035, 0.0, -0.036,
  ]);

  const uvs = new Float32Array([
    // Left forewing
    0.0, 0.85,  1.0, 1.0,   0.88, 0.45,
    0.0, 0.85,  0.88, 0.45, 0.0, 0.42,
    // Left hindwing
    0.0, 0.46,  0.82, 0.36, 0.56, 0.0,
    0.0, 0.46,  0.56, 0.0,  0.0, 0.1,
    // Right forewing
    0.0, 0.85,  0.88, 0.45, 1.0, 1.0,
    0.0, 0.85,  0.0, 0.42,  0.88, 0.45,
    // Right hindwing
    0.0, 0.46,  0.56, 0.0,  0.82, 0.36,
    0.0, 0.46,  0.0, 0.1,   0.56, 0.0,
    // Thorax
    0.0, 0.5,   0.0, 0.5,   0.0, 0.5,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();

  // 8 fluttering around Astas Orangeri / Projects (30, -2) + 6 in sunlit marram grass hollows
  const anchors: [number, number][] = [
    [29.5, -1.5],
    [32.4, -3.6],
    [27.2, 0.8],
    [33.8, 1.2],
    [28.0, -5.2],
    [31.5, 2.4],
    [25.6, -2.5],
    [34.2, -1.0],
    [-9.5, 14.2],
    [10.8, 12.6],
    [-16.2, 3.8],
    [15.4, 4.2],
    [-6.4, -3.5],
    [13.6, -9.8],
  ];

  let rng = 3719;
  const rand = () => (rng = (rng * 16807) % 2147483647) / 2147483647;

  const anchorAttr = new Float32Array(count * 4);
  const flightAttr = new Float32Array(count * 4);

  for (let i = 0; i < count; i++) {
    const [ax, az] = anchors[i];
    const ay = getTerrainHeight(ax, az) + 0.72 + rand() * 0.95;
    const radius = 1.15 + rand() * 1.45;
    const speed = 0.48 + rand() * 0.34;
    const phase = rand() * Math.PI * 2;
    const flapFreq = 12.5 + rand() * 4.5;
    const scale = 0.88 + rand() * 0.38;

    anchorAttr.set([ax, ay, az, radius], i * 4);
    flightAttr.set([speed, phase, flapFreq, scale], i * 4);
  }

  geo.setAttribute('aAnchor', new THREE.InstancedBufferAttribute(anchorAttr, 4));
  geo.setAttribute('aFlight', new THREE.InstancedBufferAttribute(flightAttr, 4));

  const mat = new THREE.ShaderMaterial({
    uniforms: shared,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    vertexShader: /* glsl */ `
      attribute vec4 aAnchor;
      attribute vec4 aFlight;
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vDayFade;
      varying float vBodyMask;

      void main() {
        // Fade out naturally as sun drops into twilight
        vDayFade = smoothstep(0.055, 0.125, uSunDir.y);

        float spd = aFlight.x;
        float ph = aFlight.y;
        float t = uTime * spd + ph;
        float rad = aAnchor.w;

        // Playful figure-8 / meandering coastal flutter path
        vec3 offset = vec3(
          sin(t) * rad + cos(t * 2.13 + ph) * 0.28,
          sin(t * 2.35 + ph) * 0.28 + cos(t * 4.1) * 0.08,
          sin(t * 0.5 + ph * 0.7) * cos(t) * rad * 1.35 + sin(t * 1.7) * 0.22
        );
        vec3 vel = vec3(
          cos(t) * rad - sin(t * 2.13 + ph) * 0.6,
          cos(t * 2.35 + ph) * 0.66,
          (0.5 * cos(t * 0.5 + ph * 0.7) * cos(t) - sin(t * 0.5 + ph * 0.7) * sin(t)) * rad * 1.35
        );

        vec3 fwd = normalize(vel + vec3(0.0001, 0.0, 0.0001));
        vec3 worldUp = vec3(0.0, 1.0, 0.0);
        vec3 horizFwd = normalize(vec3(fwd.x, 0.0, fwd.z) + vec3(0.0001, 0.0, 0.0001));
        vec3 right = normalize(cross(worldUp, horizFwd));
        vec3 up = normalize(cross(fwd, right));

        // Double-wing shader flap with brief airy coastal glides
        float side = sign(position.x);
        float isWing = step(0.0045, abs(position.x));
        float glide = 0.35 + 0.65 * smoothstep(-0.35, 0.45, sin(uTime * 1.35 + ph * 2.3));
        float flapAngle = (sin(uTime * aFlight.z + ph * 4.0) * 1.08 + 0.16) * glide * isWing;
        float c = cos(flapAngle);
        float s = sin(flapAngle);

        vec3 local = position;
        float wingX = abs(local.x);
        local.x = side * (wingX * c - local.y * s);
        local.y = wingX * s + local.y * c;
        local *= aFlight.w * vDayFade;

        vUv = uv;
        vBodyMask = 1.0 - isWing;
        vWorldPos = aAnchor.xyz + offset + right * local.x + up * local.y + fwd * local.z;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor, uSkyColor, uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vDayFade;
      varying float vBodyMask;

      void main() {
        if (vDayFade < 0.02) discard;

        // Delicate cream-ivory & sunlit amber dune butterfly wing pattern
        vec3 cream = vec3(0.98, 0.94, 0.84);
        vec3 amber = vec3(0.92, 0.64, 0.28);
        vec3 edgeInk = vec3(0.24, 0.17, 0.12);

        float tipGrad = smoothstep(0.25, 0.92, vUv.x);
        vec3 wingCol = mix(cream, amber, tipGrad * 0.78);

        // Subtle dark wing-tip border & tiny forewing spot
        float outerRim = smoothstep(0.84, 0.99, vUv.x);
        float spot = 1.0 - smoothstep(0.07, 0.14, length(vUv - vec2(0.72, 0.74)));
        wingCol = mix(wingCol, edgeInk, clamp(outerRim * 0.65 + spot * 0.55, 0.0, 0.8));

        vec3 baseCol = mix(wingCol, edgeInk, vBodyMask);
        vec3 lit = baseCol * (uSkyColor * 0.42 + uSunColor * 0.82);

        vec3 view = cameraPosition - vWorldPos;
        float clear = exp(-dot(view, view) * uFogDensity * uFogDensity);
        vec3 finalCol = pow(max(mix(uFogColor, lit, clear), vec3(0.0)), vec3(2.2));
        gl_FragColor = vec4(finalCol, vDayFade);
      }
    `
  });

  const swarm = new THREE.InstancedMesh(geo, mat, count);
  swarm.name = 'Coastal dune butterflies';
  swarm.frustumCulled = false;
  swarm.raycast = () => {};
  const id = new THREE.Matrix4();
  for (let i = 0; i < count; i++) swarm.setMatrixAt(i, id);
  swarm.instanceMatrix.needsUpdate = true;
  scene.add(swarm);
  return swarm;
}

export function createAtmosphere(scene: THREE.Scene): AtmosphereSystem {
  let preset: TimeOfDayPreset = 'golden';
  const init = moods.golden;
  const sunDir = init.dir.clone(), sunColor = init.sun.clone(), skyColor = init.sky.clone();
  let baseFogDensity = init.density;
  const fog = new THREE.FogExp2(init.fog, init.density);
  scene.fog = fog;
  const sunLight = new THREE.DirectionalLight(sunColor, init.direct);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  const half = 37;
  Object.assign(sunLight.shadow.camera, {
    left: -half, right: half, bottom: -half, top: half, near: 0.5, far: 172
  });
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.normalBias = 0.025;
  sunLight.shadow.bias = -0.00012;
  sunLight.shadow.radius = 2;
  const hemisphere = new THREE.HemisphereLight(skyColor, 0xd3ac85, init.ambient);
  scene.add(sunLight, sunLight.target, hemisphere);

  // Lightweight procedural coastal IBL mini-scene for metallic & glossy reflections.
  const iblUniforms = {
    uSunDir: { value: init.dir.clone() },
    uSunColor: { value: init.sun.clone() },
    uSkyColor: { value: init.sky.clone() },
    uFogColor: { value: init.fog.clone() },
    uSandBounce: { value: init.sandBounce.clone() }
  };
  const iblScene = new THREE.Scene();
  const iblDome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: iblUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        void main() {
          vRay = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: iblFragment
    })
  );
  iblScene.add(iblDome);

  let boundRenderer: THREE.WebGLRenderer | null = null;
  let pmremGenerator: THREE.PMREMGenerator | null = null;
  let envRenderTarget: THREE.WebGLRenderTarget | null = null;

  function buildEnvironment(renderer: THREE.WebGLRenderer) {
    if (boundRenderer !== renderer) {
      pmremGenerator?.dispose();
      boundRenderer = renderer;
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      pmremGenerator.compileCubemapShader();
    }
    const target = moods[preset];
    iblUniforms.uSunDir.value.copy(target.dir);
    iblUniforms.uSunColor.value.copy(target.sun);
    iblUniforms.uSkyColor.value.copy(target.sky);
    iblUniforms.uFogColor.value.copy(target.fog);
    iblUniforms.uSandBounce.value.copy(target.sandBounce);

    const nextTarget = pmremGenerator!.fromScene(iblScene, 0.035);
    envRenderTarget?.dispose();
    envRenderTarget = nextTarget;
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = target.envIntensity;
  }

  // The procedural sand material supplies its own lighting. Composite just the
  // shadow mask over its central grid, matching the terrain's triangle seams.
  const step = WORLD_HALF_EXTENT * 2 / 230;
  const ground = new THREE.PlaneGeometry(120 * step, 96 * step, 120, 96);
  ground.rotateX(-Math.PI / 2);
  const vertices = ground.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    vertices.setY(i, getTerrainHeight(vertices.getX(i), vertices.getZ(i)));
  }
  ground.computeVertexNormals();
  const receiver = new THREE.Mesh(ground, new THREE.ShadowMaterial({
    color: 0x2e2a3b, opacity: 0.30, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
  }));
  receiver.name = 'Dune shadows';
  receiver.receiveShadow = true;
  receiver.raycast = () => {};
  scene.add(receiver);

  const uniforms = {
    uTime: { value: 0 }, uSunDir: { value: sunDir }, uSunColor: { value: sunColor },
    uSkyColor: { value: skyColor }, uFogColor: { value: fog.color },
    uFogDensity: { value: init.density }, uMist: { value: init.mist }
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vRay = position;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix)*position,1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: skyFragment
  }));
  sky.name = 'North Sea sky';
  sky.frustumCulled = false;
  sky.renderOrder = -1000;
  scene.add(sky);

  // Wheeling coastal gulls, wind-blown sand veils, twilight fireflies & daytime butterflies
  createSeabirds(scene, uniforms);
  createSandVeils(scene, uniforms);
  createTwilightFireflies(scene, uniforms);
  createCoastalButterflies(scene, uniforms);

  // Wrap a volume around the observer, fading the edges before each wrap.
  const grains = new Float32Array(680 * 3);
  for (let i = 0; i < grains.length; i++) grains[i] = Math.random();
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(grains, 3));
  const dust = new THREE.Points(dustGeometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying float vLight;
      void main() {
        float t = uTime * (0.65+position.z*0.35);
        vec3 span = vec3(46.0,10.0,46.0);
        vec3 drift = vec3(t*0.68,0.4*sin(t*0.8+position.x*50.0),0.23*t);
        vec3 offset = (fract(position+(drift-cameraPosition)/span)-0.5)*span;
        float d = max(length(offset),0.01);
        vLight = (1.0-smoothstep(9.0,22.0,d))*smoothstep(0.45,2.4,d)
          * (0.12+0.49*pow(max(dot(offset/d,uSunDir),0.0),4.0));
        gl_Position = projectionMatrix*viewMatrix*vec4(cameraPosition+offset,1.0);
        gl_PointSize = clamp((8.0+position.y*18.0)/d,1.0,5.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      varying float vLight;
      void main() {
        float a = 1.0-smoothstep(0.06,0.5,length(gl_PointCoord-0.5));
        gl_FragColor = vec4(pow(max(uSunColor, vec3(0.0)), vec3(2.2)) * 1.35, vLight*a);
      }
    `
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  const right = new THREE.Vector3(), up = new THREE.Vector3();
  const texel = 2 * half / sunLight.shadow.mapSize.x;
  function update(dt: number, time: number, focusPos: THREE.Vector3) {
    const target = moods[preset];
    const blend = 1 - Math.exp(-1.65 * Math.max(dt, 0));
    const ease = (a: number, b: number) => THREE.MathUtils.lerp(a, b, blend);
    sunDir.lerp(target.dir, blend).normalize();
    sunColor.lerp(target.sun, blend);
    skyColor.lerp(target.sky, blend);
    fog.color.lerp(target.fog, blend);
    baseFogDensity = ease(baseFogDensity, target.density);
    fog.density = baseFogDensity;
    uniforms.uTime.value = time;
    uniforms.uFogDensity.value = baseFogDensity;
    uniforms.uMist.value = ease(uniforms.uMist.value, target.mist);
    sunLight.color.copy(sunColor);
    sunLight.intensity = ease(sunLight.intensity, target.direct);
    hemisphere.color.copy(skyColor);
    hemisphere.intensity = ease(hemisphere.intensity, target.ambient);
    sky.position.copy(focusPos);

    // Quantise in light space to keep the shadow map stable during tracking.
    right.set(sunDir.z, 0, -sunDir.x).normalize();
    up.crossVectors(sunDir, right);
    const center = sunLight.target.position.copy(focusPos);
    for (const axis of [right, up]) {
      const along = focusPos.dot(axis);
      center.addScaledVector(axis, Math.round(along / texel) * texel - along);
    }
    sunLight.position.copy(center).addScaledVector(sunDir, 82);
  }
  update(0, 0, new THREE.Vector3(0, 4, 24));
  return {
    sunDir, sunColor, skyColor, fogColor: fog.color, sunLight,
    buildEnvironment,
    get fogDensity() { return baseFogDensity; },
    setPreset(next) {
      preset = next;
      if (boundRenderer) buildEnvironment(boundRenderer);
    },
    getPreset() { return preset; },
    setShadows(enabled) {
      sunLight.castShadow = receiver.visible = enabled;
      if (!enabled) {
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
    },
    update
  };
}
