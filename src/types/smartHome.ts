export type RoomId = 'living_room' | 'bedroom' | 'kitchen';

export type PowerMode = 'grid' | 'inverter' | 'solar_backup';

export const POWER_CAPS: Record<PowerMode, number> = {
  grid: 3500,
  inverter: 1500,
  solar_backup: 1000,
};

export const DEVICE_WATTS = {
  livingAc: 1200,
  bedroomAc: 900,
  livingLight: 30,
  bedroomLight: 30,
  kitchenLight: 30,
  kettle: 1500,
  stove: 1400,
  tv: 150,
} as const;

export interface SmartHomeState {
  powerMode: PowerMode;
  peakTariff: boolean;
  awayMode: boolean;
  frontDoorLocked: boolean;
  livingRoom: {
    occupied: boolean;
    acOn: boolean;
    acTemp: number;
    balconyDoorOpen: boolean;
    lightOn: boolean;
    lightLevel: number;
    ambientLux: number;
    tvOn: boolean;
  };
  bedroom: {
    occupied: boolean;
    acOn: boolean;
    acTemp: number;
    windowOpen: boolean;
    lightOn: boolean;
    lightLevel: number;
    ambientLux: number;
  };
  kitchen: {
    occupied: boolean;
    lightOn: boolean;
    lightLevel: number;
    kettleOn: boolean;
    stoveOn: boolean;
    smokeDetected: boolean;
    waterLeakDetected: boolean;
    ventFanOn: boolean;
  };
}

export type PriorityTier = 1 | 2 | 3 | 4;

export type DecisionStatus = 'ALLOWED' | 'BLOCKED' | 'OVERRIDDEN' | 'ABSTAINED';

export type TargetDevice =
  | 'ac'
  | 'light'
  | 'kettle'
  | 'stove'
  | 'tv'
  | 'door_lock'
  | 'balcony_door'
  | 'window'
  | 'smoke'
  | 'water_leak'
  | 'power_mode'
  | 'away_mode'
  | 'unknown';

export interface ParsedIntent {
  rawText: string;
  normalizedText: string;
  zawgyiConverted: boolean;
  detectedLanguage: 'my_colloquial' | 'my_literary' | 'code_switch' | 'en';
  action:
    | 'turn_on'
    | 'turn_off'
    | 'set_temp'
    | 'set_power_mode'
    | 'open'
    | 'close'
    | 'lock'
    | 'unlock'
    | 'trigger_emergency'
    | 'clear_emergency'
    | 'query_status'
    | 'unknown';
  room: RoomId | null;
  device: TargetDevice;
  value?: number | PowerMode;
  isWhatIf: boolean;
  hypotheticalPowerMode?: PowerMode;
  proDropResolved: boolean;
  parserSource: 'offline_nlp' | 'local_llm';
}

export interface PrologRule {
  id: string;
  tier: PriorityTier;
  tierName:
    | 'Safety Interlock'
    | 'Energy & Power-Mode'
    | 'User Preference'
    | 'Default Routine';
  name: string;
  prologClause: string;
  summaryEn: string;
  summaryMy: string;
}

export interface ProofNode {
  goal: string;
  ruleId: string;
  tier: PriorityTier;
  status: 'PROVED' | 'BLOCKED' | 'OVERRIDDEN' | 'ASSUMED';
  detailEn: string;
  detailMy: string;
  children?: ProofNode[];
}

export interface WhatIfDiffItem {
  label: string;
  liveValue: string;
  hypotheticalValue: string;
  impact: 'safe' | 'blocked' | 'override';
}

export interface InferenceResult {
  intent: ParsedIntent;
  decision: DecisionStatus;
  prologQuery: string;
  assumptions: string[];
  firedRuleIds: string[];
  blockedByRuleId: string | null;
  proofTree: ProofNode[];
  explanationEn: string;
  explanationMy: string;
  currentWatts: number;
  projectedWatts: number;
  powerCapWatts: number;
  nextState: SmartHomeState;
  isWhatIf: boolean;
  whatIfDiff: WhatIfDiffItem[];
}

export interface DemoScenario {
  id: string;
  titleEn: string;
  titleMy: string;
  badge: string;
  tierHint: PriorityTier | 0;
  command: string;
  isWhatIf?: boolean;
  setupState?: Partial<SmartHomeState>;
  descriptionEn: string;
}

export interface LlmConfig {
  enabled: boolean;
  provider: 'ollama' | 'lmstudio';
  endpoint: string;
  model: string;
}

export interface DiscourseContext {
  lastRoom: RoomId | null;
  lastDevice: TargetDevice | null;
}

export const INITIAL_HOME_STATE: SmartHomeState = {
  powerMode: 'grid',
  peakTariff: false,
  awayMode: false,
  frontDoorLocked: true,
  livingRoom: {
    occupied: true,
    acOn: false,
    acTemp: 24,
    balconyDoorOpen: false,
    lightOn: true,
    lightLevel: 70,
    ambientLux: 320,
    tvOn: false,
  },
  bedroom: {
    occupied: false,
    acOn: false,
    acTemp: 24,
    windowOpen: false,
    lightOn: false,
    lightLevel: 0,
    ambientLux: 180,
  },
  kitchen: {
    occupied: false,
    lightOn: false,
    lightLevel: 0,
    kettleOn: false,
    stoveOn: false,
    smokeDetected: false,
    waterLeakDetected: false,
    ventFanOn: false,
  },
};
