import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTerrainHeight, getTerrainNormal } from './terrain';

export interface MagnusController {
  group: THREE.Group;
  position: THREE.Vector3;
  heading: number;
  speed: number;
  runBlend: number;
  isRidingBike: boolean;
  isWearingGreenTie: boolean;
  airborne: boolean;
  airTime: number;
  setInput(forward: number, right: number, sprint: boolean): void;
  setMoveTarget(target: THREE.Vector3 | null): void;
  teleportTo(x: number, z: number, facingHeading?: number): void;
  setRidingBike(riding: boolean): void;
  setWearingGreenTie(wearing: boolean): void;
  setBoost(seconds: number): void;
  getEstimatedWatts(): number;
  jump(): boolean;
  setLookTarget(target: THREE.Vector3 | null): void;
  triggerCelebration(durationSec?: number): void;
  update(
    dt: number,
    time: number,
    cameraYaw: number,
    onFootprint: (x: number, z: number, heading: number, isBike: boolean) => void,
    onStepSound: (isBike: boolean, speed: number) => void,
    onLand?: (impact: number) => void
  ): void;
}

type XYZ = [number, number, number];
const { sin, cos, PI } = Math;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const up = new THREE.Vector3(0, 1, 0);
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function matte(color: string, roughness = 0.78, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function groupAt(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const group = new THREE.Group();
  parent.add(group);
  group.position.set(x, y, z);
  return group;
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = !mat.transparent;
  parent.add(m);
  return m;
}

function oval(
  p: THREE.Object3D,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number
) {
  const o = mesh(p, new THREE.SphereGeometry(1, 20, 14), m, x, y, z);
  o.scale.set(rx, ry, rz);
  return o;
}

function box(
  p: THREE.Object3D,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  bevel = 0
) {
  return mesh(
    p,
    bevel ? new RoundedBoxGeometry(w, h, d, 2, bevel) : new THREE.BoxGeometry(w, h, d),
    m,
    x,
    y,
    z
  );
}

function cyl(
  p: THREE.Object3D,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  bottom = r,
  sides = 32
) {
  return mesh(p, new THREE.CylinderGeometry(r, bottom, h, sides), m, x, y, z);
}

function ring(
  p: THREE.Object3D,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  r: number,
  tube: number
) {
  return mesh(p, new THREE.TorusGeometry(r, tube, 8, 64), m, x, y, z);
}

function line(p: THREE.Object3D, m: THREE.Material, r: number, ...points: XYZ[]) {
  const curve = new THREE.CatmullRomCurve3(points.map((v) => vec(...v)));
  return mesh(p, new THREE.TubeGeometry(curve, points.length === 2 ? 1 : points.length * 5, r, 8), m);
}

function paint(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Collapse static siblings by finish. Keep articulated parts and pick targets independent.
function batch(p: THREE.Group) {
  const sets = new Map<THREE.Material, THREE.Mesh[]>();
  for (const child of p.children) {
    if (!(child instanceof THREE.Mesh) || child.material.transparent) continue;
    const set = sets.get(child.material) ?? [];
    set.push(child);
    sets.set(child.material, set);
  }
  for (const [mat, set] of sets) {
    if (set.length < 2) continue;
    const parts = set.map((o) => {
      o.updateMatrix();
      const g = o.geometry.clone().applyMatrix4(o.matrix);
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      return g;
    });
    const combined = mergeGeometries(parts);
    if (!combined) continue;
    p.remove(...set);
    mesh(p, combined, mat);
  }
}

export const miniature = { matte, groupAt, mesh, oval, box, cyl, ring, line, paint, batch };

function knit() {
  const albedo = paint(512, 512, (ctx) => {
    ctx.fillStyle = '#e5e8ee';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 16) {
      // Subtle vertical rib tonal variation so the knit reads clearly even when backlit
      const ribShade = (x / 16) % 2 === 0 ? '#f4f6fa' : '#d2d7e0';
      ctx.fillStyle = ribShade;
      ctx.fillRect(x, 0, 10, 512);
      ctx.fillStyle = '#bcc2cc';
      ctx.fillRect(x + 11, 0, 5, 512);
    }
    for (let x = 8; x < 512; x += 16) {
      for (let y = -8; y <= 512; y += 8) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = side < 0 ? 'rgba(255,250,242,0.28)' : 'rgba(62,68,78,0.22)';
          ctx.beginPath();
          ctx.ellipse(x + side * 2.8, y, 2.7, 5.0, side * 0.56, 0, 2 * PI);
          ctx.fill();
        }
      }
    }
  });
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(2.5, 1.4);

  const bump = paint(512, 512, (ctx) => {
    ctx.fillStyle = '#363636';
    ctx.fillRect(0, 0, 512, 512);
    for (let x = 8; x < 512; x += 16) {
      for (let y = -8; y <= 512; y += 8) {
        for (const side of [-1, 1]) {
          ctx.fillStyle = side < 0 ? '#aaa' : '#ddd';
          ctx.beginPath();
          ctx.ellipse(x + side * 2.8, y, 2.8, 5.2, side * 0.56, 0, 2 * PI);
          ctx.fill();
        }
      }
    }
  });
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2.5, 1.4);
  return new THREE.MeshPhysicalMaterial({
    color: '#505661',
    map: albedo,
    roughness: 0.9,
    sheen: 1.0,
    sheenRoughness: 0.58,
    sheenColor: new THREE.Color('#efd0a8'),
    bumpMap: bump,
    bumpScale: 0.012,
  });
}

export function createSequinTie(parent: THREE.Object3D) {
  const tie = groupAt(parent);
  const silk = matte('#0ec96b', 0.27, 0.49);
  silk.emissive.set('#046835');
  silk.emissiveIntensity = 0.48;
  const shape = new THREE.Shape();
  shape.moveTo(-0.014, 0);
  shape.lineTo(-0.036, -0.24);
  shape.lineTo(0, -0.278);
  shape.lineTo(0.036, -0.24);
  shape.lineTo(0.014, 0);
  mesh(
    tie,
    new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelSize: 0.002, bevelThickness: 0.002 }),
    silk
  );
  cyl(tie, silk, 0, 0.002, 0, 0.033, 0.05, 0.016, 6);
  const glint = matte('#9bffd2', 0.12, 0.8);
  glint.emissive.set('#1a8b57');
  for (let i = 0; i < 68; i++) {
    const t = i / 68;
    const x = (t + 0.56) * 0.019 * sin(i * 6.97);
    const sequin = cyl(tie, glint, x, -0.026 - 0.216 * t, -0.003, 0.0036, 0.001, 0.0036, 6);
    sequin.rotation.set(PI / 2 + sin(i) * 0.6, 0, cos(i * 3) * 0.55);
  }
  batch(tie);
  return tie;
}

