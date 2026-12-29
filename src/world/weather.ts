import * as THREE from 'three';
import { workshopLayout } from './magnusCharacter';
import { getTerrainHeight, getTerrainNormal, SEA_LEVEL } from './terrain';

export type WeatherMode = 'clear' | 'rain' | 'fog';

export interface WeatherSystem {
  setMode(mode: WeatherMode): void;
  getMode(): WeatherMode;
  getFogMultiplier(): number;
  update(
    dt: number,
    time: number,
    focusPos: THREE.Vector3,
    sunColor: THREE.Color,
    fogColor: THREE.Color
  ): void;
}

const DROP_COUNT = 1100;
const SPLASH_COUNT = 40;
const BANK_COUNT = 28;

const rainVertex = /* glsl */ `
  uniform vec3 uFocus;
  uniform float uTime;
  attribute vec4 aData;
  varying vec3 vWorld;
  varying vec2 vUV;
  varying float vFade;

  void main() {
    vec3 size = vec3(46.0, 22.0, 46.0);
    vec3 center = uFocus + vec3(0.0, 6.0, 0.0);
    vec3 wind = vec3(0.16, -1.0, 0.23);
    vec3 drift = wind * (uTime * mix(10.5, 15.0, aData.w));
    // Wrap the drop's midpoint, never its individual corners. World-space
    // motion stays independent of walking, cycling and camera movement.
    vec3 offset = mod(aData.xyz * size + drift - center + 0.5 * size, size) - 0.5 * size;
    vec3 edge = 0.5 * size - abs(offset);
    vFade = smoothstep(0.0, 3.0, min(edge.x, edge.z)) * smoothstep(0.0, 1.4, edge.y);
    vec3 drop = center + offset;
    float dist = length(cameraPosition - drop);
    vFade *= smoothstep(0.65, 2.4, dist) * mix(0.48, 1.0, aData.w);
    vec3 side = cross(wind, cameraPosition - drop);
    side *= inversesqrt(max(dot(side, side), 0.00001));
    float width = clamp(dist * 0.0016, 0.012, 0.034);
    vWorld = drop + side * position.x * width - wind * position.y * mix(0.25, 0.54, aData.w);
    vUV = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const rainFragment = /* glsl */ `
  uniform float uRain;
  uniform vec3 uSunColor, uFogColor;
  uniform mat4 uWorkshopInverse;
  uniform vec3 uShelter;
  varying vec3 vWorld;
  varying vec2 vUV;
  varying float vFade;

  void main() {
    vec3 local = (uWorkshopInverse * vec4(vWorld, 1.0)).xyz;
    if (local.y < 3.4 && abs(local.x) < uShelter.x &&
        local.z >= uShelter.y && local.z <= uShelter.z) discard;
    vec3 color = mix(vec3(0.62, 0.76, 0.92), uFogColor, 0.54);
    #ifdef SPLASH
      float radius = length(vUV - 0.5) * 2.0;
      float band = abs(radius - 0.77);
      float alpha = (1.0 - smoothstep(0.025, 0.19, band)) * 0.46;
      color += uSunColor * 0.44;
    #else
      float edge = 1.0 - smoothstep(0.04, 0.5, abs(vUV.x - 0.5));
      float taper = smoothstep(0.0, 0.16, vUV.y) * (1.0 - smoothstep(0.16, 1.0, vUV.y));
      float glint = exp(-90.0 * (vUV.y - 0.23) * (vUV.y - 0.23));
      float alpha = edge * taper * (0.44 + glint * 0.28);
      color += uSunColor * (0.19 + glint * 0.43);
    #endif
    gl_FragColor = vec4(pow(max(color, vec3(0.0)), vec3(2.2)), alpha * vFade * uRain);
  }
