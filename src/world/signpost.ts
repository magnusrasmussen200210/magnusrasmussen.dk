import * as THREE from 'three';
import type { InteractiveHotspot } from '../types';
import { getTerrainHeight } from './terrain';

export interface SignpostSystem {
  group: THREE.Group;
  hotspot: InteractiveHotspot;
  update(time: number, focusedHotspotId?: string | null): void;
}

const SIGNPOST_X = -3.2;
const SIGNPOST_Z = 6.4;
const HOTSPOT_ID = 'signpost-junction';

interface BladeSpec {
  label: string;
  distance: string;
  height: number;
  length: number;
  accentColor: string;
  targetX?: number;
  targetZ?: number;
  dirX?: number;
  dirZ?: number;
}

const BLADES: BladeSpec[] = [
  {
    label: 'SILICON VALLEY',
    distance: '8,712 KM',
    height: 2.16,
    length: 1.06,
    accentColor: '#e7c17a',
    dirX: -0.78,
    dirZ: -0.625,
  },
  {
    label: 'THE LOOM',
    distance: '21 M',
    height: 1.94,
    length: 0.8,
    accentColor: '#d93829',
    targetX: 2,
    targetZ: -14,
  },
  {
    label: 'WORKSHOP',
    distance: '28 M',
    height: 1.72,
    length: 0.84,
    accentColor: '#d93829',
    targetX: -28,
    targetZ: -4,
  },
  {
    label: 'WHAT I BUILD',
    distance: '34 M',
    height: 1.5,
    length: 0.9,
    accentColor: '#d93829',
    targetX: 30,
    targetZ: -2,
  },
  {
    label: 'AULUM',
    distance: '54 KM',
    height: 1.28,
    length: 0.78,
    accentColor: '#e7c17a',
    dirX: 0.78,
    dirZ: 0.625,
  },
];

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createGrainTexture(kind: 'oak' | 'brass' | 'stone'): THREE.CanvasTexture {
  return createCanvasTexture(512, 512, (ctx) => {
    let seed = kind === 'oak' ? 2411 : kind === 'brass' ? 7817 : 5109;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

    ctx.fillStyle = kind === 'stone' ? '#d8d3ca' : '#ece9e3';
    ctx.fillRect(0, 0, 512, 512);

    const count = kind === 'stone' ? 12000 : 9000;
    for (let i = 0; i < count; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#2d1c10';
      ctx.globalAlpha = rand() * (kind === 'oak' ? 0.24 : kind === 'brass' ? 0.14 : 0.22);
      if (kind === 'oak') {
        ctx.fillRect(x, y, 0.8 + rand() * 1.4, 48 + rand() * 110);
      } else if (kind === 'brass') {
        ctx.fillRect(x, y, 60 + rand() * 130, 0.5 + rand() * 0.9);
      } else {
        const s = 0.8 + rand() * rand() * 4.5;
        ctx.fillRect(x, y, s, s);
      }
    }
    ctx.globalAlpha = 1;
  });
}

