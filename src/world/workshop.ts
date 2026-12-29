import * as THREE from 'three';
import type { InteractiveHotspot } from '../types';
import { MAGNUS_PROFILE } from '../data/magnusData';
import { getTerrainHeight } from './terrain';
import { createSequinTie, createShiv, miniature, workshopLayout } from './magnusCharacter';

export interface WorkshopSystem {
  group: THREE.Group;
  hotspots: InteractiveHotspot[];
  setBikeMountedOnWall(visible: boolean): void;
  setTieHangingOnHook(visible: boolean): void;
  setRadioPlaying(playing: boolean): void;
  triggerReaction(hotspotId: string): void;
  update(time: number, isTwilight: boolean, focusedHotspotId?: string | null): void;
}

const { groupAt, mesh, oval, cyl, ring, line, box, matte, paint, batch } = miniature;
const { PI, sin, cos } = Math;

function finish(color: string, kind: 'oak' | 'concrete' | 'brass' | 'bread') {
  const brass = kind === 'brass';
  const grain = paint(512, 512, (ctx) => {
    let seed = 1342;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = '#eceae6';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 14000; i++) {
      const x = random() * 512,
        y = random() * 512;
      ctx.fillStyle = random() > 0.54 ? '#ffffff' : '#412305';
      ctx.globalAlpha = random() * (kind === 'bread' ? 0.64 : 0.21);
      if (kind === 'oak' || brass) {
        ctx.fillRect(x, y, random() * 135, 0.3 + random());
      } else {
        const d = 0.6 + random() ** 6 * (kind === 'bread' ? 8 : 3);
        ctx.fillRect(x, y, d, d);
      }
    }
  });
  const mat = matte(color, brass ? 0.35 : 0.84, brass ? 0.71 : 0);
  mat.map = grain;
  mat.bumpMap = grain;
  mat.bumpScale = brass ? 0.0003 : 0.003;
  return mat;
}