`;

const splashVertex = /* glsl */ `
  uniform float uTime, uSeaLevel;
  attribute vec4 aData;
  attribute vec2 aSlope;
  varying vec3 vWorld;
  varying vec2 vUV;
  varying float vFade;

  // Match the four swells in ocean.ts so the rings ride the water at the shore.
  vec3 swell(vec2 p, vec2 heading, float wavelength, float height, float steepness) {
    vec2 d = normalize(heading);
    float k = 6.2831853 / wavelength;
    float phase = k * dot(d, p) - sqrt(9.81 * k) * uTime;
    vec2 drift = d * steepness * cos(phase);
    return height * vec3(drift.x, sin(phase), drift.y);
  }

  void main() {
    float age = aData.w;
    vec2 delta = position.xy * mix(0.055, 0.49, 1.0 - (1.0 - age) * (1.0 - age));
    vec2 p = aData.xz + delta;
    float bed = aData.y + dot(aSlope, delta);
    vWorld = vec3(p.x, bed, p.y);
    if (bed < uSeaLevel + 0.16 && p.y < -15.0) {
      float shoal = smoothstep(-0.15, 1.9, uSeaLevel - bed);
      vec3 wave = swell(p, vec2(0.19, 1.0), 12.8, 0.055 + 0.29 * shoal, 0.78)
                + swell(p, vec2(-0.34, 1.0), 6.2, 0.045 + 0.13 * shoal, 0.71)
                + swell(p, vec2(0.7, 1.0), 3.35, 0.024 + 0.046 * shoal, 0.68)
                + swell(p, vec2(-0.18, 1.0), 2.1, 0.021 + 0.02 * shoal, 0.62);
      if (uSeaLevel + wave.y > bed) vWorld = vec3(p.x, uSeaLevel, p.y) + wave;
    }
    vWorld.y += 0.028;
    vFade = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.12, 1.0, age));
    vUV = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const mistVertex = /* glsl */ `
  attribute vec4 aData;
  uniform vec3 uFocus;
  varying vec2 vUV;
  varying float vSeed, vFade;

  void main() {
    vSeed = aData.w;
    vec2 size = vec2(mix(23.0, 44.0, vSeed), mix(3.2, 6.3, fract(vSeed * 7.3)));
    vec4 eye = viewMatrix * vec4(aData.xyz, 1.0);
    eye.xy += position.xy * size;
    vec2 edge = abs(aData.xz - uFocus.xz) / vec2(65.0, 56.0);
    vFade = (1.0 - smoothstep(0.76, 1.0, max(edge.x, edge.y))) * smoothstep(2.0, 12.0, -eye.z);
    vUV = uv;
    gl_Position = projectionMatrix * eye;
  }
`;

const mistFragment = /* glsl */ `
  uniform float uTime, uFog;
  uniform vec3 uSunColor, uFogColor;
  varying vec2 vUV;
  varying float vSeed, vFade;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }
  float fbm(vec2 p) {
    float n = 0.0, weight = 0.52;
    for (int i = 0; i < 4; i++) {
      n += weight * noise(p);
      p = mat2(1.78, 0.98, -0.98, 1.78) * p + 7.1;
      weight *= 0.5;
    }
    return n;
  }
  void main() {
    vec2 q = vUV * 2.0 - 1.0;
    float feather = 1.0 - smoothstep(0.04, 1.0, dot(q, q));
    vec2 p = vUV * vec2(5.8, 2.2) + vSeed * 43.0 - uTime * vec2(0.041, 0.016);
    float density = smoothstep(0.12, 0.82, fbm(p));
    vec3 color = mix(uFogColor, vec3(0.79, 0.87, 0.92), 0.24) + 0.075 * uSunColor;
    float alpha = uFog * vFade * feather * density * 0.37;
    gl_FragColor = vec4(pow(max(color, vec3(0.0)), vec3(2.2)), alpha);
  }
`;

