import * as THREE from 'three';
import { createMeadowMask } from './meadow';

/**
 * Deterministic West Jutland coastal dunes heightfield.
 * Shared across terrain mesh, grass placement, thread draping, character grounding, and landmarks.
 *
 * Coordinate system:
 * - World spans roughly x in [-95, 95], z in [-95, 95]
 * - Ocean lies toward -Z (z < -29 is below sea level y = 0)
 * - Landmarks have gently sculpted flat clearings so architecture & machines sit naturally in the sand.
 */

export const SEA_LEVEL = 0.0;
export const WORLD_HALF_EXTENT = 105;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash2(x: number, z: number): number {
  const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.48;
  }
  return v;
}

export function getTerrainHeight(x: number, z: number): number {
  // Coastal slope: drops cleanly into the North Sea for z < -28
  const shoreMask = smoothstep(-34, -14, z);
  const deepSeaDrop = (1 - smoothstep(-58, -28, z)) * -3.6;

  // Rolling West Jutland dunes (organic wind-sculpted ridges)
  const macroDunes =
    Math.sin(x * 0.042 + z * 0.028) * 2.1 +
    Math.cos(x * 0.025 - z * 0.051 + 0.8) * 1.85 +
    fbm(x * 0.028 + 3.1, z * 0.028 - 1.7) * 3.4;

  // Fine wind-blown crests
  const mediumRipples = fbm(x * 0.085 - 4.2, z * 0.075 + 2.4) * 0.62;

  // Backcountry elevation rise as you go inland (+Z)
  const inlandRise = smoothstep(-10, 58, z) * 4.2;

  // Gentle amphitheatre valley in the center leading toward the sea arch
  const archCorridorDist = Math.abs(x - Math.sin(z * 0.07) * 2.2);
  const corridorCarve =
    (1 - smoothstep(1.8, 9.5, archCorridorDist)) *
    smoothstep(-22, -4, z) *
    (1 - smoothstep(14, 34, z)) *
    -1.25;

  let h = (2.6 + macroDunes + mediumRipples + inlandRise + corridorCarve) * shoreMask + deepSeaDrop;

  // Smooth beach incline right around the water's edge
  const beachBand = smoothstep(-34, -22, z) * (1 - smoothstep(-22, -12, z));
  h += beachBand * 0.45;

  // Flatten sculpted pads for landmarks so structures & machines embed seamlessly:
  // 1. Overlook crest at (0, 24)
  const dOverlook = Math.hypot(x - 0, z - 24);
  h = THREE.MathUtils.lerp(h, 4.35, (1 - smoothstep(4.5, 13.5, dOverlook)) * 0.72);

  // 2. Workshop ridge at (-28, -4)
  const dWorkshop = Math.hypot(x - -28, z - -4);
  h = THREE.MathUtils.lerp(h, 3.65, 1 - smoothstep(6.2, 15.0, dWorkshop));

  // 3. Projects / Arcade Monolith basin at (30, -2)
  const dProjects = Math.hypot(x - 30, z - -2);
  h = THREE.MathUtils.lerp(h, 3.1, 1 - smoothstep(6.5, 15.0, dProjects));

  // 4. The Loom amphitheatre at (2, -14)
  const dLoom = Math.hypot(x - 2, z - -14);
  h = THREE.MathUtils.lerp(h, 1.55, 1 - smoothstep(6.8, 14.5, dLoom));

  return h;
}

export function getTerrainNormal(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 0.25;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  out.set(hL - hR, 2 * e, hD - hU).normalize();
  return out;
}

/**
 * Finds where a ray meets the dunes by marching the heightfield instead of testing all
 * 105k terrain triangles. Close enough for hover effects; returns false on a miss.
 */
export function marchTerrain(ray: THREE.Ray, out: THREE.Vector3): boolean {
  let near = 0;
  let far = 0;
  for (let i = 0; i < 240; i++) {
    ray.at(far, out);
    if (Math.abs(out.x) > WORLD_HALF_EXTENT || Math.abs(out.z) > WORLD_HALF_EXTENT) return false;
    const clearance = out.y - getTerrainHeight(out.x, out.z);
    if (clearance <= 0) {
      for (let j = 0; j < 8; j++) {
        const mid = (near + far) * 0.5;
        ray.at(mid, out);
        if (out.y > getTerrainHeight(out.x, out.z)) near = mid;
        else far = mid;
      }
      ray.at(far, out);
      return true;
    }
    if (ray.direction.y >= 0 && out.y > 14) return false;
    near = far;
    far += Math.max(0.2, clearance * 0.6);
  }
  return false;
}

