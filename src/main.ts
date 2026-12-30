import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import './styles/main.css';
import type { CompiledWorkflow, InteractiveHotspot, LandmarkId, TimeOfDayPreset } from './types';
import { LANDMARKS, MAGNUS_PROFILE, PROCESS_PRESETS } from './data/magnusData';
import { createTerrain, getTerrainHeight, marchTerrain } from './world/terrain';
import { createAtmosphere } from './world/atmosphere';
import { createOcean } from './world/ocean';
import { createGrass } from './world/grass';
import { createThread } from './world/thread';
import { createMagnusCharacter, workshopLayout } from './world/magnusCharacter';
import { createWorkshop } from './world/workshop';
import { createProjects } from './world/projects';
import { createLoom } from './world/loom';
import { createTimeTrial } from './world/timeTrial';
import { createSignpost } from './world/signpost';
import { createSpools } from './world/spools';
import { createWeather, type WeatherMode } from './world/weather';
import { createContactShadow } from './world/contactShadow';
import { createMapMarkers, type MapMarkerId } from './world/mapMarkers';
import { createAdaptiveResolution } from './engine/adaptiveResolution';
import { createQualitySettings, type QualityLevel } from './engine/quality';
import { compileBoringProcess, recalculateMetrics } from './engine/processCompiler';
import { createSoundscape } from './audio/soundscape';
import { createHud } from './ui/hud';
import { renderWebGLFallback } from './ui/fallback';
import { createStatsReadout } from './ui/stats';

/** Share of each frame's time drawing may take; the rest is for game logic, the browser and heat. */
const FRAME_BUDGET = 0.8;

function printDevToolsGreeting(): void {
  console.log(
    '%c THE RED THREAD %c magnusrasmussen.dk ',
    'background:#d93829;color:#f7f2ea;font-weight:700;padding:4px 8px;border-radius:3px 0 0 3px;font-family:monospace;',
    'background:#171615;color:#d4a96a;font-weight:600;padding:4px 8px;border-radius:0 3px 3px 0;font-family:monospace;'
  );
  console.log(
    `%cHey — glad you opened DevTools.\n` +
      `Built from scratch with TypeScript, Three.js, procedural Coastal IBL + HDR Bloom, custom GLSL shaders (Gerstner North Sea, wind-interactive marram grass that follows you, Mie sky & twilight stars, dune footprints, wool fiber physics), and 100% procedural Web Audio.\n\n` +
      `Shortcuts: WASD / Click dunes · E = Inspect nearby · Drag = Orbit · B = S-Works Shiv · T = Time of day · M = Sound\n` +
      `Secret: Ride the S-Works Shiv north through the Red Wool Arch to ignite the hidden Red Thread TT segment.\n` +
      `Let's build something real: ${MAGNUS_PROFILE.email}`,
    'color:#b8ad9e;font-family:monospace;line-height:1.55;'
  );
}

const FilmicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.16 },
    uGrain: { value: 0.014 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Whisper-soft optical vignette
      vec2 centered = vUv - 0.5;
      float dist = dot(centered, centered);
      col *= 1.0 - dist * uVignette * 2.2;

      // Fine animated filmic grain (subtle, never noisy)
      float g = (hash(vUv * 960.0 + fract(uTime) * 37.0) - 0.5) * uGrain;
      col = max(vec3(0.0), col + g);

      gl_FragColor = vec4(col, tex.a);
    }
  `
};

function createDestinationMarker(scene: THREE.Scene) {
  const group = new THREE.Group();
  const outerGeo = new THREE.RingGeometry(0.32, 0.42, 48);
  outerGeo.rotateX(-Math.PI / 2);
  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xd93829,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const outer = new THREE.Mesh(outerGeo, outerMat);

  const innerGeo = new THREE.RingGeometry(0.11, 0.16, 36);
  innerGeo.rotateX(-Math.PI / 2);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xf0c274,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const inner = new THREE.Mesh(innerGeo, innerMat);
  group.add(outer, inner);
  group.visible = false;
  scene.add(group);

  let life = 0;

  return {
    show(pos: THREE.Vector3) {
      group.position.set(pos.x, getTerrainHeight(pos.x, pos.z) + 0.06, pos.z);
      group.visible = true;
      life = 1.0;
    },
    update(dt: number) {
      if (!group.visible) return;
      life -= dt * 1.15;
      if (life <= 0) {
        group.visible = false;
        return;
      }
      const ease = 1 - life;
      outer.scale.setScalar(0.75 + ease * 1.35);
      inner.scale.setScalar(0.9 + ease * 0.65);
      outerMat.opacity = life * 0.78;
      innerMat.opacity = life * 0.92;
    }
  };
}

/** Advances the loader's red thread, then waits for it to paint before the next heavy build step. */
function loadingStep(loaded: number, status: string): Promise<void> {
  document.getElementById('rt-loader')?.style.setProperty('--loaded', String(loaded));
  const statusEl = document.getElementById('rt-loader-status');
  if (statusEl) statusEl.textContent = status;
  return new Promise((resolve) => {
    if (document.hidden) window.setTimeout(resolve, 0);
    else requestAnimationFrame(() => window.setTimeout(resolve, 0));
  });
}

async function boot(): Promise<void> {
  printDevToolsGreeting();

  const canvas = document.getElementById('world-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud-root') as HTMLElement | null;
  if (!canvas || !hudRoot) return;

  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const isSafari =
    /^((?!chrome|android).)*safari/i.test(navigator.userAgent) ||
    /iPad|iPhone|iPod/.test(navigator.userAgent);
  const quality = createQualitySettings();
  let appliedLevel: QualityLevel = quality.level;

  function dprRange(): [min: number, max: number] {
    const deviceDpr = window.devicePixelRatio || 1;
    if (appliedLevel === 'light') return [Math.min(0.75, deviceDpr), Math.min(1, deviceDpr)];
    const max = Math.min(deviceDpr, isCoarsePointer ? 1.5 : 2);
    return [Math.min(1, max), max];
  }

  let resolution = createAdaptiveResolution(...dprRange());

  // Throws without WebGL; start() then shows the fallback
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // The scene is antialiased in the composer's render target; the canvas only gets its final copy
    antialias: false,
    powerPreference: 'high-performance'
  });

  let contextLost = false;
  canvas.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    contextLost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    lastTime = performance.now();
  });

  renderer.setPixelRatio(resolution.dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Scene & Camera
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.15, 520);

  // Post-Processing: Safari/iOS & WebGL2 MSAA-safe HalfFloat RenderTarget + Selective HDR Bloom + Filmic Grade + OutputPass
  const isWebGL2 = renderer.capabilities.isWebGL2;
  const maxSamples = renderer.capabilities.maxSamples ?? 0;
  const supportsFloatRT =
    isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_half_float') ||
      renderer.extensions.has('EXT_color_buffer_float'));
  // Avoid multisampled HalfFloat WebGL2 FBO edge cases on iOS Safari; keep crisp 4x MSAA on desktop Chrome/Firefox/Edge
  const rtSamples = isWebGL2 && !isSafari && !isCoarsePointer ? Math.min(4, maxSamples) : 0;

  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  let filmicPass: ShaderPass | null = null;

  try {
    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(window.innerWidth * resolution.dpr)),
      Math.max(1, Math.floor(window.innerHeight * resolution.dpr)),
      {
        type: supportsFloatRT ? THREE.HalfFloatType : THREE.UnsignedByteType,
        samples: rtSamples
      }
    );
    composer = new EffectComposer(renderer, renderTarget);
    composer.setPixelRatio(resolution.dpr);
    composer.setSize(window.innerWidth, window.innerHeight);

    const renderPass = new RenderPass(scene, camera);
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.26,
      0.6,
      1.08
    );
    if (isCoarsePointer) {
      // The composer resizes every pass to full resolution, so halve the bloom here
      const setBloomSize = bloomPass.setSize.bind(bloomPass);
      bloomPass.setSize = (width, height) => setBloomSize(width * 0.5, height * 0.5);
    }
    filmicPass = new ShaderPass(FilmicGradeShader);
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(filmicPass);
    composer.addPass(outputPass);
  } catch {
    composer = null;
  }

  function renderFrame(): void {
    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  // Build World Systems
  await loadingStep(0.15, 'Raising the dunes');
  const atmosphere = createAtmosphere(scene);
  atmosphere.buildEnvironment(renderer);

  const terrain = createTerrain();
  scene.add(terrain.mesh);

  const ocean = createOcean(scene);
  const grass = createGrass(scene, terrain);

  await loadingStep(0.35, 'Spinning the red thread');
  const thread = createThread(scene);
  const magnus = createMagnusCharacter(scene);

  await loadingStep(0.5, 'Opening the workshop');
  const workshop = createWorkshop(scene);

  await loadingStep(0.65, 'Setting up the projects');
  const projects = createProjects(scene);
  const loom = createLoom(scene);
  const timeTrial = createTimeTrial(scene);
  const signpost = createSignpost(scene);
  const spools = createSpools(scene);
  const weather = createWeather(scene);
  const mapMarkers = createMapMarkers(scene);
  const sound = createSoundscape();
  const destinationMarker = createDestinationMarker(scene);
  const contactShadow = createContactShadow(scene);
  const stats = createStatsReadout(renderer.getContext());

  await loadingStep(0.8, 'Lighting the coast');

  // Collect all interactive hotspots
  const allHotspots: InteractiveHotspot[] = [
    ...workshop.hotspots,
    ...projects.hotspots,
    loom.hotspot,
    signpost.hotspot
  ];

  const hotspotMeshes: THREE.Object3D[] = [];
  const meshToHotspot = new Map<THREE.Object3D, InteractiveHotspot>();
  for (const h of allHotspots) {
    if (h.object3D) {
      hotspotMeshes.push(h.object3D);
      h.object3D.traverse((child) => {
        meshToHotspot.set(child, h);
      });
    }
  }

  // Application State
  const TIME_ORDER: TimeOfDayPreset[] = ['golden', 'morning', 'twilight'];
  const WEATHER_ORDER: WeatherMode[] = ['clear', 'rain', 'fog'];
  let timeIndex = 0;
  let weatherIndex = 0;
  let activeLandmark: LandmarkId = 'overlook';
  let activeWorkflow: CompiledWorkflow | null = null;
  let hoveredHotspot: InteractiveHotspot | null = null;
  let nearbyHotspot: InteractiveHotspot | null = null;
  let inspectedHotspot: InteractiveHotspot | null = null;
  let hasMovedOnce = false;
  let photoMode = false;
  let peakAirTime = 0;
  const discoveredIds = new Set<string>();

  // Camera Rig State
  let cameraYaw = 0.04;
  let cameraPitch = 0.24;
  let cameraDistance = 7.4;
  let targetCameraYaw = 0.04;
  let targetCameraPitch = 0.24;
  let targetCameraDistance = 7.4;

  const spawnY = getTerrainHeight(0, 27);
  // Start slightly elevated for a whisper-smooth 1.2s opening cinematic dolly into hero framing
  const smoothCamPos = new THREE.Vector3(
    Math.sin(0.04) * Math.cos(0.24) * 8.6,
    spawnY + Math.sin(0.24) * 8.6 + 1.85,
    27 + Math.cos(0.04) * Math.cos(0.24) * 8.6
  );
  const smoothLookAt = new THREE.Vector3(0, spawnY + 1.75, 25.5);
  const introCamPos = smoothCamPos.clone();
  const introLookAt = smoothLookAt.clone();
  let lastInteractionTime = performance.now();
  let cameraMode: 'follow' | 'loom' | 'inspect' | 'map' = 'follow';
  let loomOrbitAngle = 0;
  let mapOrbitAngle = 0;
  let inspectOrbitYaw = 0;
  let inspectOrbitPitch = 0;
  let manualOrbitCooldown = 0;
  let reverseTurnTimer = 0;
  const smoothLookAhead = new THREE.Vector2(0, 0);
  let landingCameraDip = 0;
  let smoothFov = 48;

  // Input State
  const keys = new Set<string>();
  let joyForward = 0;
  let joyRight = 0;

  // Pointer & Raycasting
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(99, 99);
  const pointerWorldPos = new THREE.Vector3(999, 0, 999);
  const hoverGround = new THREE.Vector3();
  let isDragging = false;
  let dragPointerId = -1;
  let lastPointerPos = { x: 0, y: 0 };
  let pointerMovedDist = 0;

  function findHotspotFromHit(obj: THREE.Object3D): InteractiveHotspot | null {
    let curr: THREE.Object3D | null = obj;
    while (curr) {
      const found = meshToHotspot.get(curr);
      if (found) return found;
      curr = curr.parent;
    }
    return null;
  }

  function recordDiscovery(hotspot: InteractiveHotspot): void {
    if (!discoveredIds.has(hotspot.id)) {
      discoveredIds.add(hotspot.id);
      hud.setDiscoveryProgress(discoveredIds.size, allHotspots.length);
      sound.playDiscoveryChime();
    }
  }

  function inspectHotspot(hs: InteractiveHotspot): void {
    recordDiscovery(hs);

    if (hs.id === loom.hotspot.id) {
      sound.playBrassClick(2);
      hud.openLoomStudio(activeWorkflow ?? undefined);
      return;
    }

    // Trigger playful Workshop micro-reactions & sound
    if (hs.category === 'workshop' || hs.category === 'easter-egg') {
      workshop.triggerReaction(hs.id);
      if (hs.id.includes('film') || hs.id.includes('helmet')) {
        sound.playClapperSnap();
      } else {
        sound.playBrassClick(2);
      }
    } else {
      sound.playBrassClick(2);
    }

    inspectedHotspot = hs;
    inspectOrbitYaw = 0;
    inspectOrbitPitch = 0;
    if (hs.inspectView) {
      cameraMode = 'inspect';
    }
    hud.setHotspot(hs);
  }

  function closeInspect(): void {
    inspectedHotspot = null;
    if (cameraMode === 'inspect') {
      cameraMode = 'follow';
    }
  }

  function toggleBike(): void {
    const next = !magnus.isRidingBike;
    magnus.setRidingBike(next);
    workshop.setBikeMountedOnWall(!next);
    sound.playBrassClick(next ? 2 : -1);
    hud.showToast(
      next
        ? 'Mounted S-Works Shiv · Full Carbon Disc · Ride through the Red Arch for TT'
        : 'Dismounted S-Works Shiv · Walking the dunes'
    );
  }

  function toggleTie(): void {
    const next = !magnus.isWearingGreenTie;
    magnus.setWearingGreenTie(next);
    workshop.setTieHangingOnHook(!next);
    sound.playBrassClick(next ? 4 : -2);
    if (next) hud.unlockSecret('tie');
    hud.showToast(
      next
        ? 'Emerald glitter tie equipped · Ready for boardrooms & Christmas parties'
        : 'Emerald glitter tie tucked back on the brass hook'
    );
  }

  function toggleMusic(): void {
    const next = !sound.isMusicEnabled();
    sound.setMusicEnabled(next);
    workshop.setRadioPlaying(next);
    hud.setSoundState(sound.isEnabled());
    sound.playBrassClick(next ? 3 : -1);
    if (next) {
      hud.unlockSecret('radio');
      hud.showToast('Vesterhav FM 95.6 · Nordic Felt-Piano Synth ON');
    } else {
      hud.showToast('Vesterhav FM 95.6 · Synth paused');
    }
  }

  function togglePhotoMode(): void {
    photoMode = !photoMode;
    hud.setPhotoMode(photoMode);
    sound.playBrassClick(photoMode ? 2 : -1);
    if (photoMode) {
      hud.setFocusReticle(null);
      hud.setProximityPrompt(null);
    }
  }

  function toggleMapMode(forceState?: boolean): void {
    const next = forceState !== undefined ? forceState : cameraMode !== 'map';
    if (next) {
      inspectedHotspot = null;
      hud.setHotspot(null);
      if (hud.isLoomOpen()) hud.closeLoomStudio();
      cameraMode = 'map';
      mapOrbitAngle = 0;
      mapMarkers.setActive(true);
      hud.setMapMode(true);
      hud.setFocusReticle(null);
      hud.setProximityPrompt(null);
      sound.playMapSwoosh(true);
    } else if (cameraMode === 'map') {
      cameraMode = 'follow';
      mapMarkers.setActive(false);
      hud.setMapMode(false);
      sound.playMapSwoosh(false);
    }
  }

  function cycleWeather(): void {
    weatherIndex = (weatherIndex + 1) % WEATHER_ORDER.length;
    const mode = WEATHER_ORDER[weatherIndex];
    weather.setMode(mode);
    sound.setWeatherMode(mode);
    hud.setWeatherLabel(mode);
    sound.playBrassClick(1);
    const labelMap: Record<WeatherMode, string> = {
      clear: 'Weather: Clear West Jutland Breeze',
      rain: 'Weather: Passing North Sea Shower · Workshop stays dry inside',
      fog: 'Weather: Rolling Coastal Sea Haar Mist'
    };
    hud.showToast(labelMap[mode]);
  }

  function captureWallpaper(): void {
    sound.playShutterClick();
    renderFrame();
    try {
      const dataUrl = canvas!.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `magnusrasmussen-the-red-thread-${Date.now()}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      hud.showToast('Wallpaper saved (.png)');
    } catch {
      hud.showToast('Could not export wallpaper in this browser');
    }
  }

  function cycleTimeOfDay(): void {
    timeIndex = (timeIndex + 1) % TIME_ORDER.length;
    const preset = TIME_ORDER[timeIndex];
    atmosphere.setPreset(preset);
    hud.setTimeOfDayLabel(preset);
    sound.playBrassClick(1);
    const niceName: Record<TimeOfDayPreset, string> = {
      golden: 'Golden Hour · West Jutland',
      morning: 'Morning Mist · North Sea',
      twilight: 'Nordic Blue-Hour Twilight · Stars & Workshop Lit'
    };
    hud.showToast(niceName[preset]);
  }

  function buildShareableLoomUrl(wf: CompiledWorkflow): string {
    const url = new URL(window.location.href);
    url.searchParams.set('loom', wf.prompt.slice(0, 260));
    url.searchParams.set('th', String(Math.round(wf.confidenceThreshold * 100)));
    url.searchParams.set('vol', String(wf.monthlyVolume));
    url.searchParams.set('gates', wf.nodes.map((n) => (n.humanInLoop ? '1' : '0')).join(''));
    return url.toString();
  }

  function compileAndLaunchWorkflow(prompt: string, overrides?: { th?: number; vol?: number; gates?: string }): CompiledWorkflow {
    let compiled = compileBoringProcess(prompt);
    if (overrides) {
      const nextNodes =
        overrides.gates && overrides.gates.length === compiled.nodes.length
          ? compiled.nodes.map((n, i) => ({ ...n, humanInLoop: overrides.gates![i] === '1' }))
          : compiled.nodes;
      compiled = recalculateMetrics({
        ...compiled,
        confidenceThreshold:
          overrides.th !== undefined
            ? THREE.MathUtils.clamp(overrides.th / 100, 0.5, 0.99)
            : compiled.confidenceThreshold,
        monthlyVolume:
          overrides.vol && [250, 1000, 5000, 20000].includes(overrides.vol)
            ? overrides.vol
            : compiled.monthlyVolume,
        nodes: nextNodes
      });
    }
    activeWorkflow = compiled;
    loom.loadWorkflow(compiled);
    thread.triggerPulse('loom');
    sound.playLoomCompile();
    cameraMode = 'loom';
    return compiled;
  }

  function fastTravelTo(id: LandmarkId, openLoom = false): void {
    const def = LANDMARKS.find((l) => l.id === id);
    if (!def) return;

    const tx = def.position[0] + def.spawnOffset[0];
    const tz = def.position[2] + def.spawnOffset[1];
    const facing = Math.atan2(def.position[0] - tx, def.position[2] - tz);

    magnus.teleportTo(tx, tz, facing);
    activeLandmark = id;
    inspectedHotspot = null;
    mapMarkers.setActive(false);
    hud.setMapMode(false);
    hud.setActiveLandmark(id);
    hud.setHotspot(null);
    sound.playBrassClick(0);

    if (id === 'overlook') {
      targetCameraYaw = 0.04;
      targetCameraPitch = 0.24;
      targetCameraDistance = 7.4;
      cameraMode = 'follow';
      hud.closeLoomStudio();
    } else if (id === 'workshop') {
      targetCameraYaw = 0.72;
      targetCameraPitch = 0.24;
      targetCameraDistance = 8.2;
      cameraMode = 'follow';
      hud.closeLoomStudio();
      thread.triggerPulse('workshop');
    } else if (id === 'projects') {
      targetCameraYaw = -0.62;
      targetCameraPitch = 0.34;
      targetCameraDistance = 9.0;
      cameraMode = 'follow';
      hud.closeLoomStudio();
      thread.triggerPulse('projects');
    } else if (id === 'loom') {
      targetCameraYaw = 0.0;
      targetCameraPitch = 0.34;
      targetCameraDistance = 11.2;
      thread.triggerPulse('loom');
      if (openLoom) {
        cameraMode = 'loom';
        hud.openLoomStudio(activeWorkflow ?? undefined);
      } else {
        cameraMode = 'follow';
      }
    }
  }

  // Create HUD
  const hud = createHud(hudRoot, {
    onFastTravel(id) {
      fastTravelTo(id, id === 'loom');
    },
    onToggleBike() {
      toggleBike();
    },
    onCycleTimeOfDay() {
      cycleTimeOfDay();
    },
    onToggleSound() {
      const next = !sound.isEnabled();
      sound.setEnabled(next);
      if (!next) workshop.setRadioPlaying(false);
      hud.setSoundState(next);
      if (next) {
        sound.playThreadPluck(0.45);
        hud.showToast('Coastal soundscape enabled');
      } else {
        hud.showToast('Sound muted');
      }
    },
    onCompileProcess(prompt: string) {
      const compiled = compileAndLaunchWorkflow(prompt);
      hud.showToast(`Compiled "${compiled.title}" · ~${compiled.hoursSavedPerWeek} hrs/wk saved`);
      return compiled;
    },
    onUpdateWorkflow(workflow: CompiledWorkflow) {
      activeWorkflow = workflow;
      loom.updateWorkflowParams(workflow);
      sound.playBrassClick(1);
    },
    onResetLoom() {
      activeWorkflow = null;
      loom.resetToChaos();
      sound.playBrassClick(-2);
      hud.showToast('Loom reset to raw manual chaos');
    },
    onHotspotAction(actionId) {
      if (actionId === 'toggle-bike') {
        toggleBike();
        closeInspect();
        hud.setHotspot(null);
      } else if (actionId === 'toggle-tie') {
        toggleTie();
      } else if (actionId === 'toggle-music') {
        toggleMusic();
      } else if (actionId === 'open-loom') {
        fastTravelTo('loom', true);
      } else if (actionId === 'run-xflow-loom') {
        fastTravelTo('loom', false);
        const compiled = compileAndLaunchWorkflow(PROCESS_PRESETS[0].prompt);
        hud.openLoomStudio(compiled);
        hud.showToast('Loaded Xflow Bookkeeping Expert live in The Loom');
      } else if (actionId === 'open-cv') {
        hud.openCvModal();
      } else if (actionId === 'open-note') {
        hud.openNoteModal();
      }
    },
    onCloseHotspot() {
      closeInspect();
      sound.playBrassClick(-1);
    },
    onLoomOpenChange(open: boolean) {
      if (open) {
        inspectedHotspot = null;
        const distToLoom = Math.hypot(magnus.position.x - 2, magnus.position.z - -14);
        if (distToLoom > 24) {
          fastTravelTo('loom', false);
        }
        cameraMode = 'loom';
        loomOrbitAngle = 0;
        thread.triggerPulse('loom');
      } else if (cameraMode === 'loom') {
        cameraMode = 'follow';
      }
    },
    onJoystickMove(forward: number, right: number) {
      joyForward = forward;
      joyRight = right;
      if (Math.hypot(forward, right) > 0.1) {
        if (cameraMode === 'inspect') {
          closeInspect();
          hud.setHotspot(null);
        }
        if (!hasMovedOnce) {
          hasMovedOnce = true;
          hud.hideControlHint();
        }
      }
    },
    onHoverLoomNode(index) {
      loom.setHoveredTower(index);
    },
    onResolveException(recordId, decision) {
      loom.resolveHeldPacket(recordId, decision);
      sound.playBrassClick(decision === 'approve' ? 3 : -2);
    },
    onShareLoomUrl(wf) {
      return buildShareableLoomUrl(wf);
    },
    onTriggerLoomBurst() {
      if (!activeWorkflow) return;
      loom.triggerBurstMode(4.2);
      thread.triggerPulse('loom');
      hud.setLoomBurstState(true);
      hud.showToast('Stress-Test Burst · 25x throughput cascade live');
    },
    onMasterProject(projectId) {
      projects.setProjectMastered(projectId);
      sound.playMiniGameWin();
      thread.triggerPulse('projects');
      magnus.triggerCelebration(2.2);
      hud.showToast('Architecture Lab Mastered · Golden halo unlocked in 3D');
    },
    onTogglePhotoMode() {
      togglePhotoMode();
    },
    onCaptureWallpaper() {
      captureWallpaper();
    },
    onToggleMusic() {
      toggleMusic();
    },
    onToggleLoomPreview(showChaos) {
      loom.setPreviewChaos(showChaos);
      sound.playBrassClick(showChaos ? -2 : 3);
      hud.showToast(
        showChaos
          ? 'Previewing Before: Raw manual chaos & bottlenecks'
          : 'Restored After: Live 5-tower automated pipeline'
      );
    },
    onToggleMapMode() {
      toggleMapMode();
    },
    onSetQuality(mode) {
      quality.setMode(mode);
      hud.setQuality(mode, quality.level);
      void syncQuality();
    },
    onCycleWeather() {
      cycleWeather();
    }
  });

  // Wire Live Loom Packet Events & Burst Marimba Ticks directly to HUD & Soundscape
  loom.setPacketEventListener(
    (ev) => {
      hud.pushLoomPacketEvent(ev);
    },
    (towerIndex) => {
      sound.playBurstTick(towerIndex);
    }
  );

  // Keyboard Listeners (Escape is handled cleanly in layered order by hud.ts)
  function isTypingTarget(el: EventTarget | null): boolean {
    if (!(el instanceof HTMLElement)) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  // Nothing is playable until the loader lifts
  let worldRevealed = false;
  window.addEventListener(
    'keydown',
    (e) => {
      if (!worldRevealed) e.stopImmediatePropagation();
    },
    true
  );

  window.addEventListener('keydown', (e) => {
    if (isTypingTarget(e.target)) return;
    lastInteractionTime = performance.now();
    const code = e.code;
    keys.add(code);

    if (code === 'Space' && !e.repeat) {
      e.preventDefault();
      if (cameraMode === 'follow' && magnus.jump()) {
        sound.playJump(magnus.isRidingBike);
      }
      return;
    }

    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      if (cameraMode === 'map') {
        toggleMapMode(false);
      } else if (cameraMode === 'loom') {
        cameraMode = 'follow';
        hud.closeLoomStudio();
      } else if (cameraMode === 'inspect') {
        closeInspect();
        hud.setHotspot(null);
      }
      if (!hasMovedOnce) {
        hasMovedOnce = true;
        hud.hideControlHint();
      }
    }

    if (code === 'Tab' && !e.repeat) {
      e.preventDefault();
      toggleMapMode();
    } else if (code === 'KeyR' && !e.repeat) {
      cycleWeather();
    } else if (code === 'KeyE' && !e.repeat) {
      const target = hoveredHotspot ?? nearbyHotspot;
      if (target) {
        inspectHotspot(target);
      }
    } else if (code === 'KeyB' && !e.repeat) {
      toggleBike();
    } else if (code === 'KeyT' && !e.repeat) {
      cycleTimeOfDay();
    } else if (code === 'KeyP' && !e.repeat) {
      togglePhotoMode();
    } else if (code === 'KeyM' && !e.repeat) {
      const next = !sound.isEnabled();
      sound.setEnabled(next);
      if (!next) workshop.setRadioPlaying(false);
      hud.setSoundState(next);
      if (next) sound.playThreadPluck(0.4);
    } else if (code === 'Escape' && photoMode) {
      togglePhotoMode();
    } else if (code === 'Escape' && cameraMode === 'map') {
      toggleMapMode(false);
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    isDragging = false;
  });

  // Fingers don't hover, so a touch ends whatever a mouse was hovering (hybrid laptops).
  // Capture phase: the joystick stops propagation.
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType !== 'touch') return;
      pointerNdc.set(99, 99);
      pointerWorldPos.set(999, 0, 999);
      hoveredHotspot = null;
      loom.setHoveredTower(null);
      canvas.style.cursor = '';
    },
    true
  );

  // Pointer Controls on Canvas
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    // An extra finger must not hijack an orbit in progress
    if (isDragging && !e.isPrimary) return;
    lastInteractionTime = performance.now();
    isDragging = true;
    dragPointerId = e.pointerId;
    lastPointerPos = { x: e.clientX, y: e.clientY };
    pointerMovedDist = 0;
  });

  window.addEventListener('pointermove', (e) => {
    // Tracking a finger here would leave hover raycasts running forever after it lifts
    if (e.pointerType !== 'touch') {
      pointerNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
    }

    // Ignore the joystick thumb while another finger orbits the camera
    if (isDragging && e.pointerId === dragPointerId) {
      const dx = e.clientX - lastPointerPos.x;
      const dy = e.clientY - lastPointerPos.y;
      pointerMovedDist += Math.hypot(dx, dy);
      lastPointerPos = { x: e.clientX, y: e.clientY };

      if (cameraMode === 'map') {
        mapOrbitAngle -= dx * 0.0045;
      } else if (cameraMode === 'loom') {
        loomOrbitAngle -= dx * 0.0055;
      } else if (cameraMode === 'inspect') {
        inspectOrbitYaw = THREE.MathUtils.clamp(inspectOrbitYaw - dx * 0.0045, -0.65, 0.65);
        inspectOrbitPitch = THREE.MathUtils.clamp(inspectOrbitPitch + dy * 0.0035, -0.25, 0.35);
      } else {
        targetCameraYaw -= dx * 0.0052;
        targetCameraPitch = THREE.MathUtils.clamp(targetCameraPitch + dy * 0.0042, 0.08, 0.88);
        if (pointerMovedDist > 3) {
          manualOrbitCooldown = 0.9;
        }
      }
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!isDragging || e.pointerId !== dragPointerId) return;
    isDragging = false;

    if (pointerMovedDist < 7 && e.target === canvas) {
      // A tap with a little finger wobble isn't an orbit: let the camera follow right away
      manualOrbitCooldown = 0;
      handleWorldClick(e.clientX, e.clientY);
    }
  });

  window.addEventListener('pointercancel', (e) => {
    if (e.pointerId === dragPointerId) isDragging = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      targetCameraDistance = THREE.MathUtils.clamp(
        targetCameraDistance + e.deltaY * 0.005,
        4.4,
        15.5
      );
    },
    { passive: false }
  );

  function handleWorldClick(clientX: number, clientY: number): void {
    const ndc = new THREE.Vector2(
      (clientX / window.innerWidth) * 2 - 1,
      -(clientY / window.innerHeight) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);

    // -1. Bird's-Eye Architectural Overview Map Mode clicks (swoop right down to clicked pin or dune!)
    if (cameraMode === 'map') {
      const pinHits = raycaster.intersectObjects(mapMarkers.pinMeshes, true);
      if (pinHits.length > 0) {
        let obj: THREE.Object3D | null = pinHits[0].object;
        let markerId: MapMarkerId | undefined;
        while (obj && !markerId) {
          markerId = obj.userData?.landmarkId as MapMarkerId | undefined;
          obj = obj.parent;
        }
        if (markerId === 'overlook' || markerId === 'workshop' || markerId === 'projects' || markerId === 'loom') {
          fastTravelTo(markerId, markerId === 'loom');
          return;
        } else if (markerId === 'signpost') {
          toggleMapMode(false);
          magnus.teleportTo(-2.5, 9.8, Math.PI);
          thread.triggerPulse('all');
          return;
        } else if (markerId === 'stitches') {
          toggleMapMode(false);
          magnus.teleportTo(0, -21.5, Math.PI);
          thread.triggerPulse('all');
          return;
        }
      }
      const terrainHits = raycaster.intersectObject(terrain.mesh, false);
      if (terrainHits.length > 0) {
        const pt = terrainHits[0].point;
        const clampedX = THREE.MathUtils.clamp(pt.x, -68, 68);
        const clampedZ = THREE.MathUtils.clamp(pt.z, -23, 58);
        toggleMapMode(false);
        magnus.teleportTo(clampedX, clampedZ);
        destinationMarker.show(new THREE.Vector3(clampedX, 0, clampedZ));
        return;
      }
      toggleMapMode(false);
      return;
    }

    // 0. Check 3D Held Amber Orbs at The Loom's Human Review Gate (1-click 3D Approve!)
    if (activeWorkflow && loom.heldOrbMeshes.length > 0) {
      const orbHits = raycaster.intersectObjects(loom.heldOrbMeshes, true);
      for (const hit of orbHits) {
        const rec = loom.getHeldRecordFromObject(hit.object);
        if (rec) {
          loom.resolveHeldPacket(rec.id, 'approve');
          sound.playBrassClick(4);
          hud.showToast(`Approved ${rec.ref} directly in 3D · Posted to ERP`);
          return;
        }
      }
    }

    // 1. Check 3D Loom Processing Towers first (direct Bret Victor toggle!)
    if (activeWorkflow && loom.nodeMeshes.length > 0) {
      const towerHits = raycaster.intersectObjects(loom.nodeMeshes, true);
      if (towerHits.length > 0) {
        const nodeIdx = loom.getNodeIndexFromObject(towerHits[0].object);
        if (nodeIdx !== null && activeWorkflow.nodes[nodeIdx]) {
          const updatedNodes = activeWorkflow.nodes.map((n, i) =>
            i === nodeIdx ? { ...n, humanInLoop: !n.humanInLoop } : n
          );
          activeWorkflow = recalculateMetrics({ ...activeWorkflow, nodes: updatedNodes });
          loom.updateWorkflowParams(activeWorkflow);
          hud.syncWorkflow(activeWorkflow);
          sound.playBrassClick(updatedNodes[nodeIdx].humanInLoop ? -1 : 3);
          hud.showToast(
            `${updatedNodes[nodeIdx].title}: ${
              updatedNodes[nodeIdx].humanInLoop ? 'Human Gate ON' : 'Autonomous ON'
            }`
          );
          return;
        }
      }
    }

    // 2. Check Interactive Hotspots (Workshop artifacts, Project totems, Loom plinth)
    const hsHits = raycaster.intersectObjects(hotspotMeshes, true);
    if (hsHits.length > 0) {
      const hs = findHotspotFromHit(hsHits[0].object);
      if (hs) {
        inspectHotspot(hs);
        return;
      }
    }

    // 3. Check Giant Red Thread — Pluck It!
    const threadHits = raycaster.intersectObjects(thread.meshes, true);
    if (threadHits.length > 0) {
      const pt = threadHits[0].point;
      thread.pluck(pt, 1.0);
      sound.playThreadPluck(0.95);
      hud.unlockSecret('thread');
      hud.showToast('The red thread vibrates across the dunes');
      return;
    }

    // 3b. Check Shoreline Crimson Wool X-Stitches — Pluck the North Sea!
    const stitchHits = raycaster.intersectObjects(ocean.stitchMeshes, true);
    if (stitchHits.length > 0) {
      const pt = stitchHits[0].point;
      ocean.pluckStitch(pt);
      sound.playStitchChord();
      hud.unlockSecret('stitch');
      hud.showToast('West Jutland meets Silicon Valley · Stitching the North Sea to solid ground');
      return;
    }

    // 4. Otherwise click-to-walk/ride on the sand dunes!
    const terrainHits = raycaster.intersectObject(terrain.mesh, false);
    if (terrainHits.length > 0) {
      const hitPt = terrainHits[0].point;
      if (hitPt.z > -24.5 && hitPt.z < 64 && Math.abs(hitPt.x) < 70) {
        if (cameraMode === 'loom') {
          cameraMode = 'follow';
          hud.closeLoomStudio();
        } else if (cameraMode === 'inspect') {
          closeInspect();
          hud.setHotspot(null);
        }
        magnus.setMoveTarget(hitPt);
        destinationMarker.show(hitPt);
        if (!hasMovedOnce) {
          hasMovedOnce = true;
          hud.hideControlHint();
        }
      }
    }
  }

  // Hover & Proximity Detection
  let hoverAccum = 0;
  let lastPromptKey = '';

  function updateHoverAndProximity(dt: number): void {
    hoverAccum += dt;
    if (hoverAccum < 0.06 || isDragging) return;
    hoverAccum = 0;

    // 1. Raycast hover
    let hoverPrompt: string | null = null;
    if (Math.abs(pointerNdc.x) <= 1 && Math.abs(pointerNdc.y) <= 1) {
      raycaster.setFromCamera(pointerNdc, camera);

      if (marchTerrain(raycaster.ray, hoverGround)) {
        pointerWorldPos.copy(hoverGround);
      } else {
        pointerWorldPos.set(999, 0, 999);
      }

      let hoveredHeldOrb = false;
      if (activeWorkflow && loom.heldOrbMeshes.length > 0) {
        const orbHover = raycaster.intersectObjects(loom.heldOrbMeshes, true);
        for (const hit of orbHover) {
          const rec = loom.getHeldRecordFromObject(hit.object);
          if (rec) {
            hoveredHeldOrb = true;
            hoveredHotspot = null;
            canvas!.style.cursor = 'pointer';
            hoverPrompt = `Approve Held Exception · ${rec.ref}`;
            break;
          }
        }
      }

      const towerHover = !hoveredHeldOrb && activeWorkflow ? raycaster.intersectObjects(loom.nodeMeshes, true) : [];
      if (hoveredHeldOrb) {
        // already handled above
      } else if (towerHover.length > 0) {
        const idx = loom.getNodeIndexFromObject(towerHover[0].object);
        loom.setHoveredTower(idx);
        hoveredHotspot = null;
        canvas!.style.cursor = 'pointer';
        hoverPrompt =
          idx !== null && activeWorkflow?.nodes[idx]
            ? `Toggle Gate · ${activeWorkflow.nodes[idx].title}`
            : null;
      } else {
        const hsHover = raycaster.intersectObjects(hotspotMeshes, true);
        if (hsHover.length > 0) {
          const hs = findHotspotFromHit(hsHover[0].object);
          hoveredHotspot = hs;
          canvas!.style.cursor = 'pointer';
          if (hs) hoverPrompt = `Inspect ${hs.title}`;
        } else {
          hoveredHotspot = null;
          const threadHover = raycaster.intersectObjects(thread.meshes, true);
          if (threadHover.length > 0) {
            canvas!.style.cursor = 'pointer';
            hoverPrompt = 'Pluck the Red Thread';
          } else {
            const stitchHover = raycaster.intersectObjects(ocean.stitchMeshes, true);
            if (stitchHover.length > 0) {
              canvas!.style.cursor = 'pointer';
              hoverPrompt = 'Pluck Shoreline Stitch';
            } else {
              canvas!.style.cursor = isDragging ? 'grabbing' : 'grab';
            }
          }
        }
      }
    }

    // 2. Proximity scan against allHotspots using h.radius
    let bestNearby: InteractiveHotspot | null = null;
    let bestScore = Infinity;
    for (const h of allHotspots) {
      const dist = Math.hypot(magnus.position.x - h.position.x, magnus.position.z - h.position.z);
      if (dist <= h.radius + 0.65 && dist < bestScore) {
        bestScore = dist;
        bestNearby = h;
      }
    }
    nearbyHotspot = bestNearby;

    // 3. Whisper-quiet proximity HUD prompt (suppressed in Photo/Map Mode or while Loom Studio / Inspect card is open)
    if (photoMode || cameraMode === 'map' || hud.isLoomOpen() || inspectedHotspot) {
      if (lastPromptKey !== '') {
        lastPromptKey = '';
        hud.setProximityPrompt(null);
      }
    } else if (hoverPrompt) {
      const key = `H:${hoverPrompt}`;
      if (key !== lastPromptKey) {
        lastPromptKey = key;
        hud.setProximityPrompt(hoverPrompt, 'Click');
      }
    } else if (nearbyHotspot) {
      const label =
        nearbyHotspot.id === loom.hotspot.id
          ? 'Open The Loom Live Engine'
          : `Inspect ${nearbyHotspot.title}`;
      const key = `N:${label}`;
      if (key !== lastPromptKey) {
        lastPromptKey = key;
        hud.setProximityPrompt(label, 'E');
      }
    } else if (lastPromptKey !== '') {
      lastPromptKey = '';
      hud.setProximityPrompt(null);
    }
  }

  // Deep-link URL Check (?loom=...)
  const params = new URLSearchParams(window.location.search);
  const sharedLoomPrompt = params.get('loom');
  if (sharedLoomPrompt && sharedLoomPrompt.trim().length > 2) {
    const thParam = params.get('th');
    const volParam = params.get('vol');
    const gatesParam = params.get('gates') ?? undefined;
    fastTravelTo('loom', false);
    const compiled = compileAndLaunchWorkflow(sharedLoomPrompt, {
      th: thParam ? Number(thParam) : undefined,
      vol: volParam ? Number(volParam) : undefined,
      gates: gatesParam
    });
    hud.openLoomStudio(compiled);
  }

  // Resize handler
  function applyResolution(): void {
    renderer.setPixelRatio(resolution.dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (composer) {
      composer.setPixelRatio(resolution.dpr);
      composer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  function handleResize(): void {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    resolution.setRange(...dprRange());
    applyResolution();
  }

  window.addEventListener('resize', handleResize);

  // Pause rendering completely when browser tab is hidden to save battery & fans
  let pageHidden = document.hidden;
  document.addEventListener('visibilitychange', () => {
    pageHidden = document.hidden;
    if (!pageHidden) {
      lastTime = performance.now();
    }
  });

  // Reusable math vectors for 0-alloc render loop
  const desiredCamPos = new THREE.Vector3();
  const desiredLookAt = new THREE.Vector3();
  const tmpLocal = new THREE.Vector3();
  const tmpOffset = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpRight = new THREE.Vector3();
  const tmpForward = new THREE.Vector3();
  const tmpProj = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  let lastBurstUiState = false;

  const workshopBaseY = getTerrainHeight(workshopLayout.x, workshopLayout.z);
  const cosW = Math.cos(workshopLayout.yaw);
  const sinW = Math.sin(workshopLayout.yaw);

  let lastTime = performance.now();
  let elapsed = 0;
  let hudTelemetryAccum = 0;
  let warmUpSec = 0;
  let steadyFrames = 0;
  let paused = false;
  let frameCost: number | null = null;
  let frameCap = 60;
  let nextSlowCheck = 0;

  function animate(now: number): void {
    requestAnimationFrame(animate);
    if (pageHidden || contextLost || paused) {
      lastTime = now;
      return;
    }

    // The first frame timestamp can predate boot's performance.now()
    const rawDt = Math.max(0, (now - lastTime) / 1000);
    const dt = Math.min(rawDt, 0.05);
    lastTime = now;
    elapsed += dt;

    if (worldRevealed) {
      stats?.update(rawDt, () => ({ quality: `${quality.mode}/${appliedLevel}`, dpr: resolution.dpr, frameCost, frameCap }));
      if (resolution.sample(rawDt)) applyResolution();
      if (resolution.struggling && now > nextSlowCheck) {
        nextSlowCheck = now + 60_000;
        void checkSlowFrames();
        return;
      }
    }

    // 1. Gather Movement Input
    let forward = joyForward;
    let right = joyRight;
    if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) right += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) right -= 1;
    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');

    magnus.setInput(
      THREE.MathUtils.clamp(forward, -1, 1),
      THREE.MathUtils.clamp(right, -1, 1),
      sprint
    );

    // 2. Update Magnus Character & S-Works Shiv Physics
    magnus.update(
      dt,
      elapsed,
      cameraYaw,
      (x, z, heading, isBike) => terrain.addFootprint(x, z, heading, isBike),
      (isBike, speed) => sound.playStep(isBike, speed),
      (impact) => {
        sound.playBikeLanding(impact);
        landingCameraDip = Math.min(0.18, impact * 0.14);
        if (peakAirTime >= 0.34) {
          hud.showAirtime(peakAirTime);
        }
        peakAirTime = 0;
      }
    );
    if (magnus.airborne) {
      peakAirTime = Math.max(peakAirTime, magnus.airTime);
    } else if (peakAirTime > 0) {
      peakAirTime = 0;
    }

    // 3. Hidden Red Thread TT Coastal Segment
    const ttState = timeTrial.update(dt, elapsed, magnus, {
      onStart() {
        sound.playGateChime(0);
        thread.triggerPulse('all');
        hud.unlockSecret('tt');
        hud.showToast('RED THREAD TT LIVE · Hit all 5 coastal dune gates to beat 20.0s!');
      },
      onGate(gateIdx, total, delta) {
        sound.playGateChime(gateIdx);
        thread.triggerPulse('all');
        const deltaStr =
          delta !== null ? ` · ${delta <= 0 ? '' : '+'}${delta.toFixed(2)}s vs 9:56 pace` : '';
        hud.showToast(`Gate ${gateIdx}/${total} · Aero Boost!${deltaStr}`);
      },
      onFinish(sec, isNewBest, beatTarget) {
        sound.playSegmentFinish(isNewBest || beatTarget);
        thread.triggerPulse('all');
        if (beatTarget) {
          magnus.triggerCelebration(3.0);
          if (!magnus.isWearingGreenTie) {
            magnus.setWearingGreenTie(true);
            workshop.setTieHangingOnHook(false);
            hud.unlockSecret('tie');
            hud.showToast(
              `SUB-10 PACE! ${sec.toFixed(2)}s — Emerald Glitter Tie unlocked as trophy!`
            );
          } else {
            hud.showToast(`SUB-10 PACE! ${sec.toFixed(2)}s${isNewBest ? ' · NEW PERSONAL BEST!' : ''}`);
          }
        } else {
          hud.showToast(
            `RED THREAD TT: ${sec.toFixed(2)}s${isNewBest ? ' · NEW PERSONAL BEST!' : ''}`
          );
        }
      },
      onCancel() {
        hud.showToast('Red Thread TT cancelled');
      }
    });

    // 4. Dynamic Speed FOV (S-Works Shiv + 2:56 Marathon Auto-Run) & Landing Camera Dip
    const bikeSpeedRatio = magnus.isRidingBike ? THREE.MathUtils.clamp(magnus.speed / 14.5, 0, 1) : 0;
    const runFovBoost = !magnus.isRidingBike ? magnus.runBlend * 3.4 : 0;
    const targetFov =
      cameraMode === 'follow'
        ? 48 + bikeSpeedRatio * 10.5 + runFovBoost + (magnus.airborne ? 2.4 : 0)
        : 48;
    smoothFov = THREE.MathUtils.lerp(smoothFov, targetFov, 1 - Math.exp(-dt * 5.5));
    if (Math.abs(camera.fov - smoothFov) > 0.02) {
      camera.fov = smoothFov;
      camera.updateProjectionMatrix();
    }
    landingCameraDip = THREE.MathUtils.lerp(landingCameraDip, 0, 1 - Math.exp(-dt * 11));

    // 5. Smooth Camera Rig ('follow' | 'loom' | 'inspect' | 'map')
    manualOrbitCooldown = Math.max(0, manualOrbitCooldown - dt);

    // Soft character-facing camera follow (Breath of the Wild / Journey feel):
    // Gently aligns behind Magnus as he moves/carves, with anti-180° whiplash protection
    // and full priority for manual mouse orbit.
    if (
      cameraMode === 'follow' &&
      !isDragging &&
      manualOrbitCooldown <= 0 &&
      !hud.isLoomOpen() &&
      !inspectedHotspot &&
      magnus.speed > 0.65
    ) {
      const idealBehindYaw = magnus.heading - Math.PI;
      const angleErr = Math.atan2(
        Math.sin(idealBehindYaw - targetCameraYaw),
        Math.cos(idealBehindYaw - targetCameraYaw)
      );
      const absErr = Math.abs(angleErr);
      const backingStraightOnFoot = !magnus.isRidingBike && forward < -0.25 && Math.abs(right) < 0.25;

      if (backingStraightOnFoot && absErr > 2.15) {
        // Walking straight back toward camera: let Magnus face the viewer without whipping around
        reverseTurnTimer = 0;
      } else {
        const isWideReversal = absErr > 2.25; // > ~129° quick 180° turn
        if (isWideReversal) {
          reverseTurnTimer += dt;
        } else {
          reverseTurnTimer = Math.max(0, reverseTurnTimer - dt * 2.5);
        }

        // Wait a beat (0.15s) on sudden 180° reversals so quick micro-turns never slingshot the camera
        if (!isWideReversal || reverseTurnTimer > 0.15) {
          const speedWeight = THREE.MathUtils.clamp((magnus.speed - 0.65) / 2.2, 0.35, 1.0);
          const pureStrafe = Math.abs(forward) < 0.15 && Math.abs(right) > 0.2;
          const baseGain = magnus.isRidingBike
            ? 3.0
            : 2.0 + 0.6 * magnus.runBlend;
          const reversalEase = isWideReversal
            ? THREE.MathUtils.clamp((reverseTurnTimer - 0.15) / 0.35, 0.3, 1.0)
            : 1.0;
          // Input is camera-relative, so a held sideways direction circles; keep that circle wide
          const strafeScale = pureStrafe ? (magnus.isRidingBike ? 0.48 : 0.42) : 1.0;
          const maxRate = magnus.isRidingBike
            ? isWideReversal
              ? 1.9
              : 3.0
            : isWideReversal
              ? 1.9
              : 2.5;

          const desiredStep = angleErr * baseGain * speedWeight * reversalEase * strafeScale;
          const clampedStep = THREE.MathUtils.clamp(desiredStep, -maxRate, maxRate);
          targetCameraYaw += clampedStep * dt;
        }
      }
    } else if (magnus.speed <= 0.65) {
      reverseTurnTimer = 0;
    }

    // Subtle contemplative coastal orbit if idle > 28s with no overlays open
    if (
      cameraMode === 'follow' &&
      !hud.isLoomOpen() &&
      !inspectedHotspot &&
      !isDragging &&
      magnus.speed < 0.05 &&
      now - lastInteractionTime > 28000
    ) {
      targetCameraYaw += dt * 0.045;
    }

    cameraYaw = THREE.MathUtils.lerp(cameraYaw, targetCameraYaw, 1 - Math.exp(-dt * 10));
    cameraPitch = THREE.MathUtils.lerp(cameraPitch, targetCameraPitch, 1 - Math.exp(-dt * 8));
    cameraDistance = THREE.MathUtils.lerp(cameraDistance, targetCameraDistance, 1 - Math.exp(-dt * 7));

    if (cameraMode === 'map') {
      // Soaring 56m architectural bird's-eye maquette overview of the entire West Jutland coastline!
      mapOrbitAngle += dt * 0.032;
      const mapRadius = 56;
      desiredCamPos.set(
        Math.sin(mapOrbitAngle) * mapRadius,
        54,
        4 + Math.cos(mapOrbitAngle) * mapRadius
      );
      desiredLookAt.set(0, 1.5, -2);
    } else if (cameraMode === 'loom') {
      loomOrbitAngle += dt * 0.055;
      const loomBaseY = getTerrainHeight(2, -14);
      const radius = 15.2;
      const sinA = Math.sin(loomOrbitAngle);
      const cosA = Math.cos(loomOrbitAngle);
      // Center Loom cleanly between left studio drawer and right live audit stream when compiled
      const drawerOffset = window.innerWidth > 1024 ? (activeWorkflow ? -0.35 : -2.1) : 0;
      desiredCamPos.set(
        2 + sinA * radius + cosA * drawerOffset,
        loomBaseY + 6.55,
        -14 + cosA * radius - sinA * drawerOffset
      );
      desiredLookAt.set(
        2 + cosA * drawerOffset,
        loomBaseY + 2.25,
        -14 - sinA * drawerOffset
      );
    } else if (cameraMode === 'inspect' && inspectedHotspot?.inspectView) {
      const iv = inspectedHotspot.inspectView;
      tmpOffset.set(iv.offset[0], iv.offset[1], iv.offset[2]);

      // Apply user subtle drag orbit around the inspected item
      tmpOffset.applyAxisAngle(worldUp, inspectOrbitYaw);
      tmpOffset.y = Math.max(0.25, tmpOffset.y + inspectOrbitPitch * 1.4);

      if (iv.localToParent && inspectedHotspot.object3D?.parent) {
        inspectedHotspot.object3D.parent.getWorldQuaternion(tmpQuat);
        tmpOffset.applyQuaternion(tmpQuat);
      }

      desiredLookAt.copy(inspectedHotspot.position);
      if (iv.lookOffset) {
        tmpLocal.set(iv.lookOffset[0], iv.lookOffset[1], iv.lookOffset[2]);
        if (iv.localToParent && inspectedHotspot.object3D?.parent) {
          tmpLocal.applyQuaternion(tmpQuat);
        }
        desiredLookAt.add(tmpLocal);
      }

      desiredCamPos.copy(desiredLookAt).add(tmpOffset);

      // Shift look slightly right on desktop so the right-hand inspection card never covers the artifact
      if (window.innerWidth > 900) {
        tmpForward.subVectors(desiredLookAt, desiredCamPos).normalize();
        tmpRight.crossVectors(tmpForward, worldUp).normalize();
        const shift = tmpOffset.length() * 0.16;
        desiredLookAt.addScaledVector(tmpRight, shift);
        desiredCamPos.addScaledVector(tmpRight, shift * 0.45);
      }

      const camGround = getTerrainHeight(desiredCamPos.x, desiredCamPos.z);
      if (desiredCamPos.y < camGround + 0.5) {
        desiredCamPos.y = camGround + 0.5;
      }
    } else {
      // Follow Mode with Workshop Interior Anti-Clipping
      const dxW = magnus.position.x - workshopLayout.x;
      const dzW = magnus.position.z - workshopLayout.z;
      const magLocalX = dxW * cosW - dzW * sinW;
      const magLocalZ = dxW * sinW + dzW * cosW;
      const insideX = 1 - THREE.MathUtils.smoothstep(Math.abs(magLocalX), 3.1, 4.4);
      const insideZ =
        THREE.MathUtils.smoothstep(magLocalZ, -3.2, -2.0) *
        (1 - THREE.MathUtils.smoothstep(magLocalZ, 2.5, 4.2));
      const insideFactor = insideX * insideZ;

      const targetHeight = magnus.isRidingBike ? 1.38 : 1.55;
      // Subtle forward look-ahead along Magnus's heading so you see more of the dunes ahead
      const lookAheadDist =
        (1 - insideFactor) *
        (magnus.isRidingBike
          ? 0.35 + bikeSpeedRatio * 0.85
          : THREE.MathUtils.clamp(magnus.speed / 8.5, 0, 1) * 0.65);
      const targetAheadX = Math.sin(magnus.heading) * lookAheadDist;
      const targetAheadZ = Math.cos(magnus.heading) * lookAheadDist;
      const aheadAlpha = 1 - Math.exp(-dt * 3.2);
      smoothLookAhead.x = THREE.MathUtils.lerp(smoothLookAhead.x, targetAheadX, aheadAlpha);
      smoothLookAhead.y = THREE.MathUtils.lerp(smoothLookAhead.y, targetAheadZ, aheadAlpha);

      desiredLookAt.set(
        magnus.position.x + smoothLookAhead.x,
        magnus.position.y + targetHeight - landingCameraDip * 0.6,
        magnus.position.z + smoothLookAhead.y
      );

      const effDistance = THREE.MathUtils.lerp(
        cameraDistance,
        Math.min(cameraDistance, 3.75),
        insideFactor
      );
      const effPitch = THREE.MathUtils.lerp(
        cameraPitch - bikeSpeedRatio * 0.045,
        0.13,
        insideFactor
      );

      const horizDist = Math.cos(effPitch) * effDistance;
      const vertDist = Math.sin(effPitch) * effDistance + THREE.MathUtils.lerp(1.1, 0.42, insideFactor);

      desiredCamPos.set(
        magnus.position.x + Math.sin(cameraYaw) * horizDist,
        magnus.position.y + vertDist - landingCameraDip,
        magnus.position.z + Math.cos(cameraYaw) * horizDist
      );

      // Clamp camera cleanly inside Workshop walls & beneath oak ceiling when inside
      if (insideFactor > 0.15) {
        const cdx = desiredCamPos.x - workshopLayout.x;
        const cdz = desiredCamPos.z - workshopLayout.z;
        let clx = cdx * cosW - cdz * sinW;
        let clz = cdx * sinW + cdz * cosW;
        clx = THREE.MathUtils.clamp(clx, -3.05, 3.05);
        clz = THREE.MathUtils.clamp(clz, -2.15, 5.4);
        const clampedWx = workshopLayout.x + clx * cosW + clz * sinW;
        const clampedWz = workshopLayout.z - clx * sinW + clz * cosW;
        desiredCamPos.x = THREE.MathUtils.lerp(desiredCamPos.x, clampedWx, insideFactor);
        desiredCamPos.z = THREE.MathUtils.lerp(desiredCamPos.z, clampedWz, insideFactor);
        desiredCamPos.y = Math.min(desiredCamPos.y, workshopBaseY + 2.58);
      }

      // Keep camera safely above sand dunes
      const camGround = getTerrainHeight(desiredCamPos.x, desiredCamPos.z);
      if (desiredCamPos.y < camGround + 0.85) {
        desiredCamPos.y = camGround + 0.85;
      }
    }

    const camAlpha = 1 - Math.exp(-dt * (cameraMode === 'inspect' ? 5.8 : cameraMode === 'follow' ? 8.5 : 6.8));
    smoothCamPos.lerp(desiredCamPos, camAlpha);
    smoothLookAt.lerp(desiredLookAt, 1 - Math.exp(-dt * 9.0));

    camera.position.copy(smoothCamPos);
    camera.lookAt(smoothLookAt);

    // 6. Update Atmosphere, Selective Bloom Mood, Shaders & World Entities
    const isTwilight = atmosphere.getPreset() === 'twilight';
    if (bloomPass) {
      bloomPass.strength = THREE.MathUtils.lerp(
        bloomPass.strength,
        isTwilight ? 0.46 : 0.25,
        1 - Math.exp(-dt * 3.0)
      );
    }
    if (filmicPass) {
      filmicPass.uniforms.uTime.value = elapsed;
    }

    atmosphere.update(dt, elapsed, magnus.position);
    weather.update(dt, elapsed, magnus.position, atmosphere.sunColor, atmosphere.fogColor);
    const effFogDensity =
      atmosphere.fogDensity * (cameraMode === 'map' ? 0.42 : weather.getFogMultiplier());
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.density = effFogDensity;
    }

    terrain.update(
      elapsed,
      atmosphere.sunDir,
      atmosphere.sunColor,
      atmosphere.skyColor,
      atmosphere.fogColor,
      effFogDensity
    );
    ocean.update(
      elapsed,
      atmosphere.sunDir,
      atmosphere.sunColor,
      atmosphere.skyColor,
      atmosphere.fogColor,
      effFogDensity,
      isTwilight
    );
    grass.update(
      elapsed,
      magnus.position,
      pointerWorldPos,
      atmosphere.sunDir,
      atmosphere.sunColor,
      atmosphere.skyColor,
      atmosphere.fogColor,
      effFogDensity
    );
    thread.update(
      dt,
      elapsed,
      magnus.position,
      atmosphere.sunDir,
      atmosphere.sunColor,
      atmosphere.fogColor,
      effFogDensity,
      (intensity) => {
        sound.playThreadPluck(Math.min(0.65, intensity * 0.55));
      }
    );

    const activeFocusId = hoveredHotspot?.id ?? nearbyHotspot?.id ?? inspectedHotspot?.id ?? null;
    const lookTarget = inspectedHotspot?.position ?? hoveredHotspot?.position ?? nearbyHotspot?.position ?? null;
    magnus.setLookTarget(lookTarget);

    workshop.update(elapsed, isTwilight, activeFocusId);
    projects.update(elapsed, activeFocusId);
    signpost.update(elapsed, activeFocusId);
    mapMarkers.update(dt, elapsed, magnus.position);
    spools.update(dt, elapsed, magnus.position, (collected, total, label) => {
      sound.playSpoolCollect(collected);
      hud.setSpoolProgress(collected, total);
      thread.triggerPulse('all');
      if (collected >= total) {
        hud.unlockSecret('spools');
        magnus.triggerCelebration(3.2);
        hud.showToast(`MASTER WEAVER · All ${total} Brass Spools collected! The dunes sing.`);
      } else {
        hud.showToast(`Brass Spool ${collected}/${total} · ${label}`);
      }
    });
    loom.update(dt, elapsed);
    destinationMarker.update(dt);
    contactShadow.update(magnus);
    updateHoverAndProximity(dt);

    // 6b. Update 3D-Projected Brass Focus Reticle for the single hovered/nearby hotspot
    const reticleTarget =
      !photoMode && cameraMode !== 'map' && !hud.isLoomOpen() && !inspectedHotspot
        ? (hoveredHotspot ?? nearbyHotspot)
        : null;
    if (reticleTarget && reticleTarget.id !== loom.hotspot.id) {
      tmpProj.copy(reticleTarget.position);
      tmpProj.y += reticleTarget.category === 'project' ? 1.55 : 0.42;
      tmpProj.project(camera);
      const inFront = tmpProj.z >= -1 && tmpProj.z <= 1;
      const sx = (tmpProj.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-tmpProj.y * 0.5 + 0.5) * window.innerHeight;
      if (inFront && sx > 40 && sx < window.innerWidth - 40 && sy > 75 && sy < window.innerHeight - 95) {
        hud.setFocusReticle({
          x: sx,
          y: sy,
          label: reticleTarget.title,
          hint: hoveredHotspot ? 'Click' : 'E'
        });
      } else {
        hud.setFocusReticle(null);
      }
    } else {
      hud.setFocusReticle(null);
    }

    const burstNow = loom.isBurstActive();
    if (burstNow !== lastBurstUiState) {
      lastBurstUiState = burstNow;
      hud.setLoomBurstState(burstNow);
    }

    // 7. Update Soundscape
    const nearOcean = THREE.MathUtils.clamp((-magnus.position.z + 10) / 38, 0, 1);
    sound.update(magnus.speed, magnus.isRidingBike, nearOcean);

    // 8. Update Nearest Landmark, Bike Telemetry & TT HUD (throttled ~10Hz)
    hudTelemetryAccum += dt;
    if (hudTelemetryAccum > 0.09) {
      hudTelemetryAccum = 0;

      let closestId: LandmarkId = activeLandmark;
      let closestDist = Infinity;
      for (const l of LANDMARKS) {
        const d = Math.hypot(magnus.position.x - l.position[0], magnus.position.z - l.position[2]);
        if (d < closestDist) {
          closestDist = d;
          closestId = l.id;
        }
      }
      if (closestId !== activeLandmark) {
        activeLandmark = closestId;
        hud.setActiveLandmark(activeLandmark);
      }

      const watts = magnus.getEstimatedWatts();
      const speedKmh = Math.round(magnus.speed * 3.6);
      hud.setBikeState(magnus.isRidingBike, watts, speedKmh);
      hud.setRunningState(!magnus.isRidingBike && magnus.runBlend > 0.55, speedKmh);
      hud.setTimeTrialState(ttState, watts);
    }

    renderFrame();

    // Lift the loader once frames flow steadily behind it, but never hold slow devices back for long
    if (!worldRevealed) {
      warmUpSec += rawDt;
      steadyFrames = rawDt < 0.05 ? steadyFrames + 1 : 0;
      if (steadyFrames >= 4 || warmUpSec > 1.5) {
        worldRevealed = true;
        lastInteractionTime = now;
        smoothCamPos.copy(introCamPos);
        smoothLookAt.copy(introLookAt);
        hud.dismissLoader();
        thread.triggerPulse('all');
      }
    }
  }

  /** Compiles every shader up front, without blocking where the browser supports it. */
  async function compileWorld(): Promise<void> {
    // Shaders are compiled per output colour space, so target the composer like real frames do
    renderer.setRenderTarget(composer ? composer.readBuffer : null);
    const compiled = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await Promise.race([compiled, new Promise((resolve) => window.setTimeout(resolve, 5000))]);
  }

  /** Draws everything once, also what is behind the camera, so the first look around doesn't stall on uploads. */
  function drawWholeWorld(): void {
    const culled: THREE.Object3D[] = [];
    scene.traverse((obj) => {
      if (!obj.frustumCulled) return;
      obj.frustumCulled = false;
      culled.push(obj);
    });
    renderFrame();
    for (const obj of culled) obj.frustumCulled = true;
  }

  async function applyQuality(level: QualityLevel): Promise<void> {
    const high = level === 'high';
    appliedLevel = level;
    atmosphere.setShadows(high);
    contactShadow.setEnabled(!high);
    loom.setRefractiveGlass(high);
    grass.setDensity(high ? (isCoarsePointer ? 0.6 : 0.9) : 0.45);
    if (bloomPass) bloomPass.enabled = high;
    await compileWorld();

    // Resizing clears the canvas, so it happens right before the redraw
    if (composer) {
      for (const target of [composer.renderTarget1, composer.renderTarget2]) {
        target.samples = high ? rtSamples : Math.min(2, rtSamples);
        target.dispose();
      }
    }
    resolution = createAdaptiveResolution(...dprRange());
    resolution.setFrameCap(frameCap);
    applyResolution();
    drawWholeWorld();
    hud.setQuality(quality.mode, appliedLevel);
  }

  /** Brings the world to the chosen level; the last picture stays on screen while shaders compile. */
  async function syncQuality(): Promise<void> {
    if (paused) return;
    paused = true;
    try {
      while (appliedLevel !== quality.level) await applyQuality(quality.level);
    } finally {
      paused = false;
    }
  }

  /**
   * Measures how often the browser hands out frames when nothing is drawn. Battery savers cap
   * every page at 30fps, which says nothing about how fast the device is.
   */
  async function measureFrameCap(): Promise<void> {
    const times: number[] = [];
    await new Promise<void>((resolve) => {
      requestAnimationFrame(function tick(now) {
        times.push(now);
        if (times.length < 9) requestAnimationFrame(tick);
        else resolve();
      });
    });
    const gaps = times.slice(1).map((time, i) => time - times[i]).sort((a, b) => a - b);
    frameCap = THREE.MathUtils.clamp(Math.round(1000 / gaps[4]), 24, 60);
    resolution.setFrameCap(frameCap);
  }

  /** Frames stay slow and resolution can't fix it: find out whether the device is really to blame. */
  async function checkSlowFrames(): Promise<void> {
    if (paused) return;
    paused = true;
    try {
      await measureFrameCap();
      frameCost = measureFrameCost();
    } finally {
      paused = false;
    }
    if (quality.mode !== 'auto' || appliedLevel !== 'high' || frameCost < frameBudget()) return;
    quality.markSlow();
    hud.showToast('Switched to lighter graphics for smoother frames');
    void syncQuality();
  }

  function frameBudget(): number {
    return (1000 / frameCap) * FRAME_BUDGET;
  }

  /** Cost of one finished frame in ms. Reading a pixel back makes the GPU's share count too. */
  function measureFrameCost(): number {
    const gl = renderer.getContext();
    const pixel = new Uint8Array(4);
    const deadline = performance.now() + 400;
    let best = Infinity;
    for (let i = 0; i < 8 && performance.now() < deadline; i++) {
      const begin = performance.now();
      renderFrame();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      best = Math.min(best, performance.now() - begin);
    }
    return best;
  }

  /** Behind the loader: find the sharpest High that fits the frame budget, or fall back to Light. */
  async function fitToDevice(): Promise<void> {
    frameCost = measureFrameCost();
    if (frameCost < frameBudget()) return;

    await loadingStep(0.9, 'Tuning for your device');
    const [min, max] = dprRange();
    resolution = createAdaptiveResolution(min, max, min);
    applyResolution();
    const floorCost = measureFrameCost();
    if (floorCost > frameBudget()) {
      frameCost = floorCost;
      quality.markSlow();
      await applyQuality('light');
      return;
    }

    // Cost grows with the pixel count, so interpolate between the two measurements
    const perPixel = Math.max(0.001, (frameCost - floorCost) / Math.max(0.01, max * max - min * min));
    const fit = Math.sqrt(min * min + (frameBudget() - floorCost) / perPixel);
    resolution = createAdaptiveResolution(min, max, THREE.MathUtils.clamp(Math.floor(fit * 4) / 4, min, max));
    resolution.setFrameCap(frameCap);
    applyResolution();
  }

  camera.position.copy(introCamPos);
  camera.lookAt(introLookAt);
  await applyQuality(quality.level);
  await measureFrameCap();
  if (quality.mode === 'auto' && appliedLevel === 'high') await fitToDevice();
  await loadingStep(1, 'Ready');

  // The phone may have been rotated while the world was being built
  handleResize();
  lastTime = performance.now();

  requestAnimationFrame((now) => {
    try {
      animate(now);
    } catch (err) {
      contextLost = true; // stops the render loop
      showFallback(err);
    }
  });
}

/** Swaps the 3D world for the plain 2D page, so a failure never strands visitors on the loader. */
function showFallback(err: unknown): void {
  console.error(err);
  document.getElementById('rt-loader')?.remove();
  document.getElementById('world-canvas')?.style.setProperty('display', 'none');
  const hudRoot = document.getElementById('hud-root');
  if (hudRoot) renderWebGLFallback(hudRoot, err instanceof Error ? err.message : 'WebGL unavailable');
}

function start(): void {
  boot().catch(showFallback);
}

// Let the loader from index.html paint before the scene build blocks the main thread
if (document.hidden) {
  start();
} else {
  requestAnimationFrame(() => window.setTimeout(start, 0));
}
