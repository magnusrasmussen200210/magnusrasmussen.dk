import * as THREE from 'three';
import { getTerrainHeight } from './terrain';

type Destination = 'workshop' | 'projects' | 'loom';
type Strand = Destination | 'trunk';

export interface ThreadSystem {
  meshes: THREE.Object3D[];
  pluck(worldPoint: THREE.Vector3, strength?: number): void;
  triggerPulse(branch?: 'all' | Destination): void;
  update(dt: number, time: number, playerPos: THREE.Vector3, sunDir: THREE.Vector3,
    sunColor: THREE.Color, fogColor: THREE.Color, fogDensity: number,
    onContact?: (intensity: number) => void): void;
}

const TAU = Math.PI * 2;
const ground = (x: number, z: number, lift: number) =>
  new THREE.Vector3(x, getTerrainHeight(x, z) + lift, z);

// All four curves are parameterised outwards from the junction. This makes
// metre distances continuous across the split, including plucks on a branch.
function paths(): Record<Strand, THREE.CatmullRomCurve3> {
  const split = ground(0, 5, 0.26);
  const arch = [];
  for (let i = 0; i <= 16; i++) {
    const a = i * Math.PI / 16;
    const x = 3.75 * Math.cos(a);
    arch.push(ground(x, 16, 0.39 + 4.23 * Math.sin(a)));
  }
  return {
    trunk: new THREE.CatmullRomCurve3([
      split, ground(0.55,7,0.18), ground(1.4,9,0.24), ground(3.4,12,0.29),
      ground(3.78,14.4,0.11), ground(3.75,15.55,0.04), ...arch,
      ground(-3.75,16.56,0.04), ground(-3.7,18,0.17), ground(-3.65,20,0.31),
      ground(-3.49,22,0.12), ground(-3.35,25,0.29), ground(-3.04,27,0.16),
      ground(-2.4,30,0.29), ground(-0.74,33,0.11), ground(0,34,-0.5)
    ]),
    workshop: new THREE.CatmullRomCurve3([
      split, ground(-1.9,5.1,0.96), ground(-4.4,4.7,1.55), ground(-7.3,3.8,0.72),
      ground(-10,2.4,0.14), ground(-13.7,2.1,0.24), ground(-17.2,1.5,0.57),
      ground(-20.4,-1.7,0.22), ground(-22.2,-3.6,0.78), ground(-24.2,-4,1.46)
    ]),
    projects: new THREE.CatmullRomCurve3([
      split, ground(2.2,4.65,0.64), ground(5.5,4.2,0.92), ground(8.7,3.75,0.16),
      ground(12,4,0.32), ground(16.8,4.8,1.54), ground(20.3,3.35,0.74),
      ground(23.1,0.24,0.19), ground(26,-2.1,0.48), ground(29.5,-2,1.42)
    ]),
    loom: new THREE.CatmullRomCurve3([
      split, ground(-0.22,3.2,1.34), ground(0.48,1.1,2.38), ground(1.88,-1.1,1.64),
      ground(2.76,-4.13,0.47), ground(2.05,-6.8,0.2), ground(0.86,-9.6,0.38),
      ground(1.28,-11.8,0.89), ground(2,-13.5,1.38)
    ])
  };
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPluck, uPulse;
  uniform vec2 uContact;
  attribute float aDistance;
  varying vec3 vWorld, vNormal;
  varying vec2 vWeave;
  varying float vPulse;
  #ifdef WOOL
    attribute float aExposure;
    varying float vExposure;
  #endif

  float vibration(float origin, float age) {
    float gap = abs(aDistance-origin);
    float elapsed = age-gap/13.0;
    return step(0.0,elapsed)*sin(23.0*elapsed)*exp(-3.2*max(elapsed,0.0)-0.2*gap);
  }
  void main() {
    float travel = abs(aDistance-uPulse.x)-uPulse.y*15.0;
    vPulse = (exp(-travel*travel*2.7)+0.4*exp(-abs(travel)*0.59))*uPulse.z;
    vec3 p = position;
    vNormal = normal;
    vWeave = uv;
    #ifdef WOOL
      vWeave.x = aDistance;
      vExposure = aExposure;
    #endif
    #ifdef BRASS
      p = (instanceMatrix*vec4(position,1.0)).xyz;
      vNormal = mat3(instanceMatrix)*normal;
    #endif
    float wave = vibration(uPluck.x,uPluck.y)*uPluck.z + 0.067*vibration(uContact.x,uContact.y);
    vWorld = p + wave*vec3(0.55*cos(7.0*uTime),1.0,0.33);
    gl_Position = projectionMatrix*viewMatrix*vec4(vWorld,1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uSunDir, uSunColor, uFogColor;
  uniform float uFogDensity;
  varying vec3 vWorld, vNormal;
  varying vec2 vWeave;
  varying float vPulse;
  #ifdef WOOL
    varying float vExposure;
  #endif

  void main() {
    vec3 view = cameraPosition-vWorld;
    vec3 V = normalize(view);
    float back = max(0.0,dot(-V,uSunDir));
    vec3 color;
    float alpha = 1.0;
    #ifdef FIBRE
      color = vec3(0.43,0.019,0.012) + vec3(0.83,0.22,0.08)*uSunColor*(0.19+back*back);
      alpha = (0.22+0.18*back)*(1.0-smoothstep(8.0,32.0,length(view)));
    #else
      vec3 N = normalize(vNormal);
      vec3 H = normalize(uSunDir+V);
      float diffuse = max(dot(N,uSunDir),0.0);
      float rim = pow(1.0-clamp(dot(N,V),0.0,1.0),2.3);
      float shine = max(0.0,dot(N,H));
      #ifdef WOOL
        // Secondary twist at yarn scale. Filter the finest striations in the distance.
        float phase = vWeave.y*6.2831853+vWeave.x*1.55;
        float nap = sin(phase*17.0+1.6*sin(vWeave.x*8.0));
        float fine = sin(phase*53.0+nap*2.3)*(1.0-smoothstep(0.014,0.08,fwidth(phase)));
        float pile = 0.94+0.084*nap+0.108*fine;
        float occlusion = smoothstep(-0.65,0.64,vExposure);
        vec3 crimson = vec3(0.722,0.118,0.098);
        vec3 scarlet = vec3(1.0,0.282,0.141);
        color = crimson*vec3(1.0,0.35,0.32)*pile*(0.36+0.64*occlusion);
        color *= 0.32+uSunColor*(0.42+0.72*diffuse);
        color += uSunColor*scarlet*(0.14*pow(shine,14.0)+rim*(0.18+0.8*back*back))*pile;
      #else
        // Twin turned borders and a repeated incised herringbone.
        float y = abs(vWeave.y-0.5);
        float mark = abs(fract(18.0*vWeave.x-1.42*y)-0.5);
        float groove = 1.0-smoothstep(0.025,0.085,abs(y-0.36));
        groove += (1.0-smoothstep(0.04,0.13,mark))*(1.0-smoothstep(0.19,0.26,y));
        color = vec3(0.82,0.51,0.16)*(0.34+0.71*diffuse+0.52*rim)*(1.0-0.71*groove);
        color *= uSunColor;
        color += uSunColor*(1.6*pow(shine,58.0)+0.23*pow(shine,9.0));
      #endif
    #endif
    float clear = exp(-dot(view,view)*uFogDensity*uFogDensity);
    vec3 threadOut = pow(max(mix(uFogColor,color,clear), vec3(0.0)), vec3(2.2));
    threadOut += vPulse * vec3(1.4, 0.42, 0.06) * clear;
    gl_FragColor = vec4(threadOut,alpha);
  }
`;

function buildStrand(scene: THREE.Scene, name: Strand, curve: THREE.CatmullRomCurve3,
                     shared: Record<string, THREE.IUniform>, meshes: THREE.Object3D[]) {
  const trunk = name === 'trunk';
  const radius = trunk ? 0.385 : 0.185;
  curve.arcLengthDivisions = 1000;
  const length = curve.getLength();
  const segments = Math.ceil(length / (trunk ? 0.075 : 0.056));
  const points = curve.getSpacedPoints(segments);
  const pluck = new THREE.Vector3(0, 100, 0), pulse = new THREE.Vector3(0, 100, 0);
  const contact = new THREE.Vector2(0, 100);
  const uniforms = {
    ...shared, uPluck: { value: pluck }, uPulse: { value: pulse }, uContact: { value: contact }
  };
  function material(kind: 'WOOL' | 'BRASS' | 'FIBRE') {
    return new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader, defines: { [kind]: 1 },
      transparent: kind === 'FIBRE', depthWrite: kind !== 'FIBRE'
    });
  }
  const wool = material('WOOL');
  const fibres: number[] = [], along: number[] = [];
  const radial = new THREE.Vector3(), offset = new THREE.Vector3(), direction = new THREE.Vector3();
  const tip = new THREE.Vector3(), last = new THREE.Vector3(), side = new THREE.Vector3();
  const sides = 12;
  const pitch = trunk ? 2.67 : 1.53;
  // Sweep three overlapping plies around a common transported frame. Keeping
  // the helix in the actual vertices gives raycasts the same ridged silhouette.
  for (let ply = 0; ply < 3; ply++) {
    const tube = new THREE.TubeGeometry(curve, segments, radius * 0.57, sides);
    const pos = tube.attributes.position, normals = tube.attributes.normal;
    const distance = new Float32Array(pos.count), exposure = new Float32Array(pos.count);
    for (let i = 0; i <= segments; i++) {
      const s = i * length / segments;
      const phase = TAU * (s / pitch + ply / 3);
      const n = tube.normals[i], b = tube.binormals[i], tangent = tube.tangents[i];
      radial.copy(n).multiplyScalar(Math.cos(phase)).addScaledVector(b, Math.sin(phase));
      offset.copy(radial).multiplyScalar(radius * 0.45);
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        direction.fromBufferAttribute(normals, k);
        exposure[k] = direction.dot(radial);
        distance[k] = s;
        const twist = TAU / pitch * direction.dot(tip.crossVectors(tangent, offset));
        direction.addScaledVector(tangent, -twist).normalize();
        normals.setXYZ(k, direction.x, direction.y, direction.z);
        pos.setXYZ(k, pos.getX(k)+offset.x, pos.getY(k)+offset.y, pos.getZ(k)+offset.z);
      }
      // Short irregular arcs of flyaway wool on the exposed side of each ply.
      const count = trunk ? 5 : 2;
      for (let h = 0; h < count; h++) {
        const a = phase + (Math.random()-0.5)*2.5;
        direction.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
        const start = (Math.random()-0.5)*0.075;
        const reach = radius*(0.24+Math.random()*0.62);
        const lift = radius*(0.086+Math.random()**3*0.27);
        const curl = (Math.random()-0.5)*radius*0.49;
        side.crossVectors(direction,tangent);
        for (let k = 0; k <= 5; k++) {
          const t = k/5, arch = Math.sin(t*Math.PI);
          tip.copy(points[i]).add(offset).addScaledVector(direction,radius*0.54+lift*arch)
            .addScaledVector(tangent,start+reach*t).addScaledVector(side,curl*t*arch);
          if (k) {
            fibres.push(last.x,last.y,last.z,tip.x,tip.y,tip.z);
            along.push(s,s);
          }
          last.copy(tip);
        }
      }
    }
    tube.setAttribute('aDistance', new THREE.BufferAttribute(distance,1));
    tube.setAttribute('aExposure', new THREE.BufferAttribute(exposure,1));
    const mesh = new THREE.Mesh(tube, wool);
    mesh.castShadow = true;
    mesh.name = `Thread · ${name} · ${ply+1}`;
    scene.add(mesh);
    meshes.push(mesh);
  }
  const fuzz = new THREE.BufferGeometry();
  fuzz.setAttribute('position', new THREE.Float32BufferAttribute(fibres,3));
  fuzz.setAttribute('aDistance', new THREE.Float32BufferAttribute(along,1));
  scene.add(new THREE.LineSegments(fuzz, material('FIBRE')));

  const locations = trunk ? [0.85, 6.1, length-6.15, length-13.2] : [2.4, length*0.53, length-2];
  const r = radius * 1.035;
  const band = new THREE.CylinderGeometry(r,r,radius*0.64,36);
  band.setAttribute('aDistance', new THREE.InstancedBufferAttribute(new Float32Array(locations),1));
  const collars = new THREE.InstancedMesh(band, material('BRASS'), locations.length);
  const dummy = new THREE.Object3D(), up = new THREE.Vector3(0,1,0);
  locations.forEach((s,i) => {
    curve.getPointAt(s/length,dummy.position);
    dummy.quaternion.setFromUnitVectors(up,curve.getTangentAt(s/length));
    dummy.updateMatrix();
    collars.setMatrixAt(i,dummy.matrix);
  });
  scene.add(collars);
  meshes.push(collars);
  return { name, points, length, segments, pulse, pluck, contact };
}

function sandBurst(scene: THREE.Scene, sun: THREE.Color) {
  const geo = new THREE.BufferGeometry();
  const velocity = new Float32Array(42*3);
  for (let i = 0; i < velocity.length; i += 3) {
    const angle = Math.random()*TAU, speed = 0.4+Math.random()*1.7;
    velocity[i] = Math.cos(angle)*speed;
    velocity[i+1] = 0.75+Math.random()*2.15;
    velocity[i+2] = Math.sin(angle)*speed;
  }
  geo.setAttribute('position',new THREE.BufferAttribute(velocity,3));
  const age = { value: 1 };
  const grains = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { uAge: age, uSun: { value: sun } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uAge;
      void main() {
        vec3 p = position*uAge;
        p.y -= 4.905*uAge*uAge;
        vec4 mv = modelViewMatrix*vec4(p,1.0);
        gl_Position = projectionMatrix*mv;
        gl_PointSize = clamp(24.0/max(0.1,-mv.z),1.0,4.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      uniform float uAge;
      void main() {
        float disk = 1.0-smoothstep(0.18,0.5,length(gl_PointCoord-0.5));
        gl_FragColor = vec4(pow(max(uSun*vec3(1.0,0.84,0.65), vec3(0.0)), vec3(2.2)),disk*(1.0-smoothstep(0.22,0.6,uAge)));
      }
    `
  }));
  grains.visible = false;
  scene.add(grains);
  return {
    fire(point: THREE.Vector3) {
      grains.position.copy(point);
      grains.visible = true;
      age.value = 0;
    },
    tick(dt: number) {
      age.value += dt;
      grains.visible = age.value < 0.6;
    }
  };
}

