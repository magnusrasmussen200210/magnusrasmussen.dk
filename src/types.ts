import * as THREE from 'three';

export type LandmarkId = 'overlook' | 'workshop' | 'projects' | 'loom';

export type TimeOfDayPreset = 'golden' | 'morning' | 'noon' | 'twilight';

export interface LandmarkDef {
  id: LandmarkId;
  label: string;
  subtitle: string;
  position: [number, number, number];
  spawnOffset: [number, number];
  cameraOffset: [number, number, number];
}

export interface InspectViewSpec {
  /** Camera offset in hotspot parent / world space relative to hotspot position */
  offset: [number, number, number];
  /** Optional look-at offset relative to hotspot position */
  lookOffset?: [number, number, number];
  /** If true, offset is transformed by the hotspot's parent world quaternion */
  localToParent?: boolean;
}

export interface InteractiveHotspot {
  id: string;
  title: string;
  kicker: string;
  category: 'workshop' | 'project' | 'loom' | 'easter-egg';
  position: THREE.Vector3;
  radius: number;
  summary: string;
  details: string[];
  tags?: string[];
  url?: string;
  urlLabel?: string;
  actionId?:
    | 'toggle-bike'
    | 'toggle-tie'
    | 'toggle-music'
    | 'open-loom'
    | 'run-xflow-loom'
    | 'open-cv'
    | 'open-note';
  actionLabel?: string;
  object3D?: THREE.Object3D;
  inspectView?: InspectViewSpec;
  miniGame?: MiniGameSpec;
}

export interface MiniGameOption {
  label: string;
  isOptimal: boolean;
  feedback: string;
}

export interface MiniGameSpec {
  prompt: string;
  options: [MiniGameOption, MiniGameOption];
}

export type ExecutionMode = 'deterministic' | 'llm' | 'hybrid';

export interface WorkflowNodeSpec {
  id: string;
  title: string;
  role: 'ingest' | 'classify' | 'automate' | 'guardrail' | 'output';
  engine: string;
  mode: ExecutionMode;
  ruleSummary: string;
  description: string;
  humanInLoop: boolean;
  automationRate: number; // 0..1
  latencyMs: number;
}

export interface WorkflowSampleRecord {
  id: string;
  ref: string;
  entity: string;
  amountOrMetric: string;
  classification: string;
  ruleApplied: string;
  confidence: number; // 0.52..0.99
  holdReason: string;
  checks?: string[];
  latencyMs?: number;
}

export interface LoomPacketEvent {
  type: 'posted' | 'held' | 'approved' | 'rejected';
  record: WorkflowSampleRecord;
  towerIndex: number;
  latencyMs: number;
  timestamp: number;
}

export interface MagnusProofSpec {
  badge: string;
  headline: string;
  metrics: string[];
}

export interface CompiledWorkflow {
  id: string;
  prompt: string;
  title: string;
  domain: string;
  beforePain: string;
  afterOutcome: string;
  monthlyVolume: number;
  hoursSavedPerWeek: number;
  errorReductionPct: number;
  monthlyRunCostUsd: number;
  cycleTimeSeconds: number;
  straightThroughRate: number; // 0..1
  costBreakdown: string;
  confidenceThreshold: number; // 0.5..0.99
  nodes: WorkflowNodeSpec[];
  sampleRecords: WorkflowSampleRecord[];
  magnusNote: string;
  magnusProof: MagnusProofSpec;
  stack: string[];
}

export interface TimeTrialState {
  active: boolean;
  elapsedSec: number;
  gateIndex: number;
  totalGates: number;
  targetSec: number;
  bestSec: number | null;
  lastSplitDelta: number | null;
}

export interface WorldCallbacks {
  onSelectHotspot: (hotspot: InteractiveHotspot | null) => void;
  onEnterLandmark: (id: LandmarkId) => void;
  onToggleBike: (riding: boolean) => void;
  onToggleTie: (wearing: boolean) => void;
  onThreadPluck: (intensity: number) => void;
  onStepSound: (isBike: boolean, speed: number) => void;
}
