import * as THREE from 'three';
import { getTerrainHeight, getTerrainNormal } from './terrain';
import type { MagnusController } from './magnusCharacter';

export interface ContactShadow {
  setEnabled(enabled: boolean): void;
  update(magnus: MagnusController): void;
}

/** A soft blob under Magnus that keeps him grounded when real shadows are off. */
export function createContactShadow(scene: THREE.Scene): ContactShadow {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { uOpacity: { value: 0.62 } },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vPos;
      void main() {
        float fade = 1.0 - smoothstep(0.1, 1.0, length(vPos));
        gl_FragColor = vec4(0.05, 0.035, 0.045, fade * uOpacity);
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 28), material);
  mesh.name = 'Contact shadow';
  mesh.visible = false;
  mesh.raycast = () => {};
  scene.add(mesh);

  const normal = new THREE.Vector3();
  const facing = new THREE.Vector3(0, 0, 1);
  const tilt = new THREE.Quaternion();
  const spin = new THREE.Quaternion();

  return {
    setEnabled(enabled) {
      mesh.visible = enabled;
    },
    update(magnus) {
      if (!mesh.visible) return;
      const { x, y, z } = magnus.position;
      const ground = magnus.airborne ? getTerrainHeight(x, z) : y;
      const lift = Math.max(0, y - ground);
      mesh.position.set(x, ground + 0.03, z);

      tilt.setFromUnitVectors(facing, getTerrainNormal(x, z, normal));
      spin.setFromAxisAngle(facing, magnus.heading);
      mesh.quaternion.copy(tilt).multiply(spin);

      const grow = 1 + lift * 0.35;
      if (magnus.isRidingBike) mesh.scale.set(0.42 * grow, 1.05 * grow, 1);
      else mesh.scale.setScalar(0.52 * grow);
      material.uniforms.uOpacity.value = 0.62 / (1 + lift * 1.6);
    }
  };
}
