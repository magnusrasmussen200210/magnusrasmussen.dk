import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTerrainHeight, getTerrainNormal, SEA_LEVEL } from './terrain';

export interface OceanSystem {
  stitchMeshes: THREE.Object3D[];
  pluckStitch(worldPoint: THREE.Vector3): void;
  update(
    time: number,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyColor: THREE.Color,
    fogColor: THREE.Color,
    fogDensity: number,
    isTwilight?: boolean
  ): void;
}

const spacing = 9,
  halfWidth = 2.45,
  seaZ = -32.65,
  beachZ = -26.15;
const PLUCK_SLOTS = 4;

const lighting = /* glsl */ `
  uniform vec3 uSunDir, uSunColor, uSkyColor, uFogColor;
  uniform float uTime, uFogDensity, uTwilight;
  varying vec3 vWorld, vNormal;
  vec3 fogged(vec3 color) {
    vec3 d = cameraPosition-vWorld;
    return mix(uFogColor,color,exp(-dot(d,d)*uFogDensity*uFogDensity));
  }
`;

function seaBed() {
  // Concentrate the tessellation budget on the surf and the playable coast.
  const geo = new THREE.PlaneGeometry(2, 2, 360, 152);
  const pos = geo.attributes.position;
  const bed = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i),
      v = (pos.getY(i) + 1) / 2;
    const x = 106 * u + 104 * Math.pow(u, 5);
    const z = -15 - 33 * v - 227 * v * v * v;
    pos.setXYZ(i, x, SEA_LEVEL, z);
    bed[i] = getTerrainHeight(x, z);
  }
  geo.setAttribute('aBed', new THREE.BufferAttribute(bed, 1));
  return geo;
}

const waterVertex = /* glsl */ `
  attribute float aBed;
  uniform float uTime;
  uniform vec4 uPlucks[${PLUCK_SLOTS}];
  varying float vDepth, vCrest;
  varying vec3 vWorld, vNormal;
  // Analytic partials keep the normals continuous between swell crests.
  void swell(vec2 heading, float wavelength, float height, float steepness,
             inout vec3 p, inout vec3 dx, inout vec3 dz) {
    vec2 d = normalize(heading);
    float k = 6.2831853 / wavelength;
    float phase = k*dot(d,position.xz)-sqrt(9.81*k)*uTime;
    float s = sin(phase), c = cos(phase);
    vec2 drift = d*steepness;
    p += height*vec3(drift.x*c,s,drift.y*c);
    vec3 slope = height*k*vec3(-drift.x*s,c,-drift.y*s);
    dx += d.x*slope;
    dz += d.y*slope;
  }
  void main() {
    float shoal = smoothstep(-0.15,1.9,position.y-aBed);
    vec3 p = position, dx = vec3(1,0,0), dz = vec3(0,0,1);
    swell(vec2(0.19,1),12.8,0.055+0.29*shoal,0.78,p,dx,dz);
    swell(vec2(-0.34,1),6.2,0.045+0.13*shoal,0.71,p,dx,dz);
    swell(vec2(0.7,1),3.35,0.024+0.046*shoal,0.68,p,dx,dz);
    swell(vec2(-0.18,1),2.1,0.021+0.02*shoal,0.62,p,dx,dz);

    // Localized physical ripple crest expanding from plucked shoreline stitches
    float wet = smoothstep(-0.08, 0.28, position.y - aBed);
    for (int i = 0; i < ${PLUCK_SLOTS}; i++) {
      float age = uTime - uPlucks[i].z;
      if (age > 0.0 && age < 3.6 && uPlucks[i].w > 0.0) {
        vec2 origin = vec2(uPlucks[i].x, ${seaZ});
        vec2 delta = p.xz - origin;
        float dist = length(delta);
        float radius = 0.45 + age * 4.6;
        float spread = 0.65 + age * 0.16;
        float band = exp(-pow((dist - radius) / spread, 2.0));
        float fade = (1.0 - smoothstep(0.0, 3.5, age)) * smoothstep(0.0, 0.07, age) * wet * uPlucks[i].w;
        float arg = (dist - radius) * 4.2;
        float amp = 0.24 * band * fade;
        p.y += sin(arg) * amp;
        if (dist > 0.001) {
          vec2 dir = delta / dist;
          float dH = cos(arg) * 4.2 * amp;
          dx.y += dir.x * dH;
          dz.y += dir.y * dH;
        }
      }
    }

    vWorld = p;
    vNormal = normalize(cross(dz,dx));
    vDepth = p.y-aBed;
    vCrest = p.y-position.y;
    gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0);
  }
`;