function createBladePlateTexture(
  label: string,
  distance: string,
  accentColor: string,
  pointsRight: boolean
): THREE.CanvasTexture {
  return createCanvasTexture(1024, 192, (ctx) => {
    // Deep oiled Nordic oak recessed plate backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, '#442f20');
    grad.addColorStop(0.5, '#3a271a');
    grad.addColorStop(1, '#2f1f14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 192);

    // Subtle horizontal oak grain lines across blade
    let seed = (label.length * 911 + (pointsRight ? 17 : 73)) % 2147483647;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = rand() > 0.52 ? 'rgba(255,232,198,0.055)' : 'rgba(18,10,5,0.14)';
      ctx.fillRect(rand() * 1024, rand() * 192, 65 + rand() * 210, 1 + rand() * 1.8);
    }

    // Crisp hairline brushed-brass engraved border
    ctx.strokeStyle = 'rgba(224, 184, 114, 0.62)';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 996, 164);

    ctx.strokeStyle = 'rgba(20, 12, 6, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 984, 152);

    // Compute responsive font size so even long names have crisp breathing room
    const fullText = `${label} · ${distance}`;
    let fontSize = 54;
    ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif`;
    while (ctx.measureText(fullText).width > 760 && fontSize > 38) {
      fontSize -= 2;
      ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif`;
    }

    const labelStr = `${label}`;
    const sepStr = ' · ';
    const distStr = `${distance}`;
    const labelW = ctx.measureText(labelStr).width;
    const sepW = ctx.measureText(sepStr).width;
    const distW = ctx.measureText(distStr).width;
    const totalW = labelW + sepW + distW;

    const arrowZone = 112;
    const contentCenterX = pointsRight ? 512 - 22 : 512 + 22;
    const startX = contentCenterX - totalW * 0.5;
    const baselineY = 96 + fontSize * 0.34;

    // Engraved dark carved offset shadow
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(14, 8, 4, 0.82)';
    ctx.fillText(fullText, startX, baselineY + 3.5);

    // Warm inlaid ivory-champagne label
    ctx.fillStyle = '#faf0df';
    ctx.fillText(labelStr, startX, baselineY);

    // Subtle brass separator + warm gold distance figure
    ctx.fillStyle = accentColor;
    ctx.fillText(sepStr, startX + labelW, baselineY);

    ctx.fillStyle = '#ecc57c';
    ctx.fillText(distStr, startX + labelW + sepW, baselineY);

    // Engraved brushed-brass directional chevron matching physical blade tip
    const arrowX = pointsRight ? 1024 - arrowZone * 0.62 : arrowZone * 0.62;
    const dir = pointsRight ? 1 : -1;
    ctx.save();
    ctx.translate(arrowX, 96);

    // Engraved chevron shadow
    ctx.strokeStyle = 'rgba(14, 8, 4, 0.78)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-22 * dir, 3);
    ctx.lineTo(18 * dir, 3);
    ctx.moveTo(2 * dir, -17 + 3);
    ctx.lineTo(18 * dir, 3);
    ctx.lineTo(2 * dir, 17 + 3);
    ctx.stroke();

    // Brushed-brass chevron stroke
    ctx.strokeStyle = '#ebc377';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-22 * dir, 0);
    ctx.lineTo(18 * dir, 0);
    ctx.moveTo(2 * dir, -17);
    ctx.lineTo(18 * dir, 0);
    ctx.lineTo(2 * dir, 17);
    ctx.stroke();
    ctx.restore();

    // Subtle crimson/gold rivet dot near post end
    const dotX = pointsRight ? 54 : 1024 - 54;
    ctx.beginPath();
    ctx.arc(dotX, 96, 9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(14, 8, 4, 0.7)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(dotX, 94.5, 8, 0, Math.PI * 2);
    ctx.fillStyle = accentColor;
    ctx.fill();
  });
}

