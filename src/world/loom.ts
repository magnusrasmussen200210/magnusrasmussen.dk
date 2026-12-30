import * as THREE from 'three';
import type {
  CompiledWorkflow,
  ExecutionMode,
  InteractiveHotspot,
  LoomPacketEvent,
  WorkflowNodeSpec,
  WorkflowSampleRecord
} from '../types';
import { getTerrainHeight } from './terrain';

export interface LoomSystem {
  group: THREE.Group;
  hotspot: InteractiveHotspot;
  nodeMeshes: THREE.Object3D[];
  heldOrbMeshes: THREE.Object3D[];
  getNodeIndexFromObject: (obj: THREE.Object3D) => number | null;
  getHeldRecordFromObject: (obj: THREE.Object3D) => WorkflowSampleRecord | null;
  loadWorkflow: (workflow: CompiledWorkflow) => void;
  updateWorkflowParams: (workflow: CompiledWorkflow) => void;
  resetToChaos: () => void;
  setPreviewChaos: (chaos: boolean) => void;
  isPreviewChaos: () => boolean;
  setPacketEventListener: (
    cb: ((ev: LoomPacketEvent) => void) | null,
    onBurstTick?: (towerIndex: number) => void
  ) => void;
  setBurstTickListener: (cb: ((towerIndex: number) => void) | null) => void;
  triggerBurstMode: (durationSec?: number) => void;
  isBurstActive: () => boolean;
  resolveHeldPacket: (recordId: string, decision: 'approve' | 'reject') => void;
  setHoveredTower: (index: number | null) => void;
  /** Refractive glass redraws the whole scene behind it; plain glass is just transparent. */
  setRefractiveGlass: (refractive: boolean) => void;
  update: (dt: number, time: number) => void;
}

interface TowerRig {
  index: number;
  basePos: THREE.Vector3;
  crownHeight: number;
  anchorGroup: THREE.Group;
  risingGroup: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  ledRing: THREE.Mesh;
  filament: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  labelSprite: THREE.Sprite;
  labelTexture: THREE.CanvasTexture;
  hitMesh: THREE.Mesh;
  pulseFlare: number;
  hoverAmount: number;
}

interface ChaosShard {
  mesh: THREE.Mesh;
  angle: number;
  radius: number;
  height: number;
  speed: number;
  jitterPhase: number;
  rotSpeed: THREE.Vector3;
  baseScale: number;
}

interface FlowPacket {
  mesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  material: THREE.MeshBasicMaterial;
  progress: number; // 0..1 along pipeline
  speed: number;
  confidence: number; // 0.52..0.99
  seed: number;
  record: WorkflowSampleRecord | null;
  diverting: boolean;
  divertFromTower: number;
  divertT: number; // 0..1 along side-branch
  reviewed: boolean;
  held: boolean;
  holdTimer: number;
  holdOrbitOffset: number;
  approvedRelease: boolean;
  rejecting: boolean;
  rejectT: number;
}

const LOOM_X = 2;
const LOOM_Z = -14;

const EMERALD_COLOR = new THREE.Color('#34d399');
const GOLD_COLOR = new THREE.Color('#f0c274');
const AMBER_COLOR = new THREE.Color('#f59e0b');
const CRIMSON_COLOR = new THREE.Color('#d93829');
const PACKET_AUTO_COLOR = new THREE.Color('#ffcf75');
const PACKET_HUMAN_COLOR = new THREE.Color('#ff9d3b');
const PACKET_APPROVED_COLOR = new THREE.Color('#ffe28a');
const BURST_GOLD_COLOR = new THREE.Color('#f7c66a');
const LABEL_OFFSET = 0.92;
const LABEL_HEIGHT = 0.74;
const FILAMENT_BASE = 0.12;

function filamentMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color() },
      uOpacity: { value: 0 },
      uLabelDistance: { value: LABEL_OFFSET - FILAMENT_BASE },
      uLabelHalfHeight: { value: LABEL_HEIGHT / 2 }
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uLabelDistance, uLabelHalfHeight;
      varying vec3 vNormal, vEye;
      varying float vHeight, vClearance;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalMatrix * normal;
        vEye = -mv.xyz;
        vHeight = uv.y;
        // Project onto the billboard plane so the fade also clears the card at steep angles.
        vec4 card = modelViewMatrix * vec4(0.0, uLabelDistance, 0.0, 1.0);
        float bottom = card.y - uLabelHalfHeight * length(modelViewMatrix[1].xyz);
        vClearance = bottom - mv.y * card.z / mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal, vEye;
      varying float vHeight, vClearance;
      void main() {
        // Inverse Fresnel falloff gives a fine luminous core with a soft radial skirt.
        float facing = max(dot(normalize(vNormal), normalize(vEye)), 0.0);
        float radial = mix(pow(facing, 3.0), pow(facing, 16.0), 0.65);
        float axial = smoothstep(0.0, 0.09, vHeight) * (1.0 - smoothstep(0.1, 1.0, vHeight));
        float alpha = uOpacity * radial * axial * smoothstep(0.01, 0.09, vClearance);
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });
}

const MODE_BADGE_STYLES: Record<
  ExecutionMode,
  { label: string; fg: string; bg: string; border: string }
> = {
  llm: {
    label: 'LLM',
    fg: '#f28b79',
    bg: 'rgba(217, 56, 41, 0.2)',
    border: 'rgba(242, 139, 121, 0.55)'
  },
  deterministic: {
    label: 'RULES',
    fg: '#34d399',
    bg: 'rgba(52, 211, 153, 0.16)',
    border: 'rgba(52, 211, 153, 0.5)'
  },
  hybrid: {
    label: 'HYBRID',
    fg: '#e4be7e',
    bg: 'rgba(212, 169, 106, 0.2)',
    border: 'rgba(228, 190, 126, 0.55)'
  }
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function renderTowerLabel(
  canvas: HTMLCanvasElement,
  index: number,
  node: WorkflowNodeSpec | null
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const isHuman = node?.humanInLoop ?? false;
  const accent = isHuman ? '#f59e0b' : '#34d399';
  const roleLabel = node ? node.role.toUpperCase() : 'STANDBY';
  const title = node ? node.title : `Stage 0${index + 1}`;
  const engine = node ? node.engine : 'Idle';
  const latencyText = node ? `${node.latencyMs}ms` : '—';
  const statusText = isHuman ? 'HUMAN GATE' : 'AUTO';
  const modeStyle = MODE_BADGE_STYLES[node?.mode ?? 'deterministic'];

  // Smoked basalt glass card
  drawRoundedRect(ctx, 8, 8, w - 16, h - 16, 22);
  ctx.fillStyle = 'rgba(15, 14, 13, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = isHuman ? 'rgba(245, 158, 11, 0.65)' : 'rgba(244, 236, 224, 0.28)';
  ctx.stroke();

  // Status dot
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, 28, 28, 12, 12, 6);
  ctx.fill();

  // Step + Role
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '600 21px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(218, 178, 116, 0.96)';
  ctx.fillText(`0${index + 1} · ${roleLabel}`, 50, 35);

  // Mode pill badge (LLM / RULES / HYBRID)
  ctx.font = '700 17px "JetBrains Mono", monospace';
  const modeBadgeW = modeStyle.label.length > 5 ? 92 : 76;
  const statusBadgeW = isHuman ? 136 : 82;
  const statusX = w - statusBadgeW - 24;
  const modeX = statusX - modeBadgeW - 10;

  drawRoundedRect(ctx, modeX, 19, modeBadgeW, 32, 16);
  ctx.fillStyle = modeStyle.bg;
  ctx.fill();
  ctx.strokeStyle = modeStyle.border;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = modeStyle.fg;
  ctx.textAlign = 'center';
  ctx.fillText(modeStyle.label, modeX + modeBadgeW * 0.5, 36);

  // Gate status badge right-aligned
  drawRoundedRect(ctx, statusX, 19, statusBadgeW, 32, 16);
  ctx.fillStyle = isHuman ? 'rgba(245, 158, 11, 0.2)' : 'rgba(52, 211, 153, 0.16)';
  ctx.fill();
  ctx.strokeStyle = isHuman ? 'rgba(245, 158, 11, 0.6)' : 'rgba(52, 211, 153, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillText(statusText, statusX + statusBadgeW * 0.5, 36);

  // Node Title
  ctx.textAlign = 'left';
  ctx.font = '600 36px "Cormorant Garamond", Georgia, serif';
  ctx.fillStyle = '#f6efe4';
  const clippedTitle = title.length > 24 ? `${title.slice(0, 23)}…` : title;
  ctx.fillText(clippedTitle, 28, 96);

  // Engine subtitle + latency readout on right
  ctx.font = '400 22px "Inter", sans-serif';
  ctx.fillStyle = 'rgba(202, 191, 176, 0.92)';
  const clippedEngine = engine.length > 26 ? `${engine.slice(0, 25)}…` : engine;
  ctx.fillText(clippedEngine, 28, 142);

  ctx.textAlign = 'right';
  ctx.font = '600 21px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(218, 178, 116, 0.92)';
  ctx.fillText(latencyText, w - 28, 142);

  // Subtle interactive footer
  ctx.textAlign = 'left';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(184, 173, 158, 0.66)';
  ctx.fillText('CLICK TOWER TO TOGGLE GATE', 28, 178);
}