const waterFragment = /* glsl */ `
  ${lighting}
  uniform vec4 uPlucks[${PLUCK_SLOTS}];
  varying float vDepth, vCrest;
  float hash(vec2 p) {
    vec3 q = fract(p.xyx*vec3(0.1031,0.1030,0.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y);
  }
  void main() {
    vec2 p = vWorld.xz;
    vec3 eye = cameraPosition-vWorld, V = normalize(eye);
    float t = uTime;
    vec2 flow = p - vec2(0.17,0.37)*t;
    float warp = noise(flow*1.72);
    float chop = noise(flow*vec2(3.2,6.8)+warp*1.9);
    vec2 capillary = vec2(sin(dot(p,vec2(17,9))+warp*7.0-t*4.2),
                          sin(dot(p,vec2(-7,32))+chop*3.0-t*6.7));
    vec3 N = normalize(vNormal + vec3(capillary.x,0,capillary.y)
      * (0.023+0.05*chop)*(1.0-smoothstep(42.0,126.0,length(eye))));
    float fresnel = 0.024+0.976*pow(1.0-clamp(dot(N,V),0.0,1.0),5.0);
    vec3 reflection = reflect(-V,N);
    vec3 sky = mix(uFogColor,uSkyColor,smoothstep(0.0,0.48,reflection.y));
    vec3 water = mix(vec3(0.09,0.41,0.27),vec3(0.009,0.105,0.096),
                     1.0-exp(-max(vDepth,0.0)*1.25));
    water *= 0.62*uSkyColor + (0.42+0.3*max(dot(N,uSunDir),0.0))*uSunColor;
    vec3 color = mix(water,sky,0.1+0.76*fresnel);
    float glint = max(dot(reflection,uSunDir),0.0);
    color += uSunColor*(0.24*pow(glint,48.0)+1.4*pow(glint,590.0)+3.6*pow(glint,2450.0));

    float froth = noise(flow*10.0+chop*1.4);
    float lace = warp*0.43 + chop*0.33 + froth*0.24;
    float swash = 1.0-smoothstep(0.015,0.28,vDepth+0.19*(warp-0.5));
    float breaker = smoothstep(0.77,1.0,sin(p.y*1.83-t*2.18+warp*1.71+p.x*0.19));
    float foam = smoothstep(0.64,0.85,lace+0.53*swash+0.26*breaker)
               * (1.0-smoothstep(0.32,1.46,vDepth));
    foam += smoothstep(0.46,0.62,vCrest)*smoothstep(0.38,0.64,lace);

    // Mirror each repeat about its centre to find both submerged punctures.
    float local = abs(mod(p.x,${spacing.toFixed(1)})-${(spacing / 2).toFixed(1)});
    float r = length(vec2(local-${halfWidth},p.y-(${seaZ})));
    float surge = fract(t*0.47+floor(p.x/9.0)*0.27);
    float ring = abs(r-0.36-0.94*surge+0.18*(chop-0.5));
    float nearSeam = 1.0-step(45.0,abs(p.x));
    float wash = (1.0-smoothstep(0.02,0.19,ring))*(1.0-surge)*nearSeam;
    float puncture = nearSeam*(1.0-smoothstep(0.3,1.15,r));
    foam = foam*(1.0-puncture)+wash;
    vec3 white = 0.61*uSkyColor + 0.68*uSunColor;
    color = mix(color,white,clamp(foam,0.0,1.0)*(0.65+0.35*froth));
    // Shallow contact shade continues underneath the raised yarn in the surf.
    float along = clamp((p.y-(${seaZ}))/${beachZ - seaZ},0.0,1.0);
    float under = abs(local-${halfWidth}*abs(1.0-2.0*along));
    float shade = (1.0-smoothstep(0.12,0.81,under))*smoothstep(-33.15,-32.5,p.y);
    color *= 1.0-0.46*max(puncture,nearSeam*shade);

    // Expanding luminous golden-white water-foam rings from plucked shoreline stitches
    float pluckFoam = 0.0;
    float wetMask = smoothstep(-0.12, 0.16, vDepth);
    for (int i = 0; i < ${PLUCK_SLOTS}; i++) {
      float age = t - uPlucks[i].z;
      if (age > 0.0 && age < 3.6 && uPlucks[i].w > 0.0) {
        vec2 origin = vec2(uPlucks[i].x, ${seaZ});
        float d = length(p - origin) + 0.22 * (chop - 0.5);
        float radius = 0.45 + age * 4.6;
        float mainRing = exp(-pow((d - radius) / (0.34 + age * 0.15), 2.0));
        float echoRing = 0.55 * exp(-pow((d - max(0.0, radius - 1.55)) / (0.30 + age * 0.12), 2.0))
                       * smoothstep(0.14, 0.48, age);
        float coreFlash = 0.68 * exp(-d * 0.85) * exp(-age * 3.6);
        float fade = (1.0 - smoothstep(0.0, 3.45, age)) * smoothstep(0.0, 0.06, age);
        pluckFoam += (mainRing + echoRing + coreFlash) * fade * wetMask * uPlucks[i].w;
      }
    }
    if (pluckFoam > 0.001) {
      float ringIntensity = clamp(pluckFoam * (0.76 + 0.34 * froth), 0.0, 1.45);
      vec3 luminousGoldWhite = mix(vec3(1.0, 0.96, 0.85), vec3(1.0, 0.85, 0.54), 0.42) * (0.98 + 0.45 * uTwilight);
      color = mix(color, luminousGoldWhite, clamp(ringIntensity, 0.0, 0.92))
            + luminousGoldWhite * max(0.0, ringIntensity - 0.32) * 0.42;
    }

    gl_FragColor = vec4(pow(max(fogged(color), vec3(0.0)), vec3(2.2)),1.0);
  }
`;