// Side elevation uses forward distance and height, in metres. Both bikes use this tooling.
export function createShiv(parent: THREE.Object3D) {
  const bike = groupAt(parent);
  bike.name = 'S-Works Shiv';
  const frame = groupAt(bike);
  const pearl = new THREE.MeshPhysicalMaterial({
    color: '#fcfaf2',
    roughness: 0.23,
    metalness: 0.19,
    clearcoat: 0.67,
    clearcoatRoughness: 0.15,
  });
  const carbon = matte('#191c20', 0.45, 0.32);
  const disc = matte('#282b2e', 0.68, 0.18);
  const rubber = matte('#101114', 0.86);
  const alloy = matte('#a7a5a1', 0.25, 0.75);
  const axles = [0.48, -0.54];
  const wheels = axles.map((z, i) => {
    const wheel = groupAt(bike, 0, 0.344, z);
    ring(wheel, rubber, 0, 0, 0, 0.33, 0.014).rotation.y = PI / 2;
    ring(wheel, alloy, 0, 0, 0, 0.316, 0.003).rotation.y = PI / 2;
    if (!i) {
      cyl(wheel, disc, 0, 0, 0, 0.318, 0.021, 0.318, 64).rotation.z = PI / 2;
      for (const side of [-1, 1]) {
        cyl(wheel, disc, side * 0.018, 0, 0, 0.025, 0.015, 0.311, 64).rotation.z = (-side * PI) / 2;
        for (let k = 0; k < 3; k++) {
          const arc = new THREE.RingGeometry(0.278, 0.293, 32, 1, (k * 2 * PI) / 3, 1.1);
          mesh(wheel, arc, carbon, side * 0.013, 0, 0).rotation.y = (side * PI) / 2;
        }
      }
    } else {
      for (const side of [-1, 1]) {
        mesh(wheel, new THREE.RingGeometry(0.24, 0.32, 64), carbon, side * 0.011).rotation.y =
          (side * PI) / 2;
      }
      const barrel = new THREE.CylinderGeometry(0.24, 0.24, 0.022, 64, 1, true);
      // The visible face of the barrel looks in towards the hub.
      const inside = carbon.clone();
      inside.side = THREE.BackSide;
      mesh(wheel, barrel, inside).rotation.z = PI / 2;
      for (let j = 0; j < 20; j++) {
        const a = (j * PI) / 10;
        line(wheel, carbon, 0.0017, [j % 2 ? 0.028 : -0.028, 0, 0], [0, 0.242 * cos(a), 0.242 * sin(a)]);
      }
    }
    cyl(wheel, alloy, 0, 0, 0, 0.022, 0.108).rotation.z = PI / 2;
    box(wheel, alloy, 0, 0.31, 0, 0.026, 0.013, 0.045);
    batch(wheel);
    return wheel;
  });

  function aero(profile: [number, number][], width: number, finish: THREE.Material = pearl, offset = 0) {
    const shape = new THREE.Shape(profile.map(([f, y]) => new THREE.Vector2(f, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelSegments: 3,
      bevelSize: 0.005,
      bevelThickness: 0.005,
    });
    mesh(frame, geo, finish, offset - width / 2).rotation.y = PI / 2;
  }
  aero(
    [
      [-0.046, 0.253],
      [0.013, 0.248],
      [0.373, 0.669],
      [0.44, 0.696],
      [0.39, 0.818],
      [-0.183, 0.785],
      [-0.176, 0.762],
      [0.276, 0.779],
      [0.316, 0.704],
      [-0.01, 0.324],
      [-0.14, 0.763],
      [-0.178, 0.758],
    ],
    0.044
  );
  aero(
    [
      [-0.198, 0.452],
      [-0.326, 0.62],
      [-0.393, 0.865],
      [-0.203, 0.875],
      [-0.08, 0.46],
    ],
    0.035
  );
  aero(
    [
      [-0.39, 0.865],
      [-0.204, 0.875],
      [-0.204, 0.89],
      [-0.395, 0.88],
    ],
    0.04,
    carbon
  );
  line(frame, carbon, 0.015, [0, 0.786, 0.165], [0, 0.995, 0.225]);
  oval(frame, carbon, 0, 1, 0.186, 0.071, 0.024, 0.142);
  for (const s of [-1, 1]) {
    aero(
      [
        [0.385, 0.78],
        [0.432, 0.78],
        [0.56, 0.34],
        [0.518, 0.334],
      ],
      0.014,
      pearl,
      0.042 * s
    );
    line(
      frame,
      pearl,
      0.013,
      [s * 0.034, 0.45, 0.085],
      [s * 0.052, 0.35, 0.475],
      [s * 0.053, 0.29, 0.45],
      [s * 0.035, 0.266, 0.027]
    );
    line(
      frame,
      carbon,
      0.014,
      [0, 0.81, -0.43],
      [s * 0.216, 0.813, -0.44],
      [s * 0.22, 0.8, -0.611],
      [s * 0.22, 0.756, -0.615]
    );
    line(
      frame,
      carbon,
      0.016,
      [s * 0.082, 0.935, -0.417],
      [s * 0.082, 0.965, -0.557],
      [s * 0.08, 1.04, -0.729],
      [s * 0.08, 1.1, -0.755]
    );
    oval(frame, carbon, s * 0.104, 0.948, -0.389, 0.056, 0.016, 0.063);
  }
  cyl(frame, carbon, 0, 0.875, -0.411, 0.033, 0.15);
  line(frame, carbon, 0.02, [-0.134, 0.93, -0.409], [0.134, 0.93, -0.409]);
  line(frame, carbon, 0.011, [0, 0.99, 0.204], [0, 0.96, 0.382], [0, 1.024, 0.449]);
  const bottle = matte('#c3cfd5', 0.32, 0.35);
  for (const [y, z] of [
    [0.98, -0.337],
    [1.062, -0.397],
    [1.043, 0.422],
  ]) {
    const b = groupAt(frame, 0, y, z);
    b.rotation.x = PI / 2;
    cyl(b, bottle, 0, 0, 0, 0.037, 0.199);
    cyl(b, carbon, 0, 0.112, 0, 0.026, 0.026, 0.035);
    cyl(b, carbon, 0, 0.135, 0, 0.012, 0.02);
    cyl(b, carbon, 0, -0.015, 0, 0.038, 0.03);
    batch(b);
  }
  const crank = groupAt(bike, 0, 0.276, 0.025);
  ring(crank, carbon, 0.067, 0, 0, 0.082, 0.011).rotation.y = PI / 2;
  ring(crank, alloy, 0.067, 0, 0, 0.092, 0.003).rotation.y = PI / 2;
  cyl(crank, alloy, 0, 0, 0, 0.026, 0.173).rotation.z = PI / 2;
  for (let i = 0; i < 5; i++) {
    const a = (2 * PI * i) / 5;
    line(crank, carbon, 0.009, [0.067, 0, 0], [0.067, 0.08 * cos(a), 0.08 * sin(a)]);
    cyl(crank, alloy, 0.075, 0.061 * cos(a), 0.061 * sin(a), 0.005, 0.006, 0.005, 8).rotation.z = PI / 2;
  }
  cyl(frame, carbon, 0.066, 0.344, 0.48, 0.038, 0.03).rotation.z = PI / 2;
  ring(frame, alloy, 0.082, 0.344, 0.48, 0.033, 0.003).rotation.y = PI / 2;
  for (const s of [-1, 1]) {
    line(frame, alloy, 0.003, [0.07, 0.276 + s * 0.09, 0.025], [0.07, 0.344 + s * 0.035, 0.48]);
    line(crank, carbon, 0.013, [0.08 * s, 0, 0], [0.08 * s, 0.164 * s, 0], [0.126 * s, 0.164 * s, 0]);
  }
  batch(crank);
  const lettering = paint(1024, 128, (ctx) => {
    ctx.font = 'italic 900 126px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#645d56';
    ctx.fillText('S-WORKS', 512, 110);
  });
  const decal = new THREE.MeshStandardMaterial({ map: lettering, alphaTest: 0.4 });
  for (const s of [-1, 1]) {
    const logo = mesh(frame, new THREE.PlaneGeometry(0.495, 0.058), decal, s * 0.028, 0.5, -0.179);
    logo.rotation.order = 'YXZ';
    logo.rotation.y = (s * PI) / 2;
    logo.rotation.z = s * 0.858;
  }
  batch(frame);
  return { bike, wheels, crank };
}

function lathe(parent: THREE.Object3D, mat: THREE.Material, depth: number, profile: [number, number][]) {
  const shape = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
  const part = mesh(parent, new THREE.LatheGeometry(shape.getPoints(profile.length * 3), 36), mat);
  part.scale.z = depth;
  return part;
}

function hairMaterial(baseHex: string, streakHex: string, rootHex: string) {
  const colorMap = paint(256, 512, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, rootHex);
    grad.addColorStop(0.28, baseHex);
    grad.addColorStop(0.76, streakHex);
    grad.addColorStop(1, baseHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    let seed = 4919;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 650; i++) {
      const x = rand() * 256;
      const w = 0.7 + rand() * 2.1;
      ctx.fillStyle = rand() > 0.45 ? streakHex : rootHex;
      ctx.globalAlpha = 0.14 + rand() * 0.24;
      ctx.fillRect(x, 0, w, 512);
    }
    ctx.globalAlpha = 1;
  });

  const bumpMap = paint(256, 512, (ctx) => {
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, 256, 512);
    let seed = 8821;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 820; i++) {
      const x = rand() * 256;
      const w = 0.8 + rand() * 2.2;
      ctx.fillStyle = rand() > 0.5 ? '#d8d8d8' : '#2c2c2c';
      ctx.globalAlpha = 0.22 + rand() * 0.35;
      ctx.fillRect(x, 0, w, 512);
    }
    ctx.globalAlpha = 1;
  });

  colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: colorMap,
    bumpMap,
    bumpScale: 0.0045,
    roughness: 0.58,
    metalness: 0.02,
    sheen: 0.72,
    sheenRoughness: 0.44,
    sheenColor: new THREE.Color('#ecd3a8'),
  });
}

