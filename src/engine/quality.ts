/**
 * Graphics quality: visitors pick Auto, High or Light, and Auto resolves to one of two levels.
 * Light drops shadows, bloom and see-through glass, and renders at a lower resolution.
 */

export type QualityMode = 'auto' | 'high' | 'light';
export type QualityLevel = 'high' | 'light';

const STORAGE_KEY = 'rt-quality';
/** Give a device that was judged slow a fresh chance now and then. */
const RETEST_AFTER_MS = 14 * 24 * 60 * 60 * 1000;

interface StoredQuality {
  mode: QualityMode;
  /** When Auto last found this device too slow for High. */
  slowSince: number | null;
}

function isMode(value: unknown): value is QualityMode {
  return value === 'auto' || value === 'high' || value === 'light';
}

function read(): StoredQuality {
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    return {
      mode: isMode(raw.mode) ? raw.mode : 'auto',
      slowSince: typeof raw.slowSince === 'number' ? raw.slowSince : null
    };
  } catch {
    return { mode: 'auto', slowSince: null };
  }
}

function write(stored: StoredQuality): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Private browsing: the choice just lasts for this visit
  }
}

export interface QualitySettings {
  readonly mode: QualityMode;
  readonly level: QualityLevel;
  setMode(mode: QualityMode): void;
  /** Auto found High too slow here; start on Light next time too. */
  markSlow(): void;
}

export function createQualitySettings(): QualitySettings {
  const stored = read();
  // ?quality=light previews a level without changing the visitor's saved choice
  const preview = new URLSearchParams(window.location.search).get('quality');
  let persist = true;
  if (isMode(preview)) {
    stored.mode = preview;
    persist = false;
  }
  if (stored.slowSince !== null && Date.now() - stored.slowSince > RETEST_AFTER_MS) {
    stored.slowSince = null;
  }

  return {
    get mode() {
      return stored.mode;
    },
    get level() {
      if (stored.mode !== 'auto') return stored.mode;
      return stored.slowSince === null ? 'high' : 'light';
    },
    setMode(mode) {
      stored.mode = mode;
      persist = true;
      write(stored);
    },
    markSlow() {
      stored.slowSince = Date.now();
      if (persist) write(stored);
    }
  };
}
