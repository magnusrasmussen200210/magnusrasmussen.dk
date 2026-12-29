import * as THREE from 'three';
import { getTerrainHeight } from './terrain';

export type MapMarkerId =
  | 'overlook'
  | 'workshop'
  | 'projects'
  | 'loom'
  | 'signpost'
  | 'stitches';

export interface MapMarkersSystem {
  group: THREE.Group;
  pinMeshes: THREE.Object3D[];
  setActive(active: boolean): void;
  update(dt: number, time: number, playerPos: THREE.Vector3): void;
}

interface PinSpec {
  landmarkId: MapMarkerId;
  title: string;
  subtitle: string;
  badge: string;
  x: number;
  z: number;
  primary: boolean;
  accentHex: string;
}

interface PinVisual {
  spec: PinSpec;
  root: THREE.Group;
  sprite: THREE.Sprite;
  baseSpriteY: number;
  pulseRing: THREE.Mesh;
  pulseMat: THREE.MeshBasicMaterial;
  phase: number;
}

interface FadeableMaterial {
  material: THREE.Material & { opacity: number };
  baseOpacity: number;
}

const PIN_SPECS: PinSpec[] = [
  {
    landmarkId: 'overlook',
    title: 'THE THREAD · START',
    subtitle: 'DUNE CREST OVERLOOK · 00M, +24M',
    badge: '01',
    x: 0,
    z: 24,
    primary: true,
    accentHex: '#e63e2e',
  },
  {
    landmarkId: 'workshop',
    title: 'WORKSHOP · WHO I AM',
    subtitle: 'COASTAL ATELIER · -28M, -04M',
    badge: '02',
    x: -28,
    z: -4,
    primary: true,
    accentHex: '#e63e2e',
  },
  {
    landmarkId: 'projects',
    title: 'WHAT I BUILD · LAB',
    subtitle: 'AI GAMES & FINANCE · +30M, -02M',
    badge: '03',
    x: 30,
    z: -2,
    primary: true,
    accentHex: '#e63e2e',
  },
  {
    landmarkId: 'loom',
    title: 'THE LOOM · AI ENGINE',
    subtitle: 'PROCESS COMPILER · +02M, -14M',
    badge: '04',
    x: 2,
    z: -14,
    primary: true,
    accentHex: '#e63e2e',
  },
  {
    landmarkId: 'signpost',
    title: 'AULUM ↔ SILICON VALLEY',
    subtitle: 'THREAD JUNCTION · 54 KM ↔ 8,712 KM',
    badge: '◈',
    x: -3.2,
    z: 6.4,
    primary: false,
    accentHex: '#e5bc74',
  },
  {
    landmarkId: 'stitches',
    title: 'NORTH SEA STITCHES',
    subtitle: 'SHORELINE WOOL TIDES · 56.2° N',
    badge: '≈',
    x: 0,
    z: -28,
    primary: false,
    accentHex: '#e5bc74',
  },
];