function stitches(scene: THREE.Scene, uniforms: Record<string, THREE.IUniform>): THREE.Object3D[] {
  const anchors = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.69, 32),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vLocal;
        varying vec3 vWorld;
        void main() {
          vLocal = uv*2.0-1.0;
          vWorld = (instanceMatrix*vec4(position,1.0)).xyz;
          gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${lighting}
        varying vec2 vLocal;
        void main() {
          float r = length(vLocal);
          float crease = pow(abs(sin(atan(vLocal.y,vLocal.x)*7.0)),6.0);
          vec3 sand = mix(vec3(0.036,0.014,0.008),vec3(0.48,0.37,0.26)*uSunColor,
                          smoothstep(0.49,0.68,r+0.05*crease));
          gl_FragColor = vec4(pow(max(fogged(sand), vec3(0.0)), vec3(2.2)),1.0-smoothstep(0.58,1.0,r-0.13*crease));
        }
      `,
    }),
    20
  );
  const dummy = new THREE.Object3D();
  const axis = new THREE.Vector3(0, 0, 1);
  const wool = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aBank;
      attribute vec3 aTangent;
      uniform float uTime;
      uniform vec4 uPlucks[${PLUCK_SLOTS}];
      varying vec3 vWorld, vNormal;
      varying vec2 vWeave;
      varying float vPluckGlow;
      void main() {
        vec3 p = position;
        p.y += aBank*smoothstep(0.45,1.0,uv.x);
        float twist = uv.y*6.2831853 + uv.x*22.0;
        float ply = 0.5+0.5*cos(3.0*twist);
        p += normal*(0.075*ply-0.035);

        // Localized damped vibration & surge ripple on plucked shoreline stitch
        float instX = instanceMatrix[3].x;
        float arch = sin(uv.x * 3.14159265);
        float vib = 0.0;
        float shudder = 0.0;
        float glow = 0.0;
        for (int i = 0; i < ${PLUCK_SLOTS}; i++) {
          float age = uTime - uPlucks[i].z;
          if (age >= 0.0 && age < 2.4 && uPlucks[i].w > 0.0) {
            float match = exp(-pow((instX - uPlucks[i].x) / 2.6, 2.0));
            float env = exp(-age * 2.5) * uPlucks[i].w;
            vib += match * arch * env * sin(age * 27.0) * 0.25;
            shudder += match * arch * exp(-age * 3.2) * sin(age * 39.0 + uv.x * 12.5) * 0.055;
            glow += match * arch * exp(-age * 2.1) * uPlucks[i].w;
          }
        }
        p.y += vib;
        p += normal * shudder;
        vPluckGlow = clamp(glow, 0.0, 1.0);

        vWorld = (instanceMatrix*vec4(p,1.0)).xyz;
        vec3 slope = cross(normal,aTangent)+0.78*aTangent;
        vNormal = mat3(instanceMatrix)*(normal+0.39*sin(3.0*twist)*slope);
        vWeave = vec2(twist,uv.x);
        gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${lighting}
      varying vec2 vWeave;
      varying float vPluckGlow;
      void main() {
        vec3 V = normalize(cameraPosition-vWorld);
        vec3 N = normalize(vNormal);
        float twist = vWeave.x;
        float ply = 0.5+0.5*cos(twist*3.0);
        float fibre = sin(twist*28.0+vWeave.y*93.0)
                    * (1.0-smoothstep(0.025,0.13,fwidth(twist)));
        float rim = pow(1.0-max(0.0,dot(N,V)),2.4);
        vec3 red = vec3(0.71,0.033,0.019)*(0.38+0.58*ply+0.07*fibre);
        vec3 color = red*(0.39+uSunColor*(0.25+max(dot(N,uSunDir),0.0)));
        color += uSunColor*vec3(1,0.21,0.09)*rim*(0.38+0.19*fibre);
        color += vec3(1.0, 0.74, 0.36) * vPluckGlow * (0.36 + 0.5 * rim);
        gl_FragColor = vec4(pow(max(fogged(color), vec3(0.0)), vec3(2.2)),1.0);
      }
    `,
  });

  const stitchMeshes: THREE.Object3D[] = [];
  // Two crossings, each repeated ten times. The higher strand clears the lower one.
  for (const sign of [-1, 1]) {
    const x = halfWidth * sign;
    const h = sign > 0 ? 1.46 : 0.67;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-x, -0.65, seaZ),
      new THREE.Vector3(-x, 0.07, seaZ),
      new THREE.Vector3(-x * 0.75, h * 0.77, seaZ + 1.0),
      new THREE.Vector3(0, h, (seaZ + beachZ) / 2),
      new THREE.Vector3(x * 0.75, h * 0.77, beachZ - 1.0),
      new THREE.Vector3(x, 0.03, beachZ),
      new THREE.Vector3(x, -0.6, beachZ),
    ]);
    const tube = new THREE.TubeGeometry(curve, 100, 0.296, 18);
    const tangents = new THREE.BufferAttribute(new Float32Array(tube.attributes.position.count * 3), 3);
    for (let j = 0; j < tangents.count; j++) {
      const t = tube.tangents[Math.floor(j / (tube.parameters.radialSegments + 1))];
      tangents.setXYZ(j, t.x, t.y, t.z);
    }
    tube.setAttribute('aTangent', tangents);
    const banks = new Float32Array(10);
    tube.setAttribute('aBank', new THREE.InstancedBufferAttribute(banks, 1));
    const ropes = new THREE.InstancedMesh(tube, wool, 10);
    ropes.castShadow = true;
    ropes.name = sign > 0 ? 'Shore stitches · over' : 'Shore stitches · under';
    ropes.userData.isOceanStitch = true;
    for (let i = 0; i < 10; i++) {
      const center = (i - 4.5) * spacing;
      banks[i] = getTerrainHeight(center + x, beachZ) - SEA_LEVEL;
      ropes.setMatrixAt(i, new THREE.Matrix4().makeTranslation(center, SEA_LEVEL, 0));
      dummy.position.set(center + x, SEA_LEVEL + banks[i] + 0.024, beachZ);
      dummy.quaternion.setFromUnitVectors(axis, getTerrainNormal(center + x, beachZ));
      dummy.updateMatrix();
      anchors.setMatrixAt(i * 2 + (sign > 0 ? 1 : 0), dummy.matrix);
    }
    ropes.instanceMatrix.needsUpdate = true;
    scene.add(ropes);
    stitchMeshes.push(ropes);
  }
  scene.add(anchors);
  return stitchMeshes;
}

