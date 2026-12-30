import * as THREE from 'three';
import { WORLD_HALF_EXTENT } from './terrain';

/** Where marram grass grows, from 0 (bare sand) to 1 (dense). Read by the grass and tinted into the sand. */

const MASK_SIZE = 512;

// The trunk runs up the west leg of the arch, then down its east leg.
const route = [[0, 34], [-2.4, 30], [-3.35, 25], [-3.65, 20], [-3.75, 16],
               [3.75, 16], [3.4, 12], [1.4, 9], [0, 5]];

/** Metres to the nearest path, thread or building; negative inside one. */
function pathClearance(x: number, z: number): number {
  let clearance = Math.min(
    Math.hypot(x + 28, z + 4) - 7,
    Math.hypot(x - 30, z + 2) - 7,
    Math.hypot(x - 2, z + 14) - 7.5
  );
  if (z < 2 || z > 37 || Math.abs(x) > 7) return clearance;
  if (z > 13 && z < 29) clearance = Math.min(clearance, Math.abs(x) - 1.65 - 0.4 * Math.sin(z));
  for (let i = 1; i < route.length; i++) {
    const [a, b] = route[i - 1], dx = route[i][0] - a, dz = route[i][1] - b;
    const t = THREE.MathUtils.clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz), 0, 1);
    clearance = Math.min(clearance, Math.hypot(x - a - t * dx, z - b - t * dz) - 0.76);
  }
  return clearance;
}

export function createMeadowMask(): THREE.DataTexture {
  const data = new Uint8Array(MASK_SIZE * MASK_SIZE);
  const cell = (WORLD_HALF_EXTENT * 2) / MASK_SIZE;
  const { smoothstep } = THREE.MathUtils;
  for (let j = 0; j < MASK_SIZE; j++) {
    const z = (j + 0.5) * cell - WORLD_HALF_EXTENT;
    for (let i = 0; i < MASK_SIZE; i++) {
      const x = (i + 0.5) * cell - WORLD_HALF_EXTENT;
      // Broad stands with wind-blown sand openings between them
      const stands = Math.sin(x * 0.21 + z * 0.13 + 1.4 * Math.sin(z * 0.11)) + Math.cos(z * 0.27 - x * 0.09 + Math.sin(x * 0.17));
      const tufts = Math.sin(x * 0.83 + z * 0.51) * Math.cos(z * 0.97 - x * 0.36);
      const density = smoothstep(stands + tufts * 0.75, -1.75, 0.0);
      data[j * MASK_SIZE + i] = 255 * density * smoothstep(pathClearance(x, z), 0, 0.9);
    }
  }
  const texture = new THREE.DataTexture(data, MASK_SIZE, MASK_SIZE, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