// 5-gate Red Thread TT coastal cycling loop: (0,16) → (0,5) → (-15,3) → (-5,-18) → (15,-12) → (0,16)
const TT_LOOP_WAYPOINTS: Array<[number, number]> = [
  [0, 16],
  [0, 5],
  [-15, 3],
  [-5, -18],
  [15, -12],
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function createPinTexture(spec: PinSpec): THREE.CanvasTexture {
  const width = 1024;
  const height = spec.primary ? 304 : 264;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const padX = 28;
  const padTop = 22;
  const pointerH = 26;
  const cardW = width - padX * 2;
  const cardH = height - padTop - pointerH - 12;
  const cardRadius = spec.primary ? 28 : 24;

  // Soft architectural drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(8, 7, 6, 0.58)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  // Deep smoked-obsidian museum plaque fill
  const bgGrad = ctx.createLinearGradient(0, padTop, 0, padTop + cardH);
  bgGrad.addColorStop(0, spec.primary ? 'rgba(24, 21, 18, 0.94)' : 'rgba(22, 20, 18, 0.90)');
  bgGrad.addColorStop(1, spec.primary ? 'rgba(14, 13, 11, 0.96)' : 'rgba(15, 14, 12, 0.92)');
  drawRoundedRect(ctx, padX, padTop, cardW, cardH, cardRadius);
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.restore();

  // Subtle warm top sheen across the plaque
  ctx.save();
  drawRoundedRect(ctx, padX + 2, padTop + 2, cardW - 4, cardH * 0.45, cardRadius - 2);
  const sheen = ctx.createLinearGradient(0, padTop, 0, padTop + cardH * 0.45);
  sheen.addColorStop(0, 'rgba(255, 240, 212, 0.08)');
  sheen.addColorStop(1, 'rgba(255, 240, 212, 0.0)');
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.restore();

  // Brushed-brass hairline perimeter border
  drawRoundedRect(ctx, padX, padTop, cardW, cardH, cardRadius);
  ctx.lineWidth = spec.primary ? 3.5 : 2.8;
  ctx.strokeStyle = spec.primary ? 'rgba(229, 188, 116, 0.86)' : 'rgba(229, 188, 116, 0.68)';
  ctx.stroke();

  // Ultra-fine inner architectural hairline
  drawRoundedRect(ctx, padX + 10, padTop + 10, cardW - 20, cardH - 20, cardRadius - 8);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(229, 188, 116, 0.22)';
  ctx.stroke();

  // Downward architectural pointer notch connecting to plumb line
  const cx = width * 0.5;
  const notchTop = padTop + cardH - 1;
  ctx.beginPath();
  ctx.moveTo(cx - 22, notchTop);
  ctx.lineTo(cx, notchTop + pointerH);
  ctx.lineTo(cx + 22, notchTop);
  ctx.closePath();
  ctx.fillStyle = 'rgba(15, 14, 12, 0.96)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 22, notchTop);
  ctx.lineTo(cx, notchTop + pointerH);
  ctx.lineTo(cx + 22, notchTop);
  ctx.strokeStyle = spec.primary ? 'rgba(229, 188, 116, 0.86)' : 'rgba(229, 188, 116, 0.68)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Left circular architectural index emblem
  const badgeRadius = spec.primary ? 42 : 34;
  const badgeX = padX + 34 + badgeRadius;
  const badgeY = padTop + cardH * 0.5;

  // Outer brass ring
  ctx.beginPath();
  ctx.arc(badgeX, badgeY, badgeRadius, 0, Math.PI * 2);
  ctx.fillStyle = spec.primary ? 'rgba(230, 62, 46, 0.16)' : 'rgba(229, 188, 116, 0.14)';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = spec.accentHex;
  ctx.stroke();

  // Inner subtle reticle ticks on badge
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(badgeX + Math.cos(a) * (badgeRadius - 5), badgeY + Math.sin(a) * (badgeRadius - 5));
    ctx.lineTo(badgeX + Math.cos(a) * (badgeRadius + 4), badgeY + Math.sin(a) * (badgeRadius + 4));
    ctx.strokeStyle = 'rgba(229, 188, 116, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.font = `700 ${spec.primary ? 34 : 32}px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif`;
  ctx.fillStyle = spec.primary ? '#f7f2ea' : '#f0cf8c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.badge, badgeX, badgeY + 1);

  // Subtle vertical divider hairline
  const textStartX = badgeX + badgeRadius + 30;
  ctx.beginPath();
  ctx.moveTo(textStartX - 15, padTop + 34);
  ctx.lineTo(textStartX - 15, padTop + cardH - 34);
  ctx.strokeStyle = 'rgba(229, 188, 116, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Primary Title — auto-fit so long labels have generous museum breathing room
  const maxTextWidth = cardW - (textStartX - padX) - 78;
  let titleSize = spec.primary ? 46 : 40;
  ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif`;
  while (ctx.measureText(spec.title).width > maxTextWidth && titleSize > 28) {
    titleSize -= 2;
    ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif`;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f7f2ea';
  ctx.fillText(spec.title, textStartX, padTop + cardH * 0.37);

  // Secondary micro-caption in tracked brushed brass
  let subSize = spec.primary ? 24 : 21;
  ctx.font = `600 ${subSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  while (ctx.measureText(spec.subtitle).width > maxTextWidth && subSize > 16) {
    subSize -= 1;
    ctx.font = `600 ${subSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  }
  ctx.fillStyle = 'rgba(226, 189, 122, 0.88)';
  ctx.fillText(spec.subtitle, textStartX, padTop + cardH * 0.69);

  // Crisp right-edge swoop chevron indicator
  const chevX = padX + cardW - 44;
  const chevY = padTop + cardH * 0.5;
  ctx.beginPath();
  ctx.moveTo(chevX - 10, chevY - 14);
  ctx.lineTo(chevX + 6, chevY);
  ctx.lineTo(chevX - 10, chevY + 14);
  ctx.strokeStyle = spec.accentHex;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createMicroLabelTexture(
  text: string,
  accentHex: string,
  bgAlpha = 0.82
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  drawRoundedRect(ctx, 18, 22, 476, 84, 42);
  ctx.fillStyle = `rgba(18, 16, 14, ${bgAlpha})`;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = '#f7f2ea';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 65);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createCompassLabelTexture(cardinal: string, caption: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 44px -apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#ebd098';
  ctx.fillText(cardinal, 256, 44);

  ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = 'rgba(247, 242, 234, 0.78)';
  ctx.fillText(caption, 256, 88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates authentic West Jutland topographic iso-elevation contour lines
 * via marching-squares across the central dune basin (1 draw call).
 */
function buildTopographicContours(
  levels: number[],
  fadeables: FadeableMaterial[]
): THREE.LineSegments {
  const minX = -46;
  const maxX = 46;
  const minZ = -34;
  const maxZ = 38;
  const nx = 64;
  const nz = 52;
  const dx = (maxX - minX) / nx;
  const dz = (maxZ - minZ) / nz;

  const heights = new Float32Array((nx + 1) * (nz + 1));
  for (let iz = 0; iz <= nz; iz++) {
    const z = minZ + iz * dz;
    for (let ix = 0; ix <= nx; ix++) {
      const x = minX + ix * dx;
      heights[iz * (nx + 1) + ix] = getTerrainHeight(x, z);
    }
  }

  const vertices: number[] = [];
  const colors: number[] = [];
  const lowColor = new THREE.Color('#c8a76e');
  const highColor = new THREE.Color('#f2d6a0');
  const tmpColor = new THREE.Color();

  const interpEdge = (
    x0: number,
    z0: number,
    h0: number,
    x1: number,
    z1: number,
    h1: number,
    iso: number
  ): [number, number] => {
    const denom = h1 - h0;
    const t = Math.abs(denom) < 1e-6 ? 0.5 : THREE.MathUtils.clamp((iso - h0) / denom, 0, 1);
    return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
  };

  for (let li = 0; li < levels.length; li++) {
    const iso = levels[li];
    const colorT = levels.length > 1 ? li / (levels.length - 1) : 0.5;
    tmpColor.copy(lowColor).lerp(highColor, colorT);

    for (let iz = 0; iz < nz; iz++) {
      const z0 = minZ + iz * dz;
      const z1 = z0 + dz;
      for (let ix = 0; ix < nx; ix++) {
        const x0 = minX + ix * dx;
        const x1 = x0 + dx;

        const h00 = heights[iz * (nx + 1) + ix];
        const h10 = heights[iz * (nx + 1) + ix + 1];
        const h11 = heights[(iz + 1) * (nx + 1) + ix + 1];
        const h01 = heights[(iz + 1) * (nx + 1) + ix];

        const crossings: Array<[number, number]> = [];
        if ((h00 < iso) !== (h10 < iso)) crossings.push(interpEdge(x0, z0, h00, x1, z0, h10, iso));
        if ((h10 < iso) !== (h11 < iso)) crossings.push(interpEdge(x1, z0, h10, x1, z1, h11, iso));
        if ((h11 < iso) !== (h01 < iso)) crossings.push(interpEdge(x1, z1, h11, x0, z1, h01, iso));
        if ((h01 < iso) !== (h00 < iso)) crossings.push(interpEdge(x0, z1, h01, x0, z0, h00, iso));

        if (crossings.length === 2) {
          for (const [cx, cz] of crossings) {
            // Soft radial vignette so contours feather cleanly into the outer dunes
            const r = Math.hypot(cx, cz - 2);
            if (r > 44) continue;
            vertices.push(cx, iso + 0.16, cz);
            colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
          }
          // Ensure complete pairs if one endpoint fell outside radius
          if ((vertices.length / 3) % 2 !== 0) {
            vertices.splice(vertices.length - 3, 3);
            colors.splice(colors.length - 3, 3);
          }
        } else if (crossings.length === 4) {
          const pairs: Array<[[number, number], [number, number]]> = [
            [crossings[0], crossings[1]],
            [crossings[2], crossings[3]],
          ];
          for (const [a, b] of pairs) {
            if (Math.hypot(a[0], a[1] - 2) > 44 || Math.hypot(b[0], b[1] - 2) > 44) continue;
            vertices.push(a[0], iso + 0.16, a[1], b[0], iso + 0.16, b[1]);
            colors.push(tmpColor.r, tmpColor.g, tmpColor.b, tmpColor.r, tmpColor.g, tmpColor.b);
          }
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  fadeables.push({ material: mat, baseOpacity: 0.24 });

  const lines = new THREE.LineSegments(geo, mat);
  lines.name = 'MapMarkers · Topographic Iso-Contours';
  lines.renderOrder = 3;
  return lines;
}

/**
 * Builds the subtle Topographic Elevation Compass Ring hovering above the central dune basin.
 */
function buildCompassOverlay(fadeables: FadeableMaterial[]): {
  root: THREE.Group;
  rotatingRing: THREE.Group;
} {
  const root = new THREE.Group();
  root.name = 'MapMarkers · Elevation Compass Ring';
  const centerX = 0;
  const centerZ = 2;
  const hoverY = 5.4;
  root.position.set(centerX, hoverY, centerZ);

  const outerRadius = 37.2;
  const innerRadius = 18.8;

  // Outer brushed-brass azimuth bezel ring
  const outerGeo = new THREE.RingGeometry(outerRadius - 0.16, outerRadius + 0.16, 160);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: '#e5bc74',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  fadeables.push({ material: outerMat, baseOpacity: 0.36 });
  root.add(new THREE.Mesh(outerGeo, outerMat));

  // Inner elevation survey ring
  const innerGeo = new THREE.RingGeometry(innerRadius - 0.1, innerRadius + 0.1, 128);
  innerGeo.rotateX(-Math.PI / 2);
  const innerMat = new THREE.MeshBasicMaterial({
    color: '#d8b06c',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  fadeables.push({ material: innerMat, baseOpacity: 0.22 });
  root.add(new THREE.Mesh(innerGeo, innerMat));

  // 72 crisp architectural degree ticks around the azimuth ring
  const tickVerts: number[] = [];
  for (let i = 0; i < 72; i++) {
    const angle = (i / 72) * Math.PI * 2;
    const isCardinal = i % 18 === 0;
    const isMajor = i % 6 === 0;
    const len = isCardinal ? 2.1 : isMajor ? 1.15 : 0.55;
    const r0 = outerRadius - (isCardinal ? 0.65 : 0.35);
    const r1 = outerRadius + len;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    tickVerts.push(c * r0, 0.02, s * r0, c * r1, 0.02, s * r1);
  }
  // Subtle N-S and E-W architectural hairlines bridging inner to outer ring
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    tickVerts.push(c * (innerRadius + 0.5), 0.01, s * (innerRadius + 0.5), c * (outerRadius - 0.8), 0.01, s * (outerRadius - 0.8));
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickVerts, 3));
  const tickMat = new THREE.LineBasicMaterial({
    color: '#f0cf8c',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  fadeables.push({ material: tickMat, baseOpacity: 0.42 });
  root.add(new THREE.LineSegments(tickGeo, tickMat));

  // Slow-rotating surveyor vernier arc ring
  const rotatingRing = new THREE.Group();
  const arcGeo = new THREE.RingGeometry(innerRadius + 1.0, innerRadius + 1.24, 64, 1, 0, Math.PI * 0.28);
  arcGeo.rotateX(-Math.PI / 2);
  const arcMat = new THREE.MeshBasicMaterial({
    color: '#e63e2e',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  fadeables.push({ material: arcMat, baseOpacity: 0.48 });
  for (let i = 0; i < 3; i++) {
    const arc = new THREE.Mesh(arcGeo, arcMat);
    arc.rotation.y = (i * Math.PI * 2) / 3;
    rotatingRing.add(arc);
  }
  root.add(rotatingRing);

  // Cardinal architectural typography sprites (North Sea lies along -Z)
  const cardinals: Array<{ cardinal: string; caption: string; x: number; z: number }> = [
    { cardinal: 'N', caption: 'NORTH SEA', x: 0, z: -(outerRadius + 3.4) },
    { cardinal: 'S', caption: 'DUNE CREST', x: 0, z: outerRadius + 3.4 },
    { cardinal: 'E', caption: 'LAB BASIN', x: outerRadius + 3.8, z: 0 },
    { cardinal: 'W', caption: 'WEST RIDGE', x: -(outerRadius + 3.8), z: 0 },
  ];
  for (const c of cardinals) {
    const mat = new THREE.SpriteMaterial({
      map: createCompassLabelTexture(c.cardinal, c.caption),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
    });
    fadeables.push({ material: mat, baseOpacity: 0.85 });
    const sp = new THREE.Sprite(mat);
    sp.position.set(c.x, 0.4, c.z);
    sp.scale.set(7.4, 1.85, 1);
    sp.renderOrder = 10;
    root.add(sp);
  }

  return { root, rotatingRing };
}

/**
 * Builds the faint dashed golden-crimson Red Thread TT Course Preview Ring
 * connecting all 5 TT gates across the coastal dunes.
 */
function buildTTCoursePreview(fadeables: FadeableMaterial[]): {
  root: THREE.Group;
  shaderMat: THREE.ShaderMaterial;
} {
  const root = new THREE.Group();
  root.name = 'MapMarkers · Red Thread TT Course Preview';

  const ctrlPts = TT_LOOP_WAYPOINTS.map(
    ([x, z]) => new THREE.Vector3(x, getTerrainHeight(x, z) + 0.42, z)
  );
  const curve = new THREE.CatmullRomCurve3(ctrlPts, true, 'centripetal', 0.45);

  const segments = 220;
  const halfWidth = 0.42;
  const positions = new Float32Array((segments + 1) * 2 * 3);
  const uvs = new Float32Array((segments + 1) * 2 * 2);
  const indices: number[] = [];

  const sampled: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPointAt(t % 1);
    pt.y = getTerrainHeight(pt.x, pt.z) + 0.44;
    sampled.push(pt);
  }

  let accumDist = 0;
  for (let i = 0; i <= segments; i++) {
    const curr = sampled[i];
    const prev = sampled[i === 0 ? segments - 1 : i - 1];
    const next = sampled[i === segments ? 1 : i + 1];
    if (i > 0) {
      accumDist += Math.hypot(curr.x - prev.x, curr.z - prev.z);
    }

    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.max(1e-5, Math.hypot(tx, tz));
    const rightX = -tz / len;
    const rightZ = tx / len;

    for (let side = 0; side < 2; side++) {
      const s = side === 0 ? -1 : 1;
      const wx = curr.x + rightX * halfWidth * s;
      const wz = curr.z + rightZ * halfWidth * s;
      const wy = getTerrainHeight(wx, wz) + 0.44;

      const idx = i * 2 + side;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = wy;
      positions[idx * 3 + 2] = wz;
      uvs[idx * 2] = side;
      uvs[idx * 2 + 1] = accumDist;
    }

    if (i < segments) {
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

  const shaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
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
      uniform float uOpacity;

      varying vec2 vUv;

      void main() {
        float lat = abs(vUv.x - 0.5) * 2.0;
        float edge = 1.0 - smoothstep(0.45, 1.0, lat);

        // Clean flowing architectural dashes moving along the TT race direction
        float dashPeriod = 2.85;
        float phase = fract((vUv.y - uTime * 3.1) / dashPeriod);
        float dash = smoothstep(0.06, 0.14, phase) * (1.0 - smoothstep(0.56, 0.66, phase));

        // Faint continuous guide filament between dashes so loop reads seamlessly from 55m up
        float guideLine = (1.0 - smoothstep(0.18, 0.42, lat)) * 0.24;

        // Golden-crimson architectural thread gradient along each dash
        vec3 crimson = vec3(0.90, 0.24, 0.18);
        vec3 gold = vec3(0.95, 0.78, 0.45);
        vec3 col = mix(crimson, gold, smoothstep(0.28, 0.62, phase));

        float alpha = max(dash * edge * 0.78, guideLine) * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const ribbonMesh = new THREE.Mesh(geo, shaderMat);
  ribbonMesh.renderOrder = 4;
  root.add(ribbonMesh);

  // Subtle brass-and-crimson diamond gate pips at each of the 5 TT gates
  const diamondGeo = new THREE.RingGeometry(0.65, 1.02, 4);
  diamondGeo.rotateX(-Math.PI / 2);
  const dotGeo = new THREE.CircleGeometry(0.32, 16);
  dotGeo.rotateX(-Math.PI / 2);

  const diamondMat = new THREE.MeshBasicMaterial({
    color: '#f0c274',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dotMat = new THREE.MeshBasicMaterial({
    color: '#e63e2e',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  fadeables.push({ material: diamondMat, baseOpacity: 0.76 });
  fadeables.push({ material: dotMat, baseOpacity: 0.85 });

  for (const [gx, gz] of TT_LOOP_WAYPOINTS) {
    const gy = getTerrainHeight(gx, gz) + 0.5;
    const dMesh = new THREE.Mesh(diamondGeo, diamondMat);
    dMesh.position.set(gx, gy, gz);
    dMesh.renderOrder = 5;
    const cMesh = new THREE.Mesh(dotGeo, dotMat);
    cMesh.position.set(gx, gy + 0.02, gz);
    cMesh.renderOrder = 5;
    root.add(dMesh, cMesh);
  }

  // Discreet architectural course legend floating over the southwest straight
  const ttLabelMat = new THREE.SpriteMaterial({
    map: createMicroLabelTexture('RED THREAD TT · 5-GATE LOOP', 'rgba(230, 62, 46, 0.82)', 0.76),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  });
  fadeables.push({ material: ttLabelMat, baseOpacity: 0.78 });
  const ttLabel = new THREE.Sprite(ttLabelMat);
  const lx = -11.5;
  const lz = -7.5;
  ttLabel.position.set(lx, getTerrainHeight(lx, lz) + 2.6, lz);
  ttLabel.scale.set(7.6, 1.9, 1);
  ttLabel.renderOrder = 11;
  root.add(ttLabel);

  return { root, shaderMat };
}

export function createMapMarkers(scene: THREE.Scene): MapMarkersSystem {
  const group = new THREE.Group();
  group.name = 'Architectural Maquette Map Overlay';
  group.visible = false;
  scene.add(group);

  const pinMeshes: THREE.Object3D[] = [];
  const pinVisuals: PinVisual[] = [];
  const fadeables: FadeableMaterial[] = [];

  // 1. Authentic Topographic Iso-Elevation Contour Lines across the dunes
  const contours = buildTopographicContours([0.9, 2.1, 3.3, 4.5], fadeables);
  group.add(contours);

  // 2. Subtle Topographic Elevation Compass Ring above the central basin
  const compass = buildCompassOverlay(fadeables);
  group.add(compass.root);

  // 3. Faint Dashed Golden-Crimson Red Thread TT Course Preview Ring
  const ttCourse = buildTTCoursePreview(fadeables);
  group.add(ttCourse.root);

  // 4. Floating High-DPI Architectural Map Pins (4 main landmarks + 2 coastal POIs)
  const sharedPinBaseGeo = new THREE.CircleGeometry(0.42, 24);
  sharedPinBaseGeo.rotateX(-Math.PI / 2);
  const sharedAnchorRingGeo = new THREE.RingGeometry(0.82, 1.06, 36);
  sharedAnchorRingGeo.rotateX(-Math.PI / 2);
  const sharedPulseRingGeo = new THREE.RingGeometry(1.06, 1.28, 36);
  sharedPulseRingGeo.rotateX(-Math.PI / 2);
  const sharedHitDiscGeo = new THREE.CircleGeometry(3.2, 24);
  sharedHitDiscGeo.rotateX(-Math.PI / 2);

  const invisibleHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  PIN_SPECS.forEach((spec, index) => {
    const groundY = getTerrainHeight(spec.x, spec.z);
    const hoverHeight = spec.primary ? 5.6 : 5.2;
    const worldPos = new THREE.Vector3(spec.x, groundY, spec.z);

    const pinRoot = new THREE.Group();
    pinRoot.name = `MapPin · ${spec.title}`;
    pinRoot.position.set(spec.x, groundY, spec.z);

    const sharedUserData = {
      landmarkId: spec.landmarkId,
      label: spec.title,
      position: worldPos,
      primary: spec.primary,
    };

    // High-DPI floating architectural plaque sprite
    const spriteMat = new THREE.SpriteMaterial({
      map: createPinTexture(spec),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
    });
    fadeables.push({ material: spriteMat, baseOpacity: 0.98 });

    const sprite = new THREE.Sprite(spriteMat);
    const spriteWidth = spec.primary ? 11.4 : 9.6;
    const spriteHeight = spec.primary ? 3.38 : 2.48;
    sprite.scale.set(spriteWidth, spriteHeight, 1);
    const baseSpriteY = hoverHeight + spriteHeight * 0.36;
    sprite.position.set(0, baseSpriteY, 0);
    sprite.renderOrder = 20 + index;
    sprite.userData = { ...sharedUserData };
    pinRoot.add(sprite);
    pinMeshes.push(sprite);

    // Razor-thin vertical brushed-brass plumb-line descending to the sand anchor
    const stemHeight = Math.max(2.0, hoverHeight - 0.55);
    const stemGeo = new THREE.CylinderGeometry(0.032, 0.032, stemHeight, 8);
    const stemMat = new THREE.MeshBasicMaterial({
      color: spec.primary ? '#e5bc74' : '#d8b272',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    fadeables.push({ material: stemMat, baseOpacity: 0.64 });
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = stemHeight * 0.5 + 0.16;
    stem.renderOrder = 6;
    pinRoot.add(stem);

    // Ground target dot + brushed-brass reticle ring
    const dotMat = new THREE.MeshBasicMaterial({
      color: spec.accentHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    fadeables.push({ material: dotMat, baseOpacity: 0.92 });
    const dot = new THREE.Mesh(sharedPinBaseGeo, dotMat);
    dot.position.y = 0.22;
    dot.renderOrder = 7;
    pinRoot.add(dot);

    const anchorMat = new THREE.MeshBasicMaterial({
      color: '#f0cf8c',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    fadeables.push({ material: anchorMat, baseOpacity: 0.72 });
    const anchorRing = new THREE.Mesh(sharedAnchorRingGeo, anchorMat);
    anchorRing.position.y = 0.2;
    anchorRing.renderOrder = 7;
    pinRoot.add(anchorRing);

    // Gently breathing ground halo ring
    const pulseMat = new THREE.MeshBasicMaterial({
      color: spec.accentHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const pulseRing = new THREE.Mesh(sharedPulseRingGeo, pulseMat);
    pulseRing.position.y = 0.18;
    pulseRing.renderOrder = 6;
    pinRoot.add(pulseRing);

    // Generous ground click collider so clicking the landmark site directly also swoops smoothly
    const hitDisc = new THREE.Mesh(sharedHitDiscGeo, invisibleHitMat);
    hitDisc.position.y = 0.35;
    hitDisc.userData = { ...sharedUserData };
    pinRoot.add(hitDisc);
    pinMeshes.push(hitDisc);

    group.add(pinRoot);
    pinVisuals.push({
      spec,
      root: pinRoot,
      sprite,
      baseSpriteY,
      pulseRing,
      pulseMat,
      phase: index * 1.05,
    });
  });

  // 5. Pulsing Player Beacon showing Magnus's exact current location from bird's-eye height
  const beaconGroup = new THREE.Group();
  beaconGroup.name = 'MapMarkers · Player Beacon';

  const beaconCoreGeo = new THREE.CircleGeometry(0.68, 32);
  beaconCoreGeo.rotateX(-Math.PI / 2);
  const beaconCoreMat = new THREE.MeshBasicMaterial({
    color: '#fff8e8',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  fadeables.push({ material: beaconCoreMat, baseOpacity: 0.98 });
  const beaconCore = new THREE.Mesh(beaconCoreGeo, beaconCoreMat);
  beaconCore.renderOrder = 28;

  const beaconRimGeo = new THREE.RingGeometry(0.68, 1.08, 36);
  beaconRimGeo.rotateX(-Math.PI / 2);
  const beaconRimMat = new THREE.MeshBasicMaterial({
    color: '#ff4230',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
  });
  fadeables.push({ material: beaconRimMat, baseOpacity: 0.95 });
  const beaconRim = new THREE.Mesh(beaconRimGeo, beaconRimMat);
  beaconRim.position.y = 0.02;
  beaconRim.renderOrder = 27;

  const beaconPulseGeo = new THREE.RingGeometry(0.95, 1.36, 48);
  beaconPulseGeo.rotateX(-Math.PI / 2);
  const beaconPulses: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; offset: number }> = [];
  for (let i = 0; i < 2; i++) {
    const pMat = new THREE.MeshBasicMaterial({
      color: i === 0 ? '#ff553b' : '#f2c777',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    const pMesh = new THREE.Mesh(beaconPulseGeo, pMat);
    pMesh.position.y = 0.04;
    pMesh.renderOrder = 26;
    beaconGroup.add(pMesh);
    beaconPulses.push({ mesh: pMesh, mat: pMat, offset: i * 0.5 });
  }

  // Crisp floating "MAGNUS · YOU" micro-pill above the player beacon
  const playerTagMat = new THREE.SpriteMaterial({
    map: createMicroLabelTexture('MAGNUS · HERE', '#ff553b', 0.9),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  });
  fadeables.push({ material: playerTagMat, baseOpacity: 0.96 });
  const playerTag = new THREE.Sprite(playerTagMat);
  playerTag.position.set(0, 3.0, 0);
  playerTag.scale.set(5.4, 1.35, 1);
  playerTag.renderOrder = 30;

  beaconGroup.add(beaconCore, beaconRim, playerTag);
  group.add(beaconGroup);

  let active = false;
  let opacity = 0;

  function applyGlobalOpacity(alpha: number): void {
    for (const f of fadeables) {
      f.material.opacity = f.baseOpacity * alpha;
    }
    ttCourse.shaderMat.uniforms.uOpacity.value = alpha;
  }

  function setActive(next: boolean): void {
    active = next;
    if (next) {
      group.visible = true;
    }
  }

  function update(dt: number, time: number, playerPos: THREE.Vector3): void {
    const target = active ? 1 : 0;
    if (!active && opacity <= 0.002) {
      if (group.visible) {
        opacity = 0;
        applyGlobalOpacity(0);
        group.visible = false;
      }
      return;
    }

    const rate = active ? 6.5 : 9.5;
    const damp = 1 - Math.exp(-Math.min(dt, 0.1) * rate);
    opacity = THREE.MathUtils.lerp(opacity, target, damp);

    if (!active && opacity < 0.005) {
      opacity = 0;
      applyGlobalOpacity(0);
      group.visible = false;
      return;
    }

    group.visible = true;
    applyGlobalOpacity(opacity);

    // Animate TT course dashed flow & slow compass surveyor vernier
    ttCourse.shaderMat.uniforms.uTime.value = time;
    compass.rotatingRing.rotation.y = time * 0.065;

    // Gentle hover float & subtle ground pulse on all architectural map pins
    for (const pin of pinVisuals) {
      const bob = Math.sin(time * 1.55 + pin.phase) * 0.22;
      pin.sprite.position.y = pin.baseSpriteY + bob;

      const ringPhase = (time * 0.45 + pin.phase * 0.27) % 1;
      pin.pulseRing.scale.setScalar(1.0 + ringPhase * 1.45);
      pin.pulseMat.opacity = Math.pow(1 - ringPhase, 1.7) * 0.46 * opacity;
    }

    // Track Magnus's exact location with the pulsing player beacon
    const beaconY = Math.max(playerPos.y, getTerrainHeight(playerPos.x, playerPos.z)) + 0.55;
    beaconGroup.position.set(playerPos.x, beaconY, playerPos.z);

    const coreBreath = 1.0 + Math.sin(time * 4.2) * 0.08;
    beaconCore.scale.setScalar(coreBreath);
    beaconRim.scale.setScalar(1.0 + Math.sin(time * 4.2 + 0.4) * 0.06);
    playerTag.position.y = 3.05 + Math.sin(time * 2.2) * 0.16;

    for (const p of beaconPulses) {
      const phase = (time * 0.72 + p.offset) % 1;
      p.mesh.scale.setScalar(0.85 + phase * 2.95);
      p.mat.opacity = Math.pow(1 - phase, 1.55) * 0.82 * opacity;
    }
  }

  return {
    group,
    pinMeshes,
    setActive,
    update,
  };
}
