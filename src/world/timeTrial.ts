import * as THREE from 'three';
import type { TimeTrialState } from '../types';
import { getTerrainHeight, getTerrainNormal } from './terrain';
import type { MagnusController } from './magnusCharacter';

export interface TimeTrialCallbacks {
  onStart: () => void;
  onGate: (gateIndex: number, total: number, splitDelta: number | null) => void;
  onFinish: (elapsedSec: number, isNewBest: boolean, beatTarget: boolean) => void;
  onCancel: () => void;
}

export interface TimeTrialSystem {
  group: THREE.Group;
  getState(): TimeTrialState;
  cancel(): void;
  update(
    dt: number,
    time: number,
    magnus: MagnusController,
    callbacks: TimeTrialCallbacks
  ): TimeTrialState;
}

interface GateSpec {
  name: string;
  x: number;
  z: number;
}

interface GateVisual {
  root: THREE.Group;
  ribbon: THREE.Mesh;
  chevronGroup: THREE.Group;
  postMeshes: THREE.Mesh[];
  chevronMeshes: THREE.Mesh[];
  ribbonBaseY: Float32Array;
  ribbonMatActive: THREE.MeshStandardMaterial;
  ribbonMatGhost: THREE.MeshStandardMaterial;
  brassMatActive: THREE.MeshStandardMaterial;
  brassMatGhost: THREE.MeshStandardMaterial;
  chevronMatActive: THREE.MeshBasicMaterial;
  chevronMatGhost: THREE.MeshBasicMaterial;
  mode: 'hidden' | 'active' | 'preview';
}

interface GhostSample {
  t: number;
  x: number;
  y: number;
  z: number;
  h: number;
}

interface GhostVisual {
  root: THREE.Group;
  rig: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  trailRing: THREE.Mesh;
  groundRing: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  discMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
}

interface BoostPadSpec {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
}

interface BoostPadVisual {
  spec: BoostPadSpec;
  root: THREE.Group;
  railMat: THREE.MeshStandardMaterial;
  chevronMats: THREE.MeshStandardMaterial[];
  cooldown: number;
  flare: number;
}

interface GuidanceRibbonVisual {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
}

const STORAGE_KEY = 'rt_tt_best_sec';
const GHOST_STORAGE_KEY = 'rt_tt_ghost_v1';
const GHOST_SAMPLE_INTERVAL = 0.1; // ~10Hz
const MAX_GHOST_SAMPLES = 2400;
const TARGET_SEC = 20.0; // "9:56 Ironman Pace"
const ARCH_Z = 16.0;
const ARCH_HALF_WIDTH = 3.8;
const START_MIN_SPEED = 4.0;
const GATE_HALF_WIDTH = 3.05;
const GATE_PASS_RADIUS = 3.85;
const BOOST_PAD_RADIUS = 2.45;
const BOOST_PAD_DURATION = 0.5;
const POST_HEIGHT = 3.25;

const GATES: GateSpec[] = [
  { name: 'Junction Ridge', x: 0, z: 5 },
  { name: 'West Dune Crest', x: -15, z: 3 },
  { name: 'Shoreline Straight', x: -5, z: -18 },
  { name: 'Loom Apex', x: 15, z: -12 },
  { name: 'Finish Arch', x: 0, z: 16 },
];

// Two subtle wind-crest boost strips along Gate 1→2 and Gate 2→3
const BOOST_PADS: BoostPadSpec[] = [
  {
    x: (GATES[0].x + GATES[1].x) * 0.5,
    z: (GATES[0].z + GATES[1].z) * 0.5,
    dirX: GATES[1].x - GATES[0].x,
    dirZ: GATES[1].z - GATES[0].z,
  },
  {
    x: (GATES[1].x + GATES[2].x) * 0.5,
    z: (GATES[1].z + GATES[2].z) * 0.5,
    dirX: GATES[2].x - GATES[1].x,
    dirZ: GATES[2].z - GATES[1].z,
  },
];

// Cumulative distance fractions along the 5-gate coastal loop for live split deltas
const SPLIT_FRACTIONS: number[] = (() => {
  const waypoints = [{ x: 0, z: ARCH_Z }, ...GATES];
  const cum: number[] = [];
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    total += Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].z - waypoints[i - 1].z);
    cum.push(total);
  }
  return cum.map((d) => d / Math.max(total, 1));
})();

function readStoredBest(): number | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredBest(sec: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, sec.toFixed(2));
  } catch {
    // Ignore storage failures in restricted browsing contexts
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function readStoredGhost(): GhostSample[] | null {
  try {
    const raw = window.localStorage.getItem(GHOST_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 2) return null;
    const clean: GhostSample[] = [];
    for (const item of parsed) {
      if (
        typeof item === 'object' &&
        item !== null &&
        typeof (item as GhostSample).t === 'number' &&
        typeof (item as GhostSample).x === 'number' &&
        typeof (item as GhostSample).y === 'number' &&
        typeof (item as GhostSample).z === 'number' &&
        typeof (item as GhostSample).h === 'number' &&
        Number.isFinite((item as GhostSample).t) &&
        Number.isFinite((item as GhostSample).x) &&
        Number.isFinite((item as GhostSample).y) &&
        Number.isFinite((item as GhostSample).z) &&
        Number.isFinite((item as GhostSample).h)
      ) {
        clean.push({
          t: (item as GhostSample).t,
          x: (item as GhostSample).x,
          y: (item as GhostSample).y,
          z: (item as GhostSample).z,
          h: (item as GhostSample).h,
        });
      }
    }
    return clean.length >= 2 ? clean : null;
  } catch {
    return null;
  }
}

function writeStoredGhost(samples: GhostSample[]): void {
  try {
    window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(samples));
  } catch {
    // Ignore quota or storage failures in restricted browsing contexts
  }
}

