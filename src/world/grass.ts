import * as THREE from 'three';
import { getTerrainHeight } from './terrain';

export interface GrassSystem {
  update(time: number, playerPos: THREE.Vector3, pointerWorldPos: THREE.Vector3,
    sunDir: THREE.Vector3, sunColor: THREE.Color, skyColor: THREE.Color,
    fogColor: THREE.Color, fogDensity: number): void;
}

// The trunk runs up the west leg of the arch, then down its east leg.
const route = [[0, 34], [-2.4, 30], [-3.35, 25], [-3.65, 20], [-3.75, 16],
               [3.75, 16], [3.4, 12], [1.4, 9], [0, 5]];

function clearOfPaths(x: number, z: number) {
  if (Math.hypot(x + 28, z + 4) < 7 || Math.hypot(x - 30, z + 2) < 7 ||
      Math.hypot(x - 2, z + 14) < 7.5) return false;
  if (z < 4 || z > 35 || Math.abs(x) > 5) return true;
  if (z > 13 && z < 29 && Math.abs(x) < 1.65 + 0.4 * Math.sin(z)) return false;
  for (let i = 1; i < route.length; i++) {
    const [a, b] = route[i - 1], dx = route[i][0] - a, dz = route[i][1] - b;
    const t = THREE.MathUtils.clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz), 0, 1);
    if (Math.hypot(x - a - t*dx, z - b - t*dz) < 0.76) return false;
  }
  return true;
}

function meadow() {
  const geo = new THREE.InstancedBufferGeometry();
  // Local x is blade width, y is the distance from the root as a fraction.
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    -1, 0, 0, 1, 0, 0, -0.83, 0.35, 0, 0.83, 0.35, 0,
    -0.51, 0.7, 0, 0.51, 0.7, 0, 0, 1, 0
  ], 3));
  geo.setIndex([0,1,2, 1,3,2, 2,3,4, 3,5,4, 4,5,6]);
  const count = 44000;
  const roots = new Float32Array(count * 3);
  const shapes = new Float32Array(count * 4);
  let seed = 1732;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  let i = 0;
  while (i < count) {
    // Concentrate the finest tufts near the overlook and walking routes.
    const inner = random() < 0.39;
    const cx = inner ? (random() - 0.5) * 29 : (random() - 0.5) * 116;
    const cz = inner ? random() * 37 - 2 : random() * 68 - 22;
    const patch = Math.sin(cx * 0.49 + cz * 0.35) + Math.cos(cz * 0.79 - cx * 0.16);
    if (patch < -0.7 && random() < 0.83) continue;
    const vigour = 0.56 + 0.46 * random() + 0.08 * patch;
    const radius = 0.26 + random() * 0.85;
    const tuftSize = 10 + Math.floor(random() * 24);
    for (let j = 0; j < tuftSize && i < count; j++) {
      const angle = random() * Math.PI * 2, r = radius * Math.sqrt(random());
      const x = cx + Math.cos(angle) * r * 1.3, z = cz + Math.sin(angle) * r;
      if (!clearOfPaths(x, z)) continue;
      const y = getTerrainHeight(x, z);
      if (y <= 0.75) continue;
      roots.set([x, y - 0.045, z], i * 3);
      shapes.set([angle + random() - 0.5, (0.47 + random() * 0.64) * vigour,
                  0.013 + random() * 0.022, random()], i * 4);
      i++;
    }
  }
  geo.setAttribute('aRoot', new THREE.InstancedBufferAttribute(roots, 3));
  geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(shapes, 4));
  geo.instanceCount = count;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 12), 72);
  return geo;
}

