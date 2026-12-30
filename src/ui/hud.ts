import type {
  CompiledWorkflow,
  ExecutionMode,
  InteractiveHotspot,
  LandmarkId,
  LoomPacketEvent,
  TimeOfDayPreset,
  TimeTrialState,
  WorkflowSampleRecord
} from '../types';
import { LANDMARKS, MAGNUS_PROFILE, PROCESS_PRESETS } from '../data/magnusData';
import { recalculateMetrics } from '../engine/processCompiler';
import type { QualityLevel, QualityMode } from '../engine/quality';

export type SecretId = 'tie' | 'thread' | 'stitch' | 'tt' | 'radio' | 'spools';

export interface HudCallbacks {
  onFastTravel: (id: LandmarkId) => void;
  onToggleBike: () => void;
  onCycleTimeOfDay: () => void;
  onToggleSound: () => void;
  onCompileProcess: (prompt: string) => CompiledWorkflow;
  onUpdateWorkflow: (workflow: CompiledWorkflow) => void;
  onResetLoom: () => void;
  onHotspotAction: (actionId: NonNullable<InteractiveHotspot['actionId']>) => void;
  onCloseHotspot: () => void;
  onLoomOpenChange: (open: boolean) => void;
  onJoystickMove: (forward: number, right: number) => void;
  onHoverLoomNode?: (index: number | null) => void;
  onResolveException?: (recordId: string, decision: 'approve' | 'reject') => void;
  onShareLoomUrl?: (workflow: CompiledWorkflow) => string;
  onTriggerLoomBurst?: () => void;
  onMasterProject?: (projectId: string) => void;
  onTogglePhotoMode?: () => void;
  onCaptureWallpaper?: () => void;
  onToggleMusic?: () => void;
  onToggleLoomPreview?: (showChaos: boolean) => void;
  onToggleMapMode?: () => void;
  onCycleWeather?: () => void;
  onSetQuality?: (mode: QualityMode) => void;
}

export interface HudController {
  setActiveLandmark: (id: LandmarkId) => void;
  setHotspot: (hotspot: InteractiveHotspot | null) => void;
  setBikeState: (riding: boolean, watts: number, speedKmh: number) => void;
  setRunningState: (running: boolean, speedKmh: number) => void;
  setTimeOfDayLabel: (preset: TimeOfDayPreset) => void;
  setSoundState: (enabled: boolean) => void;
  openLoomStudio: (workflow?: CompiledWorkflow) => void;
  closeLoomStudio: () => void;
  isLoomOpen: () => boolean;
  syncWorkflow: (workflow: CompiledWorkflow) => void;
  openCvModal: () => void;
  openNoteModal: () => void;
  openGuideModal: () => void;
  hideControlHint: () => void;
  dismissLoader: () => void;
  showToast: (msg: string) => void;
  setProximityPrompt: (label: string | null, keyHint?: string) => void;
  setDiscoveryProgress: (found: number, total: number) => void;
  setSpoolProgress: (collected: number, total: number) => void;
  pushLoomPacketEvent: (ev: LoomPacketEvent) => void;
  setTimeTrialState: (state: TimeTrialState, watts: number) => void;
  setFocusReticle: (reticle: { x: number; y: number; label: string; hint: string } | null) => void;
  setLoomBurstState: (active: boolean) => void;
  setPhotoMode: (active: boolean) => void;
  showAirtime: (seconds: number) => void;
  unlockSecret: (secretId: SecretId) => void;
  setMapMode: (active: boolean) => void;
  setWeatherLabel: (mode: 'clear' | 'rain' | 'fog') => void;
  setQuality: (mode: QualityMode, level: QualityLevel) => void;
}

interface AuditTickerItem {
  traceId: string;
  type: LoomPacketEvent['type'];
  record: WorkflowSampleRecord;
  latencyMs: number;
  ref: string;
  entity: string;
  detail: string;
  confidencePct: number;
}

const TIME_LABELS: Record<TimeOfDayPreset, string> = {
  golden: 'Golden Hour',
  morning: 'Morning Mist',
  twilight: 'Nordic Twilight'
};

const WEATHER_LABELS: Record<'clear' | 'rain' | 'fog', string> = {
  clear: 'Clear',
  rain: 'Passing Rain',
  fog: 'Sea Fog'
};

const VOLUME_STEPS = [
  { value: 250, label: '250' },
  { value: 1000, label: '1k' },
  { value: 5000, label: '5k' },
  { value: 20000, label: '20k' }
];

const MODE_LABELS: Record<ExecutionMode, string> = {
  llm: 'LLM',
  deterministic: 'RULES',
  hybrid: 'HYBRID'
};

interface SecretSpec {
  id: SecretId;
  title: string;
  hint: string;
}

const SECRETS_MANIFEST: readonly SecretSpec[] = [
  {
    id: 'tie',
    title: 'Green Glitter Tie',
    hint: 'Find and equip Magnus’s signature tie inside The Workshop'
  },
  {
    id: 'thread',
    title: 'Pluck the Red Thread',
    hint: 'Click or strum the taut crimson wool thread across the dunes'
  },
  {
    id: 'stitch',
    title: 'Stitch the North Sea',
    hint: 'Trace the red thread down into the shoreline surf'
  },
  {
    id: 'tt',
    title: 'Red Thread TT',
    hint: 'Mount the S-Works Shiv (B) and clear the coastal time-trial gates'
  },
  {
    id: 'radio',
    title: 'Workshop Coastal Radio',
    hint: 'Wake the generative Nordic felt-piano ambient synth'
  },
  {
    id: 'spools',
    title: 'Master Weaver',
    hint: 'Collect all 5 Brass Thread Spools hidden across the dunes'
  }
];

interface GuideControlSpec {
  keys: string;
  desc: string;
}

const GUIDE_CONTROLS: readonly GuideControlSpec[] = [
  { keys: '↑←↓→ / Click', desc: 'Walk dunes or click terrain to glide smoothly (WASD also works)' },
  { keys: 'Auto-Run 2:56', desc: 'Sustained stride shifts into marathon cadence' },
  { keys: 'B · S-Works Shiv', desc: 'Mount TT bike, rail dunes & launch airtime jumps' },
  { keys: 'Space · Jump / Bunny-Hop', desc: 'Hop over dunes on foot or pop airtime on the Shiv' },
  { keys: 'E · Inspect', desc: 'Open nearby artifacts, projects & architecture labs' },
  { keys: 'T · Time of Day', desc: 'Cycle Golden Hour, Morning Mist & Twilight' },
  { keys: "Tab · Bird's-Eye Map", desc: 'Ascend to architectural overview & click any dune' },
  { keys: 'R · Coastal Weather', desc: 'Cycle Clear sky, Passing Rain & North Sea Fog' },
  { keys: 'P · Photo Mode', desc: 'Hide all HUD chrome & save clean PNG wallpapers' },
  { keys: 'M · Audio', desc: 'Toggle North Sea surf, wind & acoustic soundscape' }
];

function computeBeforeAfterHours(wf: CompiledWorkflow): {
  manualHrs: number;
  automatedHrs: number;
  autoBarPct: number;
  savedPct: number;
} {
  const effectiveSavingsFraction = Math.max(
    0.35,
    Math.min(0.95, wf.straightThroughRate * 0.94 + (1 - wf.straightThroughRate) * 0.48)
  );
  const manualHrs = Math.max(
    wf.hoursSavedPerWeek + 0.3,
    Math.round((wf.hoursSavedPerWeek / effectiveSavingsFraction) * 10) / 10
  );
  const automatedHrs = Math.max(0.2, Math.round((manualHrs - wf.hoursSavedPerWeek) * 10) / 10);
  const autoBarPct = Math.max(6, Math.min(92, (automatedHrs / manualHrs) * 100));
  const savedPct = Math.max(1, Math.min(96, Math.round((wf.hoursSavedPerWeek / manualHrs) * 100)));
  return { manualHrs, automatedHrs, autoBarPct, savedPct };
}