function sculptLock(
  parent: THREE.Object3D,
  mat: THREE.Material,
  pts: XYZ[],
  width: number,
  thickness: number,
  rollRad = 0,
  segs = 20
) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => vec(...p)));
  const radial = 10;
  const frames = curve.computeFrenetFrames(segs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const n = vec();
  const b = vec();
  const p = vec();
  const upRef = vec(0, 1, 0);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const center = curve.getPointAt(t);
    const tangent = frames.tangents[i];

    // Stable ribbon orientation aligned gently to head normal/up + custom roll
    b.crossVectors(tangent, upRef);
    if (b.lengthSq() < 0.0004) b.set(1, 0, 0);
    b.normalize();
    n.crossVectors(b, tangent).normalize();

    const cRoll = cos(rollRad);
    const sRoll = sin(rollRad);
    const rx = b.x * cRoll + n.x * sRoll;
    const ry = b.y * cRoll + n.y * sRoll;
    const rz = b.z * cRoll + n.z * sRoll;
    const nx = -b.x * sRoll + n.x * cRoll;
    const ny = -b.y * sRoll + n.y * cRoll;
    const nz = -b.z * sRoll + n.z * cRoll;

    // Organic sculpted hair profile: full near root/body, sleek feathered tip
    const profile = Math.pow(sin(t * PI), 0.44) * (1 - 0.18 * t) + 0.14 * (1 - t);
    const w = width * profile;
    const th = thickness * profile;

    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * PI * 2;
      const ca = cos(a);
      const sa = sin(a);
      // Slight almond ridge on upper face so light catches sculpted hair strands
      const ridge = sa > 0 ? 1 + 0.18 * sa : 0.85;
      p.set(
        center.x + rx * ca * w + nx * sa * th * ridge,
        center.y + ry * ca * w + ny * sa * th * ridge,
        center.z + rz * ca * w + nz * sa * th * ridge
      );
      positions.push(p.x, p.y, p.z);
      uvs.push(j / radial, t);
    }
  }

  const ringStride = radial + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * ringStride + j;
      const bIdx = a + ringStride;
      indices.push(a, bIdx, a + 1, bIdx, bIdx + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return mesh(parent, geo, mat);
}

function portrait(parent: THREE.Group, skin: THREE.Material) {
  const head = groupAt(parent, 0, 0.567, -0.015);
  const hairBase = hairMaterial('#7c6042', '#9c7d57', '#553f2a');
  const hairMid = hairMaterial('#987952', '#ba9b6e', '#694f35');
  const hairLight = hairMaterial('#b39366', '#d2b484', '#7d6140');
  const brow = matte('#7a5f42', 0.82);
  const iris = matte('#45615c', 0.3);
  const white = matte('#fcf6eb');
  const lip = matte('#b56c5b', 0.72);
  const face = lathe(head, skin, 0.98, [
    [0, 0],
    [0.063, 0.01],
    [0.099, 0.044],
    [0.126, 0.115],
    [0.126, 0.194],
    [0.098, 0.246],
    [0.052, 0.267],
    [0, 0.273],
  ]);
  face.position.z = -0.01;
  oval(head, skin, 0, 0.107, -0.133, 0.02, 0.023, 0.022);
  for (const s of [-1, 1]) {
    oval(head, skin, s * 0.124, 0.107, -0.003, 0.022, 0.038, 0.02);
    oval(head, white, s * 0.05, 0.136, -0.122, 0.023, 0.014, 0.009);
    oval(head, iris, s * 0.05, 0.136, -0.13, 0.011, 0.012, 0.005);
    oval(head, white, s * 0.053, 0.141, -0.135, 0.0027, 0.0027, 0.002);
    line(
      head,
      brow,
      0.0048,
      [s * 0.025, 0.166, -0.133],
      [s * 0.049, 0.172, -0.128],
      [s * 0.077, 0.165, -0.112]
    );
  }
  line(
    head,
    lip,
    0.0028,
    [-0.041, 0.079, -0.115],
    [-0.022, 0.073, -0.123],
    [0, 0.072, -0.125],
    [0.022, 0.073, -0.123],
    [0.041, 0.08, -0.115]
  );

  // Layer 1: Tightly fitted salon-tapered under-cap & clean nape (replaces bloated egg ovals!)
  const scalp = oval(head, hairBase, 0, 0.194, 0.012, 0.124, 0.092, 0.124);
  scalp.rotation.x = 0.08;
  const nape = lathe(head, hairBase, 0.96, [
    [0.001, 0.025],
    [0.072, 0.035],
    [0.106, 0.088],
    [0.124, 0.155],
    [0.122, 0.215],
    [0.085, 0.252],
    [0.001, 0.264],
  ]);
  nape.position.set(0, 0.006, 0.014);
  nape.scale.set(1.01, 1.0, 0.96);

  // Subtle tapered sideburns in front of ears
  for (const s of [-1, 1]) {
    sculptLock(
      head,
      hairBase,
      [
        [s * 0.124, 0.195, -0.042],
        [s * 0.129, 0.156, -0.038],
        [s * 0.124, 0.116, -0.032],
      ],
      0.022,
      0.011,
      s * 0.35,
      10
    );
  }

  // Layer 2: Signature voluminous swept-over quiff & crown waves (part at x ~ +0.062, sweeping left/back)
  const quiffGroup = groupAt(head, 0, 0, 0);
  const mainWaves: { pts: XYZ[]; w: number; th: number; roll: number; mat: THREE.Material }[] = [
    // Front hero wave lifting off forehead with natural S-curve flow
    {
      pts: [
        [0.058, 0.218, -0.112],
        [0.018, 0.282, -0.122],
        [-0.048, 0.296, -0.094],
        [-0.104, 0.274, -0.022],
        [-0.112, 0.222, 0.068],
      ],
      w: 0.044,
      th: 0.022,
      roll: -0.25,
      mat: hairLight,
    },
    {
      pts: [
        [0.064, 0.228, -0.088],
        [0.016, 0.304, -0.088],
        [-0.058, 0.308, -0.048],
        [-0.112, 0.276, 0.028],
        [-0.104, 0.198, 0.108],
      ],
      w: 0.046,
      th: 0.024,
      roll: -0.18,
      mat: hairLight,
    },
    {
      pts: [
        [0.048, 0.208, -0.12],
        [-0.008, 0.262, -0.128],
        [-0.074, 0.264, -0.095],
        [-0.124, 0.232, -0.025],
        [-0.126, 0.182, 0.052],
      ],
      w: 0.036,
      th: 0.018,
      roll: -0.42,
      mat: hairMid,
    },
    {
      pts: [
        [0.062, 0.244, -0.052],
        [0.004, 0.312, -0.044],
        [-0.066, 0.302, 0.012],
        [-0.102, 0.252, 0.092],
        [-0.072, 0.156, 0.138],
      ],
      w: 0.048,
      th: 0.024,
      roll: -0.1,
      mat: hairLight,
    },
    {
      pts: [
        [0.054, 0.252, -0.012],
        [-0.006, 0.308, 0.008],
        [-0.058, 0.288, 0.068],
        [-0.074, 0.214, 0.128],
        [-0.042, 0.122, 0.142],
      ],
      w: 0.046,
      th: 0.022,
      roll: 0.05,
      mat: hairMid,
    },
    {
      pts: [
        [0.042, 0.256, 0.028],
        [-0.005, 0.296, 0.054],
        [-0.034, 0.258, 0.114],
        [-0.028, 0.172, 0.144],
        [-0.008, 0.094, 0.136],
      ],
      w: 0.046,
      th: 0.022,
      roll: 0.08,
      mat: hairMid,
    },
    // Soft feathered temple sweep on thick side (right side of head / -X)
    {
      pts: [
        [-0.078, 0.236, -0.096],
        [-0.126, 0.234, -0.052],
        [-0.138, 0.204, 0.014],
        [-0.128, 0.152, 0.082],
      ],
      w: 0.034,
      th: 0.017,
      roll: -0.68,
      mat: hairMid,
    },
    {
      pts: [
        [-0.105, 0.205, -0.068],
        [-0.136, 0.188, -0.015],
        [-0.132, 0.154, 0.052],
        [-0.106, 0.108, 0.108],
      ],
      w: 0.032,
      th: 0.015,
      roll: -0.82,
      mat: hairBase,
    },
  ];
  for (const w of mainWaves) {
    sculptLock(quiffGroup, w.mat, w.pts, w.w, w.th, w.roll, 22);
  }

  // Layer 3: Crisp part-side swept-back locks (+X side, sweeping up and back over the left temple)
  const partSideWaves: { pts: XYZ[]; w: number; th: number; roll: number; mat: THREE.Material }[] = [
    {
      pts: [
        [0.074, 0.222, -0.104],
        [0.108, 0.252, -0.078],
        [0.132, 0.244, -0.014],
        [0.126, 0.202, 0.064],
        [0.088, 0.132, 0.126],
      ],
      w: 0.036,
      th: 0.018,
      roll: 0.55,
      mat: hairLight,
    },
    {
      pts: [
        [0.078, 0.236, -0.064],
        [0.118, 0.264, -0.022],
        [0.124, 0.232, 0.056],
        [0.092, 0.162, 0.122],
        [0.048, 0.098, 0.138],
      ],
      w: 0.04,
      th: 0.02,
      roll: 0.35,
      mat: hairMid,
    },
    {
      pts: [
        [0.096, 0.202, -0.078],
        [0.132, 0.202, -0.024],
        [0.134, 0.172, 0.042],
        [0.108, 0.118, 0.102],
      ],
      w: 0.032,
      th: 0.015,
      roll: 0.78,
      mat: hairBase,
    },
    {
      pts: [
        [0.068, 0.252, -0.012],
        [0.086, 0.274, 0.042],
        [0.072, 0.228, 0.108],
        [0.042, 0.144, 0.14],
        [0.018, 0.082, 0.132],
      ],
      w: 0.042,
      th: 0.02,
      roll: 0.2,
      mat: hairMid,
    },
  ];
  for (const w of partSideWaves) {
    sculptLock(head, w.mat, w.pts, w.w, w.th, w.roll, 20);
  }

  // Layer 4: Layered textured back-of-head & nape taper (crisp, natural 3rd-person rear silhouette!)
  const backLocks: { pts: XYZ[]; w: number; th: number; roll: number; mat: THREE.Material }[] = [
    {
      pts: [
        [0.012, 0.278, 0.052],
        [0.004, 0.246, 0.116],
        [0.002, 0.168, 0.146],
        [0.0, 0.082, 0.132],
      ],
      w: 0.046,
      th: 0.02,
      roll: 0.0,
      mat: hairMid,
    },
    {
      pts: [
        [-0.048, 0.258, 0.066],
        [-0.056, 0.214, 0.122],
        [-0.048, 0.142, 0.138],
        [-0.036, 0.072, 0.122],
      ],
      w: 0.038,
      th: 0.017,
      roll: -0.22,
      mat: hairBase,
    },
    {
      pts: [
        [0.052, 0.254, 0.066],
        [0.06, 0.208, 0.12],
        [0.052, 0.136, 0.136],
        [0.038, 0.072, 0.12],
      ],
      w: 0.038,
      th: 0.017,
      roll: 0.22,
      mat: hairBase,
    },
    {
      pts: [
        [-0.092, 0.212, 0.068],
        [-0.094, 0.158, 0.112],
        [-0.072, 0.092, 0.118],
      ],
      w: 0.032,
      th: 0.014,
      roll: -0.45,
      mat: hairBase,
    },
    {
      pts: [
        [0.092, 0.208, 0.068],
        [0.094, 0.154, 0.11],
        [0.072, 0.088, 0.116],
      ],
      w: 0.032,
      th: 0.014,
      roll: 0.45,
      mat: hairBase,
    },
  ];
  for (const w of backLocks) {
    sculptLock(head, w.mat, w.pts, w.w, w.th, w.roll, 16);
  }

  batch(quiffGroup);
  batch(head);
  return { head, quiffGroup };
}

