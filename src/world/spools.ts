import * as THREE from 'three';
import { getTerrainHeight, getTerrainNormal } from './terrain';

export interface SpoolsSystem {
  group: THREE.Group;
  getCollectedCount(): number;
  getTotalCount(): number;
  update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    onCollect: (collected: number, total: number, label: string) => void
  ): void;
}

interface SpoolSpec {
  label: string;
  x: number;
  z: number;
}

interface SpoolInstance {
  spec: SpoolSpec;
  groundY: number;
  root: THREE.Group;
  bobbinPivot: THREE.Group;
  ringGroup: THREE.Group;
  glowRingMat: THREE.MeshBasicMaterial;
  woolMat: THREE.MeshStandardMaterial;
  collected: boolean;
}

interface SparkleParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
}

const COLLECT_RADIUS = 1.85;
const FLOAT_HEIGHT = 0.55;
const MAX_SPARKLES = 220;

const SPOOL_SPECS: SpoolSpec[] = [
  { label: 'Arch Overlook Ridge', x: -7.5, z: 18.5 },
  { label: 'Behind Workshop Dune', x: -33.5, z: -11.5 },
  { label: 'North Sea Stitch Beach', x: -11.0, z: -22.2 },
  { label: 'Projects Coastal Overlook', x: 36.5, z: -9.5 },
  { label: 'East Sunlit Dune Crest', x: 17.5, z: 14.5 },
];

function buildSpoolMesh(
  brassMat: THREE.MeshStandardMaterial,
  darkBrassMat: THREE.MeshStandardMaterial,
  woolMat: THREE.MeshStandardMaterial
): THREE.Group {
  const bobbin = new THREE.Group();

  // Central hollow brass spindle core
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.44, 24), darkBrassMat);
  core.castShadow = true;
  bobbin.add(core);

  // Sculpted top & bottom turned brushed-brass flanges
  const flangeDiscGeo = new THREE.CylinderGeometry(0.245, 0.255, 0.036, 36);
  const flangeBevelGeo = new THREE.TorusGeometry(0.242, 0.02, 12, 36);
  const innerCollarGeo = new THREE.CylinderGeometry(0.145, 0.165, 0.026, 28);
  const boreRimGeo = new THREE.TorusGeometry(0.068, 0.011, 10, 24);

  for (const s of [-1, 1]) {
    const fy = s * 0.205;

    const disc = new THREE.Mesh(flangeDiscGeo, brassMat);
    disc.position.y = fy;
    disc.castShadow = true;
    bobbin.add(disc);

    const lip = new THREE.Mesh(flangeBevelGeo, brassMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = fy;
    bobbin.add(lip);

    const collar = new THREE.Mesh(innerCollarGeo, darkBrassMat);
    collar.position.y = fy - s * 0.022;
    bobbin.add(collar);

    const bore = new THREE.Mesh(boreRimGeo, darkBrassMat);
    bore.rotation.x = Math.PI / 2;
    bore.position.y = fy + s * 0.019;
    bobbin.add(bore);
  }

  // Softly glowing crimson wool wound tightly around the barrel (emissive > 1.0 for HDR bloom)
  const barrelProfile = [
    new THREE.Vector2(0.15, -0.175),
    new THREE.Vector2(0.188, -0.14),
    new THREE.Vector2(0.202, -0.06),
    new THREE.Vector2(0.205, 0.0),
    new THREE.Vector2(0.202, 0.06),
    new THREE.Vector2(0.188, 0.14),
    new THREE.Vector2(0.15, 0.175),
  ];
  const woolBarrel = new THREE.Mesh(new THREE.LatheGeometry(barrelProfile, 32), woolMat);
  woolBarrel.castShadow = true;
  bobbin.add(woolBarrel);

  // Wound wool cord ribs so the spool reads unmistakably as tactile spun yarn
  const cordCount = 7;
  for (let i = 0; i < cordCount; i++) {
    const t = i / (cordCount - 1) - 0.5; // -0.5..0.5
    const y = t * 0.285;
    const bulge = 1 - Math.pow(t * 1.65, 2) * 0.12;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.194 * bulge, 0.0185, 10, 32), woolMat);
    rib.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.045 : -0.045);
    rib.position.y = y;
    bobbin.add(rib);
  }

  // Delicate trailing crimson wool tail curling gracefully off the spinning bobbin
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.19, 0.04, 0.02),
    new THREE.Vector3(0.26, -0.02, 0.11),
    new THREE.Vector3(0.24, -0.12, 0.19),
    new THREE.Vector3(0.16, -0.17, 0.22),
  ]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.014, 8, false), woolMat);
  bobbin.add(tail);

  // Subtle jaunty tilt so spinning catches warm Nordic sun across both brass flanges
  bobbin.rotation.z = 0.24;
  return bobbin;
}