/**
 * Minimalist, sculptural West Coast Danish lighthouse (inspired by Lyngvig Fyr / Blåvand Fyr)
 * perched on a distant western dune headland with a warm lantern orb and rotating volumetric beam.
 */
function createLighthouse(scene: THREE.Scene) {
  const lx = -88;
  const lz = -34;
  const baseY = Math.max(0.4, getTerrainHeight(lx, lz));

  const root = new THREE.Group();
  root.name = 'West Coast Lighthouse';
  root.position.set(lx, baseY, lz);
  scene.add(root);

  const chalkWhite = new THREE.MeshStandardMaterial({
    color: '#f3f0e8',
    roughness: 0.86,
    metalness: 0.02,
  });
  const plinthConcrete = new THREE.MeshStandardMaterial({
    color: '#d8d0c2',
    roughness: 0.9,
    metalness: 0.04,
  });
  const darkIron = new THREE.MeshStandardMaterial({
    color: '#1d2229',
    roughness: 0.44,
    metalness: 0.42,
  });
  const lanternGlass = new THREE.MeshPhysicalMaterial({
    color: '#fff4dc',
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const orbMat = new THREE.MeshStandardMaterial({
    color: '#fff4d4',
    emissive: new THREE.Color('#ffcf78'),
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  // Sub-dune circular plinth embedded deep into the coastal headland
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.72, 3.25, 4.2, 28), plinthConcrete);
  plinth.position.y = -1.2;
  root.add(plinth);

  // Sculptural tapered whitewashed tower
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 2.48, 16.4, 32), chalkWhite);
  tower.position.y = 9.1;
  tower.castShadow = true;
  tower.receiveShadow = true;
  root.add(tower);

  // Narrow vertical slit windows facing the sea & coast
  for (const wy of [6.4, 10.6, 14.4]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.05, 0.22), darkIron);
    const radiusAtY = THREE.MathUtils.lerp(2.48, 1.62, (wy - 0.9) / 16.4);
    win.position.set(radiusAtY * 0.72, wy, radiusAtY * 0.68);
    win.rotation.y = Math.PI * 0.26;
    root.add(win);
  }

  // Cantilevered upper gallery deck
  const corbel = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 1.68, 0.62, 32), chalkWhite);
  corbel.position.y = 17.46;
  root.add(corbel);

  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.28, 2.24, 0.22, 32), plinthConcrete);
  deck.position.y = 17.88;
  root.add(deck);

  // Dark iron gallery railing
  for (const ry of [18.38, 18.76]) {
    const rail = new THREE.Mesh(new THREE.TorusGeometry(2.16, 0.045, 8, 36), darkIron);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = ry;
    root.add(rail);
  }
  const postGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.84, 8);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const post = new THREE.Mesh(postGeo, darkIron);
    post.position.set(Math.cos(a) * 2.16, 18.36, Math.sin(a) * 2.16);
    root.add(post);
  }

  // Lantern room base, glazing & vertical mullions
  const parapet = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.44, 0.66, 28), chalkWhite);
  parapet.position.y = 18.3;
  root.add(parapet);

  const glassDrum = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.84, 24, 1, true), lanternGlass);
  glassDrum.position.y = 19.52;
  root.add(glassDrum);

  const mullionGeo = new THREE.CylinderGeometry(0.042, 0.042, 1.88, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const mullion = new THREE.Mesh(mullionGeo, darkIron);
    mullion.position.set(Math.cos(a) * 1.32, 19.52, Math.sin(a) * 1.32);
    root.add(mullion);
  }

  // Warm golden glowing lantern orb
  const lanternY = 19.55;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 14), orbMat);
  orb.position.y = lanternY;
  root.add(orb);

  // Dark domed lantern cupola & slim lightning finial
  const cornice = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.44, 0.22, 28), darkIron);
  cornice.position.y = 20.52;
  root.add(cornice);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.36, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    darkIron
  );
  dome.position.y = 20.6;
  root.add(dome);

  const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), darkIron);
  finialBall.position.y = 22.02;
  root.add(finialBall);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.055, 1.15, 8), darkIron);
  spire.position.y = 22.65;
  root.add(spire);

  // Soft additive warm halo around the glowing lantern orb
  const haloUniforms = {
    uColor: { value: new THREE.Color('#ffd98a') },
    uOpacity: { value: 0.25 },
  };
  const haloMat = new THREE.ShaderMaterial({
    uniforms: haloUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float core = pow(max(dot(normalize(vNormalW), normalize(vViewDir)), 0.0), 2.6);
        gl_FragColor = vec4(uColor, core * uOpacity);
      }
    `,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(2.85, 20, 14), haloMat);
  halo.position.y = lanternY;
  root.add(halo);

  // Slowly rotating translucent volumetric twin light-beam cones
  const beamUniforms = {
    uColor: { value: new THREE.Color('#ffda92') },
    uOpacity: { value: 0.12 },
    uTime: { value: 0 },
  };
  const beamMat = new THREE.ShaderMaterial({
    uniforms: beamUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying float vAlong;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vAlong = 1.0 - uv.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying float vAlong;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        // Interpolate the full eye vector along the 58 m sweep before normalizing.
        float facing = max(dot(normalize(vNormalW), normalize(vViewDir)), 0.0);
        float feather = smoothstep(0.0, 0.85, facing) * facing * facing;
        float falloff = smoothstep(0.0, 0.045, vAlong) * (1.0 - smoothstep(0.0, 1.0, vAlong));
        float mist = 0.97 + 0.03 * sin(vAlong * 8.0 - uTime * 0.45);
        gl_FragColor = vec4(uColor, uOpacity * feather * falloff * mist);
      }
    `,
  });

  const beamLength = 58;
  const beamGeo = new THREE.CylinderGeometry(0.32, 7.6, beamLength, 28, 1, true);
  beamGeo.translate(0, -beamLength / 2, 0);
  beamGeo.rotateX(-Math.PI / 2);

  const beamPivot = new THREE.Group();
  beamPivot.position.y = lanternY;
  root.add(beamPivot);

  for (let side = 0; side < 2; side++) {
    const arm = new THREE.Group();
    arm.rotation.y = side * Math.PI;
    const cone = new THREE.Mesh(beamGeo, beamMat);
    cone.position.z = 0.55;
    cone.rotation.x = 0.055; // Gentle seaward downward sweep
    cone.raycast = () => {};
    arm.add(cone);
    beamPivot.add(arm);
  }

  return {
    update(time: number, twilightBlend: number) {
      beamPivot.rotation.y = time * 0.38;
      beamUniforms.uTime.value = time;
      beamUniforms.uOpacity.value = THREE.MathUtils.lerp(0.045, 0.34, twilightBlend);
      haloUniforms.uOpacity.value =
        THREE.MathUtils.lerp(0.22, 0.78, twilightBlend) * (1 + 0.05 * Math.sin(time * 2.2));
      orbMat.emissiveIntensity = THREE.MathUtils.lerp(1.5, 4.4, twilightBlend);
    },
  };
}