function renderReviewGateLabel(canvas: HTMLCanvasElement, thresholdPct: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  drawRoundedRect(ctx, 8, 8, w - 16, h - 16, 18);
  ctx.fillStyle = 'rgba(20, 16, 12, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.56)';
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  drawRoundedRect(ctx, 24, 28, 10, 10, 5);
  ctx.fill();

  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#f5b855';
  ctx.textBaseline = 'middle';
  ctx.fillText('HUMAN REVIEW GATE', 44, 34);

  ctx.font = '400 19px "Inter", sans-serif';
  ctx.fillStyle = 'rgba(243, 236, 225, 0.9)';
  ctx.fillText(`Holds exceptions < ${thresholdPct}%`, 24, 74);
}

export function createLoom(scene: THREE.Scene): LoomSystem {
  const groundY = getTerrainHeight(LOOM_X, LOOM_Z);
  const group = new THREE.Group();
  group.name = 'TheLoom';
  group.position.set(LOOM_X, groundY, LOOM_Z);
  scene.add(group);

  // Shared Architectural Materials
  const basaltMat = new THREE.MeshStandardMaterial({
    color: '#232221',
    roughness: 0.8,
    metalness: 0.16
  });

  const darkBasaltMat = new THREE.MeshStandardMaterial({
    color: '#171615',
    roughness: 0.72,
    metalness: 0.24
  });

  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: '#c9b89c',
    roughness: 0.86,
    metalness: 0.04
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#cfa462',
    roughness: 0.32,
    metalness: 0.84
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#efe7db',
    roughness: 0.22,
    metalness: 0.05,
    transmission: 0.52,
    transparent: true,
    opacity: 0.72,
    thickness: 0.6
  });

  const crimsonWoolMat = new THREE.MeshStandardMaterial({
    color: '#c92f22',
    emissive: '#78150e',
    emissiveIntensity: 0.48,
    roughness: 0.72,
    metalness: 0.06
  });

  // ---------------------------------------------------------------------------
  // 1. Circular Dark Basalt & Warm Sandstone Plinth + Brushed-Brass Compass Ring
  // ---------------------------------------------------------------------------
  const plinthOuter = new THREE.Mesh(new THREE.CylinderGeometry(6.45, 6.85, 0.86, 64), basaltMat);
  plinthOuter.position.y = -0.25;
  plinthOuter.receiveShadow = true;
  plinthOuter.castShadow = true;
  group.add(plinthOuter);

  const plinthStep = new THREE.Mesh(new THREE.CylinderGeometry(5.85, 6.0, 0.22, 64), darkBasaltMat);
  plinthStep.position.y = 0.22;
  plinthStep.receiveShadow = true;
  group.add(plinthStep);

  const sandstoneInlay = new THREE.Mesh(new THREE.CylinderGeometry(5.25, 5.25, 0.06, 64), sandstoneMat);
  sandstoneInlay.position.y = 0.32;
  sandstoneInlay.receiveShadow = true;
  group.add(sandstoneInlay);

  const innerWell = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.08, 48), darkBasaltMat);
  innerWell.position.y = 0.33;
  innerWell.receiveShadow = true;
  group.add(innerWell);

  const compassRing = new THREE.Mesh(new THREE.TorusGeometry(5.52, 0.065, 16, 96), brassMat);
  compassRing.rotation.x = Math.PI / 2;
  compassRing.position.y = 0.35;
  compassRing.castShadow = true;
  group.add(compassRing);

  const innerBrassRing = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.04, 12, 64), brassMat);
  innerBrassRing.rotation.x = Math.PI / 2;
  innerBrassRing.position.y = 0.37;
  group.add(innerBrassRing);

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const isCardinal = i % 3 === 0;
    const tickLen = isCardinal ? 0.56 : 0.28;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(isCardinal ? 0.06 : 0.035, 0.04, tickLen),
      brassMat
    );
    const r = 5.22 - tickLen * 0.5;
    tick.position.set(Math.sin(a) * r, 0.355, Math.cos(a) * r);
    tick.rotation.y = a;
    group.add(tick);
  }

  // ---------------------------------------------------------------------------
  // 2. Central Recessed Brass-and-Crimson Tension Frame (Zero Label Occlusion)
  // ---------------------------------------------------------------------------
  const tensionFrame = new THREE.Group();
  tensionFrame.position.set(0, 0.35, -0.95);
  group.add(tensionFrame);

  // Lowered sculpted arch (height 2.65 instead of 4.25) so all 5 floating labels read with zero overlap
  const archPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const theta = Math.PI * t;
    archPoints.push(new THREE.Vector3(Math.cos(theta) * 1.28, Math.sin(theta) * 2.65, 0));
  }
  const archCurve = new THREE.CatmullRomCurve3(archPoints);
  const archMesh = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 44, 0.075, 14, false), brassMat);
  archMesh.castShadow = true;
  tensionFrame.add(archMesh);

  const backArchMesh = new THREE.Mesh(
    new THREE.TubeGeometry(archCurve, 44, 0.038, 10, false),
    darkBasaltMat
  );
  backArchMesh.scale.set(1.06, 1.03, 1);
  backArchMesh.position.z = -0.13;
  tensionFrame.add(backArchMesh);

  // Taut vertical crimson wool warp strands sized cleanly to the 2.65 arch
  const warpStrands: THREE.Mesh[] = [];
  const warpCount = 7;
  for (let i = 0; i < warpCount; i++) {
    const frac = (i / (warpCount - 1)) * 2 - 1;
    const x = frac * 0.94;
    const maxY = Math.sqrt(Math.max(0.1, 1 - (x / 1.28) ** 2)) * 2.58;
    const strand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, maxY, 8),
      crimsonWoolMat
    );
    strand.position.set(x, maxY * 0.5, 0);
    tensionFrame.add(strand);
    warpStrands.push(strand);
  }

  // Compact brass-and-crimson gyroscopic regulator at y = 1.55
  const gyroGroup = new THREE.Group();
  gyroGroup.position.set(0, 1.55, 0);
  tensionFrame.add(gyroGroup);

  const gyroOuter = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.028, 12, 48), brassMat);
  gyroGroup.add(gyroOuter);

  const gyroInner = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 10, 36), crimsonWoolMat);
  gyroInner.rotation.x = Math.PI / 3;
  gyroGroup.add(gyroInner);

  const gyroCoreMat = new THREE.MeshStandardMaterial({
    color: '#d93829',
    emissive: '#d93829',
    emissiveIntensity: 0.72,
    roughness: 0.35,
    metalness: 0.4
  });
  const gyroCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), gyroCoreMat);
  gyroGroup.add(gyroCore);

  // ---------------------------------------------------------------------------
  // 3. Local Architectural PointLights (Gleams on Basalt Plinth at Twilight)
  // ---------------------------------------------------------------------------
  const reviewPos = new THREE.Vector3(0, 0.35, 2.75);

  const reviewPointLight = new THREE.PointLight('#ff9f38', 0, 7.5, 1.8);
  reviewPointLight.position.set(reviewPos.x, reviewPos.y + 1.45, reviewPos.z + 0.25);
  group.add(reviewPointLight);

  const corePointLight = new THREE.PointLight('#d94632', 0.4, 9.2, 1.6);
  corePointLight.position.set(0, 2.1, -0.55);
  group.add(corePointLight);

  const coreColorChaos = new THREE.Color('#d93829');
  const coreColorCompiled = new THREE.Color('#47c997');

  // ---------------------------------------------------------------------------
  // 4. Chaos State: 32 Jagged Slate-Grey Data / Paper Shards
  // ---------------------------------------------------------------------------
  const chaosGroup = new THREE.Group();
  group.add(chaosGroup);

  const shardMatA = new THREE.MeshStandardMaterial({
    color: '#6e737b',
    roughness: 0.85,
    metalness: 0.12,
    flatShading: true
  });
  const shardMatB = new THREE.MeshStandardMaterial({
    color: '#8f8c84',
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true
  });

  const shardGeoA = new THREE.DodecahedronGeometry(0.22, 0);
  const shardGeoB = new THREE.BoxGeometry(0.36, 0.035, 0.28);
  const chaosShards: ChaosShard[] = [];

  for (let i = 0; i < 32; i++) {
    const isPaper = i % 2 === 0;
    const mesh = new THREE.Mesh(isPaper ? shardGeoB : shardGeoA, isPaper ? shardMatB : shardMatA);
    const angle = (i / 32) * Math.PI * 2 + (i % 5) * 0.21;
    const radius = 1.05 + (((i * 37) % 100) / 100) * 2.15;
    const height = 0.85 + (((i * 53) % 100) / 100) * 2.4;
    const baseScale = isPaper ? 0.75 + (i % 4) * 0.18 : 0.62 + (i % 5) * 0.15;
    mesh.scale.setScalar(baseScale);
    mesh.castShadow = true;
    chaosGroup.add(mesh);

    chaosShards.push({
      mesh,
      angle,
      radius,
      height,
      speed: (i % 3 === 0 ? -1 : 1) * (0.22 + (i % 7) * 0.055),
      jitterPhase: i * 1.37,
      rotSpeed: new THREE.Vector3(
        0.4 + (i % 5) * 0.22,
        0.5 + (i % 4) * 0.19,
        0.3 + (i % 6) * 0.16
      ),
      baseScale
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Five Sculptural Processing Towers in Wide Non-Overlapping Arc
  // ---------------------------------------------------------------------------
  const towerAnglesDeg = [-76, -39, 0, 39, 76];
  const towerHeights = [2.25, 2.75, 3.35, 2.75, 2.25];
  const towerArcRadius = 4.35;

  const towers: TowerRig[] = [];
  const nodeMeshes: THREE.Object3D[] = [];
  const filamentHeight = LABEL_OFFSET - LABEL_HEIGHT / 2 - FILAMENT_BASE - 0.03;
  const filamentGeo = new THREE.CylinderGeometry(0.045, 0.11, filamentHeight, 20, 1, true);
  filamentGeo.translate(0, filamentHeight / 2, 0);

  for (let i = 0; i < 5; i++) {
    const rad = THREE.MathUtils.degToRad(towerAnglesDeg[i]);
    const tx = Math.sin(rad) * towerArcRadius;
    const tz = -Math.cos(rad) * towerArcRadius + 0.55;
    const crownH = towerHeights[i];

    const anchorGroup = new THREE.Group();
    anchorGroup.position.set(tx, 0.35, tz);
    anchorGroup.userData.loomNodeIndex = i;
    group.add(anchorGroup);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.12, 24), brassMat);
    collar.position.y = 0.05;
    collar.userData.loomNodeIndex = i;
    anchorGroup.add(collar);

    const risingGroup = new THREE.Group();
    risingGroup.position.y = -crownH - 0.5;
    risingGroup.scale.set(1, 0.01, 1);
    risingGroup.visible = false;
    risingGroup.userData.loomNodeIndex = i;
    anchorGroup.add(risingGroup);

    const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.42, 12), darkBasaltMat);
    towerBase.position.y = 0.21;
    towerBase.castShadow = true;
    towerBase.userData.loomNodeIndex = i;
    risingGroup.add(towerBase);

    const shaftH = crownH - 0.65;
    const glassShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, shaftH, 16), glassMat);
    glassShaft.position.y = 0.42 + shaftH * 0.5;
    glassShaft.castShadow = true;
    glassShaft.userData.loomNodeIndex = i;
    risingGroup.add(glassShaft);

    const coreMat = new THREE.MeshStandardMaterial({
      color: EMERALD_COLOR.clone(),
      emissive: EMERALD_COLOR.clone(),
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.15
    });
    const coreSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, shaftH * 0.92, 12), coreMat);
    coreSpine.position.y = 0.42 + shaftH * 0.5;
    coreSpine.userData.loomNodeIndex = i;
    risingGroup.add(coreSpine);

    for (let m = 0; m < 4; m++) {
      const ma = (m / 4) * Math.PI * 2 + Math.PI / 4;
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.035, shaftH + 0.08, 0.035), brassMat);
      mullion.position.set(Math.cos(ma) * 0.34, 0.42 + shaftH * 0.5, Math.sin(ma) * 0.34);
      mullion.userData.loomNodeIndex = i;
      risingGroup.add(mullion);
    }

    const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.35, 0.18, 16), brassMat);
    crownCap.position.y = crownH - 0.15;
    crownCap.castShadow = true;
    crownCap.userData.loomNodeIndex = i;
    risingGroup.add(crownCap);

    const ledMat = new THREE.MeshStandardMaterial({
      color: EMERALD_COLOR.clone(),
      emissive: EMERALD_COLOR.clone(),
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.2
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.036, 12, 36), ledMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = crownH + 0.12;
    ledRing.userData.loomNodeIndex = i;
    risingGroup.add(ledRing);

    const filament = new THREE.Mesh(filamentGeo, filamentMaterial());
    filament.position.y = crownH + FILAMENT_BASE;
    filament.renderOrder = 1;
    filament.raycast = () => {};
    risingGroup.add(filament);

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 540;
    labelCanvas.height = 208;
    renderTowerLabel(labelCanvas, i, null);
    const labelTexture = new THREE.CanvasTexture(labelCanvas);
    labelTexture.colorSpace = THREE.SRGBColorSpace;
    labelTexture.anisotropy = 4;

    const labelMat = new THREE.SpriteMaterial({
      map: labelTexture,
      transparent: true,
      depthWrite: false
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(1.92, LABEL_HEIGHT, 1);
    labelSprite.position.y = crownH + LABEL_OFFSET;
    labelSprite.renderOrder = 4;
    labelSprite.userData.loomNodeIndex = i;
    risingGroup.add(labelSprite);

    const hitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, crownH + 1.2, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.position.y = (crownH + 1.2) * 0.5;
    hitMesh.userData.loomNodeIndex = i;
    risingGroup.add(hitMesh);

    nodeMeshes.push(anchorGroup);

    towers.push({
      index: i,
      basePos: new THREE.Vector3(tx, 0.35, tz),
      crownHeight: crownH,
      anchorGroup,
      risingGroup,
      ledMat,
      coreMat,
      ledRing,
      filament,
      labelSprite,
      labelTexture,
      hitMesh,
      pulseFlare: 0,
      hoverAmount: 0
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Human Review Gate Pedestal (Front-Center Side-Branch Destination)
  // ---------------------------------------------------------------------------
  const reviewGroup = new THREE.Group();
  reviewGroup.position.copy(reviewPos);
  reviewGroup.visible = false;
  group.add(reviewGroup);

  const reviewBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.76, 0.78, 16), darkBasaltMat);
  reviewBase.position.y = 0.39;
  reviewBase.castShadow = true;
  reviewGroup.add(reviewBase);

  const reviewBrassTrim = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.04, 12, 32), brassMat);
  reviewBrassTrim.rotation.x = Math.PI / 2;
  reviewBrassTrim.position.y = 0.78;
  reviewGroup.add(reviewBrassTrim);

  const reviewHaloMat = new THREE.MeshStandardMaterial({
    color: AMBER_COLOR.clone(),
    emissive: AMBER_COLOR.clone(),
    emissiveIntensity: 1.35,
    roughness: 0.2,
    metalness: 0.15
  });
  const reviewHalo = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.032, 12, 36), reviewHaloMat);
  reviewHalo.rotation.x = Math.PI / 2;
  reviewHalo.position.y = 1.18;
  reviewGroup.add(reviewHalo);

  const reviewOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), reviewHaloMat);
  reviewOrb.position.y = 1.18;
  reviewGroup.add(reviewOrb);

  // Label neatly positioned on the front-lower lip of the review pedestal so it never touches warp strings
  const reviewCanvas = document.createElement('canvas');
  reviewCanvas.width = 440;
  reviewCanvas.height = 108;
  renderReviewGateLabel(reviewCanvas, 86);
  const reviewLabelTex = new THREE.CanvasTexture(reviewCanvas);
  reviewLabelTex.colorSpace = THREE.SRGBColorSpace;
  const reviewSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: reviewLabelTex, transparent: true, depthWrite: false })
  );
  reviewSprite.scale.set(1.74, 0.43, 1);
  reviewSprite.position.set(0, 0.45, 0.98);
  reviewGroup.add(reviewSprite);

  // ---------------------------------------------------------------------------
  // 7. Glowing Crimson Wool Thread Arcs + Amber Human Review Side-Branches
  // ---------------------------------------------------------------------------
  const arcsGroup = new THREE.Group();
  arcsGroup.visible = false;
  group.add(arcsGroup);

  const mainSpanCurves: THREE.CatmullRomCurve3[] = [];
  const mainArcMats: THREE.MeshStandardMaterial[] = [];

  for (let i = 0; i < 4; i++) {
    const a = towers[i];
    const b = towers[i + 1];
    const start = new THREE.Vector3(a.basePos.x, a.basePos.y + a.crownHeight - 0.12, a.basePos.z);
    const end = new THREE.Vector3(b.basePos.x, b.basePos.y + b.crownHeight - 0.12, b.basePos.z);
    const mid = start.clone().lerp(end, 0.5);
    mid.y += 0.62;

    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    mainSpanCurves.push(curve);

    const mat = new THREE.MeshStandardMaterial({
      color: CRIMSON_COLOR.clone(),
      emissive: '#c82b1d',
      emissiveIntensity: 1.15,
      roughness: 0.45,
      metalness: 0.1,
      transparent: true,
      opacity: 0.94
    });
    mainArcMats.push(mat);

    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.042, 10, false), mat);
    arcsGroup.add(tube);

    const braidPts: THREE.Vector3[] = [];
    for (let s = 0; s <= 32; s++) {
      const t = s / 32;
      const p = curve.getPoint(t);
      const angle = t * Math.PI * 10;
      p.y += Math.sin(angle) * 0.065;
      p.x += Math.cos(angle) * 0.045;
      braidPts.push(p);
    }
    const braidCurve = new THREE.CatmullRomCurve3(braidPts);
    const braidMesh = new THREE.Mesh(
      new THREE.TubeGeometry(braidCurve, 36, 0.013, 6, false),
      brassMat
    );
    arcsGroup.add(braidMesh);
  }

  const reviewAnchorTop = new THREE.Vector3(reviewPos.x, reviewPos.y + 1.18, reviewPos.z);
  const outputCrownPos = new THREE.Vector3(
    towers[4].basePos.x,
    towers[4].basePos.y + towers[4].crownHeight - 0.12,
    towers[4].basePos.z
  );

  const sideBranchCurves: THREE.CatmullRomCurve3[] = [];
  const sideBranchMats: THREE.MeshStandardMaterial[] = [];

  for (let i = 0; i < 4; i++) {
    const t = towers[i];
    const start = new THREE.Vector3(t.basePos.x, t.basePos.y + t.crownHeight - 0.18, t.basePos.z);
    const ctrl1 = start.clone().lerp(reviewAnchorTop, 0.5);
    ctrl1.y += 0.32;
    ctrl1.x *= 0.86;

    const ctrl2 = reviewAnchorTop.clone().lerp(outputCrownPos, 0.52);
    ctrl2.y += 0.38;
    ctrl2.z += 0.55;

    const branchCurve = new THREE.CatmullRomCurve3([start, ctrl1, reviewAnchorTop, ctrl2, outputCrownPos]);
    sideBranchCurves.push(branchCurve);

    const bMat = new THREE.MeshStandardMaterial({
      color: AMBER_COLOR.clone(),
      emissive: AMBER_COLOR.clone(),
      emissiveIntensity: 0.75,
      roughness: 0.4,
      metalness: 0.15,
      transparent: true,
      opacity: 0.22
    });
    sideBranchMats.push(bMat);

    const bTube = new THREE.Mesh(new THREE.TubeGeometry(branchCurve, 44, 0.028, 8, false), bMat);
    arcsGroup.add(bTube);
  }

  // ---------------------------------------------------------------------------
  // 8. Streaming Record-Bound Luminous Energy Pulses (36 Packets)
  // ---------------------------------------------------------------------------
  const packetsGroup = new THREE.Group();
  packetsGroup.visible = false;
  group.add(packetsGroup);

  const packetGeo = new THREE.SphereGeometry(0.115, 12, 10);
  const packetHitGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const packetHitMat = new THREE.MeshBasicMaterial({ visible: false });
  const packets: FlowPacket[] = [];
  const heldOrbMeshes: THREE.Object3D[] = [];

  for (let i = 0; i < 36; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: PACKET_AUTO_COLOR.clone(),
      transparent: true,
      opacity: 0.95
    });
    const mesh = new THREE.Mesh(packetGeo, mat);
    mesh.userData.loomPacketIndex = i;

    const hitMesh = new THREE.Mesh(packetHitGeo, packetHitMat);
    hitMesh.userData.loomPacketIndex = i;
    hitMesh.visible = false;
    mesh.add(hitMesh);

    packetsGroup.add(mesh);
    heldOrbMeshes.push(mesh);

    const confidence = 0.52 + (((i * 17) % 36) / 35) * 0.47;

    packets.push({
      mesh,
      hitMesh,
      material: mat,
      progress: i / 36,
      speed: 0.145 + (i % 5) * 0.012,
      confidence,
      seed: (i * 0.6180339) % 1,
      record: null,
      diverting: false,
      divertFromTower: 3,
      divertT: 0,
      reviewed: false,
      held: false,
      holdTimer: 0,
      holdOrbitOffset: (i % 6) * ((Math.PI * 2) / 6),
      approvedRelease: false,
      rejecting: false,
      rejectT: 0
    });
  }

  // ---------------------------------------------------------------------------
  // State, Event Emission & Interactive Exception Resolution
  // ---------------------------------------------------------------------------
  let activeWorkflow: CompiledWorkflow | null = null;
  let targetCompiled = 0;
  let compileProgress = 0;
  let compileBeamFlare = 0;
  let reviewFlare = 0;
  let hoveredTowerIndex: number | null = null;
  let packetEventListener: ((ev: LoomPacketEvent) => void) | null = null;
  let burstTickListener: ((towerIndex: number) => void) | null = null;

  let lastPostedEmitAt = 0;
  let lastHeldEmitAt = 0;

  // 25x Stress-Test Burst Cascade state
  let burstRemaining = 0;
  let burstBlend = 0;
  let burstTickAccum = 0;
  let burstTowerCursor = 0;
  let burstRecordCursor = 0;

  function emitPacketEvent(
    type: LoomPacketEvent['type'],
    record: WorkflowSampleRecord | null,
    towerIndex: number,
    bypassThrottle = false
  ): void {
    if (!packetEventListener || !record || !activeWorkflow) return;
    const now = performance.now();

    if (!bypassThrottle) {
      if (type === 'posted') {
        if (now - lastPostedEmitAt < 1350) return;
        lastPostedEmitAt = now;
      } else if (type === 'held') {
        if (now - lastHeldEmitAt < 1200) return;
        lastHeldEmitAt = now;
      }
    }

    const totalLatency = Math.round(activeWorkflow.cycleTimeSeconds * 1000) || 1200;
    packetEventListener({
      type,
      record,
      towerIndex,
      latencyMs: totalLatency,
      timestamp: Date.now()
    });
  }

  function bindRecordsToPackets(workflow: CompiledWorkflow): void {
    const records = workflow.sampleRecords;
    if (!records || records.length === 0) {
      packets.forEach((p, i) => {
        p.record = null;
        p.confidence = 0.52 + (((i * 17) % 36) / 35) * 0.47;
      });
      return;
    }

    packets.forEach((p, idx) => {
      const rec = records[idx % records.length];
      p.record = rec;
      p.confidence = rec.confidence;
    });
  }

  function applyWorkflowVisuals(workflow: CompiledWorkflow): void {
    activeWorkflow = workflow;
    bindRecordsToPackets(workflow);

    for (let i = 0; i < 5; i++) {
      const node = workflow.nodes[i] ?? null;
      const rig = towers[i];
      const isHuman = node?.humanInLoop ?? false;

      const targetColor = isHuman ? AMBER_COLOR : i === 2 ? GOLD_COLOR : EMERALD_COLOR;
      rig.ledMat.color.copy(targetColor);
      rig.ledMat.emissive.copy(targetColor);
      rig.coreMat.color.copy(targetColor);
      rig.coreMat.emissive.copy(targetColor);
      rig.pulseFlare = 1.0;

      const canvas = rig.labelTexture.image as HTMLCanvasElement;
      renderTowerLabel(canvas, i, node);
      rig.labelTexture.needsUpdate = true;
    }

    const threshPct = Math.round(workflow.confidenceThreshold * 100);
    renderReviewGateLabel(reviewCanvas, threshPct);
    reviewLabelTex.needsUpdate = true;

    const strictness = THREE.MathUtils.clamp((workflow.confidenceThreshold - 0.5) / 0.49, 0, 1);
    for (let i = 0; i < 4; i++) {
      const node = workflow.nodes[i];
      const isHuman = node?.humanInLoop ?? false;
      const isGuardrail = node?.role === 'guardrail';
      const activeAlpha = isHuman ? 0.85 : isGuardrail ? 0.35 + strictness * 0.5 : 0.1 + strictness * 0.25;
      sideBranchMats[i].opacity = activeAlpha;
      sideBranchMats[i].emissiveIntensity = isHuman ? 1.4 : 0.65 + strictness * 0.6;
    }
  }

  function loadWorkflow(workflow: CompiledWorkflow): void {
    targetCompiled = 1;
    compileBeamFlare = 1.0;
    lastPostedEmitAt = 0;
    lastHeldEmitAt = 0;
    applyWorkflowVisuals(workflow);

    packets.forEach((p, idx) => {
      p.progress = idx / packets.length;
      p.diverting = false;
      p.divertT = 0;
      p.reviewed = false;
      p.held = false;
      p.hitMesh.visible = false;
      p.holdTimer = 0;
      p.approvedRelease = false;
      p.rejecting = false;
      p.rejectT = 0;
      p.material.opacity = 0.95;
    });
  }

  function updateWorkflowParams(workflow: CompiledWorkflow): void {
    if (!activeWorkflow) {
      loadWorkflow(workflow);
      return;
    }
    applyWorkflowVisuals(workflow);
  }

  function isPreviewChaos(): boolean {
    return activeWorkflow !== null && targetCompiled === 0;
  }

  function setPreviewChaos(chaos: boolean): void {
    if (!activeWorkflow || chaos === isPreviewChaos()) return;
    // Reverse the running transition without rebinding records or resetting packets.
    targetCompiled = chaos ? 0 : 1;
    compileBeamFlare = chaos ? 0 : 1;
    if (chaos) hoveredTowerIndex = null;
  }

  function resetToChaos(): void {
    targetCompiled = 0;
    compileBeamFlare = 0;
    activeWorkflow = null;
    hoveredTowerIndex = null;
    burstRemaining = 0;
    burstBlend = 0;
    burstTickAccum = 0;
    for (let i = 0; i < packets.length; i++) {
      packets[i].held = false;
      packets[i].hitMesh.visible = false;
      packets[i].holdTimer = 0;
    }
  }

  function setPacketEventListener(
    cb: ((ev: LoomPacketEvent) => void) | null,
    onBurstTick?: (towerIndex: number) => void
  ): void {
    packetEventListener = cb;
    if (onBurstTick !== undefined) {
      burstTickListener = onBurstTick;
    }
  }

  function setBurstTickListener(cb: ((towerIndex: number) => void) | null): void {
    burstTickListener = cb;
  }

  function triggerBurstMode(durationSec = 4.2): void {
    if (!activeWorkflow || targetCompiled < 0.5) return;
    burstRemaining = Math.max(0.5, durationSec);
    burstTickAccum = 0.14;
    burstTowerCursor = 0;
    reviewFlare = Math.max(reviewFlare, 0.85);
  }

  function isBurstActive(): boolean {
    return burstRemaining > 0 && activeWorkflow !== null && targetCompiled > 0.5;
  }

  function resolveHeldPacket(recordId: string, decision: 'approve' | 'reject'): void {
    if (!activeWorkflow) return;
    const matchedRecord =
      activeWorkflow.sampleRecords.find((r) => r.id === recordId) ?? null;

    let resolvedAny = false;
    for (let i = 0; i < packets.length; i++) {
      const p = packets[i];
      if (p.held && p.record?.id === recordId) {
        p.held = false;
        p.hitMesh.visible = false;
        p.holdTimer = 0;
        if (decision === 'approve') {
          p.approvedRelease = true;
          p.diverting = true;
          p.divertT = 0.52;
        } else {
          p.rejecting = true;
          p.rejectT = 0;
        }
        resolvedAny = true;
      }
    }

    // If the user resolves an exception from the HUD before its orb paused right at midpoint,
    // launch a dedicated orb smoothly from the Review Gate so the 3D feedback is immediate!
    if (!resolvedAny) {
      const candidate =
        packets.find((p) => p.record?.id === recordId) ??
        packets.find((p) => p.diverting && !p.rejecting) ??
        packets[0];
      if (candidate) {
        candidate.held = false;
        candidate.hitMesh.visible = false;
        candidate.holdTimer = 0;
        candidate.divertFromTower = 3;
        if (matchedRecord) candidate.record = matchedRecord;
        if (decision === 'approve') {
          candidate.diverting = true;
          candidate.divertT = 0.51;
          candidate.approvedRelease = true;
          candidate.rejecting = false;
        } else {
          candidate.diverting = true;
          candidate.divertT = 0.5;
          candidate.rejecting = true;
          candidate.rejectT = 0;
        }
      }
    }

    reviewFlare = 1.25;
    if (decision === 'approve') {
      towers[4].pulseFlare = 1.0;
    }

    if (matchedRecord) {
      emitPacketEvent(decision === 'approve' ? 'approved' : 'rejected', matchedRecord, decision === 'approve' ? 4 : 3);
    }
  }

  function setHoveredTower(index: number | null): void {
    hoveredTowerIndex = index;
  }

  function getNodeIndexFromObject(obj: THREE.Object3D): number | null {
    if (isPreviewChaos()) return null;
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (typeof curr.userData?.loomNodeIndex === 'number') {
        return curr.userData.loomNodeIndex as number;
      }
      curr = curr.parent;
    }
    return null;
  }

  function getHeldRecordFromObject(obj: THREE.Object3D): WorkflowSampleRecord | null {
    if (!activeWorkflow || isPreviewChaos() || !packetsGroup.visible) return null;
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      if (typeof curr.userData?.loomPacketIndex === 'number') {
        const packet = packets[curr.userData.loomPacketIndex as number];
        if (packet && packet.held && packet.record) {
          return packet.record;
        }
        return null;
      }
      curr = curr.parent;
    }
    return null;
  }

  const tmpPos = new THREE.Vector3();
  const intakePos = new THREE.Vector3(
    towers[0].basePos.x,
    towers[0].basePos.y + towers[0].crownHeight - 0.15,
    towers[0].basePos.z
  );

  function evaluateMainPipeline(progress: number, out: THREE.Vector3): void {
    const clamped = Math.max(0, Math.min(0.9999, progress));
    const scaled = clamped * 4;
    const spanIdx = Math.min(3, Math.floor(scaled));
    const localT = scaled - spanIdx;
    mainSpanCurves[spanIdx].getPoint(localT, out);
  }

  function shouldDivertAtTower(packet: FlowPacket, towerIdx: number): boolean {
    if (!activeWorkflow || packet.reviewed || towerIdx > 3) return false;
    const node = activeWorkflow.nodes[towerIdx];
    if (!node) return false;

    if (node.humanInLoop) {
      const gateShare =
        node.role === 'guardrail'
          ? Math.max(0.24, (activeWorkflow.confidenceThreshold - 0.5) * 1.35)
          : 0.48;
      if (packet.confidence < activeWorkflow.confidenceThreshold || packet.seed < gateShare) {
        return true;
      }
    }

    if ((towerIdx === 1 || towerIdx === 3) && packet.confidence < activeWorkflow.confidenceThreshold) {
      if (towerIdx === 3 || packet.confidence < activeWorkflow.confidenceThreshold - 0.16) {
        return true;
      }
    }
    return false;
  }

  function countActiveHeld(): number {
    let c = 0;
    for (let i = 0; i < packets.length; i++) {
      if (packets[i].held) c++;
    }
    return c;
  }

  function hasHeldRecord(recordId: string | undefined): boolean {
    if (!recordId) return false;
    for (let i = 0; i < packets.length; i++) {
      if (packets[i].held && packets[i].record?.id === recordId) return true;
    }
    return false;
  }

  function update(dt: number, time: number): void {
    const clampedDt = Math.min(dt, 0.05);

    const speed = targetCompiled > compileProgress ? 1.35 : 1.8;
    compileProgress = THREE.MathUtils.lerp(
      compileProgress,
      targetCompiled,
      1 - Math.exp(-speed * clampedDt * 2.2)
    );
    if (Math.abs(compileProgress - targetCompiled) < 0.002) {
      compileProgress = targetCompiled;
    }

    // 0. 25x Stress-Test Burst Cascade Driver
    const burstActive = burstRemaining > 0 && activeWorkflow !== null && targetCompiled > 0.5;
    burstBlend = THREE.MathUtils.lerp(
      burstBlend,
      burstActive ? 1 : 0,
      1 - Math.exp(-clampedDt * (burstActive ? 10 : 4.2))
    );
    if (!burstActive && burstBlend < 0.002) {
      burstBlend = 0;
    }

    if (burstActive && activeWorkflow) {
      burstRemaining = Math.max(0, burstRemaining - clampedDt);
      burstTickAccum += clampedDt;
      if (burstTickAccum >= 0.14) {
        burstTickAccum -= 0.14;
        const tIdx = burstTowerCursor;
        burstTowerCursor = (burstTowerCursor + 1) % 5;
        towers[tIdx].pulseFlare = 1.0;
        burstTickListener?.(tIdx);

        const records = activeWorkflow.sampleRecords;
        if (records.length > 0) {
          const rec = records[burstRecordCursor % records.length];
          burstRecordCursor++;
          const belowThresh = rec.confidence < activeWorkflow.confidenceThreshold;
          const evType: LoomPacketEvent['type'] = belowThresh
            ? tIdx === 3 || burstRecordCursor % 3 === 0
              ? 'held'
              : 'approved'
            : 'posted';
          emitPacketEvent(evType, rec, tIdx, true);
        }
      }
    }

    // 1. Animate Recessed Central Tension Frame & Gyroscopic Regulator
    tensionFrame.position.z = THREE.MathUtils.lerp(-0.65, -0.98, compileProgress);
    tensionFrame.position.y = THREE.MathUtils.lerp(0.35, 0.22, compileProgress);

    const gyroBurstMult = THREE.MathUtils.lerp(1.0, 2.8, burstBlend);
    const gyroRate = THREE.MathUtils.lerp(0.35, 1.35, compileProgress) * gyroBurstMult;
    gyroOuter.rotation.y += clampedDt * gyroRate;
    gyroOuter.rotation.x = Math.sin(time * (0.7 + burstBlend * 2.2)) * (0.22 + burstBlend * 0.1);
    gyroInner.rotation.z -= clampedDt * gyroRate * 1.45;
    gyroCore.rotation.y -= clampedDt * 1.1 * gyroBurstMult;
    gyroCoreMat.color.copy(CRIMSON_COLOR).lerp(BURST_GOLD_COLOR, burstBlend);
    gyroCoreMat.emissive.copy(CRIMSON_COLOR).lerp(BURST_GOLD_COLOR, burstBlend);
    gyroCoreMat.emissiveIntensity =
      0.55 + Math.sin(time * (2.6 + burstBlend * 5.2)) * 0.2 + compileProgress * 0.42 + burstBlend * 1.4;

    for (let i = 0; i < warpStrands.length; i++) {
      const vib =
        Math.sin(time * (3.0 + burstBlend * 4.5 + i * 0.4) + i) *
        (0.007 + compileProgress * 0.01 + burstBlend * 0.009);
      warpStrands[i].position.z = vib;
    }

    // Local architectural point lights gleaming on basalt plinth
    reviewPointLight.intensity = compileProgress * (2.2 + reviewFlare * 2.4 + Math.sin(time * 3.0) * 0.28);
    corePointLight.color
      .copy(coreColorChaos)
      .lerp(coreColorCompiled, compileProgress * 0.52)
      .lerp(BURST_GOLD_COLOR, burstBlend * 0.85);
    corePointLight.intensity =
      0.45 + compileProgress * 2.35 + burstBlend * 2.15 + Math.sin(time * 2.2) * 0.22;

    // 2. Animate 32 Chaotic Grey Shards
    const chaosVisible = compileProgress < 0.96;
    chaosGroup.visible = chaosVisible;
    if (chaosVisible) {
      const pull = THREE.MathUtils.smoothstep(compileProgress, 0.02, 0.88);
      for (let i = 0; i < chaosShards.length; i++) {
        const s = chaosShards[i];
        const stall = 0.55 + 0.45 * Math.sin(time * 1.9 + s.jitterPhase);
        s.angle += clampedDt * s.speed * stall;

        const jitterR = Math.sin(time * 2.8 + s.jitterPhase) * 0.26 * (1 - pull);
        const jitterY = Math.cos(time * 2.1 + s.jitterPhase * 1.3) * 0.22 * (1 - pull);

        const ox = Math.cos(s.angle) * (s.radius + jitterR);
        const oz = Math.sin(s.angle) * (s.radius + jitterR) - 0.3;
        const oy = s.height + jitterY;

        tmpPos.set(ox, oy, oz).lerp(intakePos, pull);
        s.mesh.position.copy(tmpPos);

        s.mesh.rotation.x += clampedDt * s.rotSpeed.x;
        s.mesh.rotation.y += clampedDt * s.rotSpeed.y;
        s.mesh.rotation.z += clampedDt * s.rotSpeed.z;

        const scaleFactor = s.baseScale * Math.max(0.001, 1 - pull * 0.96);
        s.mesh.scale.setScalar(scaleFactor);
      }
    }

    // 3. Rise / Retract 5 Processing Towers + Bidirectional Hover Halo Pulse + Vertical Holographic Filaments
    compileBeamFlare = Math.max(0, compileBeamFlare - clampedDt * 0.78);
    const showMachine = compileProgress > 0.02;
    for (let i = 0; i < 5; i++) {
      const rig = towers[i];
      const staggerStart = i * 0.08;
      const staggerEnd = Math.min(1, 0.62 + i * 0.08);
      const t = THREE.MathUtils.smoothstep(compileProgress, staggerStart, staggerEnd);
      const eased = 1 - Math.pow(1 - t, 3);

      rig.risingGroup.visible = eased > 0.01;
      rig.risingGroup.scale.set(1, Math.max(0.01, eased), 1);
      rig.risingGroup.position.y = THREE.MathUtils.lerp(-0.35, 0, eased);

      const targetHover = hoveredTowerIndex === i ? 1 : 0;
      rig.hoverAmount = THREE.MathUtils.lerp(rig.hoverAmount, targetHover, 1 - Math.exp(-clampedDt * 12));

      rig.pulseFlare = Math.max(0, rig.pulseFlare - clampedDt * 2.4);
      const breath = 0.5 + 0.5 * Math.sin(time * 2.6 + i * 0.9);
      const hoverPulse = rig.hoverAmount * (0.95 + 0.35 * Math.sin(time * 7.5));

      rig.ledMat.emissiveIntensity = 1.05 + breath * 0.4 + rig.pulseFlare * 1.4 + hoverPulse * 1.6;
      rig.ledRing.position.y = rig.crownHeight + 0.12 + Math.sin(time * 2.2 + i) * 0.025 + rig.hoverAmount * 0.06;
      rig.ledRing.scale.setScalar(1 + rig.pulseFlare * 0.09 + rig.hoverAmount * 0.22);
      rig.coreMat.emissiveIntensity = 0.65 + breath * 0.28 + rig.pulseFlare * 0.85 + rig.hoverAmount * 1.25;

      // Each tower keeps its stage color, warming to gold during a burst.
      const beamDrive = Math.min(
        1.0,
        burstBlend * 0.88 +
          compileBeamFlare * 0.72 +
          rig.pulseFlare * 0.46 +
          rig.hoverAmount * 0.28
      );
      const beamMask = eased * THREE.MathUtils.smoothstep(compileProgress, 0.18, 0.85);
      const shimmer = 0.94 + 0.06 * Math.sin(time * 3.2 + i * 1.3);
      const opacity = beamMask * (0.12 + beamDrive * 0.16) * shimmer;

      rig.labelSprite.position.y = rig.crownHeight + LABEL_OFFSET + rig.hoverAmount * 0.14;
      const labelScaleBoost = 1 + rig.hoverAmount * 0.07;
      rig.labelSprite.scale.set(1.92 * labelScaleBoost, LABEL_HEIGHT * labelScaleBoost, 1);

      rig.filament.visible = opacity > 0.005;
      if (rig.filament.visible) {
        const uniforms = rig.filament.material.uniforms;
        uniforms.uColor.value.copy(rig.ledMat.color).lerp(BURST_GOLD_COLOR, burstBlend * 0.75);
        uniforms.uOpacity.value = opacity;
        uniforms.uLabelDistance.value = rig.labelSprite.position.y - rig.filament.position.y;
        uniforms.uLabelHalfHeight.value = rig.labelSprite.scale.y / 2;
      }
    }

    // 4. Reveal Arcs, Review Gate & Live Streaming Record-Bound Packets
    const flowFactor = THREE.MathUtils.smoothstep(compileProgress, 0.42, 0.96);
    arcsGroup.visible = showMachine && flowFactor > 0.01;
    reviewGroup.visible = showMachine && flowFactor > 0.01;
    packetsGroup.visible = showMachine && flowFactor > 0.05;

    if (reviewGroup.visible) {
      reviewGroup.scale.setScalar(Math.max(0.01, flowFactor));
      reviewOrb.rotation.y += clampedDt * 1.3;
      reviewOrb.position.y = 1.18 + Math.sin(time * 2.8) * 0.04;
      reviewFlare = Math.max(0, reviewFlare - clampedDt * 2.2);
      reviewHaloMat.emissiveIntensity = 1.0 + Math.sin(time * 3.1) * 0.25 + reviewFlare * 1.35;
      reviewHalo.scale.setScalar(1 + reviewFlare * 0.12);
    }

    if (arcsGroup.visible) {
      for (let i = 0; i < mainArcMats.length; i++) {
        mainArcMats[i].opacity = 0.94 * flowFactor;
        mainArcMats[i].emissiveIntensity =
          0.95 + Math.sin(time * (3.4 + burstBlend * 5.5) - i * 0.9) * 0.28 + burstBlend * 0.65;
      }
    }

    if (packetsGroup.visible && activeWorkflow) {
      const packetBurstMult = THREE.MathUtils.lerp(1.0, 3.4, burstBlend);
      const branchBurstMult = THREE.MathUtils.lerp(1.0, 2.4, burstBlend);

      for (let i = 0; i < packets.length; i++) {
        const p = packets[i];

        // Dissipating rejected orb
        if (p.rejecting) {
          p.rejectT += clampedDt * 2.2;
          if (p.rejectT >= 1.0) {
            p.rejecting = false;
            p.rejectT = 0;
            p.diverting = false;
            p.divertT = 0;
            p.reviewed = false;
            p.approvedRelease = false;
            p.progress = 0;
            p.material.opacity = 0.95;
          } else {
            p.mesh.position.set(
              reviewAnchorTop.x + Math.sin(p.rejectT * 10 + i) * 0.18 * p.rejectT,
              reviewAnchorTop.y + p.rejectT * 0.55,
              reviewAnchorTop.z + Math.cos(p.rejectT * 10 + i) * 0.18 * p.rejectT
            );
            p.material.color.copy(CRIMSON_COLOR);
            p.material.opacity = Math.max(0, (1 - p.rejectT) * 0.95);
            p.mesh.scale.setScalar(Math.max(0.01, (1 - p.rejectT) * 1.15 * flowFactor));
          }
          continue;
        }

        // Actively held orb hovering at the Human Review Gate awaiting 1-click Approve/Reject
        if (p.held) {
          p.hitMesh.visible = true;
          p.holdTimer += clampedDt;
          const orbitAngle = time * 1.65 + p.holdOrbitOffset;
          const orbitR = 0.36;
          p.mesh.position.set(
            reviewAnchorTop.x + Math.cos(orbitAngle) * orbitR,
            reviewAnchorTop.y + 0.14 + Math.sin(time * 3.4 + i) * 0.06,
            reviewAnchorTop.z + Math.sin(orbitAngle) * orbitR
          );
          p.material.color.copy(PACKET_HUMAN_COLOR);
          p.material.opacity = 0.98;
          p.mesh.scale.setScalar((1.16 + 0.14 * Math.sin(time * 5.2 + i)) * flowFactor);

          // Gently auto-recycle after 22s so packets never freeze permanently if untouched
          if (p.holdTimer > 22) {
            p.held = false;
            p.hitMesh.visible = false;
            p.holdTimer = 0;
            p.divertT = 0.52;
          }
          continue;
        }

        if (p.hitMesh.visible) {
          p.hitMesh.visible = false;
        }

        if (p.diverting) {
          const nearGate = 1 - Math.min(1, Math.abs(p.divertT - 0.5) * 4.2);
          const baseBranchSpeed = p.approvedRelease ? 0.58 : 0.34 - nearGate * 0.18;
          const branchSpeed = baseBranchSpeed * (0.9 + p.seed * 0.25) * branchBurstMult;
          const prevT = p.divertT;
          p.divertT += clampedDt * branchSpeed;

          if (prevT < 0.5 && p.divertT >= 0.5) {
            reviewFlare = 1.0;
            // Hold unique low-confidence records at the Review Gate for interactive 1-click resolution
            if (
              !p.approvedRelease &&
              p.record &&
              countActiveHeld() < 3 &&
              !hasHeldRecord(p.record.id)
            ) {
              p.held = true;
              p.hitMesh.visible = true;
              p.holdTimer = 0;
              p.divertT = 0.5;
              emitPacketEvent('held', p.record, p.divertFromTower);
              continue;
            } else if (!p.approvedRelease && p.record) {
              emitPacketEvent('held', p.record, p.divertFromTower);
            }
          }

          if (p.divertT >= 1.0) {
            towers[4].pulseFlare = 0.9;
            p.diverting = false;
            p.divertT = 0;
            p.reviewed = false;
            p.approvedRelease = false;
            p.progress = 0;
          } else {
            sideBranchCurves[p.divertFromTower].getPoint(p.divertT, tmpPos);
            p.mesh.position.copy(tmpPos);
            p.material.color.copy(p.approvedRelease ? PACKET_APPROVED_COLOR : PACKET_HUMAN_COLOR);
            p.material.opacity = 0.96;
            const scale = (p.approvedRelease ? 1.18 : 0.85 + nearGate * 0.35) * flowFactor;
            p.mesh.scale.setScalar(scale);
          }
        } else {
          const prevProgress = p.progress;
          p.progress += clampedDt * p.speed * packetBurstMult;

          const prevTower = Math.floor(prevProgress * 4);
          const currTower = Math.floor(p.progress * 4);

          if (currTower > prevTower && currTower >= 1 && currTower <= 3) {
            towers[currTower].pulseFlare = Math.max(towers[currTower].pulseFlare, 0.65);
            if (shouldDivertAtTower(p, currTower)) {
              p.diverting = true;
              p.divertFromTower = currTower;
              p.divertT = 0;
              p.reviewed = true;
            }
          } else if (prevProgress < 0.03 && p.progress >= 0.03) {
            towers[0].pulseFlare = Math.max(towers[0].pulseFlare, 0.6);
            if (shouldDivertAtTower(p, 0)) {
              p.diverting = true;
              p.divertFromTower = 0;
              p.divertT = 0;
              p.reviewed = true;
            }
          }

          if (p.progress >= 1.0) {
            towers[4].pulseFlare = Math.max(towers[4].pulseFlare, 0.72);
            emitPacketEvent('posted', p.record, 4);
            p.progress -= 1.0;
            p.reviewed = false;
          }

          if (!p.diverting) {
            evaluateMainPipeline(p.progress, tmpPos);
            p.mesh.position.copy(tmpPos);
            p.material.color
              .copy(PACKET_AUTO_COLOR)
              .lerp(CRIMSON_COLOR, 0.2 + 0.16 * Math.sin(p.progress * Math.PI * 4))
              .lerp(BURST_GOLD_COLOR, burstBlend * 0.55);
            p.material.opacity = 0.95;
            const pulse = (0.88 + 0.22 * Math.sin(time * 7 + i)) * (1 + burstBlend * 0.16);
            p.mesh.scale.setScalar(pulse * flowFactor);
          }
        }
      }
    }
  }

  const hotspot: InteractiveHotspot = {
    id: 'hotspot-loom',
    title: 'The Loom',
    kicker: 'Live AI Process Engine · Interactive Machine',
    category: 'loom',
    position: new THREE.Vector3(LOOM_X, groundY + 1.8, LOOM_Z),
    radius: 7.4,
    summary:
      'Describe any tedious business process in English or Danish and watch chaotic operational bottlenecks compile into a live 5-stage AI architecture with real-time human-in-the-loop routing.',
    details: [
      'Runs 100% locally in your browser — zero latency, zero paywalls.',
      'Drag the confidence threshold slider, step monthly volume, or click any 3D tower to toggle human review gates and resolve live exceptions.',
      'Copy a Markdown Architecture Brief, shareable deep-link, or email straight to Magnus.'
    ],
    tags: ['Live Simulation', 'Deterministic + LLM', 'Human-in-the-Loop'],
    actionId: 'open-loom',
    actionLabel: 'Open Live Process Studio',
    object3D: group
  };

  return {
    group,
    hotspot,
    nodeMeshes,
    heldOrbMeshes,
    getNodeIndexFromObject,
    getHeldRecordFromObject,
    loadWorkflow,
    updateWorkflowParams,
    resetToChaos,
    setPreviewChaos,
    isPreviewChaos,
    setPacketEventListener,
    setBurstTickListener,
    triggerBurstMode,
    isBurstActive,
    resolveHeldPacket,
    setHoveredTower,
    setRefractiveGlass(refractive) {
      glassMat.transmission = refractive ? 0.52 : 0;
    },
    update
  };
}
