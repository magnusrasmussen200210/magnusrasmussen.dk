import * as THREE from 'three';
import { duneGlsl, type TerrainSystem } from './terrain';

export interface GrassSystem {
  update(time: number, playerPos: THREE.Vector3, pointerWorldPos: THREE.Vector3,
    sunDir: THREE.Vector3, sunColor: THREE.Color, skyColor: THREE.Color,
    fogColor: THREE.Color, fogDensity: number): void;
  /** Share of the blades to draw, 0 to 1. */
  setDensity(share: number): void;
}

interface GrassLayer {
  name: string;
  /** Side of the square that is repeated across the dunes and drawn only in front of the camera. */
  patch: number;
  /** How far ahead of the camera the drawn square is centred. */
  ahead: number;
  /** Closer than this the layer hands over to the finer one. */
  from: number;
  blades: number;
  bladesPerTuft: number;
  width: number;
  /** Joints along the blade; fewer for grass seen from afar. */
  joints: number;
}

// Blades go where the camera looks: fine up close, then broader and fewer.
const LAYERS: readonly GrassLayer[] = [
  { name: 'Marehalm nær', patch: 26, ahead: 11, from: 0, blades: 26000, bladesPerTuft: 18, width: 0.014, joints: 2 },
  { name: 'Marehalm mellem', patch: 60, ahead: 28, from: 9, blades: 28000, bladesPerTuft: 14, width: 0.026, joints: 1 },
  { name: 'Marehalm fjern', patch: 124, ahead: 60, from: 30, blades: 20000, bladesPerTuft: 8, width: 0.07, joints: 0 }
];

/** One blade: x is the side of the blade, y the distance from the root as a fraction. */
function bladeGeometry(joints: number): THREE.InstancedBufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= joints; i++) {
    const t = i / (joints + 1);
    // Slim at the root, widest a little way up, then a long point
    const half = i === 0 && joints > 0 ? 0.55 : 1 - Math.pow(t, 1.7) * 0.85;
    positions.push(-half, t, 0, half, t, 0);
    const a = i * 2;
    if (i < joints) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    else index.push(a, a + 1, a + 2);
  }
  positions.push(0, 1, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(index);
  return geo;
}

function plantLayer(layer: GrassLayer, random: () => number): THREE.InstancedBufferGeometry {
  const geo = bladeGeometry(layer.joints);
  const roots = new Float32Array(layer.blades * 4);
  const shapes = new Float32Array(layer.blades * 4);
  let tuftX = 0, tuftZ = 0, tuftSeed = 0, tuftRadius = 0;
  for (let i = 0; i < layer.blades; i++) {
    if (i % layer.bladesPerTuft === 0) {
      tuftX = random() * layer.patch;
      tuftZ = random() * layer.patch;
      tuftSeed = random();
      tuftRadius = 0.16 + random() * 0.4;
    }
    const angle = random() * Math.PI * 2, r = Math.sqrt(random());
    // Blades fan outwards from the middle of their tuft
    roots.set([tuftX + Math.cos(angle) * r * tuftRadius, tuftZ + Math.sin(angle) * r * tuftRadius,
               tuftSeed, r], i * 4);
    shapes.set([angle + (random() - 0.5) * 1.3, 0.42 + random() * 0.5,
                layer.width * (0.7 + random() * 0.6), random()], i * 4);
  }
  geo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(roots, 4));
  geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(shapes, 4));
  geo.instanceCount = layer.blades;
  return geo;
}