/**
 * ~120 soft translucent salty sea-spray mist motes rising gently where the North Sea
 * waves break along the 10 giant crimson wool X-stitches (x in [-44, 44], z in [-33, -25]),
 * drifting gently inland/upward and fading softly with distance and coastal fog.
 */
function createSeaSpray(
  scene: THREE.Scene,
  uniforms: Record<string, THREE.IUniform>
) {
  const count = 120;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);

  let rng = 7331;
  const rand = () => (rng = (rng * 16807) % 2147483647) / 2147483647;

  for (let i = 0; i < count; i++) {
    // Cluster gently around the 10 stitch surf zones across x in [-44, 44], z in [-33, -25]
    const stitchIndex = i % 10;
    const stitchCenter = (stitchIndex - 4.5) * spacing;
    const x = THREE.MathUtils.clamp(
      stitchCenter + (rand() * 2 - 1) * 4.4,
      -44,
      44
    );
    const z = -33 + rand() * 8;
    const y = Math.max(SEA_LEVEL, getTerrainHeight(x, z)) + 0.08 + rand() * 0.14;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    // x: life phase, y: cycle speed, z: mote scale, w: drift variation
    seeds[i * 4] = rand();
    seeds[i * 4 + 1] = 0.16 + rand() * 0.14;
    seeds[i * 4 + 2] = 0.55 + rand() * 0.95;
    seeds[i * 4 + 3] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      varying vec3 vWorld;
      varying float vAlpha;
      varying float vSoft;

      void main() {
        float life = fract(uTime * aSeed.y + aSeed.x);
        float phase = aSeed.x * 6.2831853;

        // Drift gently upward and inland (+Z) with light West Jutland alongshore breeze
        vec3 p = position;
        p.x += life * (1.2 + 1.4 * (aSeed.w - 0.35)) + sin(uTime * 0.9 + phase) * 0.38;
        p.y += life * (1.35 + 1.15 * aSeed.z) + sin(life * 3.1415926) * 0.22;
        p.z += life * (2.6 + 1.9 * aSeed.w);

        vWorld = p;
        vSoft = aSeed.w;

        vec4 mvPos = viewMatrix * vec4(p, 1.0);
        float dist = max(-mvPos.z, 0.5);

        float birth = smoothstep(0.0, 0.2, life);
        float fade = 1.0 - smoothstep(0.52, 1.0, life);
        float distFade = smoothstep(2.2, 6.0, dist) * (1.0 - smoothstep(46.0, 92.0, dist));
        vAlpha = birth * fade * distFade * (0.20 + 0.14 * aSeed.z);

        gl_Position = projectionMatrix * mvPos;
        float sizeGrow = 0.72 + 0.78 * life;
        gl_PointSize = clamp((130.0 * aSeed.z * sizeGrow) / dist, 4.0, 56.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor, uSkyColor, uFogColor;
      uniform float uFogDensity, uTwilight;
      varying vec3 vWorld;
      varying float vAlpha;
      varying float vSoft;

      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c);
        if (r > 0.5) discard;

        // Feathered salty mist puff with gentle organic edge falloff
        float puff = exp(-r * r * 9.5) * smoothstep(0.5, 0.08, r);
        float alpha = puff * vAlpha;
        if (alpha < 0.003) discard;

        vec3 seaMist = mix(
          uSkyColor * 0.68 + vec3(0.24, 0.28, 0.30),
          uSunColor * 0.82 + vec3(0.20, 0.20, 0.19),
          0.52 + 0.16 * vSoft
        );
        // Subtle cool silver shift in twilight
        seaMist = mix(seaMist, uSkyColor * 0.78 + uFogColor * 0.42, uTwilight * 0.35);

        vec3 d = cameraPosition - vWorld;
        vec3 foggedMist = mix(uFogColor, seaMist, exp(-dot(d, d) * uFogDensity * uFogDensity));
        vec3 finalCol = pow(max(foggedMist, vec3(0.0)), vec3(2.2));
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });

  const spray = new THREE.Points(geo, mat);
  spray.name = 'North Sea surf mist';
  spray.frustumCulled = false;
  spray.raycast = () => {};
  spray.renderOrder = 2;
  scene.add(spray);
  return spray;
}