function buildGhostRider(): GhostVisual {
  const root = new THREE.Group();
  root.name = 'RedThreadTT · Personal Best Ghost';
  root.visible = false;

  const rig = new THREE.Group();
  root.add(rig);

  // Translucent golden-crimson holographic materials
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ffbe66',
    emissive: new THREE.Color('#ff6a2b'),
    emissiveIntensity: 1.25,
    roughness: 0.25,
    metalness: 0.35,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: '#ffd98a',
    emissive: new THREE.Color('#ff3d24'),
    emissiveIntensity: 1.45,
    roughness: 0.2,
    metalness: 0.55,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
  });

  const discMat = new THREE.MeshBasicMaterial({
    color: '#ffaa44',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#ffd06b',
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const addTube = (parent: THREE.Object3D, pts: [number, number, number][], r: number, mat: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length === 2 ? 4 : 12, r, 8, false), mat);
    parent.add(m);
    return m;
  };

  // Wheels oriented in YZ plane so local +Z is forward (matches heading = atan2(dx, dz))
  const makeWheel = (zPos: number, solidDisc: boolean) => {
    const wg = new THREE.Group();
    wg.position.set(0, 0.345, zPos);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.028, 10, 36), accentMat);
    rim.rotation.y = Math.PI / 2;
    wg.add(rim);
    if (solidDisc) {
      // Glowing aero rear disc wheel
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.022, 32), discMat);
      disc.rotation.z = Math.PI / 2;
      wg.add(disc);
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.009, 8, 28), ringMat);
      innerRing.rotation.y = Math.PI / 2;
      wg.add(innerRing);
    } else {
      // Deep-section aero front rim + clean 3-blade trispoke hologram
      const inner = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.014, 8, 32), discMat);
      inner.rotation.y = Math.PI / 2;
      wg.add(inner);
      for (let i = 0; i < 3; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.28, 0.03), bodyMat);
        const a = (i * Math.PI * 2) / 3;
        spoke.position.set(0, Math.sin(a) * 0.14, Math.cos(a) * 0.14);
        spoke.rotation.x = -a + Math.PI / 2;
        wg.add(spoke);
      }
    }
    rig.add(wg);
    return wg;
  };

  const rearWheel = makeWheel(-0.52, true);
  const frontWheel = makeWheel(0.52, false);

  // Minimalist aero TT bike frame silhouette
  addTube(rig, [[0, 0.34, -0.52], [0, 0.32, -0.02], [0, 0.86, 0.42]], 0.024, accentMat); // chainstay + downtube
  addTube(rig, [[0, 0.32, -0.02], [0, 0.96, -0.18], [0, 0.88, 0.42]], 0.022, accentMat); // seat tube + top tube
  addTube(rig, [[0, 0.34, -0.52], [0, 0.88, -0.16]], 0.016, accentMat); // seatstay
  addTube(rig, [[0, 0.34, 0.52], [0, 0.92, 0.42]], 0.02, accentMat); // aero fork
  // Twin aero-bar extensions reaching forward into the wind
  for (const s of [-1, 1]) {
    addTube(rig, [[s * 0.075, 0.95, 0.38], [s * 0.055, 0.98, 0.68]], 0.013, accentMat);
  }

  // Streamlined minimalist aero cyclist tucked low in TT position
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.42, 8, 16), bodyMat);
  torso.position.set(0, 1.18, 0.08);
  torso.rotation.x = Math.PI * 0.39;
  torso.scale.set(1.08, 1.0, 0.78);
  rig.add(torso);

  // Aero teardrop TT helmet + head silhouette
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), accentMat);
  helmet.position.set(0, 1.29, 0.38);
  helmet.scale.set(0.84, 0.86, 1.48);
  helmet.rotation.x = 0.22;
  rig.add(helmet);

  // Shoulders & tucked aero forearms + dynamic cyclist legs
  for (const s of [-1, 1]) {
    addTube(
      rig,
      [
        [s * 0.14, 1.22, 0.28],
        [s * 0.11, 0.99, 0.37],
        [s * 0.06, 0.99, 0.63],
      ],
      0.038,
      bodyMat
    );
    const kneeZ = s > 0 ? 0.12 : 0.02;
    const kneeY = s > 0 ? 0.74 : 0.62;
    const footZ = s > 0 ? 0.06 : -0.08;
    const footY = s > 0 ? 0.42 : 0.26;
    addTube(
      rig,
      [
        [s * 0.095, 1.04, -0.14],
        [s * 0.1, kneeY, kneeZ],
        [s * 0.08, footY, footZ],
      ],
      0.048,
      bodyMat
    );
  }

  // Soft trailing golden wake ring floating behind the rear disc wheel
  const trailRing = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.016, 10, 40), ringMat);
  trailRing.position.set(0, 0.68, -0.96);
  rig.add(trailRing);

  // Soft golden ground halo ring gliding beneath the ghost bike
  const groundRingGeo = new THREE.RingGeometry(0.56, 0.74, 40);
  groundRingGeo.rotateX(-Math.PI / 2);
  const groundRing = new THREE.Mesh(groundRingGeo, ringMat);
  groundRing.position.y = 0.06;
  rig.add(groundRing);

  return {
    root,
    rig,
    frontWheel,
    rearWheel,
    trailRing,
    groundRing,
    bodyMat,
    accentMat,
    discMat,
    ringMat,
  };
}