function makeFigure(parent: THREE.Group) {
  const wool = knit();
  const cotton = matte('#303949', 0.8);
  const skin = matte('#e9b18b', 0.84);
  const sole = matte('#d7d0bf');
  const shoe = matte('#ece8df');
  const silver = matte('#d4d7db', 0.26, 0.72);
  const black = matte('#141519');
  const torso = groupAt(parent);
  const shirt = matte('#ffffff');
  shirt.map = paint(256, 64, (ctx) => {
    ctx.fillStyle = '#fffdf6';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#91badd';
    for (let x = 0; x < 256; x += 16) ctx.fillRect(x, 0, 7, 64);
  });
  lathe(torso, wool, 0.686, [
    [0, -0.027],
    [0.145, -0.028],
    [0.17, -0.014],
    [0.17, 0.029],
    [0.188, 0.08],
    [0.178, 0.23],
    [0.201, 0.38],
    [0.197, 0.449],
    [0.145, 0.502],
    [0.08, 0.519],
    [0, 0.519],
  ]);
  cyl(torso, wool, 0, 0.006, 0, 0.174, 0.059, 0.172).scale.z = 0.696;
  cyl(torso, skin, 0, 0.551, 0, 0.063, 0.135, 0.076);
  cyl(torso, shirt, 0, 0.535, 0, 0.09, 0.062, 0.105).scale.z = 0.96;
  oval(torso, shirt, 0, 0.459, -0.098, 0.074, 0.096, 0.044);
  const collar = lathe(torso, wool, 0.88, [
    [0.096, 0.48],
    [0.127, 0.51],
    [0.119, 0.553],
    [0.099, 0.562],
    [0.092, 0.53],
  ]);
  collar.position.z = 0.029;
  for (const s of [-1, 1]) {
    const lapel = box(torso, shirt, s * 0.049, 0.502, -0.118, 0.052, 0.098, 0.014, 0.006);
    lapel.rotation.set(-0.29, s * -0.24, -s * 0.44);
    line(
      torso,
      wool,
      0.017,
      [0, 0.36, -0.128],
      [s * 0.057, 0.458, -0.132],
      [s * 0.118, 0.509, -0.079],
      [s * 0.116, 0.538, 0.016]
    );
    line(torso, silver, 0.003, [0, 0.36, -0.145], [s * 0.055, 0.459, -0.149], [s * 0.117, 0.509, -0.095]);
  }
  line(torso, silver, 0.004, [0, -0.018, -0.122], [0, 0.09, -0.133], [0, 0.22, -0.125], [0, 0.36, -0.145]);
  box(torso, silver, 0, 0.344, -0.147, 0.013, 0.043, 0.009, 0.003);
  const tie = createSequinTie(torso);
  tie.position.set(0, 0.5, -0.158);
  tie.visible = false;
  const { head, quiffGroup } = portrait(torso, skin);
  batch(torso);
  const hips = oval(parent, cotton, 0, 0, 0, 0.167, 0.112, 0.12);

  const limbs = [-1, 1].map((s) => {
    const thigh = groupAt(parent);
    const shin = groupAt(parent);
    const upper = groupAt(parent);
    const lower = groupAt(parent);
    const foot = groupAt(parent);
    lathe(thigh, cotton, 1.08, [
      [0, -0.06],
      [0.078, -0.027],
      [0.091, 0.089],
      [0.076, 0.311],
      [0.066, 0.432],
      [0, 0.482],
    ]);
    lathe(shin, cotton, 1.04, [
      [0, -0.051],
      [0.064, -0.016],
      [0.071, 0.114],
      [0.056, 0.361],
      [0.059, 0.432],
      [0, 0.438],
    ]);
    mesh(upper, new THREE.CapsuleGeometry(0.076, 0.302, 6, 16), wool, 0, 0.15, 0);
    lathe(lower, wool, 1, [
      [0, -0.057],
      [0.068, -0.025],
      [0.074, 0.095],
      [0.061, 0.217],
      [0.05, 0.243],
      [0.049, 0.277],
      [0, 0.278],
    ]);
    cyl(lower, wool, 0, 0.25, 0, 0.051, 0.041);
    oval(lower, skin, 0, 0.316, 0, 0.042, 0.076, 0.049);
    oval(lower, skin, -s * 0.032, 0.318, -0.029, 0.021, 0.041, 0.023);
    if (s < 0) {
      cyl(lower, black, 0, 0.277, 0, 0.052, 0.035);
      cyl(lower, black, -0.049, 0.277, 0, 0.028, 0.014).rotation.z = PI / 2;
      cyl(lower, silver, -0.057, 0.277, 0, 0.023, 0.003).rotation.z = PI / 2;
      cyl(lower, black, -0.059, 0.277, 0, 0.021, 0.003).rotation.z = PI / 2;
    }
    box(foot, sole, 0, -0.072, -0.052, 0.133, 0.037, 0.27, 0.018);
    box(foot, sole, 0, -0.012, 0.077, 0.064, 0.043, 0.009, 0.004);
    box(foot, shoe, 0, -0.04, -0.052, 0.133, 0.069, 0.267, 0.034);
    oval(foot, shoe, 0, -0.006, -0.013, 0.064, 0.066, 0.099);
    for (let i = 0; i < 3; i++) {
      box(foot, shoe, 0, 0.042 - i * 0.01, -0.065 - i * 0.014, 0.067, 0.007, 0.008, 0.003);
    }
    batch(foot);
    batch(lower);
    return { s, thigh, shin, upper, lower, foot };
  });

  // Two-bone IK in the bend plane keeps the shoes and palms attached to moving targets.
  const axis = vec(),
    bend = vec(),
    joint = vec(),
    delta = vec();
  function solve(
    a: THREE.Group,
    b: THREE.Group,
    start: THREE.Vector3,
    end: THREE.Vector3,
    l1: number,
    l2: number,
    bendY: number,
    bendZ: number
  ) {
    axis.subVectors(end, start);
    const d = Math.max(0.001, axis.length());
    axis.normalize();
    bend.set(0, bendY, bendZ);
    bend.addScaledVector(axis, -bend.dot(axis)).normalize();
    const along = (d * d + l1 * l1 - l2 * l2) / (2 * d);
    joint
      .copy(start)
      .addScaledVector(axis, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, l1 * l1 - along * along)));
    a.position.copy(start);
    b.position.copy(joint);
    for (const part of [a, b]) {
      delta.subVectors(part === a ? joint : end, part.position);
      part.scale.y = delta.length() / (part === a ? l1 : l2);
      part.quaternion.setFromUnitVectors(up, delta.normalize());
    }
  }

  const start = vec(),
    hand = vec();
  function pose(
    time: number,
    gait: number,
    cadence: number,
    move: number,
    ride: number,
    runBlend = 0,
    lookYaw = 0,
    lookPitch = 0,
    celebrate = 0,
    footAir = 0,
    airVy = 0,
    jumpLeadSide = 1
  ) {
    const walk = move * (1 - ride);
    const run = clamp(runBlend, 0, 1) * walk;
    const air = clamp(footAir, 0, 1) * (1 - ride);
    const cel = clamp(celebrate, 0, 1);

    // Walking is an inverted pendulum (highest at mid-stance cos^2),
    // whereas RUNNING is a spring-mass bounce: lowest at mid-stance compression (cos^2),
    // highest in airborne FLIGHT PHASE between footstrikes (sin^2)!
    const walkY = 0.93 - 0.036 * walk * Math.cos(gait) ** 2;
    const flight = Math.sin(gait) ** 2; // 0 at mid-stance impact, 1 at airborne stride apex
    const runY = 0.805 + 0.175 * flight;
    const jumpHipY = 0.96 + clamp(airVy * 0.014, -0.05, 0.06);
    const onFootY = lerp(lerp(walkY, runY, run), jumpHipY, air);

    hips.position.set(
      lerp(0.015, 0.028, run) * sin(gait) * walk * (1 - air * 0.8),
      lerp(onFootY, 1.074, ride),
      0.166 * ride
    );
    torso.position.copy(hips.position);
    const baseTorsoX =
      -1.095 * ride -
      lerp(0.075, 0.285, run) * walk +
      0.022 * run * (flight - 0.5) +
      0.008 * sin(time * 2.7) * (1 - ride);
    torso.rotation.set(
      lerp(baseTorsoX, -0.16, air) + (0.11 * (1 - ride) + 0.92 * ride) * cel,
      lerp(0.08, 0.22, run) * sin(gait) * walk * (1 - air * 0.7) * (1 - cel * 0.5),
      lerp(0.024, 0.055, run) * sin(gait) * walk * (1 - air * 0.7) + 0.035 * sin(time * 5.2) * cel
    );
    // Keep head level and focused ahead over the dunes, with smooth world look-tracking & celebration lift
    const lookActive = clamp((Math.abs(lookYaw) + Math.abs(lookPitch)) * 4, 0, 1);
    head.rotation.x =
      0.86 * ride * (1 - 0.78 * cel) +
      0.24 * run * (1 - air * 0.6) +
      0.018 * sin(time * 1.7) +
      lookPitch * (1 - cel * 0.65) +
      0.25 * cel;
    head.rotation.y =
      0.07 * sin(time * 0.8) * (1 - move) * (1 - lookActive) -
      0.11 * run * sin(gait) * (1 - air * 0.7) * (1 - cel * 0.5) +
      lookYaw * (1 - cel * 0.65) +
      0.045 * sin(time * 4.4) * cel;
    // Subtle West Jutland breeze & running/cycling motion in the top quiff locks
    const breeze = 0.009 + 0.022 * Math.max(run, ride * move, air * 0.85);
    quiffGroup.rotation.x = breeze * (0.4 + 0.6 * sin(time * (6.2 + 5.0 * Math.max(run, ride))));
    quiffGroup.rotation.z = breeze * 0.45 * cos(time * 4.7);

    const tuckApex = smoothstep(airVy, -3.6, 2.2);

    for (const { s, thigh, shin, upper, lower, foot } of limbs) {
      // Phase for this leg: s = -1 (left) and s = +1 (right) are 180° opposite
      const legPhase = gait + (s < 0 ? PI : 0);
      const sp = sin(legPhase); // +1 = max forward drive, -1 = max rear extension
      const cp = cos(legPhase); // +1 = swinging forward (knee drive), -1 = stance sweep back

      const walkStride = s * sin(gait);
      const walkLift = Math.max(0, s * cos(gait));

      start.copy(hips.position);
      start.x += s * 0.092;

      // Walking foot trajectory
      const walkFootY = 0.091 + 0.129 * walkLift * walk;
      const walkFootZ = -walkStride * 0.305 * move;
      const walkFootPitch = -0.3 * walkLift * walk;

      // Authentic 2:56 marathon running foot cycle (cyclic ellipse with true flight + high heel kick-up):
      // - Stance (cp < 0, sp transitioning +0.4 -> -0.6): planted briefly near sand (y ~ 0.088), then toe-off
      // - Rear heel recovery (sp < -0.15, transitioning into swing): heel whips high toward glutes (y up to 0.56!)
      // - Forward knee drive (cp > 0, sp > 0): high knee carry (y ~ 0.34), foot drops cleanly under hip
      const stanceMask = smoothstep(-cp, 0.35, 0.92) * (1 - smoothstep(Math.abs(sp), 0.32, 0.62));
      const rearKick = Math.max(0, -sp) * (0.52 + 0.48 * Math.max(0, cp + 0.45));
      const swingCarry = Math.max(0, cp) * 0.34;
      const flightLift = Math.max(0, flight - 0.25) * 0.19;
      const rawRunFootY = 0.088 + (0.48 * rearKick + swingCarry + flightLift) * (1 - stanceMask * 0.95);
      const runFootY = lerp(0.088, rawRunFootY, walk);
      // Forward is -Z in rig space! sp > 0 reaches forward (-Z), sp < 0 extends back (+Z)
      const runFootZ = (-0.54 * sp + 0.06 * Math.max(0, -sp)) * walk;
      const runFootPitch =
        (0.42 * Math.max(0, -sp) * (0.4 + 0.6 * Math.max(0, cp + 0.4)) -
          0.32 * Math.max(0, cp) * Math.max(0, sp) -
          0.16 * stanceMask) *
        walk;

      // Smooth mid-air tucked stride pose for on-foot manual jumps
      const isLead = s * jumpLeadSide > 0;
      const airFootY = lerp(0.15, isLead ? 0.39 : 0.31, tuckApex);
      const airFootZ = (isLead ? -0.28 : 0.25) * (0.45 + 0.55 * tuckApex);
      const airFootPitch = (isLead ? -0.26 : 0.38) * tuckApex;

      const onFootFootY = lerp(lerp(walkFootY, runFootY, run), airFootY, air);
      const onFootFootZ = lerp(lerp(walkFootZ, runFootZ, run), airFootZ, air);
      const onFootFootPitch = lerp(lerp(walkFootPitch, runFootPitch, run), airFootPitch, air);

      foot.position.set(
        s * lerp(lerp(0.104, 0.082, run), 0.123, ride),
        lerp(onFootFootY, 0.37 + s * 0.164 * cos(cadence), ride),
        lerp(onFootFootZ, 0.083 - s * 0.164 * sin(cadence), ride)
      );
      foot.rotation.x = onFootFootPitch * (1 - ride) - 0.1 * s * sin(cadence) * ride;
      solve(thigh, shin, start, foot.position, 0.435, 0.427, 0, -1);

      // Shoulder anchor in torso space
      start
        .set(s * 0.192, 0.419, 0)
        .applyQuaternion(torso.quaternion)
        .add(torso.position);

      const walkHandX = s * 0.254;
      const walkHandY = start.y - 0.615 + 0.084 * walkStride ** 2 * walk;
      const walkHandZ = 0.246 * walkStride * move - 0.052;

      // Athletic runner arm drive (opposite to same-side leg: armDrive = -sp)
      // Forward swing brings fist up near chest/chin (-Z, higher Y); back swing drives elbow cleanly past hip (+Z, lower Y)
      const armDrive = -sp;
      const runHandX = s * (0.205 - 0.075 * Math.max(0, armDrive));
      const runHandY = start.y - 0.265 + 0.135 * armDrive;
      const runHandZ = start.z - 0.145 - 0.275 * armDrive;

      const jumpHandX = s * 0.295;
      const jumpHandY = start.y - 0.16 + 0.08 * tuckApex;
      const jumpHandZ = start.z - 0.22;

      const baseHandX = lerp(lerp(lerp(walkHandX, runHandX, run), jumpHandX, air), s * 0.08, ride);
      const baseHandY = lerp(lerp(lerp(walkHandY, runHandY, run), jumpHandY, air), 1.056, ride);
      const baseHandZ = lerp(lerp(lerp(walkHandZ, runHandZ, run), jumpHandZ, air), -0.733, ride);

      // Iconic Ironman Copenhagen 9:56:06 finish-line victory celebration (both arms raised high in V-salute!)
      const celPump = sin(time * 7.2 + s * 0.35);
      const celHandX = start.x + s * (0.285 + 0.032 * celPump);
      const celHandY = start.y + 0.485 + 0.038 * sin(time * 7.2);
      const celHandZ = start.z - 0.085 - 0.025 * cos(time * 7.2);

      hand.set(
        lerp(baseHandX, celHandX, cel),
        lerp(baseHandY, celHandY, cel),
        lerp(baseHandZ, celHandZ, cel)
      );
      // Bend elbows cleanly backwards (+Z in rig space) and slightly down for crisp ~95° runner elbow carriage
      const bendY = lerp(lerp(-ride - 0.34 * run, -0.28, air), -0.35, cel);
      const bendZ = lerp(lerp(1.05 - ride * 0.47 + 0.35 * run, 1.15, air), 0.85, cel);
      solve(upper, lower, start, hand, 0.302, 0.327, bendY, bendZ);
    }
  }
  return { pose, tie };
}

