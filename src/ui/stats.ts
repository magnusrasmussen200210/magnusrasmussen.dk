/** Hidden on-screen performance readout for testing on borrowed phones: add ?stats to the URL. */

export interface StatsInfo {
  quality: string;
  dpr: number;
  /** Measured cost of one full frame in ms, or null when it wasn't measured. */
  frameCost: number | null;
  /** Most frames per second the browser hands out right now. */
  frameCap: number;
}

export interface StatsReadout {
  update(frameSec: number, info: () => StatsInfo): void;
}

export function createStatsReadout(gl: WebGLRenderingContext | WebGL2RenderingContext): StatsReadout | null {
  if (!new URLSearchParams(window.location.search).has('stats')) return null;

  const el = document.createElement('div');
  el.className = 'rt-stats';
  document.body.appendChild(el);

  const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gpuInfo ? String(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)) : 'unknown GPU';
  let frames: number[] = [];
  let elapsed = 0;

  return {
    update(frameSec, info) {
      frames.push(frameSec);
      elapsed += frameSec;
      if (elapsed < 1) return;
      const worst = Math.max(...frames) * 1000;
      const { quality, dpr, frameCost, frameCap } = info();
      el.textContent =
        `${Math.round(frames.length / elapsed)} of ${frameCap} fps · worst ${Math.round(worst)} ms\n` +
        `${quality} · res ${dpr} · cost ${frameCost === null ? '–' : `${frameCost.toFixed(1)} ms`}\n` +
        `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio} · ${gpu}`;
      frames = [];
      elapsed = 0;
    }
  };
}