export function createWorkshop(scene: THREE.Scene): WorkshopSystem {
  const { x, z, yaw, halfWidth: w, front, back, opening } = workshopLayout;
  const group = groupAt(scene, x, getTerrainHeight(x, z), z);
  group.name = 'Dune Workshop';
  group.rotation.y = yaw;
  const shell = groupAt(group);
  const concrete = finish('#e3daca', 'concrete');
  const oak = finish('#dcab75', 'oak');
  const brass = finish('#f2bf75', 'brass');
  const steel = matte('#24262a', 0.42, 0.38);
  const white = matte('#f2f0e9', 0.48);
  const shadow = matte('#5d4434');
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#cde8ed',
    metalness: 0.16,
    roughness: 0.14,
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glow = new THREE.MeshStandardMaterial({
    color: '#ffe0ae',
    emissive: '#ffbc68',
    emissiveIntensity: 1,
  });
  const light = new THREE.PointLight('#ffbe70', 18, 15, 1.5);
  light.position.set(0.1, 2.7, -0.6);
  group.add(light);

  const thresholdLight = new THREE.PointLight('#ffbe70', 10, 10, 1.8);
  thresholdLight.position.set(0, 2.4, 2.3);
  group.add(thresholdLight);

  box(shell, concrete, 0, -0.17, 0.63, 8.35, 0.32, 7.23);
  box(shell, shadow, 0, -0.015, 0.63, 8.16, 0.045, 7.13);
  for (let i = 0; i < 36; i++) box(shell, oak, 0, 0.014, -2.81 + i * 0.196, 8.15, 0.048, 0.193, 0.004);
  box(shell, concrete, 0, 1.61, back, 7.5, 3.24, 0.28);
  box(shell, concrete, w, 1.61, -0.085, 0.27, 3.24, 5.39);
  box(shell, concrete, 0, 3.36, 0.1, 8.4, 0.31, 6.4, 0.024);
  box(shell, shadow, 0, 3.187, 0.02, 7.49, 0.044, 5.54);
  for (let i = 0; i < 38; i++) box(shell, oak, -3.62 + i * 0.195, 3.15, 0.02, 0.189, 0.044, 5.5);
  for (const k of [-1, 1]) {
    box(shell, glow, 0, 3.118, k * 1.41, 6.28, 0.025, 0.048);
    const half = (w - opening) / 2;
    const cx = k * (opening + half);
    box(shell, glass, cx, 1.59, front, half * 2, 3.07, 0.025);
    for (const s of [-1, 1]) box(shell, steel, cx + s * half, 1.59, front, 0.049, 3.13, 0.074);
    for (const h of [0.071, 3.104]) box(shell, steel, cx, h, front, half * 2, 0.056, 0.075);
    box(shell, brass, k * opening, 1.16, front + 0.066, 0.028, 0.44, 0.038, 0.009);
  }
  box(shell, glass, -w, 1.58, -0.12, 0.025, 3.07, 5.08);
  for (let j = 0; j < 4; j++)
    box(shell, steel, -w, 1.58, back + (j * (front - back)) / 3, 0.063, 3.12, 0.053);
  box(shell, oak, -2.89, 1.32, -2.525, 1.03, 2.58, 0.082);
  box(shell, brass, -3.28, 1.27, -2.45, 0.038, 0.56, 0.052);
  for (let j = 0; j < 12; j++) box(shell, oak, 2.254 + j * 0.103, 1.58, -2.478, 0.073, 3.08, 0.146, 0.006);
  for (const s of [-1, 1]) box(shell, oak, s * 2.08, 0.451, -1.47, 0.15, 0.838, 0.924, 0.009);
  box(shell, oak, 0, 0.885, -1.47, 5.16, 0.103, 1.02, 0.016);
  box(shell, shadow, 0, 0.822, -1.48, 4.35, 0.024, 0.82);

  // The axis of the portal points along local X. Its outer lip meets the dune thread.
  const portal = groupAt(shell, w, 1.46, 3.8 * sin(yaw));
  portal.rotation.y = PI / 2;
  for (const s of [-1, 1]) {
    cyl(portal, steel, 0, 0, s * 0.14, 0.422, 0.014).rotation.x = PI / 2;
    ring(portal, brass, 0, 0, s * 0.16, 0.41, 0.054);
    ring(portal, brass, 0, 0, s * 0.163, 0.324, 0.012);
  }
  batch(portal);
  const thread = matte('#ae1e24', 0.96);
  const twist = matte('#cb3430', 0.98);
  const centre = new THREE.CatmullRomCurve3([
    new THREE.Vector3(w + 0.03, 1.46, portal.position.z),
    new THREE.Vector3(3.12, 1.46, portal.position.z),
    new THREE.Vector3(2.59, 0.98, 0.496),
    new THREE.Vector3(2.46, 1.085, -0.77),
    new THREE.Vector3(2.23, 1.4, -1.406),
    new THREE.Vector3(1.965, 1.506, -1.42),
  ]);
  const frames = centre.computeFrenetFrames(100, false);
  for (let j = 0; j < 3; j++) {
    const strand = Array.from({ length: 101 }, (_, i) => {
      const t = i / 100,
        angle = (j * 2 * PI) / 3 + t * PI * 11;
      return centre
        .getPointAt(t)
        .addScaledVector(frames.normals[i], 0.046 * cos(angle))
        .addScaledVector(frames.binormals[i], 0.046 * sin(angle));
    });
    mesh(
      shell,
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strand), 160, 0.054, 8),
      j ? thread : twist
    );
  }
  const spool = groupAt(group, 1.95, 1.282, -1.42);
  box(shell, brass, 1.95, 0.965, -1.42, 0.68, 0.052, 0.59, 0.017);
  for (const s of [-1, 1]) {
    cyl(spool, glass, 0, 0, s * 0.198, 0.303, 0.026).rotation.x = PI / 2;
    ring(spool, brass, 0, 0, s * 0.201, 0.296, 0.009);
    line(
      shell,
      brass,
      0.019,
      [1.769, 0.987, -1.42 + s * 0.234],
      [1.95, 1.282, -1.42 + s * 0.234],
      [2.131, 0.987, -1.42 + s * 0.234]
    );
    for (let j = 0; j < 3; j++) {
      const a = (j * 2 * PI) / 3;
      line(spool, brass, 0.006, [0, 0, s * 0.215], [0.294 * sin(a), 0.294 * cos(a), s * 0.215]);
    }
  }
  cyl(spool, brass, 0, 0, 0, 0.069, 0.551).rotation.x = PI / 2;
  for (let i = 0; i < 10; i++) ring(spool, i % 2 ? thread : twist, 0, 0, -0.17 + i * 0.038, 0.223, 0.026);
  batch(spool);
  batch(shell);

  // Architectural Detail 2: Sculpted Danish Brushed-Brass Pendant Lamp (PH-inspired layered shade)
  // Suspended cleanly from the oak ceiling over center-left of the oak workbench (y ≈ 2.55)
  const pendant = groupAt(group, -0.82, 0, -1.42);
  pendant.name = 'Danish Brushed-Brass Pendant Lamp';
  const cordMat = matte('#201f1e', 0.88, 0.05);
  const warmLiner = new THREE.MeshStandardMaterial({
    color: '#faebd2',
    emissive: new THREE.Color('#ffbe6a'),
    emissiveIntensity: 0.32,
    roughness: 0.55,
    metalness: 0.06,
    side: THREE.BackSide,
  });
  const pendantBrass = brass.clone() as THREE.MeshStandardMaterial;
  pendantBrass.roughness = 0.28;
  pendantBrass.metalness = 0.78;
  pendantBrass.side = THREE.DoubleSide;

  // Ceiling canopy & fabric suspension cord (from ceiling underside y=3.13 to lamp socket y=2.66)
  cyl(pendant, pendantBrass, 0, 3.112, 0, 0.058, 0.036, 0.052, 24);
  cyl(pendant, cordMat, 0, 2.89, 0, 0.0045, 0.44, 0.0045, 10);
  cyl(pendant, pendantBrass, 0, 2.665, 0, 0.022, 0.055, 0.026, 20);

  // 3 concentric spun Poul Henningsen-style brushed-brass tiers
  const shadeTiers: [number, number, number, number][] = [
    // [topR, botR, yTop, yBot]
    [0.034, 0.235, 2.642, 2.555],
    [0.068, 0.168, 2.582, 2.515],
    [0.048, 0.106, 2.524, 2.478],
  ];
  for (const [rTop, rBot, yTop, yBot] of shadeTiers) {
    const pts = [
      new THREE.Vector2(rTop, yTop),
      new THREE.Vector2(rTop + (rBot - rTop) * 0.42, yTop - (yTop - yBot) * 0.28),
      new THREE.Vector2(rTop + (rBot - rTop) * 0.82, yTop - (yTop - yBot) * 0.72),
      new THREE.Vector2(rBot, yBot),
    ];
    const outerGeo = new THREE.LatheGeometry(pts, 36);
    mesh(pendant, outerGeo, pendantBrass);
    const linerPts = pts.map((v) => new THREE.Vector2(v.x * 0.985, v.y - 0.003));
    mesh(pendant, new THREE.LatheGeometry(linerPts, 36), warmLiner);
  }
  // Slender radial brass struts tying the layered tiers cleanly
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * PI) / 3;
    line(
      pendant,
      pendantBrass,
      0.0032,
      [cos(a) * 0.055, 2.60, sin(a) * 0.055],
      [cos(a) * 0.092, 2.535, sin(a) * 0.092],
      [cos(a) * 0.072, 2.495, sin(a) * 0.072]
    );
  }
  // Soft warm glowing opal diffuser bulb nestled beneath the layered shades
  const pendantBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff4da',
    emissive: new THREE.Color('#ffc46e'),
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const pendantBulb = mesh(pendant, new THREE.SphereGeometry(0.056, 20, 14), pendantBulbMat, 0, 2.505, 0);
  pendantBulb.castShadow = false;
  batch(pendant);

  // Architectural Detail 3: Framed Minimalist "Aulum ↔ Silicon Valley" Route Print
  // Hung cleanly on the back concrete wall between the helmet shelf (x=-1.446) and S-Works Shiv (zero overlap)
  const routePrint = groupAt(group, -1.14, 2.28, -2.542);
  routePrint.name = 'Aulum to Silicon Valley Route Print';
  // Sleek thin matte-black architectural frame (outer 0.52m × 0.66m -> x ∈ [-1.40, -0.88], y ∈ [1.95, 2.61])
  box(routePrint, steel, 0, 0, 0, 0.52, 0.66, 0.024, 0.004);
  const routeArtMat = matte('#ffffff', 0.62, 0.02);
  routeArtMat.map = paint(768, 992, (ctx) => {
    // Warm museum rag paper ground
    ctx.fillStyle = '#f6f0e3';
    ctx.fillRect(0, 0, 768, 992);

    // Delicate inner passe-partout hairline border
    ctx.strokeStyle = 'rgba(42, 38, 34, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(46, 48, 676, 896);

    // Subtle Nordic cartographic graticule curves
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 50, 44, 0.09)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const y = 215 + i * 95;
      ctx.beginPath();
      ctx.moveTo(76, y);
      ctx.quadraticCurveTo(384, y - 48 + i * 10, 692, y - 16);
      ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const x = 148 + i * 118;
      ctx.beginPath();
      ctx.moveTo(x, 175);
      ctx.quadraticCurveTo(x + (i - 2) * 26, 455, x - (i - 2) * 14, 735);
      ctx.stroke();
    }
    ctx.restore();

    // Header kicker
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6d6255';
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText('G R E A T   C I R C L E   R O U T E', 384, 118);

    // Minimalist crimson great-circle arc linking Silicon Valley (lower-left) to Aulum (upper-right)
    const svX = 178,
      svY = 588;
    const auX = 594,
      auY = 312;
    const ctrlX = 332,
      ctrlY = 186;

    // Soft shadow-echo arc for architectural depth
    ctx.strokeStyle = 'rgba(181, 38, 38, 0.16)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(svX, svY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, auX, auY);
    ctx.stroke();

    // Primary crisp crimson wool-inspired arc
    ctx.strokeStyle = '#b52626';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(svX, svY);
    ctx.quadraticCurveTo(ctrlX, ctrlY, auX, auY);
    ctx.stroke();

    // Subtle polar waypoint ticks along the great circle
    ctx.fillStyle = '#b52626';
    for (const t of [0.25, 0.5, 0.75]) {
      const omt = 1 - t;
      const px = omt * omt * svX + 2 * omt * t * ctrlX + t * t * auX;
      const py = omt * omt * svY + 2 * omt * t * ctrlY + t * t * auY;
      ctx.beginPath();
      ctx.arc(px, py, t === 0.5 ? 5.5 : 3.5, 0, PI * 2);
      ctx.fill();
    }

    // Endpoint markers (concentric rings)
    for (const [ex, ey] of [
      [svX, svY],
      [auX, auY],
    ]) {
      ctx.beginPath();
      ctx.arc(ex, ey, 18, 0, PI * 2);
      ctx.strokeStyle = 'rgba(181, 38, 38, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, 8.5, 0, PI * 2);
      ctx.fillStyle = '#b52626';
      ctx.fill();
    }

    // Endpoint labels
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1f1d1a';
    ctx.font = '700 30px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText('AULUM · DK', auX + 18, auY - 34);
    ctx.fillStyle = '#73685c';
    ctx.font = '500 20px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText('56.26° N  ·  8.79° E', auX + 18, auY - 8);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#1f1d1a';
    ctx.font = '700 30px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText('SILICON VALLEY · CA', svX - 24, svY + 52);
    ctx.fillStyle = '#73685c';
    ctx.font = '500 20px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText('37.38° N  ·  122.08° W', svX - 24, svY + 78);

    // Lower hairline divider & bold crisp distance typography
    ctx.strokeStyle = 'rgba(42, 38, 34, 0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(94, 738);
    ctx.lineTo(674, 738);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#1c1a17';
    ctx.font = '800 84px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText('8,712 KM', 384, 838);

    ctx.fillStyle = '#b52626';
    ctx.font = '700 24px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.fillText('AULUM · DK   ↔   SILICON VALLEY · CA', 384, 892);
  });
  mesh(routePrint, new THREE.PlaneGeometry(0.476, 0.616), routeArtMat, 0, 0, 0.0135);
  batch(routePrint);

  const hotspots: InteractiveHotspot[] = [];
  const markers: {
    id: string;
    ring: THREE.Mesh;
    material: THREE.MeshStandardMaterial;
    focus: number;
  }[] = [];
  const pickDiscMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  function artifact(
    px: number,
    py: number,
    pz: number,
    markerY: number,
    data: Omit<InteractiveHotspot, 'position' | 'object3D' | 'radius' | 'category'> & {
      category?: InteractiveHotspot['category'];
    }
  ) {
    const object3D = groupAt(group, px, py, pz);
    object3D.name = data.title;
    object3D.userData.hotspotId = data.id;
    const position = object3D.localToWorld(new THREE.Vector3(0, markerY, 0.16));
    const ringMat = brass.clone() as THREE.MeshStandardMaterial;
    ringMat.roughness = 0.28;
    ringMat.metalness = 0.78;
    ringMat.emissive = new THREE.Color('#ffbe58');
    ringMat.emissiveIntensity = 0.18;
    const ringMesh = ring(object3D, ringMat, 0, markerY, 0.16, 0.125, 0.015);
    const pickDisc = mesh(ringMesh, new THREE.CircleGeometry(0.145, 20), pickDiscMat);
    pickDisc.castShadow = pickDisc.receiveShadow = false;
    markers.push({ id: data.id, ring: ringMesh, material: ringMat, focus: 0 });
    const { category = 'workshop', ...rest } = data;
    hotspots.push({ category, radius: 2.65, position, object3D, ...rest });
    return groupAt(object3D);
  }

  const rack = artifact(-0.27, 1.238, -2.242, 1.305, {
    id: 'workshop-bike',
    title: 'The white S-Works Shiv',
    kicker: '01 / The bike',
    summary: 'A white carbon frame, a deep front rim and the unmistakable hum of a full rear disc.',
    details: [
      'The Shiv was my triathlon bike. The tall fin behind the saddle carried water, and the long extensions let me fold down into the wind.',
      'Out on the dunes you can try the position for yourself. Watch what happens to the watts on a climb.',
    ],
    tags: ['Specialized', 'Time trial', 'Triathlon'],
    actionId: 'toggle-bike',
    actionLabel: 'Ride the S-Works Shiv (B)',
    inspectView: {
      offset: [0.35, -0.45, 2.75],
      lookOffset: [0, -0.62, -0.16],
      localToParent: true,
    },
  });
  for (const s of [-1, 1]) {
    cyl(rack, oak, s * 0.191, 0.746, -0.123, 0.023, 0.386).rotation.x = PI / 2;
    cyl(rack, brass, s * 0.191, 0.746, 0.079, 0.031, 0.023).rotation.x = PI / 2;
  }
  const { bike, wheels: wallBikeWheels } = createShiv(rack);
  bike.rotation.y = -PI / 2;
  batch(rack);

  const bread = artifact(-1.54, 0.94, -1.382, 0.505, {
    id: 'workshop-bread',
    title: 'The sourdough loaf',
    kicker: '02 / On the workbench',
    summary:
      'At 78% hydration, a loaf starts with 780 grams of water for every kilo of flour. Then comes the tricky part. Waiting.',
    details: [
      'I bake sourdough loaves and rolls. The same recipe can move at quite a different pace in a warm kitchen.',
      'I like that moment when the dough finally holds its shape. You have to feel for it, and another fold is sometimes the wrong answer.',
    ],
    tags: ['78% hydration', 'Sourdough', 'Patience'],
    inspectView: {
      offset: [0.42, 0.28, 1.55],
      lookOffset: [0.12, -0.32, -0.16],
      localToParent: true,
    },
  });
  box(bread, oak, 0, 0.023, 0, 0.698, 0.046, 0.53, 0.019);
  oval(bread, finish('#c17839', 'bread'), 0, 0.155, 0, 0.273, 0.178, 0.218);
  const crumb = matte('#f4ca89');
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.106;
    line(
      bread,
      crumb,
      0.015,
      [x - 0.052, 0.258 - i * i * 0.015, -0.112],
      [x, 0.335 - i * i * 0.016, 0],
      [x + 0.052, 0.266 - i * i * 0.026, 0.109]
    );
  }
  cyl(bread, white, 0.49, 0.108, -0.056, 0.103, 0.207, 0.079);
  cyl(bread, shadow, 0.49, 0.211, -0.056, 0.091, 0.005);
  ring(bread, white, 0.591, 0.128, -0.056, 0.051, 0.014);
  batch(bread);
  const wisps = Array.from({ length: 3 }, (_, i) => {
    const fog = new THREE.MeshBasicMaterial({
      color: '#fffbed',
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    return line(
      bread,
      fog,
      0.006,
      [i * 0.069 - 0.07, 0.319, 0],
      [i * 0.069 - 0.04, 0.413, 0],
      [i * 0.069 - 0.081, 0.514, 0.025]
    );
  });

  // Architectural Detail 4: Continuous ultra-delicate translucent idle sourdough steam wisps
  // Even when not recently clicked, 3 soft steam clouds drift lazily upward from the warm loaf
  const idleSteamTex = paint(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(255, 250, 238, 0.62)');
    g.addColorStop(0.45, 'rgba(255, 248, 232, 0.24)');
    g.addColorStop(1, 'rgba(255, 248, 232, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const idleSteamWisps = Array.from({ length: 3 }, (_, i) => {
    const mat = new THREE.SpriteMaterial({
      map: idleSteamTex,
      color: '#fff8eb',
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.castShadow = sprite.receiveShadow = false;
    bread.add(sprite);
    return {
      sprite,
      mat,
      phase: i / 3,
      baseX: (i - 1) * 0.068,
      baseZ: i === 1 ? -0.025 : 0.022,
      swayAmp: 0.028 + i * 0.008,
    };
  });

  // Extra happy rising steam puffs emitted when inspecting/triggering the sourdough loaf
  const steamPuffs = Array.from({ length: 8 }, (_, i) => {
    const mat = new THREE.MeshBasicMaterial({
      color: '#fff8e7',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), mat);
    puff.visible = false;
    puff.castShadow = puff.receiveShadow = false;
    bread.add(puff);
    return {
      mesh: puff,
      mat,
      age: -1,
      delay: i * 0.085,
      baseX: (i % 4 - 1.5) * 0.075,
      baseZ: (i < 4 ? -0.04 : 0.04),
      driftX: (i % 2 === 0 ? 1 : -1) * (0.04 + (i % 3) * 0.018),
    };
  });
  let breadSteamBoost = 0;

  const ironmanStat = MAGNUS_PROFILE.stats[1] ?? { value: '9:56:06', label: 'Ironman Copenhagen (2× Sub-10h)' };
  const marathonStat = MAGNUS_PROFILE.stats[2] ?? { value: '2:56', label: 'Marathon PB (Malaga)' };

  const race = artifact(1.507, 1.884, -2.508, 0.695, {
    id: 'workshop-race',
    title: '9:56:06 / 2:56',
    kicker: '03 / The finish line',
    summary: 'Twice under ten hours at the Ironman distance. In Copenhagen the clock stopped at 9:56:06.',
    details: [
      'That leaves three minutes and 54 seconds to spare after a swim, a long ride and a marathon.',
      'My standalone marathon best is 2:56 in Málaga. Two clocks, and a lot of ordinary training days behind them.',
    ],
    tags: [ironmanStat.label, marathonStat.label],
    inspectView: {
      offset: [-0.22, -0.58, 2.15],
      lookOffset: [0, -0.68, -0.12],
      localToParent: true,
    },
  });
  box(race, steel, 0, 0, 0, 1.028, 1.166, 0.072, 0.012);
  const bib = matte('#ffffff');
  bib.map = paint(768, 896, (ctx) => {
    ctx.fillStyle = '#fffaee';
    ctx.fillRect(0, 0, 768, 896);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#aa3327';
    ctx.fillRect(45, 50, 678, 106);
    ctx.fillStyle = '#fffaf1';
    ctx.font = 'bold 54px Arial';
    ctx.fillText('IRONMAN', 384, 123);
    ctx.fillStyle = '#282928';
    ctx.font = 'bold 39px Arial';
    ctx.fillText('C O P E N H A G E N', 384, 247);
    ctx.font = '900 157px Arial';
    ctx.fillText(ironmanStat.value, 384, 420);
    ctx.fillRect(72, 501, 624, 4);
    ctx.font = 'bold 37px Arial';
    ctx.fillText('MÁLAGA  /  MARATHON', 384, 602);
    ctx.font = 'bold 132px Arial';
    ctx.fillText(marathonStat.value, 384, 763);
  });
  mesh(race, new THREE.PlaneGeometry(0.946, 1.083), bib, 0, 0, 0.039);

  const hook = artifact(-2.828, 2.19, -2.3, 0.226, {
    id: 'workshop-tie',
    title: 'The green sequin tie',
    kicker: '04 / Dress code',
    summary: 'A charcoal cardigan can hide quite a lot of glitter.',
    details: [
      'The striped shirt and dark knit are everyday Magnus. The emerald sequins are for those days when the spreadsheet deserves a little more ceremony.',
    ],
    tags: ['Wool', 'Sequins'],
    actionId: 'toggle-tie',
    actionLabel: 'Wear the Green Glitter Tie',
    inspectView: {
      offset: [0.68, -0.56, 1.95],
      lookOffset: [0.02, -0.64, -0.14],
      localToParent: true,
    },
  });
  for (const s of [-1, 1]) cyl(hook, brass, s * 0.226, 0, -0.041, 0.033, 0.325).rotation.x = PI / 2;
  const cardigan = matte('#505661', 0.9);
  oval(hook, cardigan, -0.217, -0.408, -0.01, 0.231, 0.436, 0.089);
  for (const s of [-1, 1]) {
    const sleeve = mesh(
      hook,
      new THREE.CapsuleGeometry(0.071, 0.585, 5, 12),
      cardigan,
      -0.217 + s * 0.207,
      -0.461,
      0.025
    );
    sleeve.rotation.z = s * 0.148;
  }
  line(hook, steel, 0.009, [-0.217, -0.06, 0.062], [-0.217, -0.41, 0.084], [-0.217, -0.8, 0.042]);
  const tie = createSequinTie(hook);
  tie.rotation.y = PI;
  tie.position.set(0.226, -0.064, 0.06);
  tie.scale.set(1.62, 2.52, 1.62);
  batch(hook);

  const shelf = artifact(-1.811, 1.316, -2.314, 1.144, {
    id: 'workshop-film',
    title: 'Helmets & a clapperboard',
    kicker: '05 / Off the clock',
    summary: 'Two ways I like to spend a few hours. Out on the bike, or lost in a film.',
    details: [
      'A helmet is usually the last thing I reach for before a ride. The clapperboard gives away my other obsession, cinema.',
      'I love the small choices in a scene. Where the light falls, when a shot ends, and what the director leaves outside the frame.',
    ],
    tags: ['Cycling', 'Cinema'],
    inspectView: {
      offset: [0.46, -0.42, 2.1],
      lookOffset: [0, -0.52, -0.16],
      localToParent: true,
    },
  });
  for (const s of [-1, 1]) box(shelf, steel, s * 0.338, 0.46, -0.163, 0.026, 1.07, 0.048);
  for (let j = 0; j < 2; j++) {
    box(shelf, steel, 0, j * 0.411, 0, 0.731, 0.038, 0.399);
    oval(shelf, j ? white : steel, 0, 0.139 + j * 0.411, 0, 0.213, 0.137, 0.161);
    for (let i = -1; i <= 1; i++) oval(shelf, steel, i * 0.071, 0.206 + j * 0.411, 0.11, 0.015, 0.045, 0.032);
  }
  box(shelf, steel, 0, 0.819, 0, 0.731, 0.038, 0.399);
  box(shelf, steel, 0, 0.97, 0.061, 0.455, 0.259, 0.039);
  // Hinge clapper stick from its left edge so snapping rotation.z 0.42 -> 0 closes crisply onto the slate
  const clap = groupAt(shelf, -0.228, 1.116, 0.061);
  clap.rotation.z = 0.174;
  box(clap, steel, 0.228, 0.014, 0, 0.46, 0.057, 0.039);
  for (let i = -2; i <= 2; i++) {
    box(clap, white, 0.228 + i * 0.084, 0.014, 0.022, 0.038, 0.056, 0.006).rotation.z = -0.49;
  }
  for (const y of [0.928, 0.999, 1.061]) box(shelf, white, 0, y, 0.085, 0.375, 0.006, 0.003);
  batch(clap);
  batch(shelf);

  const desk = artifact(0.196, 0.94, -1.348, 0.599, {
    id: 'workshop-compass',
    title: 'Silicon Valley ↔ Aulum',
    kicker: '06 / A brass compass',
    summary: MAGNUS_PROFILE.location,
    details: [
      'I grew up in Aulum and spent three years in Silicon Valley. At Aarhus University I combined business administration with computer science.',
      'At DOVISTA I worked with SAP invoices and logistics budgets, then studied machine learning for sales forecasting in my thesis.',
      'Today I work in finance at MASCOT, helping colleagues use Microsoft Copilot on real finance tasks.',
    ],
    tags: ['AU · HA + CS', 'DOVISTA', 'MASCOT'],
    actionId: 'open-cv',
    actionLabel: 'Open Full CV & Story',
    inspectView: {
      offset: [0.1, 0.26, 1.65],
      lookOffset: [-0.04, -0.36, -0.18],
      localToParent: true,
    },
  });
  const instrument = groupAt(desk, -0.424, 0.143, 0.061);
  instrument.rotation.x = 0.737;
  cyl(instrument, brass, 0, 0, 0, 0.176, 0.065).rotation.x = PI / 2;
  cyl(instrument, white, 0, 0, 0.033, 0.156, 0.009).rotation.x = PI / 2;
  ring(instrument, brass, 0, 0, 0.047, 0.162, 0.014);
  for (let j = 0; j < 32; j++) {
    const a = (j * PI) / 16;
    box(
      instrument,
      steel,
      0.133 * sin(a),
      0.133 * cos(a),
      0.042,
      0.006,
      j % 4 ? 0.012 : 0.033,
      0.004
    ).rotation.z = -a;
  }
  batch(instrument);
  // Keep compass needle independent from batched housing so it spins smoothly on reaction
  const compassNeedle = groupAt(instrument, 0, 0, 0.054);
  const needleRestAngle = -0.61;
  compassNeedle.rotation.z = needleRestAngle;
  for (const s of [-1, 1]) {
    cyl(compassNeedle, s > 0 ? thread : steel, 0, 0.059 * s, 0, 0.001, 0.12, 0.02, 4).rotation.z =
      s > 0 ? 0 : PI;
  }
  oval(compassNeedle, brass, 0, 0, 0.01, 0.017, 0.017, 0.017);
  batch(compassNeedle);

  const alu = matte('#b1b1af', 0.33, 0.64);
  box(desk, alu, 0.253, 0.019, 0, 0.668, 0.032, 0.437, 0.014);
  box(desk, steel, 0.253, 0.038, -0.049, 0.604, 0.008, 0.207);
  box(desk, steel, 0.253, 0.243, -0.236, 0.672, 0.437, 0.031, 0.014).rotation.x = -0.174;

  // Architectural Detail 1: Live Animated Laptop Screen (512×320 procedural CanvasTexture)
  // Alternates cleanly between DOVISTA ML Sales Forecast (MAPE 4.2%) and Xflow Live Ledger Telemetry (STP 91% · 0.38s)
  const laptopCanvas = document.createElement('canvas');
  laptopCanvas.width = 512;
  laptopCanvas.height = 320;
  const laptopCtx = laptopCanvas.getContext('2d')!;
  const laptopTex = new THREE.CanvasTexture(laptopCanvas);
  laptopTex.colorSpace = THREE.SRGBColorSpace;
  laptopTex.anisotropy = 8;

  function drawLaptopScreen(tick: number) {
    const ctx = laptopCtx;
    const mode = Math.floor(tick / 10) % 2; // Alternates every ~4.5s
    const step = tick % 10;

    // Crisp Nordic dark telemetry backdrop
    ctx.fillStyle = mode === 0 ? '#111d21' : '#101a20';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle top window bar
    ctx.fillStyle = '#18282d';
    ctx.fillRect(0, 0, 512, 42);
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(20 + i * 16, 21, 4.5, 0, PI * 2);
      ctx.fillStyle = i === 0 ? '#d8665a' : i === 1 ? '#e2b765' : '#58b37b';
      ctx.fill();
    }

    // Live pulsing status dot
    const liveOn = tick % 2 === 0;
    ctx.beginPath();
    ctx.arc(488, 21, 4.5, 0, PI * 2);
    ctx.fillStyle = liveOn ? '#5fe39b' : '#2f7a53';
    ctx.fill();

    if (mode === 0) {
      // VIEW A: DOVISTA ML Sales Forecast curve (actual vs. predicted + MAPE 4.2%)
      ctx.fillStyle = '#e7c68c';
      ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('DOVISTA · ML SALES FORECAST', 74, 26);

      // Right KPI pill: MAPE 4.2%
      ctx.fillStyle = 'rgba(231, 198, 140, 0.16)';
      ctx.fillRect(362, 54, 128, 30);
      ctx.strokeStyle = 'rgba(231, 198, 140, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(362, 54, 128, 30);
      ctx.fillStyle = '#f5d497';
      ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MAPE 4.2%', 426, 74);

      // Legend
      ctx.textAlign = 'left';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.fillStyle = '#f4eee2';
      ctx.fillRect(26, 65, 16, 3);
      ctx.fillText('ACTUAL', 48, 71);
      ctx.fillStyle = '#ebb866';
      ctx.fillRect(116, 65, 16, 3);
      ctx.fillText('PREDICTED', 138, 71);

      // Chart grid
      const gx = 28,
        gy = 96,
        gw = 456,
        gh = 158;
      ctx.strokeStyle = 'rgba(220, 235, 238, 0.11)';
      ctx.lineWidth = 1;
      for (let r = 0; r <= 4; r++) {
        const y = gy + (r * gh) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw, y);
        ctx.stroke();
      }

      const samples = 13;
      const phase = tick * 0.28;
      const actualY = (i: number) =>
        gy + gh * (0.56 - 0.25 * sin(i * 0.52 + phase * 0.4) - 0.12 * cos(i * 0.95));
      const predY = (i: number) =>
        actualY(i) + sin(i * 1.3 + phase) * 5.2 + (i > 9 ? -4.5 : 1.5);

      // Soft confidence band around predicted curve
      ctx.fillStyle = 'rgba(235, 184, 102, 0.12)';
      ctx.beginPath();
      for (let i = 0; i < samples; i++) {
        const px = gx + (i / (samples - 1)) * gw;
        const py = predY(i) - 11;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = samples - 1; i >= 0; i--) {
        const px = gx + (i / (samples - 1)) * gw;
        ctx.lineTo(px, predY(i) + 11);
      }
      ctx.closePath();
      ctx.fill();

      // Actual line (crisp ivory)
      ctx.strokeStyle = '#f4eee2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < samples; i++) {
        const px = gx + (i / (samples - 1)) * gw;
        const py = actualY(i);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Predicted line (warm brass-gold)
      ctx.strokeStyle = '#ebb866';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      for (let i = 0; i < samples; i++) {
        const px = gx + (i / (samples - 1)) * gw;
        const py = predY(i);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Moving forecast scan cursor
      const cursorIdx = Math.min(samples - 1, 2 + step);
      const cx = gx + (cursorIdx / (samples - 1)) * gw;
      ctx.strokeStyle = 'rgba(95, 227, 155, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, gy);
      ctx.lineTo(cx, gy + gh);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, predY(cursorIdx), 5, 0, PI * 2);
      ctx.fillStyle = '#5fe39b';
      ctx.fill();

      // Footer telemetry strip
      ctx.fillStyle = 'rgba(244, 238, 226, 0.68)';
      ctx.font = '600 13px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SAP + XGBOOST  ·  12W HORIZON  ·  R² 0.96', 28, 294);
    } else {
      // VIEW B: Xflow Live Ledger Telemetry (STP 91% · 0.38s)
      ctx.fillStyle = '#7de6b2';
      ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('XFLOW · LIVE LEDGER TELEMETRY', 74, 26);

      // Primary KPI hero banner
      ctx.fillStyle = 'rgba(95, 227, 155, 0.12)';
      ctx.fillRect(26, 54, 460, 48);
      ctx.strokeStyle = 'rgba(95, 227, 155, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(26, 54, 460, 48);
      ctx.fillStyle = '#f5f2e8';
      ctx.font = 'bold 22px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('STP 91%  ·  0.38s', 42, 86);
      ctx.fillStyle = '#7de6b2';
      ctx.font = '600 14px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('AUTO-POST LIVE', 470, 84);

      // Live throughput latency bars
      const bx = 28,
        by = 118,
        bw = 456,
        bh = 56;
      const barCount = 24;
      const gap = bw / barCount;
      for (let i = 0; i < barCount; i++) {
        const hNorm = 0.28 + 0.56 * (0.5 + 0.5 * sin(i * 0.65 + tick * 0.55));
        const active = (i + tick) % 7 === 0;
        ctx.fillStyle = active ? '#ebb866' : 'rgba(125, 230, 178, 0.52)';
        const barH = bh * hNorm;
        ctx.fillRect(bx + i * gap + 2, by + (bh - barH), gap - 5, barH);
      }

      // Live ledger entries scrolling/highlighting gently
      const rows = [
        ['INV-4821', 'PO MATCHED', '0.34s'],
        ['SAP-0904', 'VAT VERIFIED', '0.41s'],
        ['FX-DKK', 'RECONCILED', '0.38s'],
      ];
      rows.forEach((row, idx) => {
        const ry = 196 + idx * 36;
        const isHot = idx === step % 3;
        ctx.fillStyle = isHot ? 'rgba(235, 184, 102, 0.14)' : 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(26, ry - 20, 460, 29);
        ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillStyle = isHot ? '#f5d497' : '#e6ebe9';
        ctx.fillText(row[0], 38, ry);
        ctx.fillStyle = '#7de6b2';
        ctx.fillText(row[1], 162, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#d4dedb';
        ctx.fillText(row[2], 472, ry);
      });

      ctx.fillStyle = 'rgba(244, 238, 226, 0.62)';
      ctx.font = '600 12px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('AULUM ↔ SILICON VALLEY  ·  SLA 99.94%', 28, 304);
    }

    laptopTex.needsUpdate = true;
  }
  drawLaptopScreen(0);

  const screen = new THREE.MeshStandardMaterial({
    color: '#e8eee9',
    map: laptopTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: laptopTex,
    emissiveIntensity: 0.58,
    roughness: 0.24,
    metalness: 0.05,
  });
  const laptopScreenMesh = mesh(desk, new THREE.PlaneGeometry(0.638, 0.398), screen, 0.253, 0.247, -0.218);
  laptopScreenMesh.rotation.x = -0.174;
  laptopScreenMesh.castShadow = false;
  batch(desk);

  // 7th Artifact: Sculpted Nordic Brushed-Brass & Walnut Coastal Radio (tucked left of sourdough/coffee)
  const radio = artifact(-2.22, 0.937, -1.54, 0.45, {
    id: 'workshop-radio',
    title: 'Nordic Coastal Radio',
    kicker: 'Workshop · Generative Ambient Synth',
    category: 'easter-egg',
    summary:
      'A compact walnut and brushed-brass coastal receiver — tuned to a generative West Jutland ambient dune synth.',
    details: [
      'Inspired by classic Dieter Rams and Bang & Olufsen industrial design: warm oiled walnut, machined aluminum-brass fascia, a crisp perforated speaker grille, and an analog amber tuning scale.',
      'Flip the dial to layer a slow, procedural Web Audio ambient synthesizer over the North Sea wind and surf — tuned right to 95.6 FM.',
    ],
    tags: ['Generative Audio', 'Nordic Craft', 'Web Audio Synth'],
    actionId: 'toggle-music',
    actionLabel: 'Toggle Ambient Dune Synth',
    inspectView: {
      offset: [0.34, 0.2, 1.26],
      lookOffset: [0.02, -0.33, -0.16],
      localToParent: true,
    },
  });
  radio.rotation.y = 0.24;

  const walnut = finish('#6e482b', 'oak');
  walnut.roughness = 0.64;
  const brushedAlu = matte('#d4cbc0', 0.34, 0.68);
  const darkRecess = matte('#1e1d1c', 0.82, 0.1);

  // Subtle brass isolation feet + warm walnut cabinet casing
  for (const fx of [-0.135, 0.135]) {
    for (const fz of [-0.048, 0.048]) {
      cyl(radio, brass, fx, 0.008, fz, 0.015, 0.016, 0.013, 16);
    }
  }
  box(radio, walnut, 0, 0.108, 0, 0.348, 0.184, 0.146, 0.014);
  // Subtle recessed dark bezel & brushed aluminum-brass faceplate
  box(radio, darkRecess, 0, 0.108, 0.068, 0.318, 0.156, 0.014, 0.004);
  box(radio, brushedAlu, 0, 0.108, 0.072, 0.31, 0.148, 0.01, 0.003);

  // Perforated Braun / B&O speaker grille on left half of faceplate
  const grilleTex = paint(512, 512, (ctx) => {
    ctx.fillStyle = '#d3c8b7';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle vertical brushed aluminum sheen
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,245,0.12)' : 'rgba(90,74,56,0.08)';
      ctx.fillRect(0, (i * 512) / 650, 512, 1);
    }
    // Crisp architectural matrix of circular acoustic perforations
    const cols = 13;
    const rows = 11;
    const padX = 52;
    const padY = 58;
    const stepX = (512 - padX * 2) / (cols - 1);
    const stepY = (512 - padY * 2) / (rows - 1);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = padX + c * stepX;
        const cy = padY + r * stepY;
        ctx.beginPath();
        ctx.arc(cx, cy, 8.2, 0, PI * 2);
        ctx.fillStyle = '#1b1917';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx - 1.4, cy - 1.4, 7.6, 0, PI * 2);
        ctx.strokeStyle = 'rgba(255, 244, 224, 0.24)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  });
  const grilleMat = matte('#ffffff', 0.42, 0.45);
  grilleMat.map = grilleTex;
  mesh(radio, new THREE.PlaneGeometry(0.148, 0.126), grilleMat, -0.07, 0.108, 0.0785);

  // Brushed-brass hairline divider & right-hand control fascia details
  box(radio, brass, 0.014, 0.108, 0.078, 0.004, 0.132, 0.003);

  // Illuminated analog amber tuning dial window (illuminates warmly when radio plays)
  const dialTex = paint(512, 192, (ctx) => {
    const bg = ctx.createLinearGradient(0, 0, 512, 0);
    bg.addColorStop(0, '#302216');
    bg.addColorStop(0.5, '#422d1a');
    bg.addColorStop(1, '#2b1e13');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 192);

    ctx.strokeStyle = '#f5ca7b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(32, 108);
    ctx.lineTo(480, 108);
    ctx.stroke();

    // Frequency scale ticks & numbers
    const freqs = ['88', '92', '96', '100', '104', '108'];
    ctx.fillStyle = '#fde4b4';
    ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i <= 25; i++) {
      const tx = 40 + (i * 432) / 25;
      const major = i % 5 === 0;
      ctx.strokeStyle = major ? '#ffe5b2' : 'rgba(255, 224, 168, 0.55)';
      ctx.lineWidth = major ? 3.5 : 2;
      ctx.beginPath();
      ctx.moveTo(tx, 108);
      ctx.lineTo(tx, major ? 76 : 90);
      ctx.stroke();
      if (major) {
        ctx.fillText(freqs[i / 5] ?? '', tx, 56);
      }
    }
    ctx.fillStyle = 'rgba(255, 226, 174, 0.72)';
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('VESTERHAV  FM', 40, 158);
    ctx.textAlign = 'right';
    ctx.fillText('MHz', 472, 158);

    // Signature crimson needle tuned to 95.6
    ctx.fillStyle = '#e54336';
    ctx.fillRect(202, 62, 6, 68);
  });
  const radioDialMat = new THREE.MeshStandardMaterial({
    color: '#ffdfaa',
    map: dialTex,
    emissive: new THREE.Color('#ffaa44'),
    emissiveMap: dialTex,
    emissiveIntensity: 0.08,
    roughness: 0.22,
    metalness: 0.08,
  });
  box(radio, brass, 0.084, 0.144, 0.077, 0.118, 0.048, 0.005);
  mesh(radio, new THREE.PlaneGeometry(0.11, 0.04), radioDialMat, 0.084, 0.144, 0.0802);

  // Tiny warm musical indicator LED jewel beside the tuning dial
  const radioJewelMat = new THREE.MeshStandardMaterial({
    color: '#ffcb74',
    emissive: new THREE.Color('#ff9d3b'),
    emissiveIntensity: 0.05,
    roughness: 0.18,
    metalness: 0.1,
  });
  const radioJewel = mesh(
    radio,
    new THREE.SphereGeometry(0.0068, 12, 10),
    radioJewelMat,
    0.036,
    0.082,
    0.0795
  );
  // Subtle pulsing amber musical halo ring around the indicator jewel
  const radioPulseMat = new THREE.MeshBasicMaterial({
    color: '#ffc66d',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const radioPulseRing = mesh(
    radio,
    new THREE.RingGeometry(0.0085, 0.0135, 24),
    radioPulseMat,
    0.036,
    0.082,
    0.0812
  );
  radioPulseRing.castShadow = radioPulseRing.receiveShadow = false;

  // Two precision knurled brushed-brass rotary dials (keep tuning knob articulated for micro-reaction)
  const volKnob = cyl(radio, brass, 0.068, 0.076, 0.084, 0.017, 0.018, 0.018, 24);
  volKnob.rotation.x = PI / 2;
  const tuneKnobGroup = groupAt(radio, 0.116, 0.076, 0.084);
  const tuneKnobMesh = cyl(tuneKnobGroup, brass, 0, 0, 0, 0.022, 0.02, 0.023, 28);
  tuneKnobMesh.rotation.x = PI / 2;
  box(tuneKnobGroup, white, 0, 0.011, 0.011, 0.003, 0.01, 0.002);

  // Thin telescopic brushed-brass antenna rising gracefully from top-right rear corner
  const antennaGroup = groupAt(radio, 0.132, 0.2, -0.038);
  antennaGroup.rotation.z = -0.19;
  antennaGroup.rotation.x = -0.07;
  cyl(antennaGroup, brass, 0, 0.008, 0, 0.009, 0.016, 0.011, 14);
  cyl(antennaGroup, brass, 0, 0.068, 0, 0.0044, 0.115, 0.005, 12);
  cyl(antennaGroup, brass, 0, 0.17, 0, 0.003, 0.11, 0.0036, 12);
  cyl(antennaGroup, brass, 0, 0.268, 0, 0.002, 0.105, 0.0024, 10);
  oval(antennaGroup, brass, 0, 0.324, 0, 0.006, 0.006, 0.006);
  batch(antennaGroup);

  // Micro-reaction animation state
  let clapAnim = -1;
  let compassAngle = needleRestAngle;
  let compassVel = 0;
  let tieSwing = 0;
  let tieSwingVel = 0;
  let bikeSpinVel = 0;
  let radioPlaying = false;
  let radioGlow = 0;
  let radioKnobWiggle = 0;
  let laptopScreenTick = 0;
  let laptopScreenTimer = 0;
  let prevTime = -1;

  function triggerReaction(hotspotId: string) {
    if (hotspotId === 'workshop-film' || hotspotId === 'workshop-helmets') {
      clapAnim = 0;
    } else if (hotspotId === 'workshop-bread' || hotspotId === 'workshop-sourdough') {
      breadSteamBoost = 1.8;
      for (const puff of steamPuffs) {
        puff.age = -puff.delay;
        puff.mesh.visible = true;
      }
    } else if (hotspotId === 'workshop-compass') {
      compassVel += 16.5;
    } else if (hotspotId === 'workshop-tie') {
      tieSwingVel += 3.2;
    } else if (hotspotId === 'workshop-bike') {
      bikeSpinVel = Math.max(bikeSpinVel, 10);
    } else if (hotspotId === 'workshop-radio') {
      radioKnobWiggle = 1.0;
    }
  }

  return {
    group,
    hotspots,
    setBikeMountedOnWall(visible) {
      // Three's raycaster ignores visibility, including that of ancestors.
      for (const object of [bike, markers[0].ring]) {
        object.visible = visible;
        object.traverse((part) => {
          if (visible) part.layers.enable(0);
          else part.layers.disable(0);
        });
      }
    },
    setTieHangingOnHook(visible) {
      const wasHidden = !tie.visible;
      tie.visible = visible;
      tie.traverse((part) => {
        if (visible) part.layers.enable(0);
        else part.layers.disable(0);
      });
      if (visible && wasHidden) {
        tieSwingVel += 2.4;
      }
    },
    setRadioPlaying(playing) {
      radioPlaying = playing;
      radioKnobWiggle = 1.0;
    },
    triggerReaction,
    update(time, isTwilight, focusedHotspotId = null) {
      const dt = prevTime >= 0 ? Math.min(0.05, Math.max(0, time - prevTime)) : 0.016;
      prevTime = time;

      light.intensity = isTwilight ? 48 : 18;
      thresholdLight.intensity = isTwilight ? 36 : 14;
      glow.emissiveIntensity = isTwilight ? 2.4 : 1;
      pendantBulbMat.emissiveIntensity = isTwilight ? 2.65 : 1.25;
      warmLiner.emissiveIntensity = isTwilight ? 0.68 : 0.28;
      screen.emissiveIntensity = isTwilight ? 0.96 : 0.56;
      spool.rotation.z = time * 0.347;

      // Update live ML/Xflow laptop telemetry canvas every ~0.45s
      laptopScreenTimer += dt;
      if (laptopScreenTimer >= 0.45) {
        laptopScreenTimer -= 0.45;
        laptopScreenTick++;
        drawLaptopScreen(laptopScreenTick);
      }

      // Coastal Radio dial illumination & gentle musical glow pulse
      radioGlow = THREE.MathUtils.damp(radioGlow, radioPlaying ? 1 : 0, 6.5, dt);
      const musicBreath = 0.5 + 0.5 * sin(time * 2.75) * cos(time * 1.15);
      const offDial = isTwilight ? 0.16 : 0.05;
      const onDial = (isTwilight ? 1.55 : 1.25) + 0.22 * musicBreath;
      radioDialMat.emissiveIntensity = THREE.MathUtils.lerp(offDial, onDial, radioGlow);

      const onJewel = 1.55 + 0.85 * musicBreath;
      radioJewelMat.emissiveIntensity = THREE.MathUtils.lerp(0.04, onJewel, radioGlow);
      radioJewel.scale.setScalar(1 + radioGlow * (0.08 + 0.1 * musicBreath));

      if (radioGlow > 0.02) {
        const pulseCycle = (time * 0.72) % 1;
        radioPulseRing.visible = true;
        radioPulseRing.scale.setScalar(0.95 + pulseCycle * 2.15);
        radioPulseMat.opacity = radioGlow * 0.58 * sin(pulseCycle * PI);
      } else {
        radioPulseRing.visible = false;
        radioPulseMat.opacity = 0;
      }

      if (radioKnobWiggle > 0.005) {
        radioKnobWiggle = Math.max(0, radioKnobWiggle - dt * 2.2);
        tuneKnobGroup.rotation.z = sin(radioKnobWiggle * PI * 3) * 0.42 * radioKnobWiggle;
      } else {
        tuneKnobGroup.rotation.z = 0;
      }

      // Brass focus rings: clean emissive pulse when focused/hovered (no raycast monkey-patch)
      markers.forEach((m, i) => {
        const isFocused = focusedHotspotId === m.id;
        m.focus = THREE.MathUtils.damp(m.focus, isFocused ? 1 : 0, 10, dt);
        const idleWave = sin(time * 2.2 + i);
        const focusWave = sin(time * 4.6);
        const baseScale = 1 + 0.045 * idleWave;
        const focusScale = 1.2 + 0.075 * focusWave;
        m.ring.scale.setScalar(THREE.MathUtils.lerp(baseScale, focusScale, m.focus));
        const idleGlow = 0.2 + 0.08 * idleWave;
        const focusGlow = 1.25 + 0.42 * focusWave;
        m.material.emissiveIntensity = THREE.MathUtils.lerp(idleGlow, focusGlow, m.focus);
      });

      // Clapperboard snap animation (0.42 -> 0)
      if (clapAnim >= 0) {
        clapAnim += dt;
        if (clapAnim < 0.12) {
          clap.rotation.z = THREE.MathUtils.lerp(0.174, 0.42, clapAnim / 0.12);
        } else if (clapAnim < 0.23) {
          const p = (clapAnim - 0.12) / 0.11;
          clap.rotation.z = 0.42 * (1 - p * p);
        } else if (clapAnim < 0.85) {
          clap.rotation.z = 0;
        } else if (clapAnim < 1.45) {
          const p = (clapAnim - 0.85) / 0.6;
          clap.rotation.z = 0.174 * (p * p * (3 - 2 * p));
        } else {
          clap.rotation.z = 0.174;
          clapAnim = -1;
        }
      }

      // Compass needle smooth spin + damped settle back to north
      if (Math.abs(compassVel) > 0.002 || Math.abs(compassAngle - needleRestAngle) > 0.002) {
        const diff = Math.atan2(sin(compassAngle - needleRestAngle), cos(compassAngle - needleRestAngle));
        const springPull = Math.abs(compassVel) < 4.5 ? -diff * 14 : 0;
        compassVel += (springPull - compassVel * 2.15) * dt;
        compassAngle += compassVel * dt;
        compassNeedle.rotation.z = compassAngle;
      }

      // Subtle hanging tie swing reaction
      if (Math.abs(tieSwingVel) > 0.002 || Math.abs(tieSwing) > 0.002) {
        tieSwingVel += (-26 * tieSwing - 3.6 * tieSwingVel) * dt;
        tieSwing += tieSwingVel * dt;
        tie.rotation.z = tieSwing;
      }

      // Wall bike wheel spin reaction
      if (bikeSpinVel > 0.01) {
        bikeSpinVel = Math.max(0, bikeSpinVel - dt * 5.2);
        for (const w of wallBikeWheels) w.rotation.x -= bikeSpinVel * dt;
      }

      // Sourdough continuous gentle idle steam + ambient wisps + burst puffs on click
      breadSteamBoost = Math.max(0, breadSteamBoost - dt);
      const boostNorm = Math.min(1, breadSteamBoost);
      const wispRate = 0.42 + (breadSteamBoost > 0 ? 0.34 : 0);
      wisps.forEach((m, i) => {
        const t = (time * wispRate + i / 3) % 1;
        m.position.set(sin(time * 1.4 + i) * 0.036, t * 0.22, 0);
        (m.material as THREE.MeshBasicMaterial).opacity = (0.28 + 0.18 * boostNorm) * sin(t * PI);
      });

      const idleRate = 0.24 + 0.14 * boostNorm;
      for (const wisp of idleSteamWisps) {
        const p = (time * idleRate + wisp.phase) % 1;
        wisp.sprite.position.set(
          wisp.baseX + sin(time * 1.15 + wisp.phase * 6.283) * wisp.swayAmp + p * 0.025,
          0.31 + p * 0.46,
          wisp.baseZ + cos(time * 0.9 + wisp.phase * 6.283) * 0.018
        );
        const s = 0.075 + p * 0.135;
        wisp.sprite.scale.set(s, s * 1.25, 1);
        wisp.mat.opacity = (0.17 + 0.14 * boostNorm) * sin(p * PI) * (1 - p * 0.28);
      }

      for (const puff of steamPuffs) {
        if (!puff.mesh.visible) continue;
        puff.age += dt;
        if (puff.age < 0) {
          puff.mat.opacity = 0;
          continue;
        }
        const life = 1.45;
        const p = puff.age / life;
        if (p >= 1) {
          puff.mesh.visible = false;
          puff.mat.opacity = 0;
          continue;
        }
        puff.mesh.position.set(
          puff.baseX + puff.driftX * p + sin(time * 2.8 + puff.baseX * 15) * 0.025,
          0.32 + p * 0.56,
          puff.baseZ + cos(time * 2.2 + puff.baseZ * 20) * 0.02
        );
        puff.mesh.scale.setScalar(0.6 + p * 1.55);
        puff.mat.opacity = 0.36 * sin(p * PI) * (1 - p * 0.35);
      }
    },
  };
}