// Shared footprint in pavilion space. The open centre of the sliding doors faces +Z.
export const workshopLayout = {
  x: -28,
  z: -4,
  yaw: 0.35,
  halfWidth: 3.6,
  back: -2.7,
  front: 2.45,
  opening: 2.42,
};
const { x: wx, z: wz, yaw, halfWidth: width, back, front, opening } = workshopLayout;
const walls = [
  [-width, back, width, back],
  [-width, back, -width, front],
  [width, back, width, front],
  [-width, front, -opening, front],
  [opening, front, width, front],
  [-2.58, back, 2.58, -0.96],
];

function localPlan(x: number, z: number, out = new THREE.Vector2()) {
  return out.set((x - wx) * cos(yaw) - (z - wz) * sin(yaw), (x - wx) * sin(yaw) + (z - wz) * cos(yaw));
}

function worldPlan(p: THREE.Vector2, out = new THREE.Vector2()) {
  return out.set(wx + p.x * cos(yaw) + p.y * sin(yaw), wz - p.x * sin(yaw) + p.y * cos(yaw));
}

function slide(p: THREE.Vector2, radius: number) {
  for (const [left, near, right, far] of walls) {
    const dx = p.x - clamp(p.x, left, right);
    const dz = p.y - clamp(p.y, near, far);
    const d = Math.hypot(dx, dz);
    if (d >= radius) continue;
    if (d < 0.00001) {
      if (left === right) p.x = left - Math.sign(left) * radius;
      else p.y = far + radius;
    } else {
      p.x += dx * (radius / d - 1);
      p.y += dz * (radius / d - 1);
    }
  }
  return p;
}