function summarizeGuardrail(ruleSummary: string): string {
  const clean = ruleSummary.trim();
  const primary = clean.split(';')[0].trim();
  const candidate = primary.length >= 16 ? primary : clean;
  return candidate.length > 46 ? `${candidate.slice(0, 45).trimEnd()}…` : candidate;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTimer(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped - mins * 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${mins}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function formatVolumeShort(vol: number): string {
  if (vol >= 1000) {
    const k = vol / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return String(vol);
}

function formatRunPace(speedKmh: number): string {
  if (!Number.isFinite(speedKmh) || speedKmh <= 2) return '4:10 /KM';
  // Map snappy dune traversal scale (~31 km/h cruise, ~35 km/h sprint) to authentic 2:56 marathon pace (~4:10 /km)
  const marathonKmh = Math.max(8, speedKmh * 0.465);
  const totalSec = Math.round(3600 / marathonKmh);
  const clamped = Math.max(210, Math.min(480, totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')} /KM`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function deriveTraceChecks(item: AuditTickerItem): Array<{ text: string; warn: boolean }> {
  const rawChecks = item.record.checks?.map((c) => c.trim()).filter(Boolean);
  if (rawChecks && rawChecks.length > 0) {
    return rawChecks.map((raw) => {
      const explicitWarn = /^[✗✕!⚠]/.test(raw);
      const text = raw.replace(/^[✓✔✗✕!⚠]\s*/, '');
      const warn = explicitWarn || /\b(fail|failed|hold|mismatch|below|exceed|flag|blocked|missing)\b/i.test(text);
      return { text, warn };
    });
  }

  const ruleParts = item.record.ruleApplied
    .split(/[;·|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const checks: Array<{ text: string; warn: boolean }> =
    ruleParts.length > 0
      ? ruleParts.map((text) => ({ text, warn: false }))
      : [{ text: 'Deterministic rule policy evaluated', warn: false }];

  if (checks.length < 2) {
    checks.push({ text: `Typed schema contract valid (${item.record.ref})`, warn: false });
  }
  checks.push(
    item.type === 'held'
      ? { text: `Confidence ${item.confidencePct}% routed to Review Gate`, warn: true }
      : { text: `Confidence ${item.confidencePct}% PASS`, warn: false }
  );
  return checks;
}

function buildArchitectureMarkdown(wf: CompiledWorkflow): string {
  const threshPct = Math.round(wf.confidenceThreshold * 100);
  const stpPct = Math.round(wf.straightThroughRate * 100);
  const nodeLines = wf.nodes
    .map(
      (n, idx) =>
        `${idx + 1}. **${n.title}** (\`${MODE_LABELS[n.mode]}\` · ${n.humanInLoop ? 'Human Gate' : 'Autonomous'} · ${n.latencyMs}ms) — *${n.engine}*\n   - ${n.ruleSummary}`
    )
    .join('\n');

  return [
    `# ${wf.title}`,
    `**Domain:** ${wf.domain}  `,
    `**Source Process:** "${wf.prompt}"`,
    '',
    '## Projected Unit Economics & Impact',
    `- **Monthly Volume:** ${wf.monthlyVolume.toLocaleString()} records/mo`,
    `- **Hours Saved:** ~${wf.hoursSavedPerWeek.toFixed(1)} hrs/wk`,
    `- **Straight-Through Rate:** ${stpPct}% (Confidence threshold: ${threshPct}%)`,
    `- **Error Reduction:** -${wf.errorReductionPct}%`,
    `- **Cycle Time:** ${wf.cycleTimeSeconds.toFixed(2)}s`,
    `- **Estimated AI Run Cost:** ~$${wf.monthlyRunCostUsd}/mo (${wf.costBreakdown})`,
    '',
    '## 5-Stage Architecture',
    nodeLines,
    '',
    '## Architectural Principle',
    `> "${wf.magnusNote}"`,
    '',
    `**Production Proof:** ${wf.magnusProof.headline}  `,
    `**Stack:** ${wf.stack.join(' · ')}  `,
    `**Contact:** ${MAGNUS_PROFILE.fullName} · ${MAGNUS_PROFILE.email} · https://magnusrasmussen.dk`
  ].join('\n');
}

function buildDefaultShareUrl(wf: CompiledWorkflow): string {
  const url = new URL(window.location.href);
  url.searchParams.set('loom', wf.prompt.slice(0, 260));
  url.searchParams.set('vol', String(wf.monthlyVolume));
  url.searchParams.set('conf', String(Math.round(wf.confidenceThreshold * 100)));
  return url.toString();
}

function buildMailtoHref(wf: CompiledWorkflow): string {
  const subject = `Building with Magnus — ${wf.title}`;
  const stpPct = Math.round(wf.straightThroughRate * 100);
  const nodeLines = wf.nodes
    .map(
      (n, idx) =>
        `  0${idx + 1}. ${n.title} [${MODE_LABELS[n.mode]} · ${n.humanInLoop ? 'Human Gate' : 'Auto'} · ${n.latencyMs}ms] — ${n.engine}`
    )
    .join('\n');

  const body = [
    'Hi Magnus,',
    '',
    'I ran our process through The Loom on magnusrasmussen.dk and would love to discuss building a production version:',
    '',
    `Process: "${wf.prompt}"`,
    `Compiled Architecture: ${wf.title} (${wf.domain})`,
    `Volume: ${wf.monthlyVolume.toLocaleString()}/mo · Straight-Through: ${stpPct}% · Threshold: ${Math.round(wf.confidenceThreshold * 100)}%`,
    `Projected Impact: ~${wf.hoursSavedPerWeek.toFixed(1)} hrs/wk saved · -${wf.errorReductionPct}% errors · ~$${wf.monthlyRunCostUsd}/mo (${wf.costBreakdown})`,
    '',
    '5-Stage Pipeline:',
    nodeLines,
    '',
    'Best,'
  ].join('\n');

  return `mailto:${MAGNUS_PROFILE.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function createHud(root: HTMLElement, callbacks: HudCallbacks): HudController {
  let currentLandmark: LandmarkId = 'overlook';
  let currentHotspot: InteractiveHotspot | null = null;
  let currentWorkflow: CompiledWorkflow | null = null;
  let loomOpen = false;
  let composerExpanded = true;
  let cvOpen = false;
  let noteOpen = false;
  let guideOpen = false;
  let photoMode = false;
  let mapMode = false;
  let loomPreviewChaos = false;
  let ttActive = false;
  let bikeRiding = false;
  let runningStride = false;
  let loomBurstActive = false;
  let lastReticleLabel = '';
  let lastReticleHint = '';
  let toastTimer: number | null = null;
  let airtimeTimer: number | null = null;
  let controlHintDismissed = false;

  // Discovered hidden secrets & mastered architecture mini-challenges
  const unlockedSecrets = new Set<SecretId>();
  const masteredProjects = new Set<string>();

  // Live audit stream, trace inspector & pending exception queue state
  const pendingExceptions = new Map<string, WorkflowSampleRecord>();
  let auditTicker: AuditTickerItem[] = [];
  let selectedTrace: AuditTickerItem | null = null;
  let traceSeq = 0;

  root.innerHTML = `
    <!-- Floating Micro-Toast -->
    <div class="rt-toast" id="rt-toast" role="status" aria-live="polite">
      <span class="rt-toast-dot"></span>
      <span class="rt-toast-text" id="rt-toast-text"></span>
    </div>

    <!-- Floating Golden Airtime Telemetry Flash (S-Works Shiv Dune Jumps) -->
    <div class="rt-airtime-flash" id="rt-airtime-flash" role="status" aria-live="polite" aria-hidden="true">
      <span class="rt-airtime-diamond" aria-hidden="true"></span>
      <span class="rt-mono rt-airtime-text" id="rt-airtime-text">AIRTIME &middot; 0.00s</span>
    </div>

    <!-- Whisper-Minimal Bottom-Center Photo Mode Bar (Visible ONLY in Photo Mode) -->
    <div class="rt-photo-bar" id="rt-photo-bar" aria-hidden="true">
      <button type="button" class="rt-photo-shutter" id="rt-photo-capture" title="Capture clean PNG wallpaper">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
          <circle cx="12" cy="13" r="4"></circle>
        </svg>
        <span>Save Wallpaper (.png)</span>
      </button>
      <button type="button" class="rt-photo-exit" id="rt-photo-exit" title="Exit Photo Mode (P)">
        <span class="rt-mono">Exit Photo Mode (P)</span>
      </button>
    </div>

    <!-- 3D-Projected Brass Focus Reticle (Igloo-grade single target diamond + micro-label) -->
    <div class="rt-focus-reticle" id="rt-focus-reticle" aria-hidden="true">
      <div class="rt-focus-diamond">
        <span class="rt-focus-diamond-core"></span>
      </div>
      <div class="rt-focus-tag">
        <span class="rt-focus-label" id="rt-focus-label"></span>
        <span class="rt-mono rt-focus-hint" id="rt-focus-hint"></span>
      </div>
    </div>

    <!-- Top-Center Bird's-Eye Architectural Overview Pill (Visible ONLY in Map Mode) -->
    <div class="rt-map-pill" id="rt-map-pill" role="status" aria-live="polite" aria-hidden="true">
      <span class="rt-map-dot" aria-hidden="true"></span>
      <span class="rt-mono rt-map-title">ARCHITECTURAL OVERVIEW</span>
      <span class="rt-map-sep" aria-hidden="true">&middot;</span>
      <span class="rt-map-hint">Click any dune or pin to swoop down</span>
      <span class="rt-map-sep" aria-hidden="true">&middot;</span>
      <span class="rt-mono rt-map-exit">Tab to exit</span>
    </div>

    <!-- Top-Center Time Trial Split Pill (Visible ONLY during active Shiv TT run) -->
    <div class="rt-tt-pill" id="rt-tt-pill" aria-live="off" aria-hidden="true">
      <span class="rt-tt-dot"></span>
      <span class="rt-mono rt-tt-title">RED THREAD TT</span>
      <span class="rt-tt-sep"></span>
      <span class="rt-mono rt-tt-time" id="rt-tt-time">0:00.00</span>
      <span class="rt-tt-sep"></span>
      <span class="rt-mono rt-tt-gate" id="rt-tt-gate">GATE 0/5</span>
      <span class="rt-tt-sep"></span>
      <span class="rt-mono rt-tt-watts" id="rt-tt-watts">0W</span>
      <span class="rt-mono rt-tt-delta" id="rt-tt-delta" hidden></span>
    </div>

    <!-- Top Navigation Bar -->
    <header class="rt-topbar">
      <div class="rt-brand">
        <button class="rt-brand-home" id="rt-brand-home" type="button" title="Return to The Thread Overlook">
          <span class="rt-brand-dot"></span>
          <span class="rt-brand-text">
            <span class="rt-brand-name">MAGNUS RASMUSSEN</span>
            <span class="rt-brand-role">AI Integration &amp; Finance Systems</span>
          </span>
        </button>
        <button class="rt-pill rt-pill-subtle" id="rt-btn-cv" type="button">About · CV</button>
        <a
          class="rt-pill rt-pill-learn"
          id="rt-btn-learn"
          href="${MAGNUS_PROFILE.learnUrl}"
          target="_blank"
          rel="noopener noreferrer"
          title="Go to Magnus's AI Learning Games at learn.magnusrasmussen.dk"
        >
          <span>Learn Games</span>
          <span class="rt-learn-arrow" aria-hidden="true">&nearr;</span>
        </a>
      </div>

      <div class="rt-whisper-controls">
        <button class="rt-pill rt-pill-subtle" id="rt-btn-note" type="button">A note from Magnus</button>
        <button class="rt-pill rt-pill-accent" id="rt-btn-loom" type="button">
          <span class="rt-pulse-dot"></span>
          <span>Test Your Process</span>
        </button>

        <div class="rt-icon-group">
          <button class="rt-pill rt-icon-pill" id="rt-btn-bike" type="button" title="Mount / Dismount S-Works Shiv (B)">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="5.5" cy="16.5" r="3.5"></circle>
              <circle cx="18.5" cy="16.5" r="3.5"></circle>
              <path d="M5.5 16.5L10.5 9.5h4.5l3.5 7M10.5 9.5L8.5 6.5h2.5M14 9.5l-2.5 7"></path>
            </svg>
            <span class="rt-mono" id="rt-bike-label">SHIV · B</span>
          </button>

          <button class="rt-pill rt-icon-pill" id="rt-btn-time" type="button" title="Cycle Nordic Lighting (T)">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4"></circle>
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path>
            </svg>
            <span class="rt-mono" id="rt-time-label">Golden Hour</span>
          </button>

          <button class="rt-pill rt-icon-pill" id="rt-btn-sound" type="button" title="Toggle Coastal Soundscape (M)" aria-pressed="false">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M11 5L6 9H2v6h4l5 4V5z"></path>
              <path class="rt-sound-wave" d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"></path>
            </svg>
            <span class="rt-mono" id="rt-sound-label">MUTE</span>
          </button>

          <button class="rt-pill rt-icon-pill rt-guide-btn" id="rt-btn-guide" type="button" title="Field Guide &amp; Secrets (?)" aria-label="Field Guide &amp; Secrets">
            <span class="rt-mono">?</span>
          </button>
        </div>
      </div>
    </header>

    <!-- The Loom Live Workflow Studio Drawer (Left Console) -->
    <aside class="rt-loom-drawer" id="rt-loom-drawer" aria-hidden="true">
      <div class="rt-loom-header">
        <div>
          <div class="rt-kicker">THE LOOM · LIVE PROCESS ENGINE</div>
          <h2 class="rt-serif-heading">Compile a Boring Process</h2>
        </div>
        <div class="rt-loom-header-actions">
          <button class="rt-text-btn" id="rt-loom-reset" type="button" hidden>Reset</button>
          <button class="rt-close-btn" id="rt-loom-close" type="button" aria-label="Close Loom Studio">&times;</button>
        </div>
      </div>

      <div class="rt-loom-body">
        <!-- 1-Line Collapsed Prompt Summary Bar (Shown once compiled) -->
        <div class="rt-loom-summary-bar" id="rt-loom-summary-bar" hidden>
          <span class="rt-loom-summary-text" id="rt-loom-summary-text"></span>
          <button type="button" class="rt-mini-btn" id="rt-loom-edit-prompt">Edit</button>
        </div>

        <!-- Expandable Prompt Composer -->
        <div class="rt-loom-composer" id="rt-loom-composer">
          <label class="rt-sr-only" for="rt-loom-input">Describe a repetitive business process</label>
          <textarea
            id="rt-loom-input"
            class="rt-textarea"
            rows="3"
            placeholder="Describe a tedious process in English or Danish — e.g. manual Xflow invoice coding, 30 SAP cost centers, supplier PDF quotes..."
          ></textarea>

          <div class="rt-preset-row rt-presets" id="rt-preset-row">
            ${PROCESS_PRESETS.map(
              (preset, idx) =>
                `<button type="button" class="rt-preset-chip" data-preset-index="${idx}" title="${escapeHtml(preset.label)}">${escapeHtml(preset.label)}</button>`
            ).join('')}
          </div>

          <div class="rt-composer-actions">
            <button type="button" class="rt-primary-btn" id="rt-loom-compile">
              <span>Compile Into Machine</span>
              <span class="rt-btn-arrow">&rarr;</span>
            </button>
            <button type="button" class="rt-ghost-btn rt-btn-sm" id="rt-loom-cancel-edit" hidden>Done</button>
          </div>
        </div>

        <div class="rt-loom-result" id="rt-loom-result" hidden></div>
      </div>
    </aside>

    <!-- Right-Docked Live Audit Stream & 1-Click Exception Queue (Loom v2) -->
    <aside class="rt-loom-audit" id="rt-loom-audit" aria-hidden="true">
      <div class="rt-audit-header">
        <div class="rt-audit-header-top">
          <div class="rt-audit-title-row">
            <span class="rt-audit-live-dot"></span>
            <span class="rt-kicker">LIVE EXECUTION</span>
          </div>
          <div class="rt-audit-queue-controls">
            <button
              type="button"
              class="rt-mono rt-audit-approve-all"
              id="rt-audit-approve-all"
              title="Approve &amp; post all held records in sequence"
              hidden
            >Approve All</button>
            <span class="rt-mono rt-audit-queue-pill" id="rt-audit-queue-count">0 HELD</span>
          </div>
        </div>
        <div class="rt-audit-header-bar">
          <button
            type="button"
            class="rt-burst-btn"
            id="rt-audit-burst-btn"
            title="Stress-test The Loom with a 25× high-velocity packet cascade"
          >
            <span class="rt-burst-bolt" aria-hidden="true">&#9889;</span>
            <span id="rt-audit-burst-label">Burst 25&times;</span>
          </button>
        </div>
      </div>

      <div class="rt-audit-exception-slot" id="rt-audit-exception-slot"></div>

      <div class="rt-trace-slot" id="rt-audit-trace-slot" hidden></div>

      <div class="rt-audit-ticker-wrap">
        <div class="rt-audit-ticker-head">
          <span class="rt-section-label">REAL-TIME AUDIT TICKER</span>
          <span class="rt-mono rt-ticker-hint">CLICK FOR JSON</span>
        </div>
        <div class="rt-audit-ticker" id="rt-audit-ticker"></div>
      </div>
    </aside>

    <!-- Contextual Artifact / Project Inspection Card (Right Side) -->
    <aside class="rt-hotspot-card" id="rt-hotspot-card" aria-hidden="true">
      <div class="rt-hotspot-inner" id="rt-hotspot-inner"></div>
    </aside>

    <!-- Minimalist Left-Side Controls Rail (Collapsible + Clickable Shortcuts) -->
    <aside class="rt-controls-rail" id="rt-controls-rail" aria-label="Controls">
      <div class="rt-rail-header">
        <span class="rt-rail-title">CONTROLS</span>
        <button
          type="button"
          class="rt-rail-toggle"
          id="rt-rail-toggle"
          title="Collapse controls"
          aria-expanded="true"
        >
          <span id="rt-rail-toggle-icon">&minus;</span>
        </button>
      </div>
      <div class="rt-rail-list" id="rt-rail-list">
        <div class="rt-rail-row">
          <kbd class="rt-rail-key" aria-label="Arrow keys">&uarr;&larr;&darr;&rarr;</kbd>
          <span class="rt-rail-label">Move &middot; Auto-Run</span>
        </div>
        <div class="rt-rail-row">
          <kbd class="rt-rail-key">SPACE</kbd>
          <span class="rt-rail-label">Jump &middot; Bunny-Hop</span>
        </div>
        <button type="button" class="rt-rail-row rt-rail-action" id="rt-rail-bike">
          <kbd class="rt-rail-key">B</kbd>
          <span class="rt-rail-label">S-Works Shiv</span>
        </button>
        <div class="rt-rail-row">
          <kbd class="rt-rail-key">E</kbd>
          <span class="rt-rail-label">Inspect Nearby</span>
        </div>
        <button type="button" class="rt-rail-row rt-rail-action" id="rt-rail-map">
          <kbd class="rt-rail-key">TAB</kbd>
          <span class="rt-rail-label">Bird's-Eye Map</span>
        </button>
        <button type="button" class="rt-rail-row rt-rail-action" id="rt-rail-time">
          <kbd class="rt-rail-key">T</kbd>
          <span class="rt-rail-label">Time of Day</span>
        </button>
        <button type="button" class="rt-rail-row rt-rail-action" id="rt-rail-weather">
          <kbd class="rt-rail-key">R</kbd>
          <span class="rt-rail-label" id="rt-rail-weather-label">Weather &middot; Clear</span>
        </button>
        <button type="button" class="rt-rail-row rt-rail-action" id="rt-rail-photo">
          <kbd class="rt-rail-key">P</kbd>
          <span class="rt-rail-label">Photo Mode</span>
        </button>
      </div>
    </aside>

    <!-- Bottom-Center Proximity Prompt, Discovery Badge & Architectural Thread Compass -->
    <div class="rt-bottom-dock">
      <div class="rt-proximity-pill" id="rt-proximity-pill" aria-hidden="true">
        <span class="rt-prox-key" id="rt-prox-key">E</span>
        <span class="rt-prox-text" id="rt-prox-text"></span>
      </div>

      <div class="rt-control-hint" id="rt-control-hint">
        Arrow keys or Click dunes to move &middot; Drag to orbit &middot; B for S-Works Shiv &middot; Pluck the red thread
      </div>

      <div class="rt-compass-row">
        <nav class="rt-compass" aria-label="World Landmarks">
          <div class="rt-compass-thread" aria-hidden="true"></div>
          ${LANDMARKS.map(
            (lm) => `
              <button
                type="button"
                class="rt-compass-stop ${lm.id === 'overlook' ? 'is-active' : ''}"
                data-landmark="${lm.id}"
                title="${escapeHtml(lm.subtitle)}"
              >
                <span class="rt-compass-node"></span>
                <span class="rt-compass-label">${escapeHtml(lm.label)}</span>
              </button>
            `
          ).join('')}
          <span class="rt-compass-divider" aria-hidden="true"></span>
          <button
            type="button"
            class="rt-compass-map"
            id="rt-btn-map"
            title="Bird's-Eye Map (Tab)"
            aria-pressed="false"
          >
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"></polygon>
              <line x1="9" y1="3" x2="9" y2="18"></line>
              <line x1="15" y1="6" x2="15" y2="21"></line>
            </svg>
            <span class="rt-mono">Map</span>
          </button>
        </nav>

        <div class="rt-discovery-badge" id="rt-discovery-badge" hidden>
          <span class="rt-discovery-dot"></span>
          <span class="rt-mono" id="rt-discovery-text">0 / 10 FOUND</span>
        </div>

        <div class="rt-spool-badge" id="rt-spool-badge" hidden>
          <span class="rt-spool-dot"></span>
          <span class="rt-mono" id="rt-spool-text">SPOOLS &middot; 0 / 5</span>
        </div>
      </div>
    </div>

    <!-- Responsive Mobile Touch Joystick -->
    <div class="rt-joystick" id="rt-joystick" aria-label="Movement joystick">
      <div class="rt-joystick-ring">
        <div class="rt-joystick-knob" id="rt-joystick-knob"></div>
      </div>
    </div>

    <!-- Editorial CV / About Slide-Over -->
    <div class="rt-modal-backdrop" id="rt-cv-backdrop" aria-hidden="true">
      <div class="rt-cv-sheet" role="dialog" aria-modal="true" aria-labelledby="rt-cv-title">
        <div class="rt-cv-header">
          <div>
            <div class="rt-kicker">CURRICULUM VITAE · PROFILE</div>
            <h2 class="rt-cv-title" id="rt-cv-title">${escapeHtml(MAGNUS_PROFILE.fullName)}</h2>
            <p class="rt-cv-sub">${escapeHtml(MAGNUS_PROFILE.role)} &middot; ${escapeHtml(MAGNUS_PROFILE.location)}</p>
          </div>
          <button type="button" class="rt-close-btn" id="rt-cv-close" aria-label="Close CV">&times;</button>
        </div>

        <div class="rt-cv-scroll">
          <p class="rt-cv-tagline">${escapeHtml(MAGNUS_PROFILE.tagline)}</p>

          <div class="rt-cv-links">
            <a class="rt-primary-btn rt-btn-sm" href="mailto:${escapeHtml(MAGNUS_PROFILE.email)}">
              <span>${escapeHtml(MAGNUS_PROFILE.email)}</span>
            </a>
            <button type="button" class="rt-ghost-btn rt-btn-sm" id="rt-cv-copy-email">
              Copy Email
            </button>
            <a class="rt-ghost-btn rt-btn-sm" href="${escapeHtml(MAGNUS_PROFILE.linkedin)}" target="_blank" rel="noopener noreferrer">
              LinkedIn &nearr;
            </a>
            <a class="rt-ghost-btn rt-btn-sm" href="${escapeHtml(MAGNUS_PROFILE.learnUrl)}" target="_blank" rel="noopener noreferrer">
              learn.magnusrasmussen.dk &nearr;
            </a>
          </div>

          <section class="rt-cv-section">
            <div class="rt-section-label">EXPERIENCE &amp; IMPACT</div>
            <div class="rt-timeline">
              ${MAGNUS_PROFILE.experience
                .map(
                  (exp) => `
                  <article class="rt-exp-item">
                    <div class="rt-exp-top">
                      <div>
                        <h3 class="rt-exp-role">${escapeHtml(exp.role)}</h3>
                        <div class="rt-exp-company">${escapeHtml(exp.company)}</div>
                      </div>
                      <span class="rt-mono rt-exp-period">${escapeHtml(exp.period)}</span>
                    </div>
                    <p class="rt-exp-summary">${escapeHtml(exp.summary)}</p>
                  </article>
                `
                )
                .join('')}
            </div>
          </section>

          <section class="rt-cv-section">
            <div class="rt-section-label">ENDURANCE &amp; NUMBERS</div>
            <div class="rt-stat-grid">
              ${MAGNUS_PROFILE.stats
                .map(
                  (s) => `
                  <div class="rt-stat-cell">
                    <div class="rt-stat-val">${escapeHtml(s.value)}</div>
                    <div class="rt-stat-lbl">${escapeHtml(s.label)}</div>
                  </div>
                `
                )
                .join('')}
            </div>
          </section>

          <section class="rt-cv-section">
            <div class="rt-section-label">EDUCATION</div>
            <div class="rt-edu-card">
              <div class="rt-exp-role">${escapeHtml(MAGNUS_PROFILE.education.degree)}</div>
              <div class="rt-exp-company">${escapeHtml(MAGNUS_PROFILE.education.school)}</div>
              <p class="rt-exp-summary">${escapeHtml(MAGNUS_PROFILE.education.thesis)}</p>
            </div>
          </section>

          <section class="rt-cv-section">
            <div class="rt-section-label">AI &amp; ENGINEERING STACK</div>
            <div class="rt-tag-list">
              ${MAGNUS_PROFILE.aiStack.map((item) => `<span class="rt-tag">${escapeHtml(item)}</span>`).join('')}
            </div>
          </section>
        </div>
      </div>
    </div>

    <!-- A Note From Magnus Editorial Modal -->
    <div class="rt-modal-backdrop rt-modal-center" id="rt-note-backdrop" aria-hidden="true">
      <div class="rt-note-card" role="dialog" aria-modal="true" aria-labelledby="rt-note-title">
        <button type="button" class="rt-close-btn rt-note-close" id="rt-note-close" aria-label="Close Note">&times;</button>
        <div class="rt-kicker">PERSONAL NOTE · AARHUS</div>
        <h2 class="rt-note-title" id="rt-note-title">${escapeHtml(MAGNUS_PROFILE.noteTitle)}</h2>
        <div class="rt-note-rule"></div>
        <div class="rt-note-body">
          ${MAGNUS_PROFILE.noteBody.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
        </div>
        <p class="rt-note-signoff">${escapeHtml(MAGNUS_PROFILE.noteSignoff)}</p>
        <div class="rt-note-actions">
          <button type="button" class="rt-primary-btn rt-btn-sm" id="rt-note-to-loom">
            <span>Test Your Process at The Loom</span>
            <span class="rt-btn-arrow">&rarr;</span>
          </button>
          <button type="button" class="rt-ghost-btn rt-btn-sm" id="rt-note-to-cv">Open Full CV</button>
        </div>
      </div>
    </div>

    <!-- Field Guide & Hidden Secrets Editorial Modal -->
    <div class="rt-modal-backdrop rt-modal-center" id="rt-guide-backdrop" aria-hidden="true">
      <div class="rt-guide-card" role="dialog" aria-modal="true" aria-labelledby="rt-guide-title">
        <button type="button" class="rt-close-btn rt-note-close" id="rt-guide-close" aria-label="Close Field Guide">&times;</button>
        <div class="rt-guide-header">
          <div class="rt-kicker">FIELD GUIDE &middot; CONTROLS &amp; SECRETS</div>
          <h2 class="rt-guide-title" id="rt-guide-title">Navigating The Red Thread</h2>
          <div class="rt-note-rule"></div>
        </div>

        <section class="rt-guide-section">
          <div class="rt-section-label">CONTROLS &amp; SHORTCUTS</div>
          <div class="rt-guide-controls">
            ${GUIDE_CONTROLS.map(
              (c) => `
              <div class="rt-guide-key-row">
                <span class="rt-mono rt-guide-key">${escapeHtml(c.keys)}</span>
                <span class="rt-guide-desc">${escapeHtml(c.desc)}</span>
              </div>
            `
            ).join('')}
          </div>
        </section>

        <div class="rt-guide-actions">
          <button type="button" class="rt-primary-btn rt-btn-sm" id="rt-guide-photo">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
              <circle cx="12" cy="13" r="4"></circle>
            </svg>
            <span>Enter Photo Mode (P)</span>
          </button>
          <button type="button" class="rt-ghost-btn rt-btn-sm" id="rt-guide-music">
            Toggle Felt-Piano Radio
          </button>
          <button type="button" class="rt-ghost-btn rt-btn-sm" id="rt-guide-weather" title="Cycle Coastal Weather (R)">
            <span id="rt-guide-weather-label">Weather: Clear</span>
          </button>
        </div>

        <section class="rt-guide-section">
          <div class="rt-section-label" id="rt-quality-label">GRAPHICS</div>
          <div class="rt-guide-actions" role="group" aria-labelledby="rt-quality-label">
            <button type="button" class="rt-ghost-btn rt-btn-sm" data-quality="auto">Auto</button>
            <button type="button" class="rt-ghost-btn rt-btn-sm" data-quality="high">High</button>
            <button type="button" class="rt-ghost-btn rt-btn-sm" data-quality="light">Light</button>
          </div>
          <span class="rt-guide-desc" id="rt-quality-desc"></span>
        </section>

        <section class="rt-guide-section">
          <div class="rt-guide-secrets-head">
            <span class="rt-section-label">${SECRETS_MANIFEST.length} HIDDEN SECRETS</span>
            <span class="rt-mono rt-guide-secrets-count" id="rt-guide-secrets-count">0 / ${SECRETS_MANIFEST.length} FOUND</span>
          </div>
          <div class="rt-guide-secrets" id="rt-guide-secrets-list"></div>
        </section>
      </div>
    </div>
  `;

  // Element references
  // Lives in index.html so it shows before any script has run
  const loaderEl = document.getElementById('rt-loader');
  const toastEl = root.querySelector<HTMLElement>('#rt-toast')!;
  const toastTextEl = root.querySelector<HTMLElement>('#rt-toast-text')!;
  const airtimeEl = root.querySelector<HTMLElement>('#rt-airtime-flash')!;
  const airtimeTextEl = root.querySelector<HTMLElement>('#rt-airtime-text')!;
  const photoBarEl = root.querySelector<HTMLElement>('#rt-photo-bar')!;
  const photoCaptureBtn = root.querySelector<HTMLButtonElement>('#rt-photo-capture')!;
  const photoExitBtn = root.querySelector<HTMLButtonElement>('#rt-photo-exit')!;
  const controlHintEl = root.querySelector<HTMLElement>('#rt-control-hint')!;
  const controlsRailEl = root.querySelector<HTMLElement>('#rt-controls-rail')!;
  const railToggleBtn = root.querySelector<HTMLButtonElement>('#rt-rail-toggle')!;
  const railToggleIconEl = root.querySelector<HTMLElement>('#rt-rail-toggle-icon')!;
  const railBikeBtn = root.querySelector<HTMLButtonElement>('#rt-rail-bike')!;
  const railMapBtn = root.querySelector<HTMLButtonElement>('#rt-rail-map')!;
  const railTimeBtn = root.querySelector<HTMLButtonElement>('#rt-rail-time')!;
  const railWeatherBtn = root.querySelector<HTMLButtonElement>('#rt-rail-weather')!;
  const railWeatherLabelEl = root.querySelector<HTMLElement>('#rt-rail-weather-label')!;
  const railPhotoBtn = root.querySelector<HTMLButtonElement>('#rt-rail-photo')!;
  let railCollapsed = false;

  const mapPillEl = root.querySelector<HTMLElement>('#rt-map-pill')!;
  const ttPillEl = root.querySelector<HTMLElement>('#rt-tt-pill')!;
  const ttTimeEl = root.querySelector<HTMLElement>('#rt-tt-time')!;
  const ttGateEl = root.querySelector<HTMLElement>('#rt-tt-gate')!;
  const ttWattsEl = root.querySelector<HTMLElement>('#rt-tt-watts')!;
  const ttDeltaEl = root.querySelector<HTMLElement>('#rt-tt-delta')!;

  const proximityPillEl = root.querySelector<HTMLElement>('#rt-proximity-pill')!;
  const proxKeyEl = root.querySelector<HTMLElement>('#rt-prox-key')!;
  const proxTextEl = root.querySelector<HTMLElement>('#rt-prox-text')!;

  const discoveryBadgeEl = root.querySelector<HTMLElement>('#rt-discovery-badge')!;
  const discoveryTextEl = root.querySelector<HTMLElement>('#rt-discovery-text')!;
  const spoolBadgeEl = root.querySelector<HTMLElement>('#rt-spool-badge')!;
  const spoolTextEl = root.querySelector<HTMLElement>('#rt-spool-text')!;

  const brandHomeBtn = root.querySelector<HTMLButtonElement>('#rt-brand-home')!;
  const btnCv = root.querySelector<HTMLButtonElement>('#rt-btn-cv')!;
  const btnNote = root.querySelector<HTMLButtonElement>('#rt-btn-note')!;
  const btnLoom = root.querySelector<HTMLButtonElement>('#rt-btn-loom')!;
  const btnBike = root.querySelector<HTMLButtonElement>('#rt-btn-bike')!;
  const bikeLabelEl = root.querySelector<HTMLElement>('#rt-bike-label')!;
  const btnTime = root.querySelector<HTMLButtonElement>('#rt-btn-time')!;
  const timeLabelEl = root.querySelector<HTMLElement>('#rt-time-label')!;
  const btnSound = root.querySelector<HTMLButtonElement>('#rt-btn-sound')!;
  const soundLabelEl = root.querySelector<HTMLElement>('#rt-sound-label')!;
  const btnGuide = root.querySelector<HTMLButtonElement>('#rt-btn-guide')!;
  const btnMap = root.querySelector<HTMLButtonElement>('#rt-btn-map')!;

  const loomDrawerEl = root.querySelector<HTMLElement>('#rt-loom-drawer')!;
  const loomSummaryBarEl = root.querySelector<HTMLElement>('#rt-loom-summary-bar')!;
  const loomSummaryTextEl = root.querySelector<HTMLElement>('#rt-loom-summary-text')!;
  const loomEditPromptBtn = root.querySelector<HTMLButtonElement>('#rt-loom-edit-prompt')!;
  const loomComposerEl = root.querySelector<HTMLElement>('#rt-loom-composer')!;
  const loomInputEl = root.querySelector<HTMLTextAreaElement>('#rt-loom-input')!;
  const loomCompileBtn = root.querySelector<HTMLButtonElement>('#rt-loom-compile')!;
  const loomCancelEditBtn = root.querySelector<HTMLButtonElement>('#rt-loom-cancel-edit')!;
  const loomResetBtn = root.querySelector<HTMLButtonElement>('#rt-loom-reset')!;
  const loomCloseBtn = root.querySelector<HTMLButtonElement>('#rt-loom-close')!;
  const loomResultEl = root.querySelector<HTMLElement>('#rt-loom-result')!;

  const loomAuditEl = root.querySelector<HTMLElement>('#rt-loom-audit')!;
  const auditApproveAllBtn = root.querySelector<HTMLButtonElement>('#rt-audit-approve-all')!;
  const auditQueueCountEl = root.querySelector<HTMLElement>('#rt-audit-queue-count')!;
  const auditBurstBtn = root.querySelector<HTMLButtonElement>('#rt-audit-burst-btn')!;
  const auditBurstLabelEl = root.querySelector<HTMLElement>('#rt-audit-burst-label')!;
  const auditExceptionSlotEl = root.querySelector<HTMLElement>('#rt-audit-exception-slot')!;
  const auditTraceSlotEl = root.querySelector<HTMLElement>('#rt-audit-trace-slot')!;
  const auditTickerEl = root.querySelector<HTMLElement>('#rt-audit-ticker')!;

  const focusReticleEl = root.querySelector<HTMLElement>('#rt-focus-reticle')!;
  const focusLabelEl = root.querySelector<HTMLElement>('#rt-focus-label')!;
  const focusHintEl = root.querySelector<HTMLElement>('#rt-focus-hint')!;

  const hotspotCardEl = root.querySelector<HTMLElement>('#rt-hotspot-card')!;
  const hotspotInnerEl = root.querySelector<HTMLElement>('#rt-hotspot-inner')!;

  const cvBackdropEl = root.querySelector<HTMLElement>('#rt-cv-backdrop')!;
  const cvCloseBtn = root.querySelector<HTMLButtonElement>('#rt-cv-close')!;
  const cvCopyEmailBtn = root.querySelector<HTMLButtonElement>('#rt-cv-copy-email')!;

  const noteBackdropEl = root.querySelector<HTMLElement>('#rt-note-backdrop')!;
  const noteCloseBtn = root.querySelector<HTMLButtonElement>('#rt-note-close')!;
  const noteToLoomBtn = root.querySelector<HTMLButtonElement>('#rt-note-to-loom')!;
  const noteToCvBtn = root.querySelector<HTMLButtonElement>('#rt-note-to-cv')!;

  const guideBackdropEl = root.querySelector<HTMLElement>('#rt-guide-backdrop')!;
  const guideCloseBtn = root.querySelector<HTMLButtonElement>('#rt-guide-close')!;
  const guidePhotoBtn = root.querySelector<HTMLButtonElement>('#rt-guide-photo')!;
  const guideMusicBtn = root.querySelector<HTMLButtonElement>('#rt-guide-music')!;
  const guideWeatherBtn = root.querySelector<HTMLButtonElement>('#rt-guide-weather')!;
  const guideWeatherLabelEl = root.querySelector<HTMLElement>('#rt-guide-weather-label')!;
  const qualityBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-quality]'));
  const qualityDescEl = root.querySelector<HTMLElement>('#rt-quality-desc')!;
  const guideSecretsCountEl = root.querySelector<HTMLElement>('#rt-guide-secrets-count')!;
  const guideSecretsListEl = root.querySelector<HTMLElement>('#rt-guide-secrets-list')!;

  const compassBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('.rt-compass-stop'));
  const presetBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('.rt-preset-chip'));

  const joystickEl = root.querySelector<HTMLElement>('#rt-joystick')!;
  const joystickKnobEl = root.querySelector<HTMLElement>('#rt-joystick-knob')!;

  // ---------------------------------------------------------------------------
  // Toast Helper
  // ---------------------------------------------------------------------------
  function showToast(msg: string): void {
    toastTextEl.textContent = msg;
    toastEl.classList.add('is-visible');
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2800);
  }

  function showAirtime(seconds: number): void {
    if (photoMode) return;
    const clamped = Math.max(0.05, Number.isFinite(seconds) ? seconds : 0);
    airtimeTextEl.textContent = `AIRTIME · ${clamped.toFixed(2)}s`;
    airtimeEl.classList.remove('is-visible');
    // Force reflow so consecutive jumps re-trigger the crisp entrance flash
    void airtimeEl.offsetWidth;
    airtimeEl.classList.add('is-visible');
    airtimeEl.setAttribute('aria-hidden', 'false');
    if (airtimeTimer !== null) {
      window.clearTimeout(airtimeTimer);
    }
    airtimeTimer = window.setTimeout(() => {
      airtimeEl.classList.remove('is-visible');
      airtimeEl.setAttribute('aria-hidden', 'true');
      airtimeTimer = null;
    }, 1600);
  }

  function renderSecretsChecklist(): void {
    const foundCount = unlockedSecrets.size;
    guideSecretsCountEl.textContent = `${foundCount} / ${SECRETS_MANIFEST.length} FOUND`;
    guideSecretsCountEl.classList.toggle('is-complete', foundCount >= SECRETS_MANIFEST.length);

    guideSecretsListEl.innerHTML = SECRETS_MANIFEST.map((secret) => {
      const found = unlockedSecrets.has(secret.id);
      return `
        <div class="rt-secret-item ${found ? 'is-found' : ''}">
          <span class="rt-secret-check" aria-hidden="true">${found ? '&#10003;' : ''}</span>
          <div class="rt-secret-body">
            <div class="rt-secret-title">${escapeHtml(secret.title)}</div>
            <div class="rt-secret-hint">${escapeHtml(secret.hint)}</div>
          </div>
          <span class="rt-mono rt-secret-state">${found ? 'FOUND' : 'HIDDEN'}</span>
        </div>
      `;
    }).join('');
  }

  renderSecretsChecklist();

  // ---------------------------------------------------------------------------
  // Collapsible Composer & Audit Panel Visibility
  // ---------------------------------------------------------------------------
  function syncComposerState(): void {
    if (!currentWorkflow) {
      loomSummaryBarEl.hidden = true;
      loomComposerEl.hidden = false;
      loomCancelEditBtn.hidden = true;
      return;
    }

    const snippet =
      currentWorkflow.prompt.length > 52
        ? `${currentWorkflow.prompt.slice(0, 51)}…`
        : currentWorkflow.prompt;
    loomSummaryTextEl.textContent = `"${snippet}"`;

    if (composerExpanded) {
      loomSummaryBarEl.hidden = true;
      loomComposerEl.hidden = false;
      loomCancelEditBtn.hidden = false;
    } else {
      loomSummaryBarEl.hidden = false;
      loomComposerEl.hidden = true;
      loomCancelEditBtn.hidden = true;
    }
  }

  function syncAuditVisibility(): void {
    const shouldShow = loomOpen && currentWorkflow !== null && !currentHotspot;
    loomAuditEl.classList.toggle('is-open', shouldShow);
    loomAuditEl.setAttribute('aria-hidden', String(!shouldShow));
  }

  function syncControlHintVisibility(): void {
    const suppressed =
      controlHintDismissed ||
      loomOpen ||
      currentHotspot !== null ||
      cvOpen ||
      noteOpen ||
      guideOpen ||
      photoMode ||
      mapMode;
    controlHintEl.classList.toggle('is-hidden', suppressed);
    controlHintEl.setAttribute('aria-hidden', String(suppressed));

    const railSuppressed = loomOpen || cvOpen || noteOpen || guideOpen || photoMode || mapMode;
    controlsRailEl.classList.toggle('is-hidden', railSuppressed);
    controlsRailEl.setAttribute('aria-hidden', String(railSuppressed));
  }

  // ---------------------------------------------------------------------------
  // Right-Docked Live Audit Stream, Trace Inspector & Pending Exception Queue
  // ---------------------------------------------------------------------------
  function renderTraceInspector(): void {
    if (!selectedTrace) {
      auditTraceSlotEl.hidden = true;
      auditTraceSlotEl.innerHTML = '';
      return;
    }

    const item = selectedTrace;
    const rec = item.record;
    const checks = deriveTraceChecks(item);
    const badgeMap: Record<AuditTickerItem['type'], { cls: string; text: string }> = {
      posted: { cls: 'is-posted', text: 'AUTO-POSTED' },
      held: { cls: 'is-held', text: 'HELD' },
      approved: { cls: 'is-approved', text: 'APPROVED' },
      rejected: { cls: 'is-rejected', text: 'REJECTED' }
    };
    const b = badgeMap[item.type];
    const confFormatted = rec.confidence.toFixed(2);
    const latencyRounded = Math.max(1, Math.round(item.latencyMs));

    const threshold = currentWorkflow?.confidenceThreshold ?? 0.86;
    const isGateSignoff = item.type === 'held' && rec.confidence >= threshold;
    const holdLabel = isGateSignoff ? 'HUMAN GATE SIGN-OFF' : 'HOLD REASON';
    const holdText = isGateSignoff
      ? `Cleared confidence threshold (${item.confidencePct}%) — paused at active Human Gate for policy sign-off.`
      : rec.holdReason;
    const holdHtml =
      item.type === 'held' && holdText
        ? `
        <div class="rt-trace-hold ${isGateSignoff ? 'is-gate-signoff' : ''}">
          <span class="rt-mono rt-trace-hold-lbl">${holdLabel}</span>
          <span class="rt-trace-hold-text">${escapeHtml(holdText)}</span>
        </div>
      `
        : '';

    auditTraceSlotEl.hidden = false;
    auditTraceSlotEl.innerHTML = `
      <div class="rt-trace-drawer" role="region" aria-label="Structured JSON trace inspector">
        <div class="rt-trace-head">
          <div class="rt-trace-head-left">
            <span class="rt-ticker-badge ${b.cls}">${b.text}</span>
            <span class="rt-mono rt-trace-kicker">TRACE CONTRACT</span>
          </div>
          <button type="button" class="rt-trace-close" id="rt-trace-close" aria-label="Close trace inspector" title="Close trace inspector">
            <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true">
              <path d="M2.5 2.5l7 7M9.5 2.5l-7 7"></path>
            </svg>
          </button>
        </div>
        <pre class="rt-trace-json"><code><span class="rt-json-punc">{</span>
  <span class="rt-json-key">"ref"</span><span class="rt-json-punc">:</span> <span class="rt-json-str">"${escapeHtml(rec.ref)}"</span><span class="rt-json-punc">,</span>
  <span class="rt-json-key">"entity"</span><span class="rt-json-punc">:</span> <span class="rt-json-str">"${escapeHtml(rec.entity)}"</span><span class="rt-json-punc">,</span>
  <span class="rt-json-key">"amountOrMetric"</span><span class="rt-json-punc">:</span> <span class="rt-json-str">"${escapeHtml(rec.amountOrMetric)}"</span><span class="rt-json-punc">,</span>
  <span class="rt-json-key">"classification"</span><span class="rt-json-punc">:</span> <span class="rt-json-str">"${escapeHtml(rec.classification)}"</span><span class="rt-json-punc">,</span>
  <span class="rt-json-key">"confidence"</span><span class="rt-json-punc">:</span> <span class="rt-json-num">${confFormatted}</span><span class="rt-json-punc">,</span>
  <span class="rt-json-key">"latencyMs"</span><span class="rt-json-punc">:</span> <span class="rt-json-num">${latencyRounded}</span>
<span class="rt-json-punc">}</span></code></pre>
        <div class="rt-trace-checks">
          ${checks
            .map(
              (c) => `
            <div class="rt-trace-check ${c.warn ? 'is-warn' : ''}">
              <span class="rt-trace-check-icon" aria-hidden="true">${c.warn ? '!' : '&#10003;'}</span>
              <span class="rt-trace-check-text">${escapeHtml(c.text)}</span>
            </div>
          `
            )
            .join('')}
        </div>
        ${holdHtml}
      </div>
    `;

    auditTraceSlotEl.querySelector<HTMLButtonElement>('#rt-trace-close')?.addEventListener('click', () => {
      selectedTrace = null;
      renderTraceInspector();
      renderAuditPanel();
    });
  }

  function seedAuditForWorkflow(wf: CompiledWorkflow): void {
    pendingExceptions.clear();
    auditTicker = [];
    selectedTrace = null;
    renderTraceInspector();

    const defaultLatency = Math.max(85, Math.round(wf.cycleTimeSeconds * 1000));
    const below = wf.sampleRecords.filter((r) => r.confidence < wf.confidenceThreshold);
    const above = wf.sampleRecords.filter((r) => r.confidence >= wf.confidenceThreshold);

    if (below[0]) {
      pendingExceptions.set(below[0].id, below[0]);
      auditTicker.push({
        traceId: `trace-${++traceSeq}`,
        type: 'held',
        record: below[0],
        latencyMs: below[0].latencyMs ?? defaultLatency,
        ref: below[0].ref,
        entity: below[0].entity,
        detail: below[0].amountOrMetric,
        confidencePct: Math.round(below[0].confidence * 100)
      });
    }
    if (above[0]) {
      auditTicker.push({
        traceId: `trace-${++traceSeq}`,
        type: 'posted',
        record: above[0],
        latencyMs: above[0].latencyMs ?? defaultLatency,
        ref: above[0].ref,
        entity: above[0].entity,
        detail: above[0].classification,
        confidencePct: Math.round(above[0].confidence * 100)
      });
    }

    renderAuditPanel();
  }

  function renderAuditPanel(): void {
    const queueCount = pendingExceptions.size;
    auditQueueCountEl.textContent = `${queueCount} HELD`;
    auditQueueCountEl.classList.toggle('has-items', queueCount > 0);
    auditApproveAllBtn.hidden = queueCount < 2;

    const activeException = pendingExceptions.values().next().value as WorkflowSampleRecord | undefined;

    if (activeException) {
      const confPct = Math.round(activeException.confidence * 100);
      const threshold = currentWorkflow?.confidenceThreshold ?? 0.86;
      const isLowConfidence = activeException.confidence < threshold;
      const reasonBadge = isLowConfidence ? 'LOW-CONFIDENCE ANOMALY' : 'HUMAN GATE SIGN-OFF';
      const reasonCopy = isLowConfidence
        ? activeException.holdReason
        : `Cleared confidence threshold (${confPct}%) — paused at active Human Gate for policy sign-off.`;

      auditExceptionSlotEl.innerHTML = `
        <div class="rt-exc-card ${isLowConfidence ? 'is-anomaly' : 'is-gate-signoff'}">
          <div class="rt-exc-top">
            <span class="rt-mono rt-exc-ref">${escapeHtml(activeException.ref)}</span>
            <span class="rt-mono rt-exc-conf">${confPct}% CONF</span>
          </div>
          <div class="rt-exc-kind-row">
            <span class="rt-mono rt-exc-kind-badge ${isLowConfidence ? 'is-anomaly' : 'is-gate-signoff'}">${reasonBadge}</span>
          </div>
          <div class="rt-exc-entity">${escapeHtml(activeException.entity)}</div>
          <div class="rt-exc-metric">${escapeHtml(activeException.amountOrMetric)} &middot; ${escapeHtml(activeException.classification)}</div>
          <div class="rt-exc-reason">${escapeHtml(reasonCopy)}</div>
          <div class="rt-exc-actions">
            <button type="button" class="rt-exc-btn rt-exc-approve" data-exc-id="${escapeHtml(activeException.id)}" data-exc-decision="approve">
              Approve &amp; Post
            </button>
            <button type="button" class="rt-exc-btn rt-exc-reject" data-exc-id="${escapeHtml(activeException.id)}" data-exc-decision="reject">
              Reject
            </button>
          </div>
        </div>
      `;

      auditExceptionSlotEl.querySelectorAll<HTMLButtonElement>('.rt-exc-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const recId = btn.dataset.excId;
          const decision = btn.dataset.excDecision as 'approve' | 'reject';
          if (!recId || !decision) return;
          const rec = pendingExceptions.get(recId);
          pendingExceptions.delete(recId);

          if (callbacks.onResolveException) {
            callbacks.onResolveException(recId, decision);
          } else if (rec) {
            // Local graceful fallback if host didn't wire callback
            auditTicker.unshift({
              traceId: `trace-${++traceSeq}`,
              type: decision === 'approve' ? 'approved' : 'rejected',
              record: rec,
              latencyMs: rec.latencyMs ?? Math.max(90, Math.round((currentWorkflow?.cycleTimeSeconds ?? 0.68) * 1000)),
              ref: rec.ref,
              entity: rec.entity,
              detail: decision === 'approve' ? 'Approved -> Tower 05' : 'Rejected at gate',
              confidencePct: Math.round(rec.confidence * 100)
            });
            auditTicker = auditTicker.slice(0, 5);
          }
          renderAuditPanel();
        });
      });
    } else {
      auditExceptionSlotEl.innerHTML = `
        <div class="rt-exc-empty">
          <span class="rt-exc-empty-dot"></span>
          <span>All exceptions cleared — packets flowing straight through.</span>
        </div>
      `;
    }

    if (auditTicker.length === 0) {
      auditTickerEl.innerHTML = `<div class="rt-ticker-empty">Waiting for live 3D packets…</div>`;
    } else {
      const visibleItems = auditTicker.slice(0, 5);
      auditTickerEl.innerHTML = visibleItems
        .map((row) => {
          const badgeMap: Record<AuditTickerItem['type'], { cls: string; text: string }> = {
            posted: { cls: 'is-posted', text: 'AUTO-POSTED' },
            held: { cls: 'is-held', text: 'HELD' },
            approved: { cls: 'is-approved', text: 'APPROVED' },
            rejected: { cls: 'is-rejected', text: 'REJECTED' }
          };
          const b = badgeMap[row.type];
          const isSelected = selectedTrace?.traceId === row.traceId;
          return `
            <button
              type="button"
              class="rt-ticker-row ${isSelected ? 'is-selected' : ''}"
              data-trace-id="${escapeHtml(row.traceId)}"
              aria-expanded="${isSelected ? 'true' : 'false'}"
              title="Click to inspect JSON trace &amp; deterministic checks"
            >
              <div class="rt-ticker-top">
                <span class="rt-ticker-badge ${b.cls}">${b.text}</span>
                <span class="rt-mono rt-ticker-ref">${escapeHtml(row.ref)}</span>
                <span class="rt-mono rt-ticker-conf">${row.confidencePct}%</span>
              </div>
              <div class="rt-ticker-sub">${escapeHtml(row.entity)} &middot; ${escapeHtml(row.detail)}</div>
            </button>
          `;
        })
        .join('');

      auditTickerEl.querySelectorAll<HTMLButtonElement>('.rt-ticker-row').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.traceId;
          if (!id) return;
          const clicked = auditTicker.find((item) => item.traceId === id) ?? null;
          if (!clicked) return;
          selectedTrace = selectedTrace?.traceId === id ? null : clicked;
          renderTraceInspector();
          renderAuditPanel();
        });
      });
    }
  }

  function pushLoomPacketEvent(ev: LoomPacketEvent): void {
    const rec = ev.record;
    const confPct = Math.round(rec.confidence * 100);

    if (ev.type === 'held') {
      if (!pendingExceptions.has(rec.id)) {
        // Keep queue fresh and compact (max 4 pending records)
        if (pendingExceptions.size >= 4) {
          const oldestKey = pendingExceptions.keys().next().value as string | undefined;
          if (oldestKey) pendingExceptions.delete(oldestKey);
        }
        pendingExceptions.set(rec.id, rec);
      }
    } else if (ev.type === 'approved' || ev.type === 'rejected') {
      pendingExceptions.delete(rec.id);
    }

    const threshold = currentWorkflow?.confidenceThreshold ?? 0.86;
    const detail =
      ev.type === 'held'
        ? rec.confidence < threshold
          ? rec.holdReason
          : `Human Gate sign-off (${confPct}% conf)`
        : ev.type === 'approved'
          ? `Posted · ${rec.amountOrMetric}`
          : ev.type === 'rejected'
            ? 'Blocked at review gate'
            : rec.classification;

    const latencyMs =
      Number.isFinite(ev.latencyMs) && ev.latencyMs > 0
        ? ev.latencyMs
        : rec.latencyMs ?? Math.max(85, Math.round((currentWorkflow?.cycleTimeSeconds ?? 0.68) * 1000));

    auditTicker.unshift({
      traceId: `trace-${++traceSeq}`,
      type: ev.type,
      record: rec,
      latencyMs,
      ref: rec.ref,
      entity: rec.entity,
      detail,
      confidencePct: confPct
    });
    if (auditTicker.length > 5) {
      auditTicker.length = 5;
    }

    renderAuditPanel();
  }

  // ---------------------------------------------------------------------------
  // Render Compiled Workflow (Loom Studio v2)
  // ---------------------------------------------------------------------------
  function renderCompiledWorkflow(wf: CompiledWorkflow, collapseComposer = false): void {
    const isNewWorkflow = currentWorkflow?.id !== wf.id;
    currentWorkflow = wf;
    if (collapseComposer) {
      composerExpanded = false;
    }
    if (isNewWorkflow || collapseComposer) {
      loomPreviewChaos = false;
    }
    loomResetBtn.hidden = false;
    loomResultEl.hidden = false;
    syncComposerState();

    const threshPct = Math.round(wf.confidenceThreshold * 100);
    const stpPct = Math.round(wf.straightThroughRate * 100);
    const mailtoHref = buildMailtoHref(wf);
    const compare = computeBeforeAfterHours(wf);
    const guardrailNodes = wf.nodes.filter(
      (n) => n.mode === 'deterministic' || n.mode === 'hybrid'
    );

    loomResultEl.innerHTML = `
      <div class="rt-wf-head">
        <div class="rt-wf-head-top">
          <span class="rt-kicker">${escapeHtml(wf.domain.toUpperCase())}</span>
          <span class="rt-mono rt-wf-cycle">${wf.cycleTimeSeconds.toFixed(2)}s CYCLE</span>
        </div>
        <h3 class="rt-wf-title">${escapeHtml(wf.title)}</h3>
      </div>

      <div class="rt-kpi-grid rt-kpi-grid-4">
        <div class="rt-kpi-box">
          <div class="rt-kpi-val" id="rt-kpi-hours">${wf.hoursSavedPerWeek.toFixed(1)}h</div>
          <div class="rt-kpi-lbl">SAVED / WK</div>
        </div>
        <div class="rt-kpi-box">
          <div class="rt-kpi-val rt-kpi-emerald" id="rt-kpi-stp">${stpPct}%</div>
          <div class="rt-kpi-lbl">AUTO STP</div>
        </div>
        <div class="rt-kpi-box">
          <div class="rt-kpi-val" id="rt-kpi-errors">-${wf.errorReductionPct}%</div>
          <div class="rt-kpi-lbl">ERRORS</div>
        </div>
        <div class="rt-kpi-box">
          <div class="rt-kpi-val rt-kpi-brass" id="rt-kpi-cost">$${wf.monthlyRunCostUsd}</div>
          <div class="rt-kpi-lbl">AI / MO</div>
        </div>
      </div>

      <div class="rt-preview-toggle" role="tablist" aria-label="Live 3D Loom Comparison">
        <button
          type="button"
          role="tab"
          class="rt-preview-tab is-after ${!loomPreviewChaos ? 'is-active' : ''}"
          id="rt-preview-after"
          data-preview-chaos="false"
          aria-selected="${!loomPreviewChaos ? 'true' : 'false'}"
        >
          <span class="rt-preview-dot" aria-hidden="true"></span>
          <span>After &middot; 5-Tower Machine</span>
        </button>
        <button
          type="button"
          role="tab"
          class="rt-preview-tab is-before ${loomPreviewChaos ? 'is-active' : ''}"
          id="rt-preview-before"
          data-preview-chaos="true"
          aria-selected="${loomPreviewChaos ? 'true' : 'false'}"
        >
          <span class="rt-preview-dot" aria-hidden="true"></span>
          <span>Before &middot; Manual Chaos</span>
        </button>
      </div>

      <div class="rt-compare-card">
        <div class="rt-compare-head">
          <span class="rt-section-label">BEFORE VS. AFTER EFFORT</span>
          <span class="rt-mono rt-compare-saved" id="rt-bar-saved-pct">-${compare.savedPct}% TIME</span>
        </div>
        <div class="rt-compare-rows">
          <div class="rt-compare-row">
            <div class="rt-compare-meta">
              <span class="rt-compare-lbl">Manual Effort</span>
              <span class="rt-mono rt-compare-val" id="rt-bar-manual-val">${compare.manualHrs.toFixed(1)} hrs/wk</span>
            </div>
            <div class="rt-compare-track">
              <div class="rt-compare-fill is-manual" style="width: 100%"></div>
            </div>
          </div>
          <div class="rt-compare-row">
            <div class="rt-compare-meta">
              <span class="rt-compare-lbl">Automated Pipeline</span>
              <span class="rt-mono rt-compare-val is-auto" id="rt-bar-auto-val">${compare.automatedHrs.toFixed(1)} hrs/wk</span>
            </div>
            <div class="rt-compare-track">
              <div class="rt-compare-fill is-auto" id="rt-bar-auto-fill" style="width: ${compare.autoBarPct.toFixed(1)}%"></div>
            </div>
          </div>
        </div>
      </div>

      ${
        guardrailNodes.length > 0
          ? `
      <div class="rt-guardrails-strip">
        <span class="rt-section-label">ACTIVE DETERMINISTIC GUARDRAILS</span>
        <div class="rt-guardrail-pills">
          ${guardrailNodes
            .map(
              (gn) => {
                const fullTooltip = `${gn.title} (${MODE_LABELS[gn.mode]}): ${gn.ruleSummary}`;
                return `
            <span class="rt-guardrail-pill is-${gn.mode}" title="${escapeHtml(fullTooltip)}">
              <span class="rt-guardrail-dot" aria-hidden="true"></span>
              <span class="rt-guardrail-text" title="${escapeHtml(fullTooltip)}">${escapeHtml(summarizeGuardrail(gn.ruleSummary))}</span>
            </span>
          `;
              }
            )
            .join('')}
        </div>
      </div>
      `
          : ''
      }

      <div class="rt-cost-strip" id="rt-cost-strip">${escapeHtml(wf.costBreakdown)}</div>

      <div class="rt-controls-compact">
        <div class="rt-vol-row">
          <span class="rt-section-label">MONTHLY VOLUME</span>
          <div class="rt-vol-stepper" role="group" aria-label="Monthly document volume">
            ${VOLUME_STEPS.map(
              (step) => `
              <button
                type="button"
                class="rt-vol-btn ${wf.monthlyVolume === step.value ? 'is-active' : ''}"
                data-volume="${step.value}"
              >${step.label}</button>
            `
            ).join('')}
          </div>
        </div>

        <div class="rt-slider-block">
          <div class="rt-slider-head">
            <label for="rt-confidence-slider">Confidence Threshold</label>
            <span class="rt-mono rt-slider-readout" id="rt-threshold-val">${threshPct}%</span>
          </div>
          <input
            id="rt-confidence-slider"
            class="rt-slider"
            type="range"
            min="50"
            max="99"
            step="1"
            value="${threshPct}"
          />
          <div class="rt-slider-caption">
            Records &lt; <strong>${threshPct}%</strong> divert to amber Review Gate (<span id="rt-vol-caption">${formatVolumeShort(wf.monthlyVolume)}</span>/mo).
          </div>
        </div>
      </div>

      <div class="rt-nodes-section">
        <div class="rt-nodes-head">
          <span class="rt-section-label">5-STAGE PIPELINE</span>
          <span class="rt-nodes-hint">Hover to highlight 3D &middot; Click to toggle gate</span>
        </div>
        <div class="rt-node-list">
          ${wf.nodes
            .map(
              (node, idx) => `
              <button
                type="button"
                class="rt-node-row ${node.humanInLoop ? 'is-human' : 'is-auto'}"
                data-node-index="${idx}"
                title="${escapeHtml(node.ruleSummary)}"
              >
                <span class="rt-node-led"></span>
                <span class="rt-node-main">
                  <span class="rt-node-top">
                    <span class="rt-node-title">${escapeHtml(node.title)}</span>
                    <span class="rt-node-pills">
                      <span class="rt-mode-pill is-${node.mode}">${MODE_LABELS[node.mode]}</span>
                      <span class="rt-node-badge">${node.humanInLoop ? 'GATE' : 'AUTO'}</span>
                    </span>
                  </span>
                  <span class="rt-node-meta">0${idx + 1} &middot; ${escapeHtml(node.engine)} &middot; ${node.latencyMs}ms &middot; ${Math.round(
                    node.automationRate * 100
                  )}% STP</span>
                  <span class="rt-node-rule">${escapeHtml(node.ruleSummary)}</span>
                </span>
              </button>
            `
            )
            .join('')}
        </div>
      </div>

      <div class="rt-proof-card">
        <div class="rt-kicker">${escapeHtml(wf.magnusProof.badge)}</div>
        <div class="rt-proof-headline">${escapeHtml(wf.magnusProof.headline)}</div>
        <div class="rt-proof-metrics">
          ${wf.magnusProof.metrics.map((m) => `<span class="rt-proof-chip">${escapeHtml(m)}</span>`).join('')}
        </div>
      </div>

      <blockquote class="rt-magnus-note">
        <div class="rt-kicker">MAGNUS'S ARCHITECTURAL NOTE</div>
        <p>&ldquo;${escapeHtml(wf.magnusNote)}&rdquo;</p>
      </blockquote>

      <div class="rt-cto-bar">
        <button type="button" class="rt-ghost-btn rt-cto-btn" id="rt-copy-brief">
          Copy Brief
        </button>
        <button type="button" class="rt-ghost-btn rt-cto-btn" id="rt-download-md" title="Download compiled Markdown Architecture Spec">
          Download .md
        </button>
        <button type="button" class="rt-ghost-btn rt-cto-btn" id="rt-copy-link">
          Copy Link
        </button>
        <a class="rt-primary-btn rt-cto-btn rt-build-cta" href="${mailtoHref}">
          Email Magnus &nearr;
        </a>
      </div>
    `;

    // Bind Live 3D Before / After Preview Toggle
    const previewTabs = Array.from(loomResultEl.querySelectorAll<HTMLButtonElement>('.rt-preview-tab'));
    previewTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const showChaos = btn.dataset.previewChaos === 'true';
        if (loomPreviewChaos === showChaos) return;
        loomPreviewChaos = showChaos;
        previewTabs.forEach((tab) => {
          const isSelected = tab.dataset.previewChaos === String(showChaos);
          tab.classList.toggle('is-active', isSelected);
          tab.setAttribute('aria-selected', String(isSelected));
        });
        callbacks.onToggleLoomPreview?.(showChaos);
      });
    });

    // Bind Monthly Volume Stepper
    loomResultEl.querySelectorAll<HTMLButtonElement>('.rt-vol-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!currentWorkflow) return;
        const nextVol = Number(btn.dataset.volume);
        if (!nextVol || nextVol === currentWorkflow.monthlyVolume) return;
        const updated = recalculateMetrics({
          ...currentWorkflow,
          monthlyVolume: nextVol
        });
        renderCompiledWorkflow(updated, false);
        callbacks.onUpdateWorkflow(updated);
      });
    });

    // Bind live Confidence Threshold slider (surgical DOM updates while dragging)
    const slider = loomResultEl.querySelector<HTMLInputElement>('#rt-confidence-slider');
    if (slider) {
      slider.addEventListener('input', () => {
        if (!currentWorkflow) return;
        const nextThreshold = Number(slider.value) / 100;
        const updated = recalculateMetrics({
          ...currentWorkflow,
          confidenceThreshold: nextThreshold
        });
        currentWorkflow = updated;

        const valEl = loomResultEl.querySelector('#rt-threshold-val');
        const hrsEl = loomResultEl.querySelector('#rt-kpi-hours');
        const stpEl = loomResultEl.querySelector('#rt-kpi-stp');
        const errEl = loomResultEl.querySelector('#rt-kpi-errors');
        const costEl = loomResultEl.querySelector('#rt-kpi-cost');
        const capStrong = loomResultEl.querySelector('.rt-slider-caption strong');

        if (valEl) valEl.textContent = `${slider.value}%`;
        if (capStrong) capStrong.textContent = `${slider.value}%`;
        if (hrsEl) hrsEl.textContent = `${updated.hoursSavedPerWeek.toFixed(1)}h`;
        if (stpEl) stpEl.textContent = `${Math.round(updated.straightThroughRate * 100)}%`;
        if (errEl) errEl.textContent = `-${updated.errorReductionPct}%`;
        if (costEl) costEl.textContent = `$${updated.monthlyRunCostUsd}`;

        const nextCompare = computeBeforeAfterHours(updated);
        const manualValEl = loomResultEl.querySelector('#rt-bar-manual-val');
        const autoValEl = loomResultEl.querySelector('#rt-bar-auto-val');
        const autoFillEl = loomResultEl.querySelector<HTMLElement>('#rt-bar-auto-fill');
        const savedPctEl = loomResultEl.querySelector('#rt-bar-saved-pct');
        if (manualValEl) manualValEl.textContent = `${nextCompare.manualHrs.toFixed(1)} hrs/wk`;
        if (autoValEl) autoValEl.textContent = `${nextCompare.automatedHrs.toFixed(1)} hrs/wk`;
        if (autoFillEl) autoFillEl.style.width = `${nextCompare.autoBarPct.toFixed(1)}%`;
        if (savedPctEl) savedPctEl.textContent = `-${nextCompare.savedPct}% TIME`;

        const metaEls = loomResultEl.querySelectorAll('.rt-node-meta');
        updated.nodes.forEach((n, idx) => {
          const m = metaEls[idx];
          if (m) {
            m.textContent = `0${idx + 1} · ${n.engine} · ${n.latencyMs}ms · ${Math.round(n.automationRate * 100)}% STP`;
          }
        });

        const cta = loomResultEl.querySelector<HTMLAnchorElement>('.rt-build-cta');
        if (cta) cta.href = buildMailtoHref(updated);

        renderAuditPanel();
        if (selectedTrace) renderTraceInspector();

        callbacks.onUpdateWorkflow(updated);
      });
    }

    // Bind per-node hover highlight to 3D tower + click to toggle Human Gate
    const nodeRows = loomResultEl.querySelectorAll<HTMLButtonElement>('.rt-node-row');
    nodeRows.forEach((btn) => {
      const idx = Number(btn.dataset.nodeIndex);
      btn.addEventListener('mouseenter', () => {
        if (!Number.isNaN(idx)) callbacks.onHoverLoomNode?.(idx);
      });
      btn.addEventListener('mouseleave', () => {
        callbacks.onHoverLoomNode?.(null);
      });
      btn.addEventListener('click', () => {
        if (!currentWorkflow || Number.isNaN(idx) || !currentWorkflow.nodes[idx]) return;
        const nextNodes = currentWorkflow.nodes.map((n, i) =>
          i === idx ? { ...n, humanInLoop: !n.humanInLoop } : n
        );
        const updated = recalculateMetrics({
          ...currentWorkflow,
          nodes: nextNodes
        });
        renderCompiledWorkflow(updated, false);
        callbacks.onUpdateWorkflow(updated);
      });
    });

    // Bind CTO Action Bar buttons
    loomResultEl.querySelector<HTMLButtonElement>('#rt-copy-brief')?.addEventListener('click', async () => {
      if (!currentWorkflow) return;
      const md = buildArchitectureMarkdown(currentWorkflow);
      const ok = await copyTextToClipboard(md);
      showToast(ok ? 'Architecture Brief copied as Markdown' : 'Clipboard unavailable');
    });

    loomResultEl.querySelector<HTMLButtonElement>('#rt-download-md')?.addEventListener('click', () => {
      if (!currentWorkflow) return;
      const md = buildArchitectureMarkdown(currentWorkflow);
      downloadMarkdownFile('magnus-loom-architecture.md', md);
      showToast('Downloaded magnus-loom-architecture.md');
    });

    loomResultEl.querySelector<HTMLButtonElement>('#rt-copy-link')?.addEventListener('click', async () => {
      if (!currentWorkflow) return;
      const url = callbacks.onShareLoomUrl
        ? callbacks.onShareLoomUrl(currentWorkflow)
        : buildDefaultShareUrl(currentWorkflow);
      const ok = await copyTextToClipboard(url);
      showToast(ok ? 'Shareable Loom link copied' : 'Clipboard unavailable');
    });

    if (isNewWorkflow) {
      seedAuditForWorkflow(wf);
    }
    syncAuditVisibility();
  }

  function renderHotspot(hotspot: InteractiveHotspot | null): void {
    currentHotspot = hotspot;
    if (!hotspot) {
      hotspotCardEl.classList.remove('is-open');
      hotspotCardEl.setAttribute('aria-hidden', 'true');
      syncAuditVisibility();
      syncControlHintVisibility();
      return;
    }

    const detailsHtml = hotspot.details.length
      ? `<ul class="rt-hotspot-list">${hotspot.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>`
      : '';

    const tagsHtml = hotspot.tags?.length
      ? `<div class="rt-tag-list">${hotspot.tags.map((t) => `<span class="rt-tag">${escapeHtml(t)}</span>`).join('')}</div>`
      : '';

    const alreadyMastered = masteredProjects.has(hotspot.id);
    const miniGame = hotspot.miniGame;
    const optimalOption = miniGame?.options.find((o) => o.isOptimal);

    const miniGameHtml = miniGame
      ? `
      <div class="rt-minigame ${alreadyMastered ? 'is-mastered' : ''}" id="rt-minigame">
        <div class="rt-minigame-head">
          <span class="rt-kicker">TRY THE ARCHITECTURE DECISION</span>
          <span class="rt-mono rt-minigame-badge" id="rt-minigame-badge" ${alreadyMastered ? '' : 'hidden'}>LAB MASTERED</span>
        </div>
        <p class="rt-minigame-prompt">${escapeHtml(miniGame.prompt)}</p>
        <div class="rt-minigame-options">
          ${miniGame.options
            .map(
              (opt, idx) => `
            <button
              type="button"
              class="rt-minigame-choice ${alreadyMastered && opt.isOptimal ? 'is-optimal' : ''}"
              data-opt-index="${idx}"
            >
              <span class="rt-mono rt-minigame-opt-key">${idx === 0 ? 'A' : 'B'}</span>
              <span class="rt-minigame-opt-text">${escapeHtml(opt.label)}</span>
            </button>
          `
            )
            .join('')}
        </div>
        <div
          class="rt-minigame-feedback ${alreadyMastered ? 'is-optimal' : ''}"
          id="rt-minigame-feedback"
          ${alreadyMastered && optimalOption ? '' : 'hidden'}
        >${alreadyMastered && optimalOption ? escapeHtml(optimalOption.feedback) : ''}</div>
      </div>
      `
      : '';

    const actionHtml =
      hotspot.actionId && hotspot.actionLabel
        ? `<button type="button" class="rt-primary-btn rt-btn-sm" id="rt-hotspot-action">
             <span>${escapeHtml(hotspot.actionLabel)}</span>
             <span class="rt-btn-arrow">&rarr;</span>
           </button>`
        : '';

    const linkHtml = hotspot.url
      ? `<a class="rt-ghost-btn rt-btn-sm" href="${escapeHtml(hotspot.url)}" target="_blank" rel="noopener noreferrer">
           ${escapeHtml(hotspot.urlLabel || 'Open Link')} &nearr;
         </a>`
      : '';

    hotspotInnerEl.innerHTML = `
      <div class="rt-hotspot-head">
        <div class="rt-kicker">${escapeHtml(hotspot.kicker)}</div>
        <button type="button" class="rt-close-btn" id="rt-hotspot-close" aria-label="Close panel">&times;</button>
      </div>
      <h3 class="rt-hotspot-title">${escapeHtml(hotspot.title)}</h3>
      <p class="rt-hotspot-summary">${escapeHtml(hotspot.summary)}</p>
      ${detailsHtml}
      ${miniGameHtml}
      ${tagsHtml}
      ${actionHtml || linkHtml ? `<div class="rt-hotspot-actions">${actionHtml}${linkHtml}</div>` : ''}
    `;

    hotspotInnerEl.querySelector('#rt-hotspot-close')?.addEventListener('click', () => {
      renderHotspot(null);
      callbacks.onCloseHotspot();
    });

    if (miniGame) {
      const mgEl = hotspotInnerEl.querySelector<HTMLElement>('#rt-minigame');
      const badgeEl = hotspotInnerEl.querySelector<HTMLElement>('#rt-minigame-badge');
      const feedbackEl = hotspotInnerEl.querySelector<HTMLElement>('#rt-minigame-feedback');
      const choiceBtns = Array.from(
        hotspotInnerEl.querySelectorAll<HTMLButtonElement>('.rt-minigame-choice')
      );

      choiceBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.optIndex);
          const opt = miniGame.options[idx];
          if (!opt) return;

          choiceBtns.forEach((b) => b.classList.remove('is-optimal', 'is-suboptimal'));

          if (opt.isOptimal) {
            btn.classList.add('is-optimal');
            mgEl?.classList.add('is-mastered');
            if (badgeEl) badgeEl.hidden = false;
            if (feedbackEl) {
              feedbackEl.hidden = false;
              feedbackEl.classList.remove('is-suboptimal');
              feedbackEl.classList.add('is-optimal');
              feedbackEl.textContent = opt.feedback;
            }
            if (!masteredProjects.has(hotspot.id)) {
              masteredProjects.add(hotspot.id);
              callbacks.onMasterProject?.(hotspot.id);
            }
          } else {
            btn.classList.add('is-suboptimal');
            if (feedbackEl) {
              feedbackEl.hidden = false;
              feedbackEl.classList.remove('is-optimal');
              feedbackEl.classList.add('is-suboptimal');
              feedbackEl.innerHTML = `${escapeHtml(opt.feedback)} <span class="rt-minigame-retry">Try the other architecture &rarr;</span>`;
            }
          }
        });
      });
    }

    if (hotspot.actionId) {
      const actionId = hotspot.actionId;
      hotspotInnerEl.querySelector('#rt-hotspot-action')?.addEventListener('click', () => {
        callbacks.onHotspotAction(actionId);
      });
    }

    hotspotCardEl.classList.add('is-open');
    hotspotCardEl.setAttribute('aria-hidden', 'false');
    syncAuditVisibility();
    syncControlHintVisibility();
  }

  railToggleBtn.addEventListener('click', () => {
    railCollapsed = !railCollapsed;
    controlsRailEl.classList.toggle('is-collapsed', railCollapsed);
    railToggleBtn.setAttribute('aria-expanded', String(!railCollapsed));
    railToggleBtn.title = railCollapsed ? 'Show controls' : 'Collapse controls';
    railToggleIconEl.textContent = railCollapsed ? '+' : '−';
  });

  railBikeBtn.addEventListener('click', () => callbacks.onToggleBike());
  railMapBtn.addEventListener('click', () => callbacks.onToggleMapMode?.());
  railTimeBtn.addEventListener('click', () => callbacks.onCycleTimeOfDay());
  railWeatherBtn.addEventListener('click', () => callbacks.onCycleWeather?.());
  railPhotoBtn.addEventListener('click', () => callbacks.onTogglePhotoMode?.());

  // ---------------------------------------------------------------------------
  // Modal & Drawer State Controllers
  // ---------------------------------------------------------------------------
  function setCvOpen(open: boolean): void {
    cvOpen = open;
    cvBackdropEl.classList.toggle('is-open', open);
    cvBackdropEl.setAttribute('aria-hidden', String(!open));
    syncControlHintVisibility();
  }

  function setNoteOpen(open: boolean): void {
    noteOpen = open;
    noteBackdropEl.classList.toggle('is-open', open);
    noteBackdropEl.setAttribute('aria-hidden', String(!open));
    syncControlHintVisibility();
  }

  function setGuideOpen(open: boolean): void {
    guideOpen = open;
    if (open) {
      renderSecretsChecklist();
    }
    guideBackdropEl.classList.toggle('is-open', open);
    guideBackdropEl.setAttribute('aria-hidden', String(!open));
    syncControlHintVisibility();
  }

  function setPhotoModeInternal(active: boolean): void {
    photoMode = active;
    if (active) {
      setCvOpen(false);
      setNoteOpen(false);
      setGuideOpen(false);
      proximityPillEl.classList.remove('is-visible');
      proximityPillEl.setAttribute('aria-hidden', 'true');
      focusReticleEl.classList.remove('is-visible');
      focusReticleEl.setAttribute('aria-hidden', 'true');
      airtimeEl.classList.remove('is-visible');
      airtimeEl.setAttribute('aria-hidden', 'true');
    }
    root.classList.toggle('is-photo-mode', active);
    photoBarEl.classList.toggle('is-active', active);
    photoBarEl.setAttribute('aria-hidden', String(!active));
    syncControlHintVisibility();
  }

  function openLoomStudio(workflow?: CompiledWorkflow): void {
    setCvOpen(false);
    setNoteOpen(false);
    setGuideOpen(false);
    if (currentHotspot) {
      renderHotspot(null);
    }
    if (!loomOpen) {
      loomOpen = true;
      loomDrawerEl.classList.add('is-open');
      loomDrawerEl.setAttribute('aria-hidden', 'false');
      callbacks.onLoomOpenChange(true);
    }
    syncControlHintVisibility();
    if (workflow) {
      loomInputEl.value = workflow.prompt;
      renderCompiledWorkflow(workflow, true);
    } else {
      syncComposerState();
      syncAuditVisibility();
    }
  }

  function closeLoomStudio(): void {
    if (!loomOpen) return;
    loomOpen = false;
    loomDrawerEl.classList.remove('is-open');
    loomDrawerEl.setAttribute('aria-hidden', 'true');
    callbacks.onHoverLoomNode?.(null);
    syncAuditVisibility();
    syncControlHintVisibility();
    callbacks.onLoomOpenChange(false);
  }

  function triggerCompile(): void {
    const raw = loomInputEl.value.trim() || PROCESS_PRESETS[0].prompt;
    if (!loomInputEl.value.trim()) {
      loomInputEl.value = raw;
    }
    loomPreviewChaos = false;
    const compiled = callbacks.onCompileProcess(raw);
    renderCompiledWorkflow(compiled, true);
  }

  // ---------------------------------------------------------------------------
  // Event Wiring
  // ---------------------------------------------------------------------------
  brandHomeBtn.addEventListener('click', () => callbacks.onFastTravel('overlook'));
  btnCv.addEventListener('click', () => {
    setNoteOpen(false);
    setGuideOpen(false);
    setCvOpen(true);
  });
  btnNote.addEventListener('click', () => {
    setCvOpen(false);
    setGuideOpen(false);
    setNoteOpen(true);
  });
  btnLoom.addEventListener('click', () => {
    callbacks.onFastTravel('loom');
    openLoomStudio(currentWorkflow ?? undefined);
  });
  btnBike.addEventListener('click', () => callbacks.onToggleBike());
  btnTime.addEventListener('click', () => callbacks.onCycleTimeOfDay());
  btnSound.addEventListener('click', () => callbacks.onToggleSound());
  btnGuide.addEventListener('click', () => {
    setCvOpen(false);
    setNoteOpen(false);
    setGuideOpen(!guideOpen);
  });
  btnMap.addEventListener('click', () => {
    callbacks.onToggleMapMode?.();
  });

  photoCaptureBtn.addEventListener('click', () => {
    callbacks.onCaptureWallpaper?.();
  });

  photoExitBtn.addEventListener('click', () => {
    if (callbacks.onTogglePhotoMode) {
      callbacks.onTogglePhotoMode();
    } else {
      setPhotoModeInternal(false);
    }
  });

  compassBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.landmark as LandmarkId;
      if (id) callbacks.onFastTravel(id);
    });
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.presetIndex);
      const preset = PROCESS_PRESETS[idx];
      if (!preset) return;
      loomInputEl.value = preset.prompt;
      triggerCompile();
    });
  });

  loomCompileBtn.addEventListener('click', triggerCompile);

  auditBurstBtn.addEventListener('click', () => {
    callbacks.onTriggerLoomBurst?.();
  });

  auditApproveAllBtn.addEventListener('click', () => {
    if (pendingExceptions.size === 0) return;
    const queued = Array.from(pendingExceptions.values());
    pendingExceptions.clear();

    for (const rec of queued) {
      if (callbacks.onResolveException) {
        callbacks.onResolveException(rec.id, 'approve');
      } else {
        auditTicker.unshift({
          traceId: `trace-${++traceSeq}`,
          type: 'approved',
          record: rec,
          latencyMs:
            rec.latencyMs ?? Math.max(90, Math.round((currentWorkflow?.cycleTimeSeconds ?? 0.68) * 1000)),
          ref: rec.ref,
          entity: rec.entity,
          detail: 'Approved -> Tower 05',
          confidencePct: Math.round(rec.confidence * 100)
        });
      }
    }
    if (!callbacks.onResolveException) {
      auditTicker = auditTicker.slice(0, 5);
    }
    renderAuditPanel();
  });

  loomEditPromptBtn.addEventListener('click', () => {
    composerExpanded = true;
    syncComposerState();
    loomInputEl.focus();
  });

  loomCancelEditBtn.addEventListener('click', () => {
    composerExpanded = false;
    syncComposerState();
  });

  loomResetBtn.addEventListener('click', () => {
    currentWorkflow = null;
    composerExpanded = true;
    loomPreviewChaos = false;
    pendingExceptions.clear();
    auditTicker = [];
    selectedTrace = null;
    renderTraceInspector();
    loomResultEl.hidden = true;
    loomResultEl.innerHTML = '';
    loomResetBtn.hidden = true;
    loomInputEl.value = '';
    setLoomBurstStateInternal(false);
    syncComposerState();
    syncAuditVisibility();
    callbacks.onHoverLoomNode?.(null);
    callbacks.onResetLoom();
  });

  loomCloseBtn.addEventListener('click', closeLoomStudio);

  loomInputEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      triggerCompile();
    }
  });
  loomInputEl.addEventListener('keyup', (e) => e.stopPropagation());

  cvCloseBtn.addEventListener('click', () => setCvOpen(false));
  cvBackdropEl.addEventListener('click', (e) => {
    if (e.target === cvBackdropEl) setCvOpen(false);
  });
  cvCopyEmailBtn.addEventListener('click', async () => {
    const ok = await copyTextToClipboard(MAGNUS_PROFILE.email);
    showToast(ok ? `Copied ${MAGNUS_PROFILE.email}` : 'Clipboard unavailable');
  });

  noteCloseBtn.addEventListener('click', () => setNoteOpen(false));
  noteBackdropEl.addEventListener('click', (e) => {
    if (e.target === noteBackdropEl) setNoteOpen(false);
  });
  noteToLoomBtn.addEventListener('click', () => {
    setNoteOpen(false);
    callbacks.onFastTravel('loom');
    openLoomStudio(currentWorkflow ?? undefined);
  });
  noteToCvBtn.addEventListener('click', () => {
    setNoteOpen(false);
    setCvOpen(true);
  });

  guideCloseBtn.addEventListener('click', () => setGuideOpen(false));
  guideBackdropEl.addEventListener('click', (e) => {
    if (e.target === guideBackdropEl) setGuideOpen(false);
  });
  guidePhotoBtn.addEventListener('click', () => {
    setGuideOpen(false);
    if (callbacks.onTogglePhotoMode) {
      callbacks.onTogglePhotoMode();
    } else {
      setPhotoModeInternal(true);
    }
  });
  guideMusicBtn.addEventListener('click', () => {
    callbacks.onToggleMusic?.();
  });
  guideWeatherBtn.addEventListener('click', () => {
    callbacks.onCycleWeather?.();
  });
  for (const btn of qualityBtns) {
    btn.addEventListener('click', () => callbacks.onSetQuality?.(btn.dataset.quality as QualityMode));
  }

  // Layered Escape closes ONLY the top-most open layer:
  // Photo Mode -> Guide/Note/CV modal -> Hotspot card -> Loom studio
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (photoMode) {
      e.stopImmediatePropagation();
      if (callbacks.onTogglePhotoMode) {
        callbacks.onTogglePhotoMode();
      } else {
        setPhotoModeInternal(false);
      }
    } else if (guideOpen) {
      e.stopImmediatePropagation();
      setGuideOpen(false);
    } else if (noteOpen) {
      e.stopImmediatePropagation();
      setNoteOpen(false);
    } else if (cvOpen) {
      e.stopImmediatePropagation();
      setCvOpen(false);
    } else if (currentHotspot) {
      e.stopImmediatePropagation();
      renderHotspot(null);
      callbacks.onCloseHotspot();
    } else if (loomOpen && selectedTrace) {
      e.stopImmediatePropagation();
      selectedTrace = null;
      renderTraceInspector();
      renderAuditPanel();
    } else if (loomOpen) {
      e.stopImmediatePropagation();
      closeLoomStudio();
    }
  });

  // ---------------------------------------------------------------------------
  // Mobile Touch Joystick
  // ---------------------------------------------------------------------------
  let joyPointerId: number | null = null;
  let joyCenterX = 0;
  let joyCenterY = 0;
  const joyMaxRadius = 38;

  function updateJoystickFromClient(clientX: number, clientY: number): void {
    const dx = clientX - joyCenterX;
    const dy = clientY - joyCenterY;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, joyMaxRadius);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clampedDist;
    const ky = Math.sin(angle) * clampedDist;

    joystickKnobEl.style.transform = `translate(${kx}px, ${ky}px)`;
    const right = kx / joyMaxRadius;
    const forward = -ky / joyMaxRadius;
    callbacks.onJoystickMove(forward, right);
  }

  joystickEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    joyPointerId = e.pointerId;
    joystickEl.setPointerCapture(e.pointerId);
    const rect = joystickEl.getBoundingClientRect();
    joyCenterX = rect.left + rect.width * 0.5;
    joyCenterY = rect.top + rect.height * 0.5;
    joystickEl.classList.add('is-active');
    updateJoystickFromClient(e.clientX, e.clientY);
  });

  joystickEl.addEventListener('pointermove', (e) => {
    if (joyPointerId !== e.pointerId) return;
    e.preventDefault();
    updateJoystickFromClient(e.clientX, e.clientY);
  });

  function resetJoystick(e: PointerEvent): void {
    if (joyPointerId !== e.pointerId) return;
    joyPointerId = null;
    joystickEl.classList.remove('is-active');
    joystickKnobEl.style.transform = 'translate(0px, 0px)';
    callbacks.onJoystickMove(0, 0);
  }

  joystickEl.addEventListener('pointerup', resetJoystick);
  joystickEl.addEventListener('pointercancel', resetJoystick);

  function setLoomBurstStateInternal(active: boolean): void {
    loomBurstActive = active;
    auditBurstBtn.classList.toggle('is-bursting', active);
    auditBurstBtn.setAttribute('aria-pressed', String(active));
    auditBurstLabelEl.textContent = active ? 'Running 25× Cascade...' : 'Burst 25×';
  }

  // ---------------------------------------------------------------------------
  // Public HudController API
  // ---------------------------------------------------------------------------
  return {
    setActiveLandmark(id: LandmarkId): void {
      if (currentLandmark === id) return;
      currentLandmark = id;
      compassBtns.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.landmark === id);
      });
    },

    setHotspot(hotspot: InteractiveHotspot | null): void {
      renderHotspot(hotspot);
    },

    setBikeState(riding: boolean, watts: number, speedKmh: number): void {
      bikeRiding = riding;
      btnBike.classList.toggle('is-active', riding);
      railBikeBtn.classList.toggle('is-active', riding);
      if (riding) {
        runningStride = false;
        btnBike.classList.remove('is-running');
        const kmh = Math.max(0, Math.round(speedKmh));
        if (kmh === 0) {
          bikeLabelEl.textContent = '0W · SHIV';
        } else {
          const w = Math.max(0, Math.round(watts));
          bikeLabelEl.textContent = kmh > 2 ? `${w}W · ${kmh} KM/H` : `${w}W · SHIV`;
        }
      } else if (!runningStride) {
        bikeLabelEl.textContent = 'SHIV · B';
      }
    },

    setRunningState(running: boolean, speedKmh: number): void {
      if (bikeRiding) {
        runningStride = false;
        btnBike.classList.remove('is-running');
        return;
      }
      runningStride = running;
      btnBike.classList.toggle('is-running', running);
      if (running) {
        bikeLabelEl.textContent = `${formatRunPace(speedKmh)} · RUN`;
      } else {
        bikeLabelEl.textContent = 'SHIV · B';
      }
    },

    setTimeOfDayLabel(preset: TimeOfDayPreset): void {
      timeLabelEl.textContent = TIME_LABELS[preset] || 'Golden Hour';
    },

    setSoundState(enabled: boolean): void {
      btnSound.classList.toggle('is-active', enabled);
      btnSound.setAttribute('aria-pressed', String(enabled));
      soundLabelEl.textContent = enabled ? 'SOUND' : 'MUTE';
    },

    openLoomStudio,
    closeLoomStudio,
    isLoomOpen(): boolean {
      return loomOpen;
    },

    syncWorkflow(workflow: CompiledWorkflow): void {
      loomInputEl.value = workflow.prompt;
      renderCompiledWorkflow(workflow, true);
    },

    openCvModal(): void {
      setNoteOpen(false);
      setGuideOpen(false);
      setCvOpen(true);
    },

    openNoteModal(): void {
      setCvOpen(false);
      setGuideOpen(false);
      setNoteOpen(true);
    },

    openGuideModal(): void {
      setCvOpen(false);
      setNoteOpen(false);
      setGuideOpen(true);
    },

    hideControlHint(): void {
      controlHintDismissed = true;
      syncControlHintVisibility();
    },

    dismissLoader(): void {
      loaderEl?.classList.add('is-dismissed');
      window.setTimeout(() => loaderEl?.remove(), 850);
    },

    showToast,

    setProximityPrompt(label: string | null, keyHint = 'E'): void {
      const visible =
        Boolean(label) && !loomOpen && !cvOpen && !noteOpen && !guideOpen && !photoMode && !mapMode && !currentHotspot && !ttActive;
      if (visible && label) {
        proxKeyEl.textContent = keyHint;
        const isClickHint = keyHint.trim().toLowerCase() === 'click';
        proxTextEl.textContent = isClickHint ? `· ${label}` : `or Click · ${label}`;
      }
      proximityPillEl.classList.toggle('is-visible', visible);
      proximityPillEl.setAttribute('aria-hidden', String(!visible));
    },

    setDiscoveryProgress(found: number, total: number): void {
      if (found <= 0) {
        discoveryBadgeEl.hidden = true;
        return;
      }
      discoveryBadgeEl.hidden = false;
      discoveryTextEl.textContent = `${found} / ${total} FOUND`;
      discoveryBadgeEl.classList.toggle('is-complete', found >= total && total > 0);
    },

    setSpoolProgress(collected: number, total: number): void {
      if (collected <= 0) {
        spoolBadgeEl.hidden = true;
        return;
      }
      const safeTotal = total > 0 ? total : 5;
      spoolBadgeEl.hidden = false;
      spoolTextEl.textContent = `SPOOLS · ${collected} / ${safeTotal}`;
      spoolBadgeEl.classList.toggle('is-complete', collected >= safeTotal);
    },

    pushLoomPacketEvent,

    setTimeTrialState(state: TimeTrialState, watts: number): void {
      ttActive = state.active;
      ttPillEl.classList.toggle('is-active', state.active);
      ttPillEl.setAttribute('aria-hidden', String(!state.active));
      toastEl.classList.toggle('is-below-tt', state.active || mapMode);

      if (!state.active) return;

      ttTimeEl.textContent = formatTimer(state.elapsedSec);
      ttGateEl.textContent = `GATE ${state.gateIndex}/${state.totalGates}`;
      ttWattsEl.textContent = `${Math.max(0, Math.round(watts))}W`;

      if (state.lastSplitDelta !== null) {
        const sign = state.lastSplitDelta <= 0 ? '' : '+';
        ttDeltaEl.textContent = `${sign}${state.lastSplitDelta.toFixed(2)}s`;
        ttDeltaEl.classList.toggle('is-ahead', state.lastSplitDelta <= 0);
        ttDeltaEl.classList.toggle('is-behind', state.lastSplitDelta > 0);
        ttDeltaEl.hidden = false;
      } else if (state.bestSec !== null) {
        ttDeltaEl.textContent = `PB ${formatTimer(state.bestSec)}`;
        ttDeltaEl.classList.remove('is-ahead', 'is-behind');
        ttDeltaEl.hidden = false;
      } else {
        ttDeltaEl.hidden = true;
      }
    },

    setFocusReticle(reticle: { x: number; y: number; label: string; hint: string } | null): void {
      const visible = Boolean(reticle) && !cvOpen && !noteOpen && !guideOpen && !photoMode && !currentHotspot;
      focusReticleEl.classList.toggle('is-visible', visible);
      focusReticleEl.setAttribute('aria-hidden', String(!visible));
      if (!visible || !reticle) return;

      focusReticleEl.style.transform = `translate3d(${reticle.x.toFixed(1)}px, ${reticle.y.toFixed(1)}px, 0)`;
      if (reticle.label !== lastReticleLabel) {
        lastReticleLabel = reticle.label;
        focusLabelEl.textContent = reticle.label;
      }
      if (reticle.hint !== lastReticleHint) {
        lastReticleHint = reticle.hint;
        focusHintEl.textContent = reticle.hint;
      }
    },

    setLoomBurstState(active: boolean): void {
      if (loomBurstActive === active) return;
      setLoomBurstStateInternal(active);
    },

    setPhotoMode(active: boolean): void {
      setPhotoModeInternal(active);
    },

    showAirtime,

    unlockSecret(secretId: SecretId): void {
      if (unlockedSecrets.has(secretId)) return;
      unlockedSecrets.add(secretId);
      renderSecretsChecklist();
    },

    setMapMode(active: boolean): void {
      mapMode = active;
      btnMap.classList.toggle('is-active', active);
      btnMap.setAttribute('aria-pressed', String(active));
      mapPillEl.classList.toggle('is-active', active);
      mapPillEl.setAttribute('aria-hidden', String(!active));
      toastEl.classList.toggle('is-below-tt', ttActive || active);
      if (active) {
        proximityPillEl.classList.remove('is-visible');
        proximityPillEl.setAttribute('aria-hidden', 'true');
      }
      syncControlHintVisibility();
    },

    setWeatherLabel(mode: 'clear' | 'rain' | 'fog'): void {
      const label = WEATHER_LABELS[mode] || 'Clear';
      guideWeatherLabelEl.textContent = `Weather: ${label}`;
      guideWeatherBtn.classList.toggle('is-active', mode !== 'clear');
      railWeatherLabelEl.textContent = `Weather · ${label}`;
      railWeatherBtn.classList.toggle('is-active', mode !== 'clear');
    },

    setQuality(mode: QualityMode, level: QualityLevel): void {
      for (const btn of qualityBtns) {
        const active = btn.dataset.quality === mode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
      const levelText =
        level === 'high' ? 'full shadows, glow and glass' : 'softer details for smoother frames on this device';
      qualityDescEl.textContent =
        mode === 'auto' ? `Auto picked ${level === 'high' ? 'High' : 'Light'}: ${levelText}.` : `${levelText[0].toUpperCase()}${levelText.slice(1)}.`;
    }
  };
}