const TERRAIN_SEGMENTS = 230;

/**
 * GLSL shared by the sand and the grass, so blades take the light, ground colour and haze of the
 * dune they stand on.
 */
export const duneGlsl = /* glsl */ `
  const vec3 MID_SAND = vec3(0.80, 0.72, 0.58);
  const vec3 CREST_SAND = vec3(0.90, 0.84, 0.72);
  const vec3 MEADOW_GROUND = vec3(0.60, 0.53, 0.31);

  vec2 meadowUv(vec2 xz) {
    return xz / ${(WORLD_HALF_EXTENT * 2).toFixed(1)} + 0.5;
  }

  /** Grass thins out towards the wet beach. */
  float meadowDensity(float mask, float height) {
    return mask * smoothstep(0.75, 1.7, height);
  }

  vec3 duneLight(vec3 normal, vec3 sunDir, vec3 sunColor, vec3 skyColor) {
    float diffuse = clamp((dot(normal, sunDir) + 0.18) / 1.18, 0.0, 1.0);
    vec3 ambient = mix(vec3(0.32, 0.27, 0.23), skyColor * 0.72, normal.y * 0.5 + 0.5);
    return ambient * 0.65 + sunColor * diffuse * 1.15;
  }

  float duneFog(float dist, float density) {
    return clamp(1.0 - exp(-pow(dist * density, 1.85)), 0.0, 1.0);
  }
`;

export const MAX_FOOTPRINTS = 48;

/** Longest half-axis of a track mark (the tire ellipse in the terrain shader), in metres. */
const FOOTPRINT_REACH = 0.55;

export interface TerrainSystem {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  /** Terrain mesh as a texture: height, normal x, normal z. */
  heightMap: THREE.DataTexture;
  meadowMask: THREE.DataTexture;
  addFootprint: (x: number, z: number, heading: number, isBike?: boolean) => void;
  update: (
    time: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color,
    fogColor: THREE.Color,
    fogDensity: number
  ) => void;
}