// A small visibility graph is built only on clicks. Keyboard movement slides along the same walls.
function route(start: THREE.Vector3, end: THREE.Vector3, radius: number) {
  const a = localPlan(start.x, start.z);
  const b = slide(localPlan(clamp(end.x, -72, 72), clamp(end.z, -23.5, 65)), radius + 0.04);
  const pad = radius + 0.14;
  const nodes = [a, b];
  for (const s of [-1, 1]) {
    nodes.push(
      new THREE.Vector2(s * (width + pad), back - pad),
      new THREE.Vector2(s * (width + pad), front + pad),
      new THREE.Vector2(s * (opening - pad), front + pad),
      new THREE.Vector2(s * (opening - pad), front - pad)
    );
  }
  function clear(from: THREE.Vector2, to: THREE.Vector2) {
    return !walls.some(([left, near, right, far]) => {
      let lo = 0,
        hi = 1;
      for (const [u, v, min, max] of [
        [from.x, to.x, left, right],
        [from.y, to.y, near, far],
      ]) {
        const d = v - u;
        const margin = radius - 0.015;
        if (Math.abs(d) < 1e-8) {
          if (u < min - margin || u > max + margin) return false;
        } else {
          const t1 = (min - margin - u) / d,
            t2 = (max + margin - u) / d;
          lo = Math.max(lo, Math.min(t1, t2));
          hi = Math.min(hi, Math.max(t1, t2));
        }
      }
      return lo < hi;
    });
  }
  const costs = nodes.map(() => Infinity),
    previous = nodes.map(() => -1);
  const visited = new Set<number>();
  costs[0] = 0;
  while (visited.size < nodes.length) {
    let i = -1;
    for (let k = 0; k < nodes.length; k++) {
      if (!visited.has(k) && (i < 0 || costs[k] < costs[i])) i = k;
    }
    if (i === 1 || costs[i] === Infinity) break;
    visited.add(i);
    for (let j = 0; j < nodes.length; j++) {
      const cost = costs[i] + nodes[i].distanceTo(nodes[j]);
      if (cost < costs[j] && clear(nodes[i], nodes[j])) {
        costs[j] = cost;
        previous[j] = i;
      }
    }
  }
  const path = [];
  for (let i = 1; i > 0; i = previous[i]) path.unshift(worldPlan(nodes[i]));
  return path;
}

function makeSand(scene: THREE.Scene) {
  const count = 132;
  const positions = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(
    THREE.DynamicDrawUsage
  );
  const geometry = new THREE.BufferGeometry().setAttribute('position', positions);
  const plume = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      color: '#ffcf83',
      size: 0.036,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    })
  );
  plume.frustumCulled = false;
  plume.visible = false;
  scene.add(plume);
  const grains = Array.from({ length: count }, () => ({ p: vec(), v: vec(), life: 0 }));
  let cursor = 0,
    emission = 0;

  return {
    emit(pos: THREE.Vector3, heading: number, intensity = 1, nPuff = 5) {
      for (let i = 0; i < nPuff; i++) {
        const grain = grains[cursor++ % count];
        const lateral = (Math.random() - 0.5) * 0.95;
        const backSpeed = (1.1 + Math.random() * 1.9) * intensity;
        grain.p.set(
          pos.x + (Math.random() - 0.5) * 0.1,
          pos.y + 0.04 + Math.random() * 0.05,
          pos.z + (Math.random() - 0.5) * 0.1
        );
        grain.v.set(
          -sin(heading) * backSpeed + cos(heading) * lateral,
          (0.95 + Math.random() * 1.45) * intensity,
          -cos(heading) * backSpeed - sin(heading) * lateral
        );
        grain.life = 0.24 + Math.random() * 0.24;
      }
    },
    burst(pos: THREE.Vector3, impact: number) {
      const nBurst = Math.round(24 + clamp(impact, 0.1, 1) * 24);
      for (let i = 0; i < nBurst; i++) {
        const grain = grains[cursor++ % count];
        const angle = (i / nBurst) * PI * 2 + (Math.random() - 0.5) * 0.35;
        const radial = (1.35 + Math.random() * 2.65) * (0.55 + impact * 0.75);
        grain.p.set(
          pos.x + cos(angle) * (0.14 + Math.random() * 0.18),
          pos.y + 0.06,
          pos.z + sin(angle) * (0.14 + Math.random() * 0.18)
        );
        grain.v.set(
          cos(angle) * radial,
          (1.4 + Math.random() * 2.6) * (0.55 + impact * 0.75),
          sin(angle) * radial
        );
        grain.life = 0.34 + Math.random() * 0.34;
      }
    },
    update(dt: number, pos: THREE.Vector3, heading: number, speed: number) {
      emission += Math.max(0, speed - 1.5) * dt * 13;
      while (emission >= 1) {
        emission--;
        const grain = grains[cursor++ % count];
        const velocity = 1.5 + Math.random() * 2.5;
        grain.p.set(pos.x - sin(heading) * 0.52, pos.y + 0.046, pos.z - cos(heading) * 0.52);
        grain.v.set(
          -sin(heading) * velocity + Math.random() - 0.5,
          1 + Math.random() * 2.5,
          -cos(heading) * velocity + Math.random() - 0.5
        );
        grain.life = 0.28 + Math.random() * 0.32;
      }
      let n = 0;
      for (const grain of grains) {
        if ((grain.life -= dt) <= 0) continue;
        grain.v.y -= 9.81 * dt;
        grain.p.addScaledVector(grain.v, dt);
        positions.setXYZ(n++, grain.p.x, grain.p.y, grain.p.z);
      }
      plume.visible = n > 0;
      geometry.setDrawRange(0, n);
      positions.needsUpdate = true;
    },
  };
}