export function createSpools(scene: THREE.Scene): SpoolsSystem {
  const group = new THREE.Group();
  group.name = 'Collectible Thread Spools';
  scene.add(group);

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#ebd18e',
    metalness: 0.86,
    roughness: 0.24,
    emissive: new THREE.Color('#6b4714'),
    emissiveIntensity: 0.24,
  });

  const darkBrassMat = new THREE.MeshStandardMaterial({
    color: '#c99c52',
    metalness: 0.84,
    roughness: 0.34,
    emissive: new THREE.Color('#472c0a'),
    emissiveIntensity: 0.16,
  });

  const sandRingBrassMat = new THREE.MeshStandardMaterial({
    color: '#e6bd72',
    metalness: 0.8,
    roughness: 0.28,
    emissive: new THREE.Color('#9c631c'),
    emissiveIntensity: 0.35,
  });

  const upVec = new THREE.Vector3(0, 1, 0);
  const normalVec = new THREE.Vector3();

  const spools: SpoolInstance[] = SPOOL_SPECS.map((spec, idx) => {
    const groundY = getTerrainHeight(spec.x, spec.z);
    const root = new THREE.Group();
    root.name = `ThreadSpool · ${spec.label}`;
    root.position.set(spec.x, groundY, spec.z);

    // Per-spool glowing crimson wool material (emissive > 1.0 so HDR bloom catches it softly)
    const woolMat = new THREE.MeshStandardMaterial({
      color: '#e03324',
      roughness: 0.68,
      metalness: 0.04,
      emissive: new THREE.Color('#ff3420'),
      emissiveIntensity: 1.32,
    });

    const bobbinPivot = new THREE.Group();
    bobbinPivot.position.y = FLOAT_HEIGHT;
    bobbinPivot.rotation.y = idx * 1.1;
    bobbinPivot.add(buildSpoolMesh(brassMat, darkBrassMat, woolMat));
    root.add(bobbinPivot);

    // Subtle pulsing brushed-brass sand ring anchored flush to the local dune slope
    const ringGroup = new THREE.Group();
    getTerrainNormal(spec.x, spec.z, normalVec);
    ringGroup.position.copy(normalVec).multiplyScalar(0.045);
    ringGroup.quaternion.setFromUnitVectors(upVec, normalVec);

    const brassTorus = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.022, 10, 40),
      sandRingBrassMat
    );
    brassTorus.rotation.x = Math.PI / 2;
    ringGroup.add(brassTorus);

    const glowRingGeo = new THREE.RingGeometry(0.42, 0.72, 40);
    glowRingGeo.rotateX(-Math.PI / 2);
    const glowRingMat = new THREE.MeshBasicMaterial({
      color: '#ff9648',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const glowRing = new THREE.Mesh(glowRingGeo, glowRingMat);
    glowRing.position.y = 0.008;
    ringGroup.add(glowRing);

    root.add(ringGroup);
    group.add(root);

    return {
      spec,
      groundY,
      root,
      bobbinPivot,
      ringGroup,
      glowRingMat,
      woolMat,
      collected: false,
    };
  });

  // Celebratory expanding golden-crimson sparkle burst pool (THREE.Points)
  const sparklePositions = new THREE.BufferAttribute(new Float32Array(MAX_SPARKLES * 3), 3).setUsage(
    THREE.DynamicDrawUsage
  );
  const sparkleColors = new THREE.BufferAttribute(new Float32Array(MAX_SPARKLES * 3), 3).setUsage(
    THREE.DynamicDrawUsage
  );
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', sparklePositions);
  sparkleGeo.setAttribute('color', sparkleColors);

  const sparkleMat = new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const sparklePoints = new THREE.Points(sparkleGeo, sparkleMat);
  sparklePoints.frustumCulled = false;
  sparklePoints.visible = false;
  group.add(sparklePoints);

  const particles: SparkleParticle[] = Array.from({ length: MAX_SPARKLES }, () => ({
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    color: new THREE.Color(),
    life: 0,
    maxLife: 1,
  }));
  let particleCursor = 0;

  // Expanding golden-crimson burst ring pool (up to 5 simultaneous bursts)
  const shockGeo = new THREE.RingGeometry(0.45, 0.72, 44);
  shockGeo.rotateX(-Math.PI / 2);
  const shockwaves: ShockwaveRing[] = Array.from({ length: SPOOL_SPECS.length }, () => {
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffba52',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(shockGeo, mat);
    m.visible = false;
    group.add(m);
    return { mesh: m, mat, life: 0 };
  });
  let shockCursor = 0;

  const palette = [
    new THREE.Color(1.4, 1.05, 0.36), // bright brushed gold (HDR)
    new THREE.Color(1.5, 0.65, 0.24), // warm amber-gold
    new THREE.Color(1.45, 0.26, 0.2), // crimson thread glow
    new THREE.Color(1.3, 1.18, 0.72), // pale sunlit sparkle
  ];

  function spawnCelebrationBurst(x: number, groundY: number, z: number): void {
    const originY = groundY + FLOAT_HEIGHT;
    const burstCount = 44;

    for (let i = 0; i < burstCount; i++) {
      const p = particles[particleCursor++ % MAX_SPARKLES];
      const angle = (i / burstCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const radialSpeed = 1.4 + Math.random() * 2.6;
      const upSpeed = 1.8 + Math.random() * 3.1;
      const startR = 0.08 + Math.random() * 0.16;

      p.pos.set(
        x + Math.cos(angle) * startR,
        originY + (Math.random() - 0.5) * 0.22,
        z + Math.sin(angle) * startR
      );
      p.vel.set(Math.cos(angle) * radialSpeed, upSpeed, Math.sin(angle) * radialSpeed);
      p.color.copy(palette[i % palette.length]);
      p.maxLife = 0.75 + Math.random() * 0.55;
      p.life = p.maxLife;
    }

    const wave = shockwaves[shockCursor++ % shockwaves.length];
    wave.mesh.position.set(x, groundY + 0.14, z);
    wave.mesh.scale.setScalar(0.65);
    wave.mesh.visible = true;
    wave.mat.opacity = 0.85;
    wave.life = 1.0;
  }

  let collectedCount = 0;

  function getCollectedCount(): number {
    return collectedCount;
  }

  function getTotalCount(): number {
    return spools.length;
  }

  function update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    onCollect: (collected: number, total: number, label: string) => void
  ): void {
    const safeDt = THREE.MathUtils.clamp(dt, 0, 0.1);

    for (let i = 0; i < spools.length; i++) {
      const sp = spools[i];
      if (!sp.collected) {
        // Gentle bobbing & spinning above the pulsing brass sand ring
        const bob = Math.sin(time * 2.3 + i * 1.35) * 0.095;
        sp.bobbinPivot.position.y = FLOAT_HEIGHT + bob;
        sp.bobbinPivot.rotation.y = time * 1.45 + i * 1.1;

        const pulse = 0.5 + 0.5 * Math.sin(time * 3.2 + i * 1.4);
        sp.ringGroup.scale.setScalar(0.95 + pulse * 0.11);
        sp.glowRingMat.opacity = 0.22 + pulse * 0.26;
        sp.woolMat.emissiveIntensity = 1.18 + pulse * 0.34;

        // Check proximity to Magnus (works smoothly walking, running, biking, or jumping over)
        const horizDist = Math.hypot(playerPos.x - sp.spec.x, playerPos.z - sp.spec.z);
        const vertDist = Math.abs(playerPos.y - sp.groundY);
        if (horizDist <= COLLECT_RADIUS && vertDist <= 2.8) {
          sp.collected = true;
          sp.root.visible = false;
          collectedCount += 1;
          spawnCelebrationBurst(sp.spec.x, sp.groundY, sp.spec.z);
          onCollect(collectedCount, spools.length, sp.spec.label);
        }
      }
    }

    // Animate golden-crimson sparkle burst particles
    let activeCount = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) continue;

      const t = p.life / p.maxLife; // 1 -> 0
      p.vel.y -= 5.8 * safeDt;
      p.vel.multiplyScalar(1 - safeDt * 1.4);
      p.pos.addScaledVector(p.vel, safeDt);

      const twinkle = 0.7 + 0.3 * Math.sin(time * 24 + i * 3.7);
      const brightness = Math.pow(t, 0.75) * twinkle;

      sparklePositions.setXYZ(activeCount, p.pos.x, p.pos.y, p.pos.z);
      sparkleColors.setXYZ(
        activeCount,
        p.color.r * brightness,
        p.color.g * brightness,
        p.color.b * brightness
      );
      activeCount++;
    }
    sparklePoints.visible = activeCount > 0;
    sparkleGeo.setDrawRange(0, activeCount);
    if (activeCount > 0) {
      sparklePositions.needsUpdate = true;
      sparkleColors.needsUpdate = true;
    }

    // Animate expanding golden celebration shockwaves
    for (const wave of shockwaves) {
      if (wave.life <= 0) continue;
      wave.life = Math.max(0, wave.life - safeDt * 1.85);
      const ease = 1 - wave.life;
      wave.mesh.scale.setScalar(0.65 + ease * 3.4);
      wave.mat.opacity = wave.life * 0.75;
      if (wave.life <= 0) wave.mesh.visible = false;
    }
  }

  return {
    group,
    getCollectedCount,
    getTotalCount,
    update,
  };
}