function createBladeGeometry(length: number, height: number, thickness: number): THREE.ExtrudeGeometry {
  const halfH = height * 0.5;
  const tipStart = length - height * 0.68;
  const shape = new THREE.Shape();
  shape.moveTo(0, -halfH);
  shape.lineTo(tipStart, -halfH);
  shape.lineTo(length, 0);
  shape.lineTo(tipStart, halfH);
  shape.lineTo(0, halfH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  // Center thickness symmetrically around Z = 0
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

export function createSignpost(scene: THREE.Scene): SignpostSystem {
  const baseY = getTerrainHeight(SIGNPOST_X, SIGNPOST_Z);

  const group = new THREE.Group();
  group.name = 'Dune Trail Wayfinder Signpost';
  group.position.set(SIGNPOST_X, baseY, SIGNPOST_Z);
  group.userData.hotspotId = HOTSPOT_ID;
  scene.add(group);

  // Crafted Nordic oak, brushed brass, granite stone & crimson wool materials
  const oakTex = createGrainTexture('oak');
  const brassTex = createGrainTexture('brass');
  const stoneTex = createGrainTexture('stone');

  const oakMat = new THREE.MeshStandardMaterial({
    color: '#5b3f2a',
    map: oakTex,
    bumpMap: oakTex,
    bumpScale: 0.004,
    roughness: 0.78,
    metalness: 0.04,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#e5b96f',
    map: brassTex,
    bumpMap: brassTex,
    bumpScale: 0.0005,
    roughness: 0.3,
    metalness: 0.78,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#8f887d',
    map: stoneTex,
    bumpMap: stoneTex,
    bumpScale: 0.005,
    roughness: 0.9,
    metalness: 0.03,
  });

  const crimsonWoolA = new THREE.MeshStandardMaterial({
    color: '#b22026',
    roughness: 0.96,
    metalness: 0,
  });

  const crimsonWoolB = new THREE.MeshStandardMaterial({
    color: '#ce3631',
    roughness: 0.95,
    metalness: 0,
  });

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 1. Anchored coastal granite plinth (embeds cleanly into sloped dune sand)
  addMesh(group, new THREE.CylinderGeometry(0.24, 0.31, 0.36, 8), stoneMat, 0, 0.02, 0);
  addMesh(group, new THREE.CylinderGeometry(0.19, 0.24, 0.06, 8), stoneMat, 0, 0.22, 0);

  // 2. Low brushed-brass anchor collar & base bolts
  addMesh(group, new THREE.CylinderGeometry(0.125, 0.148, 0.04, 16), brassMat, 0, 0.255, 0);
  addMesh(group, new THREE.CylinderGeometry(0.102, 0.118, 0.14, 16), brassMat, 0, 0.33, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    addMesh(
      group,
      new THREE.CylinderGeometry(0.011, 0.011, 0.02, 8),
      brassMat,
      Math.cos(a) * 0.122,
      0.278,
      Math.sin(a) * 0.122
    );
  }

  // 3. Tapered dark-oiled Nordic oak timber post (~2.55m total height)
  addMesh(group, new THREE.CylinderGeometry(0.066, 0.094, 2.26, 16), oakMat, 0, 1.38, 0);

  // Subtle decorative brass collar band below blades
  const waistRingMat = brassMat.clone();
  waistRingMat.emissive = new THREE.Color('#ffbe58');
  waistRingMat.emissiveIntensity = 0.06;
  const waistRing = addMesh(
    group,
    new THREE.TorusGeometry(0.088, 0.01, 10, 32),
    waistRingMat,
    0,
    1.1,
    0
  );
  waistRing.rotation.x = Math.PI / 2;

  // 4. Crimson wool cord neatly wrapped beneath the finial
  for (let i = 0; i < 5; i++) {
    const wrap = addMesh(
      group,
      new THREE.TorusGeometry(0.073, 0.011, 10, 28),
      i % 2 === 0 ? crimsonWoolA : crimsonWoolB,
      0,
      2.34 + i * 0.019,
      0
    );
    wrap.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.03 : -0.025);
  }
  // Tiny knotted wool tail resting cleanly against the post
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.072, 2.36, 0.024),
    new THREE.Vector3(0.084, 2.31, 0.038),
    new THREE.Vector3(0.078, 2.24, 0.032),
  ]);
  addMesh(group, new THREE.TubeGeometry(cordCurve, 10, 0.009, 8, false), crimsonWoolA);

  // 5. Turned brushed-brass & oak finial crown (~2.56m peak)
  addMesh(group, new THREE.CylinderGeometry(0.078, 0.072, 0.036, 16), brassMat, 0, 2.46, 0);
  addMesh(group, new THREE.CylinderGeometry(0.052, 0.076, 0.055, 16), oakMat, 0, 2.502, 0);
  addMesh(group, new THREE.SphereGeometry(0.046, 18, 14), brassMat, 0, 2.55, 0);

  // 6. Five angled timber-and-brass directional blades with engraved dual-face CanvasTextures
  const bladeHeight = 0.145;
  const bladeThick = 0.028;

  for (const spec of BLADES) {
    const dx = spec.targetX !== undefined ? spec.targetX - SIGNPOST_X : (spec.dirX ?? 1);
    const dz = spec.targetZ !== undefined ? spec.targetZ - SIGNPOST_Z : (spec.dirZ ?? 0);
    // Local +X maps to (cos(yaw), 0, -sin(yaw)) in Three.js world space
    const yaw = Math.atan2(-dz, dx);

    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, spec.height, 0);
    bladePivot.rotation.y = yaw;
    group.add(bladePivot);

    // Brushed-brass post mounting clamp + side strap
    const postRadiusAtH = THREE.MathUtils.lerp(0.094, 0.066, (spec.height - 0.25) / 2.26);
    addMesh(
      bladePivot,
      new THREE.CylinderGeometry(postRadiusAtH + 0.011, postRadiusAtH + 0.012, 0.062, 16),
      brassMat,
      0,
      0,
      0
    );

    // Brass mounting tang clamping the timber blade root
    addMesh(
      bladePivot,
      new THREE.BoxGeometry(0.11, 0.062, bladeThick + 0.02),
      brassMat,
      postRadiusAtH + 0.035,
      0,
      0
    );
    for (const side of [-1, 1]) {
      const bolt = addMesh(
        bladePivot,
        new THREE.CylinderGeometry(0.008, 0.008, 0.008, 10),
        brassMat,
        postRadiusAtH + 0.062,
        0,
        side * (bladeThick * 0.5 + 0.013)
      );
      bolt.rotation.x = Math.PI / 2;
    }

    // Pointed Nordic oak directional plank starting cleanly at the post face
    const plankStart = postRadiusAtH * 0.55;
    const plankGeo = createBladeGeometry(spec.length, bladeHeight, bladeThick);
    addMesh(bladePivot, plankGeo, oakMat, plankStart, 0, 0);

    // Mitered brushed-brass tip edge trim hugging the exact angled chevron edges
    const tipDepth = bladeHeight * 0.68;
    const halfH = bladeHeight * 0.5;
    const edgeLen = Math.hypot(tipDepth, halfH);
    const slopeAngle = Math.atan2(halfH, tipDepth);
    const trimGeo = new THREE.BoxGeometry(edgeLen + 0.008, 0.012, bladeThick + 0.014);
    for (const side of [-1, 1]) {
      const trim = addMesh(
        bladePivot,
        trimGeo,
        brassMat,
        plankStart + spec.length - tipDepth * 0.5 + 0.003,
        side * halfH * 0.5,
        0
      );
      trim.rotation.z = -side * slopeAngle;
    }

    // Engraved high-DPI readable signage plates on BOTH faces
    const plateLen = spec.length - bladeHeight * 0.68 - 0.055;
    const plateH = bladeHeight - 0.022;
    const plateCenterX = plankStart + 0.045 + plateLen * 0.5;
    const faceOffsetZ = bladeThick * 0.5 + 0.0072;

    const frontTex = createBladePlateTexture(spec.label, spec.distance, spec.accentColor, true);
    const backTex = createBladePlateTexture(spec.label, spec.distance, spec.accentColor, false);

    const frontMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      roughness: 0.62,
      metalness: 0.08,
    });
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.62,
      metalness: 0.08,
    });

    const plateGeo = new THREE.PlaneGeometry(plateLen, plateH);
    const frontPlate = new THREE.Mesh(plateGeo, frontMat);
    frontPlate.position.set(plateCenterX, 0, faceOffsetZ);
    frontPlate.receiveShadow = true;
    bladePivot.add(frontPlate);

    const backPlate = new THREE.Mesh(plateGeo, backMat);
    backPlate.position.set(plateCenterX, 0, -faceOffsetZ);
    backPlate.rotation.y = Math.PI;
    backPlate.receiveShadow = true;
    bladePivot.add(backPlate);
  }

  // 7. Subtle brass focus ring crowning the wayfinder finial
  const focusRingMat = brassMat.clone();
  focusRingMat.roughness = 0.26;
  focusRingMat.metalness = 0.8;
  focusRingMat.emissive = new THREE.Color('#ffbe58');
  focusRingMat.emissiveIntensity = 0.2;

  const focusRing = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.015, 10, 48), focusRingMat);
  focusRing.position.set(0, 2.79, 0);
  focusRing.castShadow = true;
  group.add(focusRing);

  const pickDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 20),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  focusRing.add(pickDisc);

  // Hotspot definition with curated framing of the 5 engraved blades
  const hotspot: InteractiveHotspot = {
    id: HOTSPOT_ID,
    title: 'Aulum ↔ Silicon Valley',
    kicker: 'Wayfinder · Roots & Perspective',
    category: 'easter-egg',
    position: new THREE.Vector3(SIGNPOST_X, baseY + 1.76, SIGNPOST_Z),
    radius: 3.2,
    summary:
      '54 km southeast to Aulum, 8,712 km west-northwest across the North Sea to Silicon Valley — two places that shaped how I think and build.',
    details: [
      'Growing up in West Jutland taught me quiet pragmatism: show up, do the work, and measure things by whether they actually hold up in real weather.',
      'Spending three formative years in Silicon Valley added the other half — fearless curiosity, high builder velocity, and the instinct to prototype something before anyone tells you it is hard.',
      'This junction signpost links both worlds to the three stops along the Red Thread: the Workshop to the west, The Loom down toward the North Sea, and What I Build across the east dunes.',
    ],
    tags: ['Aulum · 54 km', 'Silicon Valley · 8,712 km', 'West Jutland'],
    object3D: group,
    inspectView: {
      offset: [1.35, 0.3, 3.15],
      lookOffset: [0.02, -0.02, 0.0],
    },
  };

  let focusBlend = 0;
  let prevTime = -1;

  function update(time: number, focusedHotspotId: string | null = null): void {
    const dt = prevTime >= 0 ? Math.min(0.05, Math.max(0, time - prevTime)) : 0.016;
    prevTime = time;

    const isFocused = focusedHotspotId === HOTSPOT_ID;
    focusBlend = THREE.MathUtils.damp(focusBlend, isFocused ? 1 : 0, 10, dt);

    const idleWave = Math.sin(time * 2.1);
    const focusWave = Math.sin(time * 4.5);

    const idleScale = 1.0 + 0.045 * idleWave;
    const focusScale = 1.2 + 0.075 * focusWave;
    focusRing.scale.setScalar(THREE.MathUtils.lerp(idleScale, focusScale, focusBlend));
    focusRing.position.y = 2.79 + Math.sin(time * 1.65) * 0.022;

    const idleGlow = 0.2 + 0.08 * idleWave;
    const focusGlow = 1.28 + 0.42 * focusWave;
    focusRingMat.emissiveIntensity = THREE.MathUtils.lerp(idleGlow, focusGlow, focusBlend);
    waistRingMat.emissiveIntensity = THREE.MathUtils.lerp(0.06, 0.55 + 0.2 * focusWave, focusBlend);
  }

  return {
    group,
    hotspot,
    update,
  };
}