const vertexShader = /* glsl */ `
  attribute vec4 aRoot;  // x, z inside the patch, tuft seed, distance from tuft middle
  attribute vec4 aShape; // facing, height, half width, blade seed
  uniform sampler2D uHeightMap, uMeadow;
  uniform float uTime, uFogDensity, uPatch, uAhead, uFrom;
  uniform vec3 uPlayerPos, uPointerPos, uSunDir, uSunColor, uSkyColor, uFogColor;
  varying vec3 vColor;

  ${duneGlsl}

  vec2 part(vec2 d, float radius) {
    float r = length(d);
    return (1.0 - smoothstep(0.0, radius, r)) * d / max(0.08, r);
  }

  void main() {
    // The same patch repeats across the dunes; every blade picks the copy in front of the camera,
    // so blades stay put in the world while the drawn square follows the view.
    vec3 camFwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec2 center = cameraPosition.xz + camFwd.xz * uAhead;
    vec2 p = aRoot.xy + uPatch * floor((center - aRoot.xy) / uPatch + 0.5);
    float inWorld = 1.0 - step(103.0, max(abs(p.x), abs(p.y)));
    vec2 edge = abs(p - center) / (uPatch * 0.5);
    float grow = inWorld * (1.0 - smoothstep(0.8, 1.0, max(edge.x, edge.y)));

    vec2 uv = meadowUv(p);
    vec3 ground = texture2D(uHeightMap, (uv * 230.0 + 0.5) / 231.0).xyz;

    // Most of the patch is off screen: drop those blades before the real work
    vec4 clip = projectionMatrix * viewMatrix * vec4(p.x, ground.x + 0.4, p.y, 1.0);
    float margin = clip.w + 1.6;
    if (grow < 0.12 || clip.w < 0.0 || abs(clip.x) > margin || abs(clip.y) > margin * 1.1) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    vec3 normal = vec3(ground.y, sqrt(max(0.0, 1.0 - dot(ground.yz, ground.yz))), ground.z);
    float density = meadowDensity(texture2D(uMeadow, uv).r, ground.x);
    // Whole tufts come and go, and the ones on the fringe stay short
    grow *= smoothstep(aRoot.z * 0.92, aRoot.z * 0.92 + 0.22, density);

    vec3 root = vec3(p.x, ground.x - 0.03, p.y);
    vec3 toRoot = root - cameraPosition;
    float dist = length(toRoot);
    grow *= smoothstep(uFrom * 0.7, uFrom * 1.3 + 0.01, dist);

    // Collapse blades near the lens and along the near view ray so none stab through the camera
    float rayT = clamp(dot(toRoot, camFwd), 0.0, 3.0);
    float rayDist = length(root - (cameraPosition + camFwd * rayT));
    grow *= smoothstep(1.2, 2.75, length(toRoot.xz)) * smoothstep(0.45, 1.45, rayDist);

    if (grow < 0.12) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }

    float t = position.y, seed = aShape.w;
    vec2 face = vec2(cos(aShape.x), sin(aShape.x));

    // Long gusts roll in from the sea and lean whole stands over together
    vec2 windDir = vec2(0.89, 0.41);
    float roll = dot(p, windDir);
    float gust = sin(roll * 0.33 - uTime * 1.25 + 1.3 * sin(p.y * 0.17 + uTime * 0.21));
    gust = 0.5 + 0.5 * gust + 0.22 * sin(roll * 0.95 - uTime * 2.6 + p.y * 0.4);
    float flutter = sin(seed * 37.0 + uTime * 4.6) * 0.045;
    vec2 wind = windDir * (0.12 + gust * 0.34 + flutter);

    vec2 touch = part(p - uPlayerPos.xz, 1.35) * 1.5;
    float ripple = sin(length(p - uPointerPos.xz) * 5.3 - uTime * 4.8);
    touch += part(p - uPointerPos.xz, 2.4) * (0.39 + 0.15 * ripple);
    touch += part(p - cameraPosition.xz, 2.6) * 1.45;

    vec2 bend = face * (0.1 + aRoot.w * 0.34 + seed * 0.16) + wind + touch;
    vec3 axis = normalize(vec3(t * bend.x, 1.0, t * bend.y));
    float height = aShape.y * grow * (0.75 + 0.35 * density);
    vec3 world = root + t * height * axis;

    // Never thinner than about a pixel: thin blades shimmer and look like noise
    float pixel = dist * 0.00105;
    float halfWidth = max(aShape.z, pixel) * smoothstep(0.1, 0.6, grow);
    vec3 view = normalize(cameraPosition - world);
    vec2 side = normalize(mix(vec2(-face.y, face.x), vec2(-view.z, view.x), 0.55) + 1e-4);
    world.xz += side * halfWidth * position.x;

    // Lit by the dune underneath, so a hillside reads as one surface instead of many loose straws
    vec3 light = duneLight(normalize(normal + vec3(face.x, 0.0, face.y) * 0.22 * t), uSunDir, uSunColor, uSkyColor);
    vec3 sand = mix(MID_SAND, CREST_SAND, smoothstep(1.2, 5.5, ground.x) * 0.65);
    vec3 rootColor = mix(sand, MEADOW_GROUND, density * 0.5) * 0.93;

    float field = 0.5 + 0.5 * sin(p.x * 0.19 + 1.7 * sin(p.y * 0.13)) * cos(p.y * 0.23 - p.x * 0.07);
    vec3 straw = mix(vec3(0.60, 0.61, 0.30), vec3(0.88, 0.74, 0.40), field * 0.75 + seed * 0.25);
    vec3 albedo = mix(rootColor, straw, smoothstep(0.02, 0.62, t));
    // Marram blades are folded lengthwise: one half catches a little more light
    albedo *= 0.95 + 0.1 * seed + 0.09 * position.x * t;

    // Low sun shines through the upper half, and more so where a gust lays the grass over
    float back = pow(max(0.0, dot(-view, uSunDir)), 4.0);
    vec3 glow = uSunColor * vec3(1.0, 0.86, 0.5) * t * t * (0.12 + 0.95 * back + (0.08 + 0.3 * back) * gust);

    vec3 color = mix(albedo * light + glow, uFogColor, duneFog(dist, uFogDensity));
    vColor = pow(max(color, vec3(0.0)), vec3(2.2));
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  void main() {
    gl_FragColor = vec4(vColor, 1.0);
  }
`;

export function createGrass(scene: THREE.Scene, terrain: TerrainSystem): GrassSystem {
  const uniforms = {
    uHeightMap: { value: terrain.heightMap }, uMeadow: { value: terrain.meadowMask },
    uTime: { value: 0 }, uPlayerPos: { value: new THREE.Vector3() },
    uPointerPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() }, uSkyColor: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.0085 }
  };
  let seed = 1732;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  const meshes = LAYERS.map((layer) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uPatch: { value: layer.patch }, uAhead: { value: layer.ahead }, uFrom: { value: layer.from } },
      side: THREE.DoubleSide, vertexShader, fragmentShader
    });
    const mesh = new THREE.Mesh(plantLayer(layer, random), material);
    mesh.name = layer.name;
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    scene.add(mesh);
    return mesh;
  });

  return {
    update(time, playerPos, pointerWorldPos, sunDir, sunColor, skyColor, fogColor, fogDensity) {
      uniforms.uTime.value = time;
      uniforms.uPlayerPos.value.copy(playerPos);
      uniforms.uPointerPos.value.copy(pointerWorldPos);
      uniforms.uSunDir.value.copy(sunDir);
      uniforms.uSunColor.value.copy(sunColor);
      uniforms.uSkyColor.value.copy(skyColor);
      uniforms.uFogColor.value.copy(fogColor);
      uniforms.uFogDensity.value = fogDensity;
    },
    setDensity(share) {
      meshes.forEach((mesh, i) => {
        mesh.geometry.instanceCount = Math.round(LAYERS[i].blades * share);
      });
    }
  };
}