export function createTerrain(): TerrainSystem {
  const size = WORLD_HALF_EXTENT * 2;
  const segs = TERRAIN_SEGMENTS;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getTerrainHeight(x, z));
  }
  geo.computeVertexNormals();

  const { toHalfFloat } = THREE.DataUtils;
  const normals = geo.attributes.normal;
  const heightData = new Uint16Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    heightData[i * 4] = toHalfFloat(pos.getY(i));
    heightData[i * 4 + 1] = toHalfFloat(normals.getX(i));
    heightData[i * 4 + 2] = toHalfFloat(normals.getZ(i));
  }
  const heightMap = new THREE.DataTexture(heightData, segs + 1, segs + 1, THREE.RGBAFormat, THREE.HalfFloatType);
  heightMap.minFilter = heightMap.magFilter = THREE.LinearFilter;
  heightMap.needsUpdate = true;
  const meadowMask = createMeadowMask();

  // Ring buffer of footprints: vec4(x, z, ageOrRadius, heading)
  const footprints: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_FOOTPRINTS; i++) {
    footprints.push(new THREE.Vector4(9999, 9999, 0, 0));
  }
  let fpCursor = 0;

  // Only prints still visible reach the shader, packed first, with a box around them so
  // sand pixels elsewhere skip the loop entirely
  const visibleFootprints = footprints.map((fp) => fp.clone());
  const footprintBounds = new THREE.Vector4();

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.3, -0.85).normalize() },
    uSunColor: { value: new THREE.Color('#ffd8a8') },
    uSkyColor: { value: new THREE.Color('#9bb9d4') },
    uFogColor: { value: new THREE.Color('#dfcdb8') },
    uFogDensity: { value: 0.0085 },
    uMeadow: { value: meadowMask },
    uFootprints: { value: visibleFootprints },
    uFootprintCount: { value: 0 },
    uFootprintBounds: { value: footprintBounds }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vHeight;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormal = normalize(mat3(modelMatrix) * normal);
        vHeight = wp.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform sampler2D uMeadow;
      uniform vec4 uFootprints[${MAX_FOOTPRINTS}];
      uniform int uFootprintCount;
      uniform vec4 uFootprintBounds; // minX, minZ, maxX, maxZ

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vHeight;

      ${duneGlsl}

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm2(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += a * noise(p);
          p = rot * p * 2.07 + vec2(17.3, 9.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        float dist = length(cameraPosition - vWorldPos);

        // Multi-scale wind-sculpted sand ripples with rotated FBM warps (kills diagonal striping)
        vec2 rotXZ = mat2(0.82, -0.57, 0.57, 0.82) * vWorldPos.xz;
        float warp1 = fbm2(vWorldPos.xz * 0.19) * 3.2;
        float warp2 = fbm2(rotXZ * 0.43 + vec2(5.7, -3.4)) * 1.45;
        float ripplePhase = vWorldPos.x * 1.85 + vWorldPos.z * 0.88 + warp1 + warp2;
        float ripplePhase2 = rotXZ.x * 3.25 + rotXZ.y * 0.55 + warp2 * 1.6 - warp1 * 0.55;
        float fineAtten = 1.0 - smoothstep(14.0, 52.0, dist);
        float rippleA = sin(ripplePhase * 2.75) * 0.5 + 0.5;
        float rippleB = sin(ripplePhase2 * 3.85) * 0.5 + 0.5;
        float ripple = mix(rippleA, rippleB, 0.34 * fineAtten);
        float rippleDeriv = cos(ripplePhase * 2.75) * 0.72 + cos(ripplePhase2 * 3.85) * 0.38 * fineAtten;

        // Micro grain noise
        float grain = noise(vWorldPos.xz * 18.0);
        vec2 sandCell = vWorldPos.xz * 96.0;
        vec2 cellFrac = fract(sandCell) - 0.5;
        float fineGrain = hash(floor(sandCell)) * smoothstep(0.42, 0.08, length(cellFrac));

        // Perturb normal subtly for wind ripples (fades near wet shore and distance)
        float dryMask = smoothstep(0.15, 1.45, vHeight);
        float rippleAmp = dryMask * mix(0.45, 1.0, fineAtten);
        vec3 rippleNormal = normalize(N + vec3(rippleDeriv * 0.08 * rippleAmp, 0.0, rippleDeriv * 0.04 * rippleAmp));

        // Animated receding swash wetness sheen along the wet shoreline (dryMask < 0.5)
        float shoreMask = 1.0 - smoothstep(0.0, 0.5, dryMask);
        float alongShore = noise(vec2(vWorldPos.x * 0.14, uTime * 0.08)) * 0.45 + sin(vWorldPos.x * 0.09 + 0.7) * 0.25;
        float swashCycle = sin(uTime * 0.72 - vHeight * 3.2 + alongShore * 2.1) * 0.5 + 0.5;
        float swashWet = shoreMask * (0.42 + 0.58 * smoothstep(0.16, 0.92, swashCycle));
        rippleNormal = normalize(mix(rippleNormal, N, swashWet * 0.65));

        // Dynamic footprint / tire track impressions
        float trackIndent = 0.0;
        bool nearTracks = uFootprintCount > 0 &&
          all(greaterThan(vWorldPos.xz, uFootprintBounds.xy)) &&
          all(lessThan(vWorldPos.xz, uFootprintBounds.zw));
        for (int i = 0; i < ${MAX_FOOTPRINTS}; i++) {
          if (!nearTracks || i >= uFootprintCount) break;
          vec4 fp = uFootprints[i];
          vec2 d = vWorldPos.xz - fp.xy;
          if (dot(d, d) < ${(FOOTPRINT_REACH * FOOTPRINT_REACH).toFixed(4)}) {
            float c = cos(fp.w);
            float s = sin(fp.w);
            vec2 local = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
            // Elongated footprint or tire track
            float rx = fp.z > 0.55 ? 0.14 : 0.20;
            float rz = fp.z > 0.55 ? 0.55 : 0.34;
            float distSq = (local.x * local.x) / (rx * rx) + (local.y * local.y) / (rz * rz);
            float strength = clamp(fp.z, 0.0, 1.0);
            float mark = smoothstep(1.0, 0.15, distSq) * strength;
            trackIndent = max(trackIndent, mark);
          }
        }

        // Base West Jutland pale golden-oat sand palette
        vec3 wetSand = vec3(0.45, 0.39, 0.31);
        vec3 duneShade = vec3(0.67, 0.58, 0.47);

        float crestFactor = smoothstep(1.2, 5.5, vHeight);
        vec3 albedo = mix(MID_SAND, CREST_SAND, crestFactor * 0.65);
        albedo = mix(albedo, duneShade, (1.0 - ripple) * 0.085 * rippleAmp);
        albedo *= 0.94 + grain * 0.11;
        albedo = mix(wetSand, albedo, dryMask);

        // Grass colours its own ground, and carries the meadow where single blades are too small to draw
        float meadow = meadowDensity(texture2D(uMeadow, meadowUv(vWorldPos.xz)).r, vHeight);
        albedo = mix(albedo, MEADOW_GROUND * (0.94 + grain * 0.11), meadow * mix(0.5, 0.85, smoothstep(18.0, 60.0, dist)));
        albedo = mix(albedo, wetSand * 0.78, swashWet * 0.32);

        // Darken tracks slightly like disturbed damp sand underneath
        albedo = mix(albedo, wetSand * 0.92, trackIndent * 0.42);
        rippleNormal = normalize(rippleNormal + vec3(0.0, 0.0, trackIndent * 0.22));

        float ndotl = dot(rippleNormal, L);

        // Grazing sunlight, animated wet shoreline sheen & quartz sand micro-glints
        vec3 H = normalize(L + V);
        float ndoth = max(dot(rippleNormal, H), 0.0);
        float ndotv = max(dot(rippleNormal, V), 0.0);
        float shoreFresnel = pow(1.0 - ndotv, 4.0);
        float wetGloss = (1.0 - dryMask) * (0.55 + 0.65 * swashWet);
        float wetSpec = pow(ndoth, mix(52.0, 108.0, swashWet)) * wetGloss * 0.68;
        vec3 shoreReflect = mix(uSkyColor * 0.88, uFogColor * 0.95 + uSunColor * 0.20, shoreFresnel);
        float sparkleFade = smoothstep(32.0, 2.5, dist);
        float sparkle = step(0.955, fineGrain) * pow(ndoth, 18.0) * dryMask * sparkleFade * 0.65;

        // Warm rim scatter on dune ridges
        float rim = pow(1.0 - ndotv, 3.2) * max(ndotl, 0.0) * 0.22;

        // Wrap-diffuse sun, cool Nordic sky + warm sand bounce
        vec3 color = albedo * duneLight(rippleNormal, L, uSunColor, uSkyColor);
        color += uSunColor * (wetSpec + sparkle + rim);
        color = mix(color, shoreReflect, clamp(shoreFresnel * shoreMask * (0.36 + 0.42 * swashWet), 0.0, 0.72));

        // Subtle coastal exponential-squared fog
        color = mix(color, uFogColor, duneFog(dist, uFogDensity));
        color = pow(max(color, vec3(0.0)), vec3(2.2));

        gl_FragColor = vec4(color, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;

  function addFootprint(x: number, z: number, heading: number, isBike = false) {
    footprints[fpCursor].set(x, z, isBike ? 0.72 : 0.48, heading);
    fpCursor = (fpCursor + 1) % MAX_FOOTPRINTS;
  }

  function update(
    time: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color,
    fogColor: THREE.Color,
    fogDensity: number
  ) {
    uniforms.uTime.value = time;
    uniforms.uSunDir.value.copy(sunDir);
    uniforms.uSunColor.value.copy(sunColor);
    uniforms.uSkyColor.value.copy(skyColor);
    uniforms.uFogColor.value.copy(fogColor);
    uniforms.uFogDensity.value = fogDensity;

    // Gentle wind erosion of older footprints
    for (let i = 0; i < MAX_FOOTPRINTS; i++) {
      if (footprints[i].z > 0.002) {
        footprints[i].z = Math.max(0, footprints[i].z - 0.00055);
      }
    }

    let count = 0;
    footprintBounds.set(Infinity, Infinity, -Infinity, -Infinity);
    for (const fp of footprints) {
      if (fp.z <= 0.01) continue;
      visibleFootprints[count++].copy(fp);
      footprintBounds.x = Math.min(footprintBounds.x, fp.x - FOOTPRINT_REACH);
      footprintBounds.y = Math.min(footprintBounds.y, fp.y - FOOTPRINT_REACH);
      footprintBounds.z = Math.max(footprintBounds.z, fp.x + FOOTPRINT_REACH);
      footprintBounds.w = Math.max(footprintBounds.w, fp.y + FOOTPRINT_REACH);
    }
    if (count === 0) footprintBounds.set(0, 0, 0, 0);
    uniforms.uFootprintCount.value = count;
  }

  return { mesh, material, heightMap, meadowMask, addFootprint, update };
}