function buildBoostPad(spec: BoostPadSpec, index: number): BoostPadVisual {
  const root = new THREE.Group();
  root.name = `RedThreadTT · Wind-Crest Boost ${index + 1}`;
  root.visible = false;

  const groundY = getTerrainHeight(spec.x, spec.z);
  root.position.set(spec.x, groundY + 0.045, spec.z);

  // Align flush with local dune slope along the gate-to-gate travel vector
  const up = getTerrainNormal(spec.x, spec.z, new THREE.Vector3());
  const rawForward = new THREE.Vector3(spec.dirX, 0, spec.dirZ).normalize();
  const forward = rawForward.clone().addScaledVector(up, -rawForward.dot(up)).normalize();
  const right = new THREE.Vector3().crossVectors(up, forward).normalize();
  const basis = new THREE.Matrix4().makeBasis(right, up, forward);
  root.quaternion.setFromRotationMatrix(basis);

  const railMat = new THREE.MeshStandardMaterial({
    color: '#e6bd76',
    metalness: 0.82,
    roughness: 0.26,
    emissive: new THREE.Color('#8c5318'),
    emissiveIntensity: 0.28,
  });

  // Low-profile brushed-brass framing rails flush with the sand
  const railGeo = new THREE.BoxGeometry(0.065, 0.024, 3.05);
  const capGeo = new THREE.BoxGeometry(0.14, 0.028, 0.09);
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(side * 1.06, 0.012, 0);
    root.add(rail);
    for (const end of [-1, 1]) {
      const cap = new THREE.Mesh(capGeo, railMat);
      cap.position.set(side * 1.06, 0.014, end * 1.52);
      root.add(cap);
    }
  }

  // Three nested glowing crimson wind-crest chevrons pointing forward along +Z
  const chevShape = new THREE.Shape();
  chevShape.moveTo(0, 0.42);
  chevShape.lineTo(0.84, -0.16);
  chevShape.lineTo(0.64, -0.34);
  chevShape.lineTo(0, 0.12);
  chevShape.lineTo(-0.64, -0.34);
  chevShape.lineTo(-0.84, -0.16);
  chevShape.closePath();
  const chevGeo = new THREE.ExtrudeGeometry(chevShape, {
    depth: 0.018,
    bevelEnabled: false,
  });
  chevGeo.rotateX(Math.PI / 2);

  const chevronMats: THREE.MeshStandardMaterial[] = [];
  for (let c = 0; c < 3; c++) {
    const cMat = new THREE.MeshStandardMaterial({
      color: '#e63e2e',
      emissive: new THREE.Color('#ff3d24'),
      emissiveIntensity: 0.95,
      roughness: 0.34,
      metalness: 0.15,
      transparent: true,
      opacity: 0.88,
    });
    const chev = new THREE.Mesh(chevGeo, cMat);
    chev.position.set(0, 0.022, -0.88 + c * 0.88);
    root.add(chev);
    chevronMats.push(cMat);
  }

  return {
    spec,
    root,
    railMat,
    chevronMats,
    cooldown: 0,
    flare: 0,
  };
}