export function createWeather(scene: THREE.Scene): WeatherSystem {
  let mode: WeatherMode = 'clear';
  const { x, z, yaw, halfWidth, back, front } = workshopLayout;
  const workshop = new THREE.Matrix4().makeRotationY(yaw);
  workshop.setPosition(x, getTerrainHeight(x, z), z);
  const uniforms = {
    uWorkshopInverse: { value: workshop.invert() },
    uShelter: { value: new THREE.Vector3(halfWidth + 0.1, back - 0.1, front + 0.1) },
    uSeaLevel: { value: SEA_LEVEL },
    uRain: { value: 0 },
    uFog: { value: 0 },
    uTime: { value: 0 },
    uFocus: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() }
  };

  const plane = new THREE.PlaneGeometry();
  function layer(name: string, count: number, vertexShader: string, fragmentShader: string, splash = false) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.attributes.position);
    geometry.setAttribute('uv', plane.attributes.uv);
    geometry.instanceCount = count;
    const data = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    geometry.setAttribute('aData', data);
    const material = new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader,
      defines: splash ? { SPLASH: 1 } : {},
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.raycast = () => {};
    scene.add(mesh);
    return { mesh, data };
  }

  const rain = layer('North Sea rain', DROP_COUNT, rainVertex, rainFragment);
  const splashes = layer('Rain ripples', SPLASH_COUNT, splashVertex, rainFragment, true);
  const mist = layer('Coastal haar', BANK_COUNT, mistVertex, mistFragment);
  for (let i = 0; i < DROP_COUNT; i++) {
    rain.data.setXYZW(i, Math.random(), Math.random(), Math.random(), Math.random());
  }

  const slopes = new THREE.InstancedBufferAttribute(new Float32Array(SPLASH_COUNT * 2), 2);
  splashes.mesh.geometry.setAttribute('aSlope', slopes);
  splashes.data.setUsage(THREE.DynamicDrawUsage);
  mist.data.setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.Vector3();
  const cycles = new Int32Array(SPLASH_COUNT).fill(-1);

  function updateSplashes(time: number, focus: THREE.Vector3) {
    // Anchor each impact to the surface until its ring has completely faded.
    for (let i = 0; i < SPLASH_COUNT; i++) {
      const t = time * (1.55 + 0.13 * (i % 5)) + i / SPLASH_COUNT;
      const cycle = Math.floor(t);
      if (cycles[i] !== cycle) {
        cycles[i] = cycle;
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * 10;
        const sx = focus.x + Math.cos(angle) * radius;
        const sz = focus.z + Math.sin(angle) * radius;
        splashes.data.setXYZ(i, sx, getTerrainHeight(sx, sz), sz);
        getTerrainNormal(sx, sz, normal);
        slopes.setXY(i, -normal.x / normal.y, -normal.z / normal.y);
        slopes.needsUpdate = true;
      }
      splashes.data.setW(i, t - cycle);
    }
    splashes.data.needsUpdate = true;
  }

  const banks = Array.from({ length: BANK_COUNT }, (_, i) => ({
    x: ((i % 7) + Math.random()) * 130 / 7,
    z: (Math.floor(i / 7) + Math.random()) * 28,
    height: 0.4 + Math.random() * 2.4,
    seed: Math.random()
  }));

  function updateMist(time: number, focus: THREE.Vector3) {
    for (let i = 0; i < banks.length; i++) {
      const bank = banks[i];
      const drift = time * (0.29 + bank.seed * 0.24);
      const bx = focus.x + THREE.MathUtils.euclideanModulo(bank.x + drift * 0.32 - focus.x, 130) - 65;
      const bz = focus.z + THREE.MathUtils.euclideanModulo(bank.z + drift - focus.z, 112) - 56;
      const surface = Math.max(SEA_LEVEL, getTerrainHeight(bx, bz));
      mist.data.setXYZW(i, bx, surface + bank.height, bz, bank.seed);
    }
    mist.data.needsUpdate = true;
  }

  function fade(value: number, active: boolean, dt: number) {
    const target = active ? 1 : 0;
    const next = THREE.MathUtils.damp(value, target, 1.9, dt);
    return Math.abs(next - target) < 0.001 ? target : next;
  }

  return {
    setMode(next) { mode = next; },
    getMode: () => mode,
    getFogMultiplier: () => 1 + 0.38 * uniforms.uRain.value + 1.15 * uniforms.uFog.value,
    update(dt, time, focusPos, sunColor, fogColor) {
      uniforms.uRain.value = fade(uniforms.uRain.value, mode === 'rain', dt);
      uniforms.uFog.value = fade(uniforms.uFog.value, mode === 'fog', dt);
      rain.mesh.visible = splashes.mesh.visible = uniforms.uRain.value > 0;
      mist.mesh.visible = uniforms.uFog.value > 0;
      if (!rain.mesh.visible && !mist.mesh.visible) return;

      uniforms.uTime.value = time;
      uniforms.uFocus.value.copy(focusPos);
      uniforms.uSunColor.value.copy(sunColor);
      uniforms.uFogColor.value.copy(fogColor);
      if (rain.mesh.visible) updateSplashes(time, focusPos);
      if (mist.mesh.visible) updateMist(time, focusPos);
    }
  };
}