export function createThread(scene: THREE.Scene): ThreadSystem {
  const meshes: THREE.Object3D[] = [];
  const uniforms = {
    uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() }, uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0.0085 }
  };
  const curves = paths();
  const strands = (Object.keys(curves) as Strand[]).map(name =>
    buildStrand(scene, name, curves[name], uniforms, meshes));
  const sand = sandBurst(scene, uniforms.uSunColor.value);
  const feet = new THREE.Vector3();
  const prevPlayerPos = new THREE.Vector3();
  let hasPrevPos = false;
  let touching = false;
  let contactCooldown = 0;
  function nearest(point: THREE.Vector3) {
    let strand = strands[0], s = 0, distanceSq = Infinity;
    for (const candidate of strands) {
      for (let i = 0; i <= candidate.segments; i++) {
        const d = candidate.points[i].distanceToSquared(point);
        if (d < distanceSq) {
          distanceSq = d;
          strand = candidate;
          s = i * candidate.length / candidate.segments;
        }
      }
    }
    return { strand, s, distanceSq };
  }

  return {
    meshes,
    pluck(worldPoint, strength = 1) {
      const hit = nearest(worldPoint);
      const power = THREE.MathUtils.clamp(strength,0,2);
      hit.strand.pluck.set(hit.s,0,0.26*power);
      // A negative origin delays the fronts on other strands by the travel
      // time from the actual impact back to the junction.
      for (const strand of strands) {
        strand.pulse.set(strand === hit.strand ? hit.s : -hit.s, 0, power);
      }
      sand.fire(worldPoint);
    },
    triggerPulse(branch = 'all') {
      for (const strand of strands) {
        if (branch === 'all' || strand.name === branch) strand.pulse.set(0,0,1);
      }
    },
    update(dt, time, playerPos, sunDir, sunColor, fogColor, fogDensity, onContact) {
      uniforms.uTime.value = time;
      uniforms.uSunDir.value.copy(sunDir);
      uniforms.uSunColor.value.copy(sunColor);
      uniforms.uFogColor.value.copy(fogColor);
      uniforms.uFogDensity.value = fogDensity;
      for (const strand of strands) {
        strand.pluck.y += dt;
        strand.contact.y += dt;
        strand.pulse.y += dt;
      }
      sand.tick(dt);

      let speed = 0;
      if (hasPrevPos && dt > 0.0001) {
        speed = playerPos.distanceTo(prevPlayerPos) / dt;
      }
      prevPlayerPos.copy(playerPos);
      hasPrevPos = true;
      contactCooldown = Math.max(0, contactCooldown - Math.max(dt, 0));

      feet.copy(playerPos);
      feet.y += 0.34;
      const hit = nearest(feet);
      const range = hit.strand.name === 'trunk' ? 0.71 : 0.53;
      if (!touching && hit.distanceSq < range*range) {
        hit.strand.contact.set(hit.s,0);
        touching = true;
        if (contactCooldown <= 0) {
          const intensity = THREE.MathUtils.clamp(0.35 + speed * 0.14, 0.35, 1.0);
          contactCooldown = 0.65;
          onContact?.(intensity);
          if (speed > 2.8) {
            sand.fire(feet);
          }
        }
      } else if (hit.distanceSq > (range+0.16)**2) {
        touching = false;
      }
    }
  };
}