function buildGuidanceRibbon(
  from: { x: number; z: number },
  to: { x: number; z: number },
  index: number
): GuidanceRibbonVisual {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const totalLen = Math.max(1, Math.hypot(dx, dz));
  const dirX = dx / totalLen;
  const dirZ = dz / totalLen;
  // Right-hand lateral vector perpendicular to segment direction in XZ
  const rightX = -dirZ;
  const rightZ = dirX;

  const halfWidth = 0.72;
  const steps = Math.max(24, Math.min(96, Math.round(totalLen * 2.2)));
  const positions = new Float32Array((steps + 1) * 2 * 3);
  const uvs = new Float32Array((steps + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = from.x + dx * t;
    const cz = from.z + dz * t;
    const distAlong = t * totalLen;

    for (let side = 0; side < 2; side++) {
      const s = side === 0 ? -1 : 1;
      const wx = cx + rightX * halfWidth * s;
      const wz = cz + rightZ * halfWidth * s;
      const wy = getTerrainHeight(wx, wz) + 0.16;

      const vIdx = i * 2 + side;
      positions[vIdx * 3] = wx;
      positions[vIdx * 3 + 1] = wy;
      positions[vIdx * 3 + 2] = wz;

      uvs[vIdx * 2] = side; // 0 = left edge, 1 = right edge
      uvs[vIdx * 2 + 1] = distAlong; // world meters along ribbon for uniform chevron spacing
    }

    if (i < steps) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLength: { value: totalLen },
      uOpacity: { value: 0.85 },
      uFlowSpeed: { value: 5.2 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;

      uniform float uTime;
      uniform float uLength;
      uniform float uOpacity;
      uniform float uFlowSpeed;

      varying vec2 vUv;

      void main() {
        // Lateral coordinate in [-1, 1] across the sleek guidance strip
        float lat = (vUv.x - 0.5) * 2.0;
        float absLat = abs(lat);

        // Smooth fade-in after departure gate and smooth taper into target gate
        float endFade = smoothstep(0.0, 1.9, vUv.y) * smoothstep(uLength, uLength - 1.9, vUv.y);

        // Soft translucent center ribbon body + crisp golden edge rails
        float bodyMask = 1.0 - smoothstep(0.55, 1.0, absLat);
        float edgeRail = smoothstep(0.68, 0.82, absLat) * (1.0 - smoothstep(0.87, 0.99, absLat));

        // Scrolling forward-pointing directional chevrons (tip points along +vUv.y)
        float chevronSpacing = 2.35;
        float phase = fract((vUv.y + absLat * 0.78 - uTime * uFlowSpeed) / chevronSpacing);
        float chevBand = smoothstep(0.06, 0.22, phase) * (1.0 - smoothstep(0.32, 0.54, phase));
        float chevMask = chevBand * (1.0 - smoothstep(0.76, 0.94, absLat));

        // Travelling shimmer pulse along the lane
        float pulse = 0.82 + 0.18 * sin(uTime * 5.2 - vUv.y * 0.65);

        // HDR crimson-to-gold palette (values > 1.0 catch subtle bloom cleanly)
        vec3 crimson = vec3(1.18, 0.20, 0.14);
        vec3 gold = vec3(1.42, 0.92, 0.36);

        vec3 color = mix(crimson, gold, clamp(chevMask * 0.72 + edgeRail * 0.85, 0.0, 1.0));
        color *= (0.72 + 0.62 * chevMask + 0.35 * edgeRail) * pulse;

        float alpha = (bodyMask * 0.24 + chevMask * 0.64 + edgeRail * 0.44) * endFade * uOpacity;
        if (alpha < 0.004) discard;

        gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `RedThreadTT · Guidance Ribbon ${index + 1}`;
  mesh.visible = false;
  mesh.renderOrder = 2;

  return { mesh, material };
}

/** Shortest distance from point (px, pz) to 2D line segment (ax, az)-(bx, bz). */
function distPointToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return Math.hypot(px - ax, pz - az);
  const t = THREE.MathUtils.clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function createChevronGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.72);
  shape.lineTo(0.86, -0.24);
  shape.lineTo(0.56, -0.5);
  shape.lineTo(0, 0.14);
  shape.lineTo(-0.56, -0.5);
  shape.lineTo(-0.86, -0.24);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function buildGateVisual(index: number): GateVisual {
  const spec = GATES[index];
  const prev = index === 0 ? { x: 0, z: ARCH_Z } : GATES[index - 1];
  const next = index < GATES.length - 1 ? GATES[index + 1] : { x: 0, z: 24 };

  // Orient finish arch cleanly along the Red Wool Arch (X-axis); other gates face the incoming rider
  const gateYaw =
    index === GATES.length - 1 ? 0 : Math.atan2(prev.x - spec.x, prev.z - spec.z);

  const root = new THREE.Group();
  root.name = `RedThreadTT · ${spec.name}`;
  root.position.set(spec.x, 0, spec.z);
  root.visible = false;

  const brassMatActive = new THREE.MeshStandardMaterial({
    color: '#e5bc74',
    metalness: 0.82,
    roughness: 0.25,
    emissive: new THREE.Color('#6b4312'),
    emissiveIntensity: 0.18,
  });

  const brassMatGhost = new THREE.MeshStandardMaterial({
    color: '#e5bc74',
    metalness: 0.45,
    roughness: 0.45,
    emissive: new THREE.Color('#d8a65a'),
    emissiveIntensity: 0.32,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });

  const ribbonMatActive = new THREE.MeshStandardMaterial({
    color: '#d93829',
    roughness: 0.52,
    metalness: 0.08,
    emissive: new THREE.Color('#ff3824'),
    emissiveIntensity: 0.82,
    side: THREE.DoubleSide,
  });

  const ribbonMatGhost = new THREE.MeshStandardMaterial({
    color: '#e04c3b',
    roughness: 0.6,
    metalness: 0.05,
    emissive: new THREE.Color('#ff4936'),
    emissiveIntensity: 0.48,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const chevronMatActive = new THREE.MeshBasicMaterial({
    color: '#ff9c4a',
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const chevronMatGhost = new THREE.MeshBasicMaterial({
    color: '#ffd18c',
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const cosY = Math.cos(gateYaw);
  const sinY = Math.sin(gateYaw);
  const postMeshes: THREE.Mesh[] = [];
  const postTops: THREE.Vector3[] = [];

  for (const side of [-1, 1]) {
    const localX = side * GATE_HALF_WIDTH;
    const wx = spec.x + localX * cosY;
    const wz = spec.z - localX * sinY;
    const groundY = getTerrainHeight(wx, wz);

    const postGroup = new THREE.Group();
    postGroup.position.set(wx - spec.x, groundY, wz - spec.z);

    // Tapered brushed-brass gate post anchored cleanly into the dune
    const basePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.17, 0.28, 16),
      brassMatActive
    );
    basePlinth.position.y = 0.08;
    basePlinth.castShadow = true;

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.082, POST_HEIGHT, 16),
      brassMatActive
    );
    shaft.position.y = POST_HEIGHT * 0.5;
    shaft.castShadow = true;

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.018, 10, 24),
      brassMatActive
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = POST_HEIGHT - 0.16;

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), brassMatActive);
    finial.position.y = POST_HEIGHT + 0.09;
    finial.castShadow = true;

    postGroup.add(basePlinth, shaft, collar, finial);
    root.add(postGroup);
    postMeshes.push(basePlinth, shaft, collar, finial);
    postTops.push(new THREE.Vector3(wx - spec.x, groundY + POST_HEIGHT - 0.18, wz - spec.z));
  }

  // Glowing crimson overhead ribbon spanning cleanly between the two post tops
  const segsX = 28;
  const ribbonWidth = postTops[0].distanceTo(postTops[1]);
  const ribbonHeight = 0.34;
  const ribbonGeo = new THREE.PlaneGeometry(ribbonWidth, ribbonHeight, segsX, 2);
  const posAttr = ribbonGeo.attributes.position as THREE.BufferAttribute;
  const ribbonBaseY = new Float32Array(posAttr.count);

  for (let i = 0; i < posAttr.count; i++) {
    const u = posAttr.getX(i) / ribbonWidth + 0.5; // 0..1 across span
    const v = posAttr.getY(i);
    // Gentle upward arch at center + slight wind drape
    const archLift = Math.sin(u * Math.PI) * 0.42;
    const slopeOffset = THREE.MathUtils.lerp(postTops[0].y, postTops[1].y, u);
    const yVal = slopeOffset + archLift + v;
    posAttr.setY(i, yVal);
    ribbonBaseY[i] = yVal;
  }
  ribbonGeo.computeVertexNormals();

  const ribbon = new THREE.Mesh(ribbonGeo, ribbonMatActive);
  ribbon.position.set(
    (postTops[0].x + postTops[1].x) * 0.5,
    0,
    (postTops[0].z + postTops[1].z) * 0.5
  );
  ribbon.rotation.y = gateYaw;
  ribbon.castShadow = false;
  root.add(ribbon);

  // Subtle pulsing sand chevrons pointing toward the next gate
  const chevronGroup = new THREE.Group();
  const centerGroundY = getTerrainHeight(spec.x, spec.z);
  chevronGroup.position.set(0, centerGroundY + 0.14, 0);
  const dirToNextYaw = Math.atan2(next.x - spec.x, next.z - spec.z);
  chevronGroup.rotation.y = dirToNextYaw;

  const chevronGeo = createChevronGeometry();
  const chevronMeshes: THREE.Mesh[] = [];
  for (let c = 0; c < 2; c++) {
    const chev = new THREE.Mesh(chevronGeo, chevronMatActive);
    chev.position.set(0, 0, -0.55 + c * 1.15);
    chev.scale.setScalar(0.95 - c * 0.12);
    chevronGroup.add(chev);
    chevronMeshes.push(chev);
  }
  root.add(chevronGroup);

  return {
    root,
    ribbon,
    chevronGroup,
    postMeshes,
    chevronMeshes,
    ribbonBaseY,
    ribbonMatActive,
    ribbonMatGhost,
    brassMatActive,
    brassMatGhost,
    chevronMatActive,
    chevronMatGhost,
    mode: 'hidden',
  };
}

function setGateMode(gate: GateVisual, mode: 'hidden' | 'active' | 'preview'): void {
  if (gate.mode === mode) return;
  gate.mode = mode;

  if (mode === 'hidden') {
    gate.root.visible = false;
    return;
  }

  gate.root.visible = true;
  const active = mode === 'active';
  const postMat = active ? gate.brassMatActive : gate.brassMatGhost;
  const chevMat = active ? gate.chevronMatActive : gate.chevronMatGhost;

  for (const m of gate.postMeshes) {
    m.material = postMat;
    m.castShadow = active;
  }
  gate.ribbon.material = active ? gate.ribbonMatActive : gate.ribbonMatGhost;
  for (const m of gate.chevronMeshes) {
    m.material = chevMat;
  }
}

export function createTimeTrial(scene: THREE.Scene): TimeTrialSystem {
  const group = new THREE.Group();
  group.name = 'Red Thread Time Trial';
  group.visible = false;
  scene.add(group);

  const gateVisuals = GATES.map((_, i) => {
    const visual = buildGateVisual(i);
    group.add(visual.root);
    return visual;
  });

  const boostPads = BOOST_PADS.map((spec, i) => {
    const pad = buildBoostPad(spec, i);
    group.add(pad.root);
    return pad;
  });

  // Terrain-hugging glowing crimson-gold guidance ribbons for each gate-to-gate leg (active runs ONLY)
  const guidanceWaypoints = [{ x: 0, z: ARCH_Z }, ...GATES];
  const guidanceRibbons: GuidanceRibbonVisual[] = GATES.map((_, i) => {
    const ribbon = buildGuidanceRibbon(guidanceWaypoints[i], guidanceWaypoints[i + 1], i);
    group.add(ribbon.mesh);
    return ribbon;
  });

  const ghost = buildGhostRider();
  scene.add(ghost.root);

  // Expanding golden-crimson pulse ring fired on each gate pass
  const burstGeo = new THREE.RingGeometry(1.4, 2.05, 48);
  burstGeo.rotateX(-Math.PI / 2);
  const burstMat = new THREE.MeshBasicMaterial({
    color: '#ff6438',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const burstMesh = new THREE.Mesh(burstGeo, burstMat);
  burstMesh.visible = false;
  scene.add(burstMesh);
  let burstLife = 0;

  let active = false;
  let elapsedSec = 0;
  let gateIndex = 0;
  let bestSec: number | null = readStoredBest();
  let lastSplitDelta: number | null = null;
  let rearmCooldown = 0;

  let pbGhostSamples: GhostSample[] | null = readStoredGhost();
  let currentSamples: GhostSample[] = [];
  let sampleAccum = 0;
  let ghostCursor = 0;
  let ghostWheelRoll = 0;

  let hasPrevPos = false;
  let prevX = 0;
  let prevZ = 0;

  function fireGateBurst(x: number, z: number): void {
    burstMesh.position.set(x, getTerrainHeight(x, z) + 0.16, z);
    burstMesh.scale.setScalar(0.8);
    burstMesh.visible = true;
    burstLife = 1.0;
  }

  function recordGhostSample(t: number, magnus: MagnusController): void {
    if (currentSamples.length >= MAX_GHOST_SAMPLES) return;
    currentSamples.push({
      t: round2(t),
      x: round2(magnus.position.x),
      y: round2(magnus.position.y),
      z: round2(magnus.position.z),
      h: round2(magnus.heading),
    });
  }

  function syncVisibleGates(): void {
    group.visible = active;
    for (let i = 0; i < gateVisuals.length; i++) {
      if (!active) {
        setGateMode(gateVisuals[i], 'hidden');
      } else if (i === gateIndex) {
        setGateMode(gateVisuals[i], 'active');
      } else if (i === gateIndex + 1) {
        setGateMode(gateVisuals[i], 'preview');
      } else {
        setGateMode(gateVisuals[i], 'hidden');
      }
    }
    for (const pad of boostPads) {
      pad.root.visible = active;
    }
    for (let i = 0; i < guidanceRibbons.length; i++) {
      const r = guidanceRibbons[i];
      if (!active) {
        r.mesh.visible = false;
      } else if (i === gateIndex) {
        // Active leg leading straight into the current target gate
        r.mesh.visible = true;
        r.material.uniforms.uOpacity.value = 0.86;
        r.material.uniforms.uFlowSpeed.value = 5.4;
      } else if (i === gateIndex + 1) {
        // Preview leg leading cleanly out of the active gate toward the next gate
        r.mesh.visible = true;
        r.material.uniforms.uOpacity.value = 0.48;
        r.material.uniforms.uFlowSpeed.value = 4.2;
      } else {
        r.mesh.visible = false;
      }
    }
    ghost.root.visible = active && pbGhostSamples !== null && pbGhostSamples.length >= 2;
  }

  function getState(): TimeTrialState {
    return {
      active,
      elapsedSec,
      gateIndex,
      totalGates: GATES.length,
      targetSec: TARGET_SEC,
      bestSec,
      lastSplitDelta,
    };
  }

  function resetRun(cooldownSec: number): void {
    active = false;
    elapsedSec = 0;
    gateIndex = 0;
    lastSplitDelta = null;
    rearmCooldown = cooldownSec;
    currentSamples = [];
    sampleAccum = 0;
    ghostCursor = 0;
    for (const pad of boostPads) {
      pad.cooldown = 0;
      pad.flare = 0;
    }
    syncVisibleGates();
  }

  function cancel(): void {
    if (!active) return;
    resetRun(1.5);
  }

  function updateGhostPlayback(dt: number, time: number): void {
    if (!active || !pbGhostSamples || pbGhostSamples.length < 2) {
      ghost.root.visible = false;
      return;
    }
    ghost.root.visible = true;
    const samples = pbGhostSamples;
    const lastIdx = samples.length - 1;

    while (ghostCursor < lastIdx - 1 && samples[ghostCursor + 1].t <= elapsedSec) {
      ghostCursor += 1;
    }

    const a = samples[ghostCursor];
    const b = samples[Math.min(ghostCursor + 1, lastIdx)];
    const span = Math.max(b.t - a.t, 1e-4);
    const alpha = elapsedSec >= samples[lastIdx].t ? 1 : THREE.MathUtils.clamp((elapsedSec - a.t) / span, 0, 1);

    const gx = THREE.MathUtils.lerp(a.x, b.x, alpha);
    const gy = THREE.MathUtils.lerp(a.y, b.y, alpha);
    const gz = THREE.MathUtils.lerp(a.z, b.z, alpha);
    const dHeading = Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h));
    const gh = a.h + dHeading * alpha;

    ghost.root.position.set(gx, gy, gz);
    ghost.root.rotation.y = gh;

    const segDist = Math.hypot(b.x - a.x, b.z - a.z);
    const ghostSpeed = elapsedSec >= samples[lastIdx].t ? 0 : segDist / span;
    const pitch = ghostSpeed > 0.4 ? THREE.MathUtils.clamp(Math.atan2(b.y - a.y, Math.max(segDist, 0.25)), -0.32, 0.32) : 0;
    const lean = THREE.MathUtils.clamp((dHeading / span) * 0.14, -0.32, 0.32);
    ghost.rig.rotation.x = THREE.MathUtils.lerp(ghost.rig.rotation.x, -pitch, 1 - Math.exp(-dt * 10));
    ghost.rig.rotation.z = THREE.MathUtils.lerp(ghost.rig.rotation.z, -lean, 1 - Math.exp(-dt * 10));

    ghostWheelRoll += (ghostSpeed * dt) / 0.34;
    ghost.frontWheel.rotation.x = ghostWheelRoll;
    ghost.rearWheel.rotation.x = ghostWheelRoll;

    // Holographic shimmer & soft trailing golden ring pulse
    const finishedFade =
      elapsedSec > samples[lastIdx].t
        ? THREE.MathUtils.clamp(1 - (elapsedSec - samples[lastIdx].t) * 0.55, 0.14, 1)
        : 1;
    const shimmer = 0.88 + 0.12 * Math.sin(time * 7.5);
    ghost.bodyMat.opacity = 0.4 * shimmer * finishedFade;
    ghost.accentMat.opacity = 0.54 * shimmer * finishedFade;
    ghost.discMat.opacity = 0.28 * shimmer * finishedFade;
    ghost.ringMat.opacity = (0.44 + 0.14 * Math.sin(time * 5.2)) * finishedFade;
    ghost.bodyMat.emissiveIntensity = 1.15 + 0.25 * Math.sin(time * 6.0);
    ghost.accentMat.emissiveIntensity = 1.38 + 0.28 * Math.cos(time * 5.4);

    const ringScale = 0.94 + 0.1 * Math.sin(time * 4.8);
    ghost.trailRing.scale.setScalar(ringScale);
    ghost.trailRing.rotation.z = time * 1.4;
    ghost.groundRing.scale.setScalar(0.96 + 0.06 * Math.cos(time * 4.0));
  }

  function animateBoostPads(dt: number, time: number): void {
    for (let p = 0; p < boostPads.length; p++) {
      const pad = boostPads[p];
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt);
      if (pad.flare > 0) pad.flare = Math.max(0, pad.flare - dt * 2.2);

      pad.railMat.emissiveIntensity = 0.28 + pad.flare * 1.25;
      for (let c = 0; c < pad.chevronMats.length; c++) {
        // Sequential wind-crest wave flowing forward along the boost strip
        const wave = 0.5 + 0.5 * Math.sin(time * 6.5 - c * 1.25 + p * 0.9);
        const cMat = pad.chevronMats[c];
        cMat.emissiveIntensity = 0.65 + wave * 0.85 + pad.flare * 1.6;
        cMat.opacity = 0.62 + wave * 0.34 + pad.flare * 0.15;
      }
    }
  }

  function animateActiveGates(time: number): void {
    for (let i = 0; i < gateVisuals.length; i++) {
      const g = gateVisuals[i];
      if (g.mode === 'hidden') continue;

      const isActive = g.mode === 'active';
      // Subtle wind flutter along the crimson overhead ribbon
      const posAttr = g.ribbon.geometry.attributes.position as THREE.BufferAttribute;
      for (let v = 0; v < posAttr.count; v++) {
        const x = posAttr.getX(v);
        const flutter = Math.sin(time * 5.2 + x * 1.45 + i) * (isActive ? 0.048 : 0.025);
        posAttr.setY(v, g.ribbonBaseY[v] + flutter);
      }
      posAttr.needsUpdate = true;

      if (isActive) {
        g.ribbonMatActive.emissiveIntensity = 0.78 + 0.24 * Math.sin(time * 4.4);
        const pulse = 0.5 + 0.5 * Math.sin(time * 5.0);
        g.chevronMatActive.opacity = 0.36 + 0.42 * pulse;
        g.chevronMeshes.forEach((chev, idx) => {
          const offset = ((time * 1.8 + idx * 0.5) % 1) * 1.2 - 0.6;
          chev.position.z = offset;
        });
      } else {
        g.ribbonMatGhost.opacity = 0.16 + 0.07 * Math.sin(time * 2.6);
        g.chevronMatGhost.opacity = 0.11 + 0.06 * Math.sin(time * 2.6);
      }
    }
  }

  function update(
    dt: number,
    time: number,
    magnus: MagnusController,
    callbacks: TimeTrialCallbacks
  ): TimeTrialState {
    const safeDt = THREE.MathUtils.clamp(dt, 0, 0.1);
    rearmCooldown = Math.max(0, rearmCooldown - safeDt);

    // Update celebratory gate-pass burst ring
    if (burstLife > 0) {
      burstLife = Math.max(0, burstLife - safeDt * 2.1);
      const ease = 1 - burstLife;
      burstMesh.scale.setScalar(0.85 + ease * 2.8);
      burstMat.opacity = burstLife * 0.75;
      if (burstLife <= 0) burstMesh.visible = false;
    }

    const currX = magnus.position.x;
    const currZ = magnus.position.z;

    if (!hasPrevPos) {
      prevX = currX;
      prevZ = currZ;
      hasPrevPos = true;
      return getState();
    }

    const stepDist = Math.hypot(currX - prevX, currZ - prevZ);

    if (!active) {
      // Hidden trigger: ride the S-Works Shiv north through the Red Wool Arch (z ≈ 16, |x| < 3.8, speed > 4.0)
      if (
        rearmCooldown <= 0 &&
        magnus.isRidingBike &&
        magnus.speed > START_MIN_SPEED &&
        stepDist < 12 &&
        prevZ >= ARCH_Z &&
        currZ < ARCH_Z
      ) {
        const tCross = (ARCH_Z - prevZ) / (currZ - prevZ);
        const crossX = prevX + (currX - prevX) * tCross;
        const headingNorth = Math.cos(magnus.heading) < -0.2;
        if (Math.abs(crossX) < ARCH_HALF_WIDTH && headingNorth) {
          active = true;
          elapsedSec = 0;
          gateIndex = 0;
          lastSplitDelta = null;
          currentSamples = [];
          sampleAccum = 0;
          ghostCursor = 0;
          for (const pad of boostPads) {
            pad.cooldown = 0;
            pad.flare = 0;
          }
          recordGhostSample(0, magnus);
          syncVisibleGates();
          fireGateBurst(0, ARCH_Z);
          callbacks.onStart();
        }
      }
    } else {
      // Cancel cleanly if dismounting the bike or fast-traveling mid-run
      if (!magnus.isRidingBike || stepDist > 18) {
        resetRun(1.5);
        callbacks.onCancel();
      } else {
        elapsedSec += safeDt;

        // Sample Magnus's path at ~10Hz for PB holographic ghost playback
        sampleAccum += safeDt;
        if (sampleAccum >= GHOST_SAMPLE_INTERVAL) {
          sampleAccum %= GHOST_SAMPLE_INTERVAL;
          recordGhostSample(elapsedSec, magnus);
        }

        // Subtle wind-crest dune boost strips between Gate 1→2 and Gate 2→3
        for (const pad of boostPads) {
          if (pad.cooldown > 0) continue;
          const distToPad = distPointToSegment2D(
            pad.spec.x,
            pad.spec.z,
            prevX,
            prevZ,
            currX,
            currZ
          );
          if (distToPad <= BOOST_PAD_RADIUS) {
            magnus.setBoost(BOOST_PAD_DURATION);
            pad.cooldown = 2.0;
            pad.flare = 1.0;
            fireGateBurst(pad.spec.x, pad.spec.z);
          }
        }

        const targetGate = GATES[gateIndex];
        const distToGate = distPointToSegment2D(
          targetGate.x,
          targetGate.z,
          prevX,
          prevZ,
          currX,
          currZ
        );

        if (distToGate <= GATE_PASS_RADIUS) {
          magnus.setBoost(0.85);
          fireGateBurst(targetGate.x, targetGate.z);

          const referenceTotal = bestSec ?? TARGET_SEC;
          const expectedAtGate = referenceTotal * SPLIT_FRACTIONS[gateIndex];
          const splitDelta = Number((elapsedSec - expectedAtGate).toFixed(2));
          lastSplitDelta = splitDelta;

          if (gateIndex < GATES.length - 1) {
            gateIndex += 1;
            syncVisibleGates();
            callbacks.onGate(gateIndex, GATES.length, splitDelta);
          } else {
            const finalTime = Number(elapsedSec.toFixed(2));
            recordGhostSample(finalTime, magnus);
            const isNewBest = bestSec === null || finalTime < bestSec;
            if (isNewBest) {
              bestSec = finalTime;
              writeStoredBest(bestSec);
            }
            if ((isNewBest || pbGhostSamples === null) && currentSamples.length >= 2) {
              pbGhostSamples = currentSamples;
              writeStoredGhost(pbGhostSamples);
            }
            const beatTarget = finalTime <= TARGET_SEC;
            lastSplitDelta = Number((finalTime - TARGET_SEC).toFixed(2));
            active = false;
            gateIndex = GATES.length;
            rearmCooldown = 2.5;
            currentSamples = [];
            sampleAccum = 0;
            ghostCursor = 0;
            syncVisibleGates();
            callbacks.onFinish(finalTime, isNewBest, beatTarget);
          }
        }
      }
    }

    if (active) {
      animateActiveGates(time);
      animateBoostPads(safeDt, time);
      updateGhostPlayback(safeDt, time);
      for (const r of guidanceRibbons) {
        if (r.mesh.visible) {
          r.material.uniforms.uTime.value = time;
        }
      }
    }

    prevX = currX;
    prevZ = currZ;
    return getState();
  }

  return {
    group,
    getState,
    cancel,
    update,
  };
}
