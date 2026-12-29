import * as THREE from 'three';
import type { InteractiveHotspot } from '../types';
import { PROJECT_CASES, type ProjectCase } from '../data/magnusData';
import { getTerrainHeight } from './terrain';
import { miniature } from './magnusCharacter';

export interface ProjectsSystem {
  group: THREE.Group;
  hotspots: InteractiveHotspot[];
  setProjectMastered(projectId: string): void;
  update(time: number, hoveredId: string | null): void;
}

const { groupAt, mesh, oval, cyl, ring, line, box, matte, paint, batch } = miniature;
const { PI, sin, cos } = Math;
type Point = [number, number, number];

function plaque(parent: THREE.Group, item: ProjectCase, brass: THREE.Material, core: boolean) {
  const panel = groupAt(parent, 0, 0.758, core ? 0.818 : 0.609);
  panel.rotation.x = -0.168;
  const w = core ? 1.64 : 1.374;
  const h = w / 3.75;
  box(panel, brass, 0, 0, 0, w, h, 0.066, 0.021);
  const engraving = paint(1500, 400, (ctx) => {
    const satin = ctx.createLinearGradient(0, 0, 140, 400);
    satin.addColorStop(0, '#d7aa69');
    satin.addColorStop(0.42, '#f4d79b');
    satin.addColorStop(1, '#e1b979');
    ctx.fillStyle = satin;
    ctx.fillRect(0, 0, 1500, 400);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = i % 2 ? '#faffff16' : '#5938000a';
      ctx.fillRect(0, i, 1500, 1);
    }
    ctx.strokeStyle = '#8b612f';
    ctx.lineWidth = 5;
    ctx.strokeRect(26, 26, 1448, 348);
    ctx.textAlign = 'center';
    ctx.font = 'bold 117px Arial, sans-serif';
    ctx.fillStyle = '#fbe5be';
    ctx.fillText(item.title, 750, 210, 1330);
    ctx.fillStyle = '#21190f';
    ctx.fillText(item.title, 750, 206, 1330);
    ctx.font = 'bold 60px Arial, sans-serif';
    ctx.fillText(item.status.toUpperCase(), 750, 310, 1330);
  });
  // Lift only the brass at dusk, keeping the engraved strokes dark.
  const enamel = new THREE.MeshStandardMaterial({
    map: engraving,
    emissiveMap: engraving,
    emissive: '#ffffff',
    emissiveIntensity: 0.22,
    metalness: 0.28,
    roughness: 0.64,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const face = mesh(panel, new THREE.PlaneGeometry(w - 0.042, h - 0.04), enamel, 0, 0, 0.034);
  face.castShadow = face.receiveShadow = false;
}

function travertineTexture() {
  const tex = paint(512, 512, (ctx) => {
    let seed = 4219;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = '#ede0ca';
    ctx.fillRect(0, 0, 512, 512);
    // Warm sedimentary travertine veins
    for (let y = 0; y < 512; y += 3) {
      const wave = sin(y * 0.055) * 0.5 + 0.5;
      ctx.fillStyle = wave > 0.5 ? '#f6ebd7' : '#d6c1a0';
      ctx.globalAlpha = 0.16 + rand() * 0.14;
      ctx.fillRect(0, y, 512, 2 + rand() * 4);
    }
    // Fine sandstone mineral grain & natural travertine pores
    for (let i = 0; i < 9500; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.48 ? '#fff7e6' : '#9c8260';
      ctx.globalAlpha = rand() * 0.18;
      if (rand() > 0.86) {
        ctx.fillRect(x, y, 4 + rand() * 14, 1 + rand() * 1.6);
      } else {
        const d = 0.8 + rand() * 2.2;
        ctx.fillRect(x, y, d, d);
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 3.2);
  return tex;
}

function brushedBrassMaterial() {
  const grain = paint(256, 256, (ctx) => {
    let seed = 9103;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = '#e8e8e8';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const y = rand() * 256;
      ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#8b7755';
      ctx.globalAlpha = rand() * 0.14;
      ctx.fillRect(rand() * 256, y, 22 + rand() * 80, 0.7 + rand() * 0.6);
    }
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({
    color: '#e6bd78',
    metalness: 0.78,
    roughness: 0.28,
    bumpMap: grain,
    bumpScale: 0.0005,
  });
  return mat;
}

function terrace(parent: THREE.Group, brass: THREE.Material) {
  const steps = groupAt(parent);
  const grain = travertineTexture();
  const travertine = new THREE.MeshStandardMaterial({
    color: '#e5d5bc',
    map: grain,
    bumpMap: grain,
    bumpScale: 0.0045,
    roughness: 0.88,
    metalness: 0.02,
    emissive: new THREE.Color('#3c2c18'),
    emissiveIntensity: 0.09,
  });
  const sandstone = new THREE.MeshStandardMaterial({
    color: '#d9c19c',
    map: grain,
    bumpMap: grain,
    bumpScale: 0.005,
    roughness: 0.9,
    metalness: 0.02,
    emissive: new THREE.Color('#382816'),
    emissiveIntensity: 0.08,
  });
  cyl(steps, travertine, 0, -0.093, 0, 5.155, 0.24, 5.18, 96);
  for (const r of [1.32, 1.43, 4.914]) ring(steps, brass, 0, 0.029, 0, r, 0.009).rotation.x = PI / 2;

  // Radial joints separate the precast stones and keep the southern approach clear.
  for (let tier = 0; tier < 3; tier++) {
    const inner = 5.12 + tier * 0.474,
      outer = inner + 0.48;
    const rise = 0.144 + tier * 0.177;
    for (let i = 0; i < 18; i++) {
      const start = PI * 0.5 + (i - 9) * 0.2 + 0.0013;
      const end = start + 0.1974;
      const segment = new THREE.Shape();
      segment.absarc(0, 0, outer, start, end, false);
      segment.absarc(0, 0, inner, end, start, true);
      segment.closePath();
      const stone = new THREE.ExtrudeGeometry(segment, {
        depth: rise + 0.36,
        bevelSegments: 1,
        bevelSize: 0.005,
        bevelThickness: 0.008,
        curveSegments: 5,
      });
      stone.rotateX(-PI / 2);
      mesh(steps, stone, tier === 1 ? travertine : sandstone, 0, -0.36, 0);
    }
  }
  batch(steps);
}

function ledger(p: THREE.Group, brass: THREE.Material, glass: THREE.Material, light: THREE.Material) {
  const gimbals = [1.06, 0.936, 0.826].map((r, i) => {
    const hoop = groupAt(p);
    ring(hoop, brass, 0, 0, 0, r, 0.024 - i * 0.003);
    for (const s of [-1, 1]) oval(hoop, brass, s * r, 0, 0, 0.044, 0.044, 0.044);
    batch(hoop);
    return hoop;
  });
  const paper = matte('#f4dec1', 0.46, 0.24);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) box(p, paper, s * 0.226, -0.435 + i * 0.056, 0, 0.351, 0.036, 0.47, 0.012);
    box(p, brass, s * 0.226, -0.482, 0, 0.385, 0.045, 0.505, 0.016);
  }
  batch(p);
  const invoices = Array.from({ length: 6 }, (_, i) => {
    const slip = groupAt(p);
    box(slip, glass, 0, 0, 0, 0.342, 0.432, 0.026, 0.012);
    box(slip, light, -0.073, 0.143, 0.017, 0.114, 0.032, 0.006);
    for (let j = 0; j < 4; j++) {
      box(slip, brass, 0, 0.062 - j * 0.061, 0.017, 0.26, 0.012, 0.007);
    }
    oval(slip, light, 0.116, 0.14, 0.018, 0.024, 0.024, 0.01);
    batch(slip);
    return { slip, side: i % 2 ? 1 : -1 };
  });
  return (time: number) => {
    gimbals.forEach((g, i) => {
      g.rotation.set(
        0.21 + i * 0.542,
        0.67 * sin(time * 0.45 + i * 1.6) + i * 0.55,
        time * (0.2 + i * 0.064)
      );
    });
    invoices.forEach(({ slip, side }, i) => {
      const t = (time * 0.31 + i / 6) % 1;
      const sort = THREE.MathUtils.smoothstep(t, 0.22, 0.93);
      slip.position.set(side * 0.226 * sort, 0.674 - 0.869 * t, 0.151 * sin(t * PI));
      slip.rotation.set(-PI * 0.5 * sort, 0.31 * side * (1 - sort), 0);
      slip.scale.setScalar(
        THREE.MathUtils.smoothstep(t, 0, 0.16) * (1 - THREE.MathUtils.smoothstep(t, 0.88, 1))
      );
    });
  };
}

function clinic(p: THREE.Group, brass: THREE.Material, glass: THREE.Material, light: THREE.Material) {
  const ivory = matte('#f6e5bc', 0.48);
  box(p, brass, 0, -0.343, 0, 1.11, 0.063, 0.76, 0.019);
  box(p, glass, 0, -0.123, 0, 1.024, 0.411, 0.665, 0.021);
  for (const s of [-1, 1]) {
    for (const z of [-0.298, 0.298]) box(p, ivory, 0.467 * s, -0.133, z, 0.043, 0.423, 0.047);
    box(p, ivory, s * 0.347, 0.093, 0, 0.441, 0.059, 0.76, 0.018);
    box(p, brass, s * 0.104, -0.158, 0.346, 0.016, 0.319, 0.014);
  }
  box(p, ivory, 0, 0.038, 0.03, 0.353, 0.552, 0.691, 0.017);
  box(p, glass, 0, -0.178, 0.386, 0.213, 0.306, 0.02);
  for (const a of [0, PI / 2]) box(p, light, 0, 0.166, 0.39, 0.066, 0.212, 0.031, 0.009).rotation.z = a;
  const tips = groupAt(p);
  const nodes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    line(p, brass, 0.012, [0, 0.319, 0], [0, 0.403, 0], [0.294 * s, 0.493, 0]);
    for (const k of [-1, 1]) {
      const x = 0.294 * s + 0.135 * k;
      line(p, brass, 0.009, [0.294 * s, 0.493, 0], [x, 0.669, 0]);
      nodes.push(oval(tips, light, x, 0.669, 0, 0.052, 0.052, 0.052));
    }
    oval(p, brass, 0.294 * s, 0.493, 0, 0.049, 0.049, 0.049);
  }
  batch(p);
  return (time: number) => {
    p.rotation.y = 0.34 * sin(time * 0.65);
    nodes.forEach((node, i) => node.scale.setScalar(0.05 + 0.016 * cos(time * 2.7 - i * 0.8)));
  };
}

function pharmacy(p: THREE.Group, brass: THREE.Material, glass: THREE.Material, light: THREE.Material) {
  const helix = groupAt(p);
  const milk = matte('#def5eb', 0.31, 0.23);
  const chain = (i: number, s: number): Point => [
    0.298 * s * cos(i * 0.569),
    -0.632 + i * 0.079,
    0.298 * s * sin(i * 0.569),
  ];
  for (let i = 0; i <= 16; i++) {
    const a = chain(i, -1),
      b = chain(i, 1);
    line(helix, brass, 0.01, a, b);
    for (const s of [-1, 1]) {
      oval(helix, s > 0 ? light : milk, ...chain(i, s), 0.046, 0.046, 0.046);
      if (i) line(helix, s > 0 ? milk : light, 0.017, chain(i - 1, s), chain(i, s));
    }
  }
  batch(helix);
  for (const s of [-1, 1]) {
    const x = 0.485 * s;
    cyl(p, glass, x, -0.416, 0.054, 0.093, 0.379);
    cyl(p, glass, x, -0.204, 0.054, 0.053, 0.054, 0.092);
    cyl(p, light, x, -0.487, 0.054, 0.077, 0.219);
    cyl(p, brass, x, -0.15, 0.054, 0.07, 0.07);
    ring(p, milk, x, -0.409, 0.054, 0.094, 0.008).rotation.x = PI / 2;
  }
  batch(p);
  return (time: number) => {
    helix.rotation.y = time * 0.739;
  };
}

function orangery(p: THREE.Group, brass: THREE.Material, glass: THREE.Material, light: THREE.Material) {
  const leaf = matte('#658953', 0.61);
  const branches = groupAt(p);
  cyl(p, brass, 0, -0.47, 0, 0.554, 0.061);
  cyl(p, glass, 0, -0.186, 0, 0.522, 0.509);
  mesh(p, new THREE.SphereGeometry(0.522, 36, 16, 0, PI * 2, 0, PI / 2), glass, 0, 0.063, 0);
  for (const y of [-0.407, 0.031, 0.092]) ring(p, brass, 0, y, 0, 0.529, 0.014).rotation.x = PI / 2;
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6;
    const x = 0.53 * cos(a),
      z = 0.53 * sin(a);
    line(p, brass, 0.012, [x, -0.47, z], [x, 0.063, z]);
    line(
      p,
      brass,
      0.011,
      [x, 0.063, z],
      [x * 0.924, 0.267, z * 0.924],
      [x * 0.707, 0.437, z * 0.707],
      [x * 0.383, 0.553, z * 0.383],
      [0, 0.593, 0]
    );
  }
  oval(p, brass, 0, 0.608, 0, 0.047, 0.079, 0.047);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      r = i ? 0.327 : 0.03;
    const x = r * cos(a),
      z = r * sin(a),
      y = i ? 0.14 + 0.137 * sin(a * 3) : 0.394;
    line(branches, leaf, 0.012, [x * 0.45, -0.427, z * 0.45], [x * 0.83, -0.21, z * 0.83], [x, y, z]);
    for (let j = 1; j <= 4; j++) {
      const s = j % 2 ? -1 : 1;
      const sprig = oval(
        branches,
        j % 3 ? light : leaf,
        x * (0.5 + j * 0.115) + s * 0.049,
        y - (4 - j) * 0.114,
        z * (0.5 + j * 0.115),
        0.052,
        0.119,
        0.027
      );
      sprig.rotation.set(0.26 * sin(a), a * 0.41, -s * 0.868);
    }
    oval(branches, brass, x, y + 0.069, z, 0.042, 0.042, 0.042);
  }
  batch(p);
  batch(branches);
  return (time: number) => {
    branches.rotation.y = 0.183 * sin(time * 0.79);
  };
}