export function createGrass(scene: THREE.Scene): GrassSystem {
  const uniforms = {
    uTime: { value: 0 }, uPlayerPos: { value: new THREE.Vector3() },
    uPointerPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() }, uSkyColor: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.0085 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aRoot;
      attribute vec4 aShape;
      uniform float uTime, uFogDensity;
      uniform vec3 uPlayerPos, uPointerPos, uSunDir;
      varying vec4 vBlade;
      varying float vMist;

      vec2 part(vec2 d, float radius) {
        float r = length(d);
        return (1.0-smoothstep(0.0,radius,r))*d/max(0.08,r);
      }
      void main() {
        vec2 face = vec2(cos(aShape.x),sin(aShape.x));
        float t = position.y, seed = aShape.w;
        vec2 p = aRoot.xz;
        float gust = sin(dot(p,vec2(0.37,0.19))-1.7*uTime + 0.8*sin(p.y*0.71-uTime));
        gust += 0.43*sin(dot(p,vec2(0.9,-0.41))-2.8*uTime);
        float flutter = sin(seed*37.0 + uTime*5.2);
        vec2 wind = vec2(0.89,0.41)*(0.31+gust*0.17+flutter*0.058);
        vec2 touch = part(p-uPlayerPos.xz,1.35)*1.5;
        float ripple = sin(length(p-uPointerPos.xz)*5.3-uTime*4.8);
        touch += part(p-uPointerPos.xz,2.4)*(0.39+0.15*ripple);

        // Smoothly collapse & bend blades near the camera and near-lens view ray
        // so marram grass never photobombs or stabs through the camera lens.
        vec3 camFwd = normalize(-vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
        vec3 toBlade = aRoot - cameraPosition;
        float rayT = clamp(dot(toBlade, camFwd), 0.0, 3.0);
        float rayDist = length(aRoot - (cameraPosition + camFwd * rayT));
        float rayClear = smoothstep(0.45, 1.45, rayDist);
        float camClear = smoothstep(1.2, 2.75, length(cameraPosition.xz - aRoot.xz)) * rayClear;
        vec2 camPush = part(p - cameraPosition.xz, 2.6) * 1.45;

        vec2 bend = face*(0.14+seed*0.39) + wind + touch + camPush;
        // Project back onto a constant-length arc as blades are flattened.
        vec3 axis = normalize(vec3(t*bend.x,1.0,t*bend.y));
        vec3 world = aRoot + t*aShape.y*camClear*axis;
        world.xz += vec2(-face.y,face.x)*aShape.z*position.x*smoothstep(0.0,0.28,camClear);
        vec3 view = cameraPosition-world;
        float back = max(0.0,dot(-normalize(view),uSunDir));
        vBlade = vec4(t,seed,abs(dot(face,uSunDir.xz)),pow(back,4.0));
        vMist = exp(-dot(view,view)*uFogDensity*uFogDensity);
        gl_Position = projectionMatrix*viewMatrix*vec4(world,1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor, uSkyColor, uFogColor;
      varying vec4 vBlade;
      varying float vMist;
      void main() {
        float h = vBlade.x;
        // Organic root-to-sand blend with gentle soft root AO instead of muddy olive-brown.
        vec3 sandRoot = vec3(0.68,0.59,0.46);
        vec3 midStalk = mix(vec3(0.35,0.41,0.20),vec3(0.52,0.49,0.26),vBlade.y);
        vec3 tip = mix(vec3(0.53,0.62,0.29),vec3(1.0,0.80,0.44),vBlade.y);
        vec3 bladeCol = mix(midStalk,tip,pow(clamp((h-0.14)/0.86,0.0,1.0),0.78));
        vec3 albedo = mix(sandRoot,bladeCol,smoothstep(0.0,0.30,h));
        float rootAO = mix(0.76,1.0,smoothstep(0.0,0.34,h));
        vec3 light = (0.42*uSkyColor + (0.29+0.40*vBlade.z)*uSunColor)*rootAO;
        float tipRim = smoothstep(0.36,1.0,h);
        vec3 transmission = uSunColor*vec3(1.0,0.88,0.48)
          * (h*h*(0.20+0.78*vBlade.w) + tipRim*tipRim*(0.14+0.46*vBlade.w));
        vec3 grassCol = mix(uFogColor,albedo*light+transmission,vMist);
        gl_FragColor = vec4(pow(max(grassCol, vec3(0.0)), vec3(2.2)),1.0);
      }
    `
  });
  const grass = new THREE.Mesh(meadow(), material);
  grass.name = 'Marehalm';
  scene.add(grass);
  return {
    update(time, playerPos, pointerWorldPos, sunDir, sunColor, skyColor, fogColor, fogDensity) {
      uniforms.uTime.value = time;
      uniforms.uPlayerPos.value.copy(playerPos);
      uniforms.uPointerPos.value.copy(pointerWorldPos);
      uniforms.uSunDir.value.copy(sunDir);
      uniforms.uSunColor.value.copy(sunColor);
      uniforms.uSkyColor.value.copy(skyColor);
      uniforms.uFogColor.value.copy(fogColor);
      uniforms.uFogDensity.value = fogDensity;
    }
  };
}