// A single shaded silhouette and one set of pixel-sized running lights on the horizon.
function createCargoShip(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'North Sea Cargo Vessel';
  const startX = -58;
  root.position.set(startX, SEA_LEVEL + 0.04, -188);
  root.scale.setScalar(0.34);
  scene.add(root);

  const parts: THREE.BufferGeometry[] = [];
  function part(geometry: THREE.BufferGeometry, tint: string, x: number, y: number, z = 0) {
    geometry.translate(x, y, z);
    const color = new THREE.Color(tint);
    const colors = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, color.r, color.g, color.b);
    geometry.setAttribute('color', colors);
    parts.push(geometry);
  }
  function block(tint: string, x: number, y: number, w: number, h: number, d: number) {
    part(new THREE.BoxGeometry(w, h, d), tint, x, y);
  }

  const hull = '#172d40', bridge = '#708187', glass = '#10212d';
  block('#542f2c', 0, 0.35, 24.5, 1, 4.1);
  block(hull, 0.2, 1.95, 25.2, 2.35, 4.25);
  block('#293b45', 0.1, 3.18, 25, 0.24, 4.2);

  // Raked stem with a continuous deck line and a narrow prow.
  const bow = new THREE.BoxGeometry(4.6, 3.2, 4.25);
  const pos = bow.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getX(i) > 0) {
      pos.setX(i, pos.getX(i) + pos.getY(i) * 0.55);
      pos.setZ(i, pos.getZ(i) * 0.08);
    }
  }
  bow.computeVertexNormals();
  part(bow, hull, 14.6, 2.03);

  const rust = '#763e33', teal = '#285450', slate = '#304555';
  block(slate, -10.2, 4.35, 3.6, 2.1, 3.6);
  block(teal, -2.2, 4.72, 4.1, 2.85, 3.8);
  block(rust, -2.2, 6.85, 3.6, 1.4, 3.2);
  block(slate, 2.6, 4.6, 4.2, 2.6, 3.8);
  block(teal, 2.6, 6.62, 3.7, 1.45, 3.3);
  block(rust, 7.4, 4.45, 4.1, 2.3, 3.7);
  block(slate, 7.4, 6.22, 3.6, 1.25, 3.2);

  block(bridge, -6.4, 5.95, 3.2, 5.4, 3.75);
  block(bridge, -6.2, 9.25, 2.7, 1.5, 4.9);
  block(glass, -6.18, 9.35, 2.78, 0.52, 4.96);
  block(hull, -7.6, 8.95, 1.35, 2.35, 1.35);
  block(glass, -7.6, 10.25, 1.42, 0.36, 1.42);
  part(new THREE.CylinderGeometry(0.06, 0.12, 3.6, 8), bridge, -5.7, 11.7);

  // The full scene fog approaches its bright sky color at this distance. Use the
  // same atmospheric inputs with a darker sea-level haze for the backlit hull.
  const silhouette = new THREE.ShaderMaterial({
    vertexColors: true,
    fog: true,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: /* glsl */ `
      uniform vec3 fogColor;
      uniform float fogDensity;
      varying vec3 vColor;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float depth = length(mv.xyz) * fogDensity * 0.5;
        vec3 paint = color * (0.78 + 0.22 * normal.y);
        vColor = mix(fogColor * 0.24, paint, exp(-depth * depth));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() { gl_FragColor = vec4(vColor, 1.0); }
    `,
  });
  const vessel = new THREE.Mesh(mergeGeometries(parts), silhouette);
  vessel.raycast = () => {};
  root.add(vessel);

  // Constant pixel footprints prevent subpixel spheres flickering between MSAA samples.
  const beacons = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-5.7, 13.55, 0),
    new THREE.Vector3(-6.15, 9.72, -2.55),
    new THREE.Vector3(-6.15, 9.72, 2.55),
  ]);
  beacons.setAttribute('color', new THREE.Float32BufferAttribute([
    1, 0.62, 0.22,  1, 0.08, 0.035,  0.04, 0.85, 0.32,
  ], 3));
  const beaconMat = new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: { uGlow: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        vColor = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = 3.5;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      uniform float uGlow;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float core = 1.0 - smoothstep(0.0, 1.0, dot(p, p));
        gl_FragColor = vec4(vColor * uGlow, core * core);
      }
    `,
  });
  const lights = new THREE.Points(beacons, beaconMat);
  lights.raycast = () => {};
  root.add(lights);

  const limit = 190;
  const speed = 0.35;
  return {
    update(time: number, twilightBlend: number) {
      const cycle = (time * speed + startX + limit) % (4 * limit);
      const goingEast = cycle < 2 * limit;
      root.position.x = goingEast ? cycle - limit : 3 * limit - cycle;
      root.position.y = SEA_LEVEL + 0.04 + Math.sin(time * 0.55) * 0.055;
      root.rotation.y = goingEast ? 0 : Math.PI;
      root.rotation.z = Math.sin(time * 0.42) * 0.012;
      root.rotation.x = Math.cos(time * 0.64) * 0.018;
      beaconMat.uniforms.uGlow.value = twilightBlend * (1.45 + 0.06 * Math.sin(time * 2.1));
      lights.visible = twilightBlend > 0.01;
    },
  };
}

export function createOcean(scene: THREE.Scene): OceanSystem {
  const plucks = Array.from({ length: PLUCK_SLOTS }, () => new THREE.Vector4(0, seaZ, -999, 0));
  let pluckCursor = 0;
  let lastTime = 0;
  let twilightBlend = 0;

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() },
    uSkyColor: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0.0085 },
    uTwilight: { value: 0 },
    uPlucks: { value: plucks },
  };
  const sea = new THREE.Mesh(
    seaBed(),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: waterVertex,
      fragmentShader: waterFragment,
    })
  );
  sea.name = 'North Sea';
  scene.add(sea);

  const stitchMeshes = stitches(scene, uniforms);
  const lighthouse = createLighthouse(scene);
  createSeaSpray(scene, uniforms);
  const cargoShip = createCargoShip(scene);

  function pluckStitch(worldPoint: THREE.Vector3) {
    // Snap to the nearest shoreline crimson X-stitch center (i = 0..9, x in [-40.5 .. 40.5])
    const idx = THREE.MathUtils.clamp(Math.round(worldPoint.x / spacing + 4.5), 0, 9);
    const nearestCenterX = (idx - 4.5) * spacing;
    plucks[pluckCursor % PLUCK_SLOTS].set(nearestCenterX, worldPoint.z, lastTime, 1.0);
    pluckCursor++;
  }

  return {
    stitchMeshes,
    pluckStitch,
    update(time, sunDir, sunColor, skyColor, fogColor, fogDensity, isTwilight = false) {
      const dt = lastTime > 0 ? Math.min(0.1, Math.max(0, time - lastTime)) : 0.016;
      lastTime = time;
      twilightBlend = THREE.MathUtils.damp(twilightBlend, isTwilight ? 1 : 0, 4.5, dt);

      uniforms.uTime.value = time;
      uniforms.uSunDir.value.copy(sunDir);
      uniforms.uSunColor.value.copy(sunColor);
      uniforms.uSkyColor.value.copy(skyColor);
      uniforms.uFogColor.value.copy(fogColor);
      uniforms.uFogDensity.value = fogDensity;
      uniforms.uTwilight.value = twilightBlend;

      lighthouse.update(time, twilightBlend);
      cargoShip.update(time, twilightBlend);
    },
  };
}