export function createProjects(scene: THREE.Scene): ProjectsSystem {
  const group = groupAt(scene, 30, getTerrainHeight(30, -2), -2);
  group.name = 'Arcade Monolith';
  group.rotation.y = -0.31;
  const brass = brushedBrassMaterial();
  const basalt = matte('#353b3b', 0.72, 0.16);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#dbede7',
    roughness: 0.28,
    metalness: 0.08,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const crimson = matte('#cd2823', 0.48);
  crimson.emissive.set('#ee3020');
  crimson.emissiveIntensity = 0.61;
  terrace(group, brass);
  const hotspots: InteractiveHotspot[] = [];
  const animators: ((time: number, dt: number, hoveredId: string | null) => void)[] = [];
  interface MasteryState {
    mastered: boolean;
    flare: number;
    haloGroup: THREE.Group;
  }
  const masteryStates = new Map<string, MasteryState>();
  const masteryGoldColor = new THREE.Color('#ffd068');
  const defaultUplightEmissive = new THREE.Color('#ffbe66');
  const exhibits: Record<
    string,
    {
      x: number;
      z: number;
      build: typeof ledger;
      inspectView: NonNullable<InteractiveHotspot['inspectView']>;
    }
  > = {
    'project-xflow': {
      x: 0,
      z: 0,
      build: ledger,
      inspectView: { offset: [-0.65, 0.42, 3.85], lookOffset: [0, -0.18, 0], localToParent: true },
    },
    'project-min-praksis': {
      x: -3.974,
      z: -1.342,
      build: clinic,
      inspectView: { offset: [-0.25, 0.35, 3.15], lookOffset: [0, -0.18, 0], localToParent: true },
    },
    'project-medicinfirmaet': {
      x: -0.65,
      z: -4.149,
      build: pharmacy,
      inspectView: { offset: [-1.1, 0.35, 2.85], lookOffset: [0, -0.18, 0], localToParent: true },
    },
    'project-astas-orangeri': {
      x: 3.86,
      z: -1.716,
      build: orangery,
      inspectView: { offset: [-0.35, 0.38, 3.05], lookOffset: [0, -0.15, 0], localToParent: true },
    },
  };
  for (const item of PROJECT_CASES) {
    const { x, z, build, inspectView } = exhibits[item.id];
    const core = build === ledger;
    const stand = groupAt(group, x, 0, z);
    stand.name = item.title;
    stand.userData.hotspotId = item.id;
    stand.rotation.y = Math.atan2(-4.18 - x, 11.2 - z);
    const r = core ? 0.765 : 0.555;
    const h = core ? 1.58 : 1.377;
    const stone = groupAt(stand);
    const accent = matte(item.color, 0.29, 0.29);
    accent.emissive.set(item.color);
    accent.emissiveIntensity = 0.52;
    cyl(stone, basalt, 0, 0.107, 0, r + 0.119, 0.165, r + 0.18, 48);
    cyl(stone, brass, 0, 0.213, 0, r + 0.08, 0.061, r + 0.08, 48);
    cyl(stone, core ? basalt : brass, 0, h / 2 + 0.065, 0, r - 0.049, h - 0.261, r, 48);
    if (!core) cyl(stone, glass, 0, 0.81, 0, r, 1.097, r, 48);
    for (let i = 0; i < 32; i++) {
      const a = (i * PI) / 16;
      cyl(
        stone,
        core ? basalt : brass,
        (r - 0.01) * sin(a),
        h * 0.5 + 0.043,
        (r - 0.01) * cos(a),
        0.018,
        h - 0.248,
        0.023,
        8
      );
    }
    cyl(stone, brass, 0, h - 0.065, 0, r + 0.058, 0.104, r + 0.037, 48);
    cyl(stone, basalt, 0, h, 0, r + 0.041, 0.038, r + 0.041, 48);
    ring(stone, accent, 0, h + 0.025, 0, r - 0.014, 0.019).rotation.x = PI / 2;
    batch(stone);
    plaque(stand, item, brass, core);
    const halo = ring(stand, accent, 0, 0.059, 0, r + 0.241, 0.017);
    halo.rotation.x = PI / 2;

    // Subtle warm ground-uplight emissive ring tucked under each totem base
    const uplightMat = new THREE.MeshStandardMaterial({
      color: '#ffe3b3',
      emissive: new THREE.Color('#ffbe66'),
      emissiveIntensity: 0.72,
      roughness: 0.35,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const uplightGeo = new THREE.RingGeometry(r + 0.21, r + 0.44, 48);
    const uplightRing = mesh(stand, uplightGeo, uplightMat, 0, 0.034, 0);
    uplightRing.rotation.x = -PI / 2;
    uplightRing.castShadow = uplightRing.receiveShadow = false;

    const sculptureHolder = groupAt(stand);
    const height = core ? 2.826 : 2.313;
    sculptureHolder.position.y = height;
    const sculpture = groupAt(sculptureHolder);
    const animate = build(sculpture, brass, glass, accent);

    // Celebratory golden orbital halo ring (revealed permanently when micro-challenge is mastered)
    const masteryHaloGroup = groupAt(sculptureHolder);
    masteryHaloGroup.visible = false;
    const haloRadius = core ? 1.24 : 0.86;
    // Keep the main orbit above the bloom threshold without moving specular hotspots.
    const masteryGoldMat = new THREE.MeshBasicMaterial({ color: masteryGoldColor });
    const masteryFiligreeMat = new THREE.MeshBasicMaterial({
      color: '#ffcf66',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const primaryOrbit = groupAt(masteryHaloGroup);
    mesh(primaryOrbit, new THREE.TorusGeometry(haloRadius, 0.018, 8, 128), masteryGoldMat);
    for (let k = 0; k < 3; k++) {
      const a = (k * PI * 2) / 3;
      oval(
        primaryOrbit,
        masteryGoldMat,
        cos(a) * haloRadius,
        sin(a) * haloRadius,
        0,
        0.044,
        0.044,
        0.044
      );
    }
    batch(primaryOrbit);
    primaryOrbit.children.forEach((part) => { part.castShadow = part.receiveShadow = false; });
    const secondaryOrbit = groupAt(masteryHaloGroup);
    mesh(secondaryOrbit, new THREE.TorusGeometry(haloRadius * 1.15, 0.011, 8, 128), masteryFiligreeMat);

    const masteryState: MasteryState = {
      mastered: false,
      flare: 0,
      haloGroup: masteryHaloGroup,
    };
    masteryStates.set(item.id, masteryState);

    hotspots.push({
      ...item,
      actionId: item.actionId,
      actionLabel: item.actionLabel,
      miniGame: item.miniGame,
      category: 'project',
      radius: core ? 3.65 : 3.1,
      position: stand.localToWorld(new THREE.Vector3(0, height, 0)),
      object3D: stand,
      inspectView,
    });
    if (!core) {
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 1.414, 0),
        new THREE.Vector3(x * 0.238, 1.313, z * 0.238),
        new THREE.Vector3(x * 0.537, 0.547, z * 0.537 + 0.18),
        new THREE.Vector3(x * 0.815, 1.084, z * 0.815),
        new THREE.Vector3(x, 1.251, z),
      ]);
      mesh(group, new THREE.TubeGeometry(path, 44, 0.023, 8), crimson);
      const pulse = oval(group, crimson, 0, 0, 0, 0.063, 0.063, 0.063);
      animators.push((time) => {
        path.getPointAt((time * 0.28 + Math.abs(x) * 0.62) % 1, pulse.position);
      });
    }
    let hover = 0;
    animators.push((time, dt, hoveredId) => {
      hover = THREE.MathUtils.damp(hover, hoveredId === item.id ? 1 : 0, 10, dt);
      const wave = sin(time * 2.17 + x);
      const mastered = masteryState.mastered;
      if (masteryState.flare > 0) {
        masteryState.flare = Math.max(0, masteryState.flare - dt * 0.72);
      }
      const progress = 1 - masteryState.flare;
      const flare = 1 - THREE.MathUtils.smoothstep(progress, 0, 1);
      const lift = sin(progress * PI) ** 2;

      halo.scale.setScalar(1 + 0.033 * wave + hover * 0.124 + (mastered ? 0.045 : 0) + flare * 0.18);
      accent.emissiveIntensity = 0.52 + hover * 0.69 + 0.129 * wave + flare * 0.65;
      uplightMat.emissive.copy(mastered ? masteryGoldColor : defaultUplightEmissive);
      uplightMat.emissiveIntensity =
        THREE.MathUtils.lerp(mastered ? 1.05 : 0.72, 1.25, hover) + 0.14 * wave + flare * 0.7;
      uplightMat.opacity = THREE.MathUtils.lerp(mastered ? 0.66 : 0.48, 0.74, hover) + 0.06 * wave + flare * 0.16;

      sculptureHolder.position.y = height + 0.049 * sin(time * 1.32 + z) + lift * 0.16;
      sculptureHolder.rotation.y = flare > 0 ? (1 - flare) * PI * 4 : 0;

      if (mastered) {
        masteryHaloGroup.scale.setScalar(1 + lift * 0.18);
        primaryOrbit.rotation.set(
          1.16 + 0.14 * sin(time * 0.92 + x),
          time * 0.34,
          time * 0.78 - flare * 3.2,
          'YXZ'
        );
        secondaryOrbit.rotation.set(
          -0.96 + 0.12 * cos(time * 0.74 + z),
          -time * 0.48,
          -time * 0.42,
          'YXZ'
        );
        const radiance = 1.82 + 0.09 * sin(time * 3.1 + x) + flare * 0.65;
        masteryGoldMat.color.copy(masteryGoldColor).multiplyScalar(radiance);
        masteryFiligreeMat.opacity = 0.62 + 0.08 * sin(time * 2.4) + flare * 0.16;
      }

      animate(time);
    });
  }
  let lastTime: number | null = null;
  return {
    group,
    hotspots,
    setProjectMastered(projectId: string) {
      const state = masteryStates.get(projectId);
      if (!state) return;
      state.mastered = true;
      state.flare = 1.0;
      state.haloGroup.visible = true;
    },
    update(time, hoveredId) {
      const dt = lastTime === null ? 0.016 : THREE.MathUtils.clamp(time - lastTime, 0, 0.1);
      lastTime = time;
      for (const animate of animators) animate(time, dt, hoveredId);
    },
  };
}