export function createMagnusCharacter(scene: THREE.Scene): MagnusController {
  const group = groupAt(scene, 0, getTerrainHeight(0, 27), 27);
  group.name = 'Magnus';
  const position = group.position;
  const rig = groupAt(group);
  const { pose, tie } = makeFigure(rig);
  const { bike, wheels, crank } = createShiv(rig);
  const sand = makeSand(scene);
  bike.visible = false;
  pose(0, 0, 0, 0, 0);
  let forward = 0,
    right = 0,
    sprint = false;
  let path: THREE.Vector2[] = [];
  let mount = 0,
    stride = 0,
    phase = 0,
    roll = 0,
    grade = 0,
    distance = 0,
    side = 1;
  let velocity = 0;
  let walkDuration = 0;
  let boostTimer = 0;
  let yawRate = 0;
  let carveLean = 0;
  let pitchAngle = 0;
  let camberAngle = 0;
  let prevGroundY = position.y;
  let prevGroundVy = 0;
  let vy = 0;
  let airCooldown = 0;
  let squash = 0;
  let squashVel = 0;
  let manualJump = false;
  let footAirBlend = 0;
  let jumpLeadSide = 1;
  let lookTarget: THREE.Vector3 | null = null;
  let lookYaw = 0;
  let lookPitch = 0;
  let celebrationTimer = 0;
  let celebrationBlend = 0;

  const normal = vec();
  const puffPos = vec();
  const localPoint = new THREE.Vector2(),
    worldPoint = new THREE.Vector2();
  const controller: MagnusController = {
    group,
    position,
    heading: PI,
    speed: 0,
    runBlend: 0,
    isRidingBike: false,
    isWearingGreenTie: false,
    airborne: false,
    airTime: 0,
    setInput(f, r, fast) {
      forward = f;
      right = r;
      sprint = fast;
      if (f || r) path = [];
    },
    setMoveTarget(target) {
      path = target ? route(position, target, controller.isRidingBike ? 0.82 : 0.39) : [];
    },
    teleportTo(x, z, facingHeading = controller.heading) {
      path = [];
      velocity = controller.speed = controller.runBlend = walkDuration = distance = grade = 0;
      controller.airborne = false;
      controller.airTime = 0;
      vy = prevGroundVy = yawRate = carveLean = pitchAngle = camberAngle = 0;
      squash = squashVel = boostTimer = airCooldown = 0;
      manualJump = false;
      footAirBlend = 0;
      celebrationTimer = 0;
      celebrationBlend = 0;
      controller.heading = facingHeading;
      group.rotation.y = facingHeading - PI;
      rig.rotation.set(0, 0, 0);
      rig.scale.set(1, 1, 1);
      x = clamp(x, -72, 72);
      z = clamp(z, -23.5, 65);
      const y = getTerrainHeight(x, z);
      position.set(x, y, z);
      prevGroundY = y;
    },
    setRidingBike(riding) {
      if (controller.isRidingBike === riding) return;
      controller.isRidingBike = riding;
      distance = 0;
      manualJump = false;
      if (riding) {
        walkDuration = 0;
        controller.runBlend = 0;
        if (controller.airborne) {
          controller.airborne = false;
          controller.airTime = 0;
          vy = 0;
          footAirBlend = 0;
        }
      } else {
        controller.airborne = false;
        controller.airTime = 0;
        vy = 0;
        boostTimer = 0;
      }
      const goal = path.at(-1);
      if (goal) controller.setMoveTarget(vec(goal.x, 0, goal.y));
    },
    setWearingGreenTie(wearing) {
      controller.isWearingGreenTie = tie.visible = wearing;
    },
    setBoost(seconds) {
      boostTimer = Math.max(boostTimer, seconds);
    },
    getEstimatedWatts() {
      if (!controller.isRidingBike || controller.speed < 0.25 || controller.airborne) return 0;
      const boostBonus = boostTimer > 0 ? 45 : 0;
      return Math.round(clamp(146 + controller.speed * 15 + grade * 420 + boostBonus, 80, 520));
    },
    jump() {
      if (controller.airborne || airCooldown > 0) return false;
      const riding = controller.isRidingBike;
      controller.airborne = true;
      controller.airTime = 0;
      manualJump = true;
      jumpLeadSide = side;
      if (riding) {
        vy = 4.3;
        squash = 0.055;
        squashVel = 1.4;
        sand.emit(position, controller.heading, 1.15, 10);
      } else {
        vy = 5.4;
        squash = 0.05;
        squashVel = 1.6;
        sand.emit(position, controller.heading, 1.05, 10);
      }
      return true;
    },
    setLookTarget(target) {
      lookTarget = target ? target.clone() : null;
    },
    triggerCelebration(durationSec = 2.6) {
      const dur = Math.max(0.6, durationSec);
      celebrationTimer = Math.max(celebrationTimer, dur);
    },
    update(dt, time, cameraYaw, onFootprint, onStepSound, onLand) {
      dt = clamp(dt, 0, 0.1);
      boostTimer = Math.max(0, boostTimer - dt);
      airCooldown = Math.max(0, airCooldown - dt);

      const riding = controller.isRidingBike;
      mount = clamp(mount + (riding ? 1 : -1) * dt * 2, 0, 1);
      const ride = smoothstep(mount, 0, 1);
      bike.visible = ride > 0;
      bike.scale.setScalar(Math.max(0.001, ride));

      // The camera orbits from +Z towards +X. Heading is atan2(world X, world Z).
      let dx = -forward * sin(cameraYaw) + right * cos(cameraYaw);
      let dz = -forward * cos(cameraYaw) - right * sin(cameraYaw);
      let remaining = Infinity;
      let inputMag = Math.min(1, Math.hypot(dx, dz));
      if (path.length) {
        dx = path[0].x - position.x;
        dz = path[0].y - position.z;
        remaining = Math.hypot(dx, dz);
        inputMag = remaining > 0.065 ? 1 : 0;
      }

      // Snappy on-foot acceleration: brisk walk (4.7 m/s), breaking cleanly into a 2:56 marathon run
      // after ~0.95s of continuous movement (or immediately on Shift)!
      const activelyMovingOnFoot =
        !riding && inputMag > 0.08 && (controller.speed > 0.25 || velocity > 0.25 || walkDuration < 0.2);
      if (activelyMovingOnFoot) {
        walkDuration = Math.min(4, walkDuration + dt);
      } else {
        walkDuration = Math.max(0, walkDuration - dt * 5.0);
      }
      const autoRun = smoothstep(walkDuration, 0.9, 1.55);

      const boostMult = riding && boostTimer > 0 ? 1.18 : 1.0;
      const onFootMaxSpeed = sprint ? 9.8 : lerp(4.7, 8.6, autoRun);
      const maxSpeed = riding ? (sprint ? 12.2 : 7.5) * boostMult : onFootMaxSpeed;
      const speed = path.length
        ? path.length === 1
          ? Math.min(maxSpeed, remaining * 7)
          : maxSpeed
        : maxSpeed * inputMag;

      const prevHeading = controller.heading;
      if (speed > 0.001) {
        const turn = Math.atan2(dx, dz) - controller.heading;
        const steerRate = riding ? (controller.airborne ? 3.5 : 9) : 15;
        controller.heading += Math.atan2(sin(turn), cos(turn)) * (1 - Math.exp(-dt * steerRate));
      }
      const heading = controller.heading;
      group.rotation.y = heading - PI;

      const dYaw = Math.atan2(sin(heading - prevHeading), cos(heading - prevHeading));
      const rawYawRate = dt > 0.0001 ? dYaw / dt : 0;
      yawRate = THREE.MathUtils.damp(yawRate, rawYawRate, 8, dt);

      // Slope momentum for the S-Works Shiv: downhill grants free gravity speed up to ~56 km/h,
      // uphill gently resists unless sprinting (Shift).
      let targetSpeed = speed;
      if (riding && !controller.airborne) {
        const maxDownhillCap = 15.6 * boostMult;
        if (grade < -0.01) {
          const downhillBonus = clamp(-grade * 14.0, 0, 3.6);
          if (speed > 0.1) {
            targetSpeed = Math.min(maxDownhillCap, speed + downhillBonus);
            velocity = Math.min(maxDownhillCap, velocity + clamp(-grade, 0, 0.35) * 8.5 * dt);
          } else if (velocity > 1.2) {
            // Freewheel gravity coasting downhill
            velocity = Math.min(maxDownhillCap, velocity + clamp(-grade, 0, 0.35) * 6.5 * dt);
          }
        } else if (grade > 0.01 && speed > 0.1) {
          const uphillDrag = sprint ? clamp(grade * 1.4, 0, 1.0) : clamp(grade * 5.2, 0, 2.6);
          targetSpeed = Math.max(2.0, speed - uphillDrag);
        }
      }

      if (controller.airborne) {
        // Maintain ballistic horizontal momentum in the air with minimal aero drag
        velocity = THREE.MathUtils.damp(velocity, Math.max(velocity * 0.96, targetSpeed), 0.6, dt);
      } else {
        const accelLambda = riding ? (boostTimer > 0 ? 7.8 : 5) : 11;
        velocity = THREE.MathUtils.damp(velocity, targetSpeed, accelLambda, dt);
      }
      if (velocity < 0.01) velocity = 0;

      const step = Math.min(remaining, velocity * dt);
      const bearing = path.length ? Math.atan2(dx, dz) : heading;
      const oldX = position.x,
        oldZ = position.z;
      let x = oldX + step * sin(bearing),
        z = oldZ + step * cos(bearing);
      const local = localPlan(x, z, localPoint);
      if (Math.abs(local.x) < 5 && Math.abs(local.y) < 4) {
        const p = worldPlan(slide(local, 0.39 + 0.43 * ride), worldPoint);
        x = p.x;
        z = p.y;
      }
      x = clamp(x, -72, 72);
      z = clamp(z, -23.5, 65);
      if (path.length && Math.hypot(path[0].x - x, path[0].y - z) < 0.065) {
        path.shift();
        if (!path.length) velocity = 0;
      }
      const moved = Math.hypot(x - oldX, z - oldZ);
      controller.speed = dt ? moved / dt : 0;
      const targetRunBlend = riding ? 0 : smoothstep(controller.speed, 4.9, 7.2);
      controller.runBlend = THREE.MathUtils.damp(controller.runBlend, targetRunBlend, 12, dt);
      if (controller.runBlend < 0.001) controller.runBlend = 0;

      const deckEdge = Math.min(4.075 - Math.abs(local.x), 4.15 - local.y, local.y + 2.9);
      const decking = 0.038 * smoothstep(deckEdge, -0.08, 0.08);
      const groundY = getTerrainHeight(x, z) + decking;
      const groundVy = dt > 0.0001 ? (groundY - prevGroundY) / dt : 0;

      // Dune-crest airtime detection & ballistic flight
      if (!controller.airborne) {
        const onDeck = decking > 0.005;
        const crestDrop = prevGroundVy - groundVy;
        const slopeDropRate = dt > 0.0001 ? crestDrop / dt : 0;
        const launchOverCrest =
          riding &&
          ride > 0.85 &&
          !onDeck &&
          airCooldown <= 0 &&
          controller.speed > 5.8 &&
          prevGroundVy > 0.24 &&
          ((crestDrop > 0.16 && groundVy < prevGroundVy - 0.16) ||
            (slopeDropRate > 6.5 && groundVy < prevGroundVy));

        if (launchOverCrest) {
          controller.airborne = true;
          controller.airTime = 0;
          vy = clamp(Math.max(prevGroundVy, 1.45 + (controller.speed - 5.8) * 0.18), 1.45, 4.3);
        }
      }

      if (controller.airborne) {
        controller.airTime += dt;
        vy -= 15.5 * dt;
        const nextY = position.y + vy * dt;
        if (nextY <= groundY) {
          const impact = clamp(-vy / 7.5, 0.2, 1.0);
          position.set(x, groundY, z);
          controller.airborne = false;
          controller.airTime = 0;
          manualJump = false;
          vy = 0;
          airCooldown = 0.28;
          squashVel -= impact * 3.8;
          squash = clamp(squash - impact * 0.06, -0.16, 0.08);
          sand.burst(position, riding ? impact : impact * 0.72);
          onLand?.(impact);
        } else {
          position.set(x, nextY, z);
        }
      } else {
        position.set(x, groundY, z);
      }
      prevGroundY = groundY;
      prevGroundVy = groundVy;

      // Damped spring compression on touchdown
      squashVel += (-130 * squash - 16 * squashVel) * dt;
      squash += squashVel * dt;
      if (Math.abs(squash) < 0.0005 && Math.abs(squashVel) < 0.001) {
        squash = 0;
        squashVel = 0;
      }
      const sy = clamp(1 + squash, 0.84, 1.08);
      const sxz = 1 / Math.sqrt(sy);
      rig.scale.set(sxz, sy, sxz);

      getTerrainNormal(x, z, normal);
      grade = -(normal.z * cos(heading) + normal.x * sin(heading)) / normal.y;

      const bunnyLift =
        controller.airborne && manualJump && riding
          ? 0.16 * clamp(vy / 4.3, -0.25, 1.0)
          : 0;
      const targetPitch = controller.airborne
        ? clamp(Math.atan2(vy, Math.max(controller.speed, 3.2)) * 0.85 + bunnyLift, -0.48, 0.52) * ride
        : Math.atan(grade) * ride;
      pitchAngle = THREE.MathUtils.damp(pitchAngle, targetPitch, controller.airborne ? 7 : 12, dt);

      const speedFactor = smoothstep(controller.speed, 1.4, 8.5);
      const bikeCarve = clamp(yawRate * speedFactor * 0.14, -0.4, 0.4) * ride;
      const runCarve = clamp(yawRate * controller.runBlend * 0.055, -0.16, 0.16) * (1 - ride);
      carveLean = THREE.MathUtils.damp(carveLean, bikeCarve + runCarve, 10, dt);

      const targetCamber =
        (normal.x * cos(heading) - normal.z * sin(heading)) * ride * (controller.airborne ? 0.25 : 1.0);
      camberAngle = THREE.MathUtils.damp(camberAngle, targetCamber, 10, dt);

      rig.rotation.x = pitchAngle;
      rig.rotation.z = clamp(camberAngle + carveLean, -0.52, 0.52);

      // Smooth mid-air pose blend for on-foot jumps
      const targetFootAir = controller.airborne && !riding ? 1 : 0;
      footAirBlend = THREE.MathUtils.damp(footAirBlend, targetFootAir, targetFootAir > 0 ? 14 : 18, dt);
      if (footAirBlend < 0.001) footAirBlend = 0;

      // Dynamic head-tracking toward nearby artifact / signpost / totem
      let targetLookYaw = 0;
      let targetLookPitch = 0;
      if (lookTarget) {
        const headY = position.y + lerp(1.52, 1.32, ride);
        const tx = lookTarget.x - position.x;
        const ty = lookTarget.y - headY;
        const tz = lookTarget.z - position.z;
        const fwdDist = tx * sin(heading) + tz * cos(heading);
        const rightDist = -tx * cos(heading) + tz * sin(heading);
        const horizDist = Math.hypot(fwdDist, rightDist);
        if (horizDist > 0.15) {
          const frontFactor = smoothstep(fwdDist / horizDist, -0.45, 0.05);
          const rawYaw = Math.atan2(-rightDist, fwdDist);
          const rawPitch = Math.atan2(ty, Math.max(0.5, horizDist));
          targetLookYaw = clamp(rawYaw, -0.52, 0.52) * frontFactor;
          targetLookPitch = clamp(rawPitch, -0.22, 0.22) * frontFactor;
        }
      }
      lookYaw = THREE.MathUtils.damp(lookYaw, targetLookYaw, 7.5, dt);
      lookPitch = THREE.MathUtils.damp(lookPitch, targetLookPitch, 7.5, dt);

      // Ironman Copenhagen 9:56:06 finish-line victory celebration envelope
      if (celebrationTimer > 0) {
        celebrationTimer = Math.max(0, celebrationTimer - dt);
      }
      const targetCelebrate = celebrationTimer > 0 ? smoothstep(celebrationTimer, 0, 0.45) : 0;
      celebrationBlend = THREE.MathUtils.damp(
        celebrationBlend,
        targetCelebrate,
        celebrationTimer > 0.45 ? 11 : 7,
        dt
      );
      if (celebrationBlend < 0.001) celebrationBlend = 0;

      const move = Math.min(1, controller.speed / 1.8);
      // Crisp 182+ spm marathon cadence at full running stride
      const strideLength = lerp(1.06, 1.38, controller.runBlend);
      if (!controller.airborne) {
        stride += (moved * PI) / strideLength;
      }
      roll += (moved / 0.344) * ride * (controller.airborne ? 0.85 : 1);
      if (!controller.airborne) {
        phase += ((moved * 2 * PI) / 6.1) * ride;
      }
      crank.rotation.x = -phase;
      for (const wheel of wheels) wheel.rotation.x = -roll;
      pose(
        time,
        stride,
        phase,
        move,
        ride,
        controller.runBlend,
        lookYaw,
        lookPitch,
        celebrationBlend,
        footAirBlend,
        vy,
        jumpLeadSide
      );
      if (tie.visible) {
        tie.rotation.z =
          0.045 * sin(time * 4) + (0.065 + 0.075 * controller.runBlend) * move * sin(stride);
      }

      if (!controller.airborne) {
        distance += moved;
        const spacing = riding ? 0.68 : strideLength;
        while (distance >= spacing) {
          distance -= spacing;
          const lateral = riding ? 0 : 0.107 * side;
          const trail = distance + (riding ? 0.48 : 0);
          const fpX = x - lateral * cos(heading) - trail * sin(heading);
          const fpZ = z + lateral * sin(heading) - trail * cos(heading);
          onFootprint(fpX, fpZ, heading, riding);
          onStepSound(riding, controller.speed);
          if (!riding && controller.runBlend > 0.55) {
            const puffStrength = smoothstep(controller.runBlend, 0.55, 1.0);
            puffPos.set(fpX, position.y, fpZ);
            sand.emit(
              puffPos,
              heading,
              0.72 + 0.45 * puffStrength,
              Math.round(4 + 3 * puffStrength)
            );
          }
          side *= -1;
        }
      }
      sand.update(dt, position, heading, controller.airborne ? 0 : controller.speed * ride);
    },
  };
  return controller;
}
