import React, { useCallback, useMemo, useState } from 'react';
import { Camera, Layers, Sparkles } from 'lucide-react';
import { CommandConsole } from './components/CommandConsole';
import { LlmSettingsModal } from './components/LlmSettingsModal';
import { ProofInspector } from './components/ProofInspector';
import { TopHud } from './components/TopHud';
import {
  DEMO_SCENARIOS,
  PROLOG_KB_SOURCE,
  PROLOG_RULES,
  computeTotalWatts,
  evaluateProlog,
  parseCommand,
  runWhatIf,
} from './engine';
import { CameraPreset } from './scene/CameraRig';
import { SmartHomeScene } from './scene/SmartHomeScene';
import {
  DemoScenario,
  DiscourseContext,
  INITIAL_HOME_STATE,
  InferenceResult,
  LlmConfig,
  ParsedIntent,
  PowerMode,
  RoomId,
  SmartHomeState,
  TargetDevice,
} from './types/smartHome';

const CAMERA_PRESETS: Array<{ id: CameraPreset; label: string; myLabel: string }> = [
  { id: 'overview', label: 'Overview', myLabel: 'အားလုံး' },
  { id: 'living_room', label: 'Living', myLabel: 'ဧည့်ခန်း' },
  { id: 'bedroom', label: 'Bedroom', myLabel: 'အိပ်ခန်း' },
  { id: 'kitchen', label: 'Kitchen', myLabel: 'မီးဖိုချောင်' },
];

const INITIAL_LLM_CONFIG: LlmConfig = {
  enabled: false,
  provider: 'ollama',
  endpoint: 'http://127.0.0.1:11434',
  model: 'gemma2',
};

const INITIAL_DISCOURSE: DiscourseContext = {
  lastRoom: null,
  lastDevice: null,
};

function cloneState(s: SmartHomeState): SmartHomeState {
  return {
    ...s,
    livingRoom: { ...s.livingRoom },
    bedroom: { ...s.bedroom },
    kitchen: { ...s.kitchen },
  };
}

function applySetupState(
  base: SmartHomeState,
  setup?: Partial<SmartHomeState>
): SmartHomeState {
  if (!setup) return cloneState(base);
  return {
    ...base,
    ...setup,
    livingRoom: {
      ...base.livingRoom,
      ...(setup.livingRoom ?? {}),
    },
    bedroom: {
      ...base.bedroom,
      ...(setup.bedroom ?? {}),
    },
    kitchen: {
      ...base.kitchen,
      ...(setup.kitchen ?? {}),
    },
  };
}

function roomDisplayName(room: RoomId): string {
  if (room === 'living_room') return 'Living Room';
  if (room === 'bedroom') return 'Bedroom';
  return 'Kitchen';
}

function nextPowerMode(current: PowerMode): PowerMode {
  if (current === 'grid') return 'inverter';
  if (current === 'inverter') return 'solar_backup';
  return 'grid';
}

function buildDirectIntent(
  state: SmartHomeState,
  room: RoomId,
  device: TargetDevice,
  isWhatIf: boolean,
  overrideAction?: ParsedIntent['action'],
  overrideValue?: number | PowerMode
): ParsedIntent {
  let action: ParsedIntent['action'] = overrideAction ?? 'turn_on';
  let value: number | PowerMode | undefined = overrideValue;
  let targetRoom: RoomId | null = room;
  let rawText = '';

  switch (device) {
    case 'ac': {
      const isOn =
        room === 'bedroom' ? state.bedroom.acOn : state.livingRoom.acOn;
      if (overrideAction === 'set_temp' && typeof overrideValue === 'number') {
        action = 'set_temp';
        value = overrideValue;
        rawText = `Set ${roomDisplayName(room)} AC to ${overrideValue}°C`;
      } else {
        action = overrideAction ?? (isOn ? 'turn_off' : 'turn_on');
        rawText = `${action === 'turn_on' ? 'Turn on' : 'Turn off'} ${roomDisplayName(room)} AC`;
      }
      break;
    }
    case 'light': {
      const isOn =
        room === 'living_room'
          ? state.livingRoom.lightOn
          : room === 'bedroom'
            ? state.bedroom.lightOn
            : state.kitchen.lightOn;
      action = overrideAction ?? (isOn ? 'turn_off' : 'turn_on');
      rawText = `${action === 'turn_on' ? 'Turn on' : 'Turn off'} ${roomDisplayName(room)} Light`;
      break;
    }
    case 'tv': {
      targetRoom = 'living_room';
      action = overrideAction ?? (state.livingRoom.tvOn ? 'turn_off' : 'turn_on');
      rawText = `${action === 'turn_on' ? 'Turn on' : 'Turn off'} Living Room Smart TV`;
      break;
    }
    case 'kettle': {
      targetRoom = 'kitchen';
      action = overrideAction ?? (state.kitchen.kettleOn ? 'turn_off' : 'turn_on');
      rawText = `${action === 'turn_on' ? 'Turn on' : 'Turn off'} Kitchen Electric Kettle`;
      break;
    }
    case 'stove': {
      targetRoom = 'kitchen';
      action = overrideAction ?? (state.kitchen.stoveOn ? 'turn_off' : 'turn_on');
      rawText = `${action === 'turn_on' ? 'Turn on' : 'Turn off'} Kitchen Induction Stove`;
      break;
    }
    case 'door_lock': {
      targetRoom = 'living_room';
      action = overrideAction ?? (state.frontDoorLocked ? 'unlock' : 'lock');
      rawText = `${action === 'lock' ? 'Lock' : 'Unlock'} Front Smart Door`;
      break;
    }
    case 'balcony_door': {
      targetRoom = 'living_room';
      action =
        overrideAction ??
        (state.livingRoom.balconyDoorOpen ? 'close' : 'open');
      rawText = `${action === 'open' ? 'Open' : 'Close'} Living Room Balcony Door`;
      break;
    }
    case 'window': {
      targetRoom = 'bedroom';
      action =
        overrideAction ?? (state.bedroom.windowOpen ? 'close' : 'open');
      rawText = `${action === 'open' ? 'Open' : 'Close'} Bedroom Window`;
      break;
    }
    case 'smoke': {
      targetRoom = 'kitchen';
      action =
        overrideAction ??
        (state.kitchen.smokeDetected ? 'clear_emergency' : 'trigger_emergency');
      rawText =
        action === 'trigger_emergency'
          ? 'Trigger Kitchen Smoke Emergency'
          : 'Clear Kitchen Smoke Alarm';
      break;
    }
    case 'water_leak': {
      targetRoom = 'kitchen';
      action =
        overrideAction ??
        (state.kitchen.waterLeakDetected
          ? 'clear_emergency'
          : 'trigger_emergency');
      rawText =
        action === 'trigger_emergency'
          ? 'Trigger Kitchen Water-Leak Emergency'
          : 'Clear Kitchen Water-Leak Alert';
      break;
    }
    case 'power_mode': {
      targetRoom = null;
      const modeVal =
        typeof overrideValue === 'string'
          ? (overrideValue as PowerMode)
          : nextPowerMode(state.powerMode);
      action = 'set_power_mode';
      value = modeVal;
      const label =
        modeVal === 'grid'
          ? 'Grid (3500W)'
          : modeVal === 'inverter'
            ? 'Inverter (1500W)'
            : 'Solar Backup (1000W)';
      rawText = `Switch power mode to ${label}`;
      break;
    }
    case 'away_mode': {
      targetRoom = null;
      action = overrideAction ?? (state.awayMode ? 'turn_off' : 'turn_on');
      rawText = action === 'turn_on' ? 'Enable Away Mode' : 'Disable Away Mode';
      break;
    }
    default: {
      action = 'unknown';
      rawText = `Inspect ${device}`;
      break;
    }
  }

  return {
    rawText,
    normalizedText: rawText,
    zawgyiConverted: false,
    detectedLanguage: 'en',
    action,
    room: targetRoom,
    device,
    value,
    isWhatIf,
    hypotheticalPowerMode:
      isWhatIf && device === 'power_mode' && typeof value === 'string'
        ? (value as PowerMode)
        : undefined,
    proDropResolved: false,
    parserSource: 'offline_nlp',
  };
}

export const App: React.FC = () => {
  const [homeState, setHomeState] = useState<SmartHomeState>(() =>
    cloneState(INITIAL_HOME_STATE)
  );
  const [discourse, setDiscourse] =
    useState<DiscourseContext>(INITIAL_DISCOURSE);
  const [llmConfig, setLlmConfig] = useState<LlmConfig>(INITIAL_LLM_CONFIG);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [isWhatIfMode, setIsWhatIfMode] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<InferenceResult | null>(null);
  const [commandText, setCommandText] = useState<string>('');
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null);
  const [isLlmModalOpen, setIsLlmModalOpen] = useState<boolean>(false);
  const [isEvaluating, setIsEvaluating] = useState<boolean>(false);

  const currentWatts = useMemo(() => computeTotalWatts(homeState), [homeState]);

  const executeIntent = useCallback(
    (
      baseState: SmartHomeState,
      intent: ParsedIntent,
      forceWhatIf: boolean,
      nextDiscourseCtx?: DiscourseContext
    ) => {
      const effectiveWhatIf = forceWhatIf || intent.isWhatIf;
      const preparedIntent: ParsedIntent = effectiveWhatIf
        ? { ...intent, isWhatIf: true }
        : intent;

      const result = effectiveWhatIf
        ? runWhatIf(baseState, preparedIntent)
        : evaluateProlog(baseState, preparedIntent);

      setLastResult(result);

      if (!effectiveWhatIf) {
        setHomeState(result.nextState);
        if (nextDiscourseCtx) {
          setDiscourse(nextDiscourseCtx);
        } else if (preparedIntent.room || preparedIntent.device !== 'unknown') {
          setDiscourse((prev) => ({
            lastRoom: preparedIntent.room ?? prev.lastRoom,
            lastDevice:
              preparedIntent.device !== 'unknown'
                ? preparedIntent.device
                : prev.lastDevice,
          }));
        }
      }
    },
    []
  );

  const handleSubmitCommand = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      setIsEvaluating(true);
      setActiveScenarioId(null);
      try {
        const parsed = await parseCommand(trimmed, discourse, llmConfig);
        executeIntent(
          homeState,
          parsed.intent,
          isWhatIfMode,
          parsed.nextDiscourse
        );
      } finally {
        setIsEvaluating(false);
      }
    },
    [discourse, llmConfig, homeState, isWhatIfMode, executeIntent]
  );

  const handleDeviceAction = useCallback(
    (
      room: RoomId,
      device: TargetDevice,
      overrideAction?: ParsedIntent['action'],
      value?: number
    ) => {
      setActiveScenarioId(null);
      const intent = buildDirectIntent(
        homeState,
        room,
        device,
        isWhatIfMode,
        overrideAction,
        value
      );
      setCommandText(intent.rawText);
      executeIntent(homeState, intent, isWhatIfMode);
    },
    [homeState, isWhatIfMode, executeIntent]
  );

  const handleSelectPowerMode = useCallback(
    (mode: PowerMode) => {
      if (!isWhatIfMode && mode === homeState.powerMode) return;
      setActiveScenarioId(null);
      const intent = buildDirectIntent(
        homeState,
        'living_room',
        'power_mode',
        isWhatIfMode,
        'set_power_mode',
        mode
      );
      setCommandText(intent.rawText);
      executeIntent(homeState, intent, isWhatIfMode);
    },
    [homeState, isWhatIfMode, executeIntent]
  );

  const handleSelectScenario = useCallback(
    async (scenario: DemoScenario) => {
      setIsEvaluating(true);
      setActiveScenarioId(scenario.id);
      setCommandText(scenario.command);

      const scenarioWhatIf = Boolean(scenario.isWhatIf);
      setIsWhatIfMode(scenarioWhatIf);

      // Prepare starting state for deterministic 1-click conflict demonstration
      const stagedState = scenario.setupState
        ? applySetupState(INITIAL_HOME_STATE, scenario.setupState)
        : cloneState(homeState);

      // Seed discourse context cleanly if a pro-drop scenario is clicked first
      let stagedDiscourse = discourse;
      const isProDropDemo =
        scenario.id.toLowerCase().includes('pro') ||
        scenario.titleEn.toLowerCase().includes('pro-drop');

      if (isProDropDemo && !stagedDiscourse.lastDevice) {
        stagedDiscourse = { lastRoom: 'living_room', lastDevice: 'ac' };
        if (!scenario.setupState) {
          stagedState.livingRoom.acOn = true;
        }
      }

      if (scenario.setupState) {
        setHomeState(stagedState);
      }

      try {
        const parsed = await parseCommand(
          scenario.command,
          stagedDiscourse,
          llmConfig
        );
        executeIntent(
          stagedState,
          parsed.intent,
          scenarioWhatIf,
          parsed.nextDiscourse
        );
      } finally {
        setIsEvaluating(false);
      }
    },
    [discourse, homeState, llmConfig, executeIntent]
  );

  const handleTogglePeakTariff = useCallback(() => {
    setActiveScenarioId(null);
    setHomeState((prev) => ({
      ...prev,
      peakTariff: !prev.peakTariff,
    }));
  }, []);

  const handleResetHome = useCallback(() => {
    setHomeState(cloneState(INITIAL_HOME_STATE));
    setDiscourse(INITIAL_DISCOURSE);
    setLastResult(null);
    setCommandText('');
    setActiveScenarioId(null);
    setIsWhatIfMode(false);
    setCameraPreset('overview');
  }, []);

  return (
    <div className={`app-shell ${isWhatIfMode ? 'mode-whatif-shell' : ''}`}>
      <TopHud
        state={homeState}
        currentWatts={currentWatts}
        isWhatIfMode={isWhatIfMode}
        llmConfig={llmConfig}
        onSelectPowerMode={handleSelectPowerMode}
        onToggleWhatIf={() => setIsWhatIfMode((prev) => !prev)}
        onOpenLlmModal={() => setIsLlmModalOpen(true)}
      />

      <main className="workspace-grid">
        {/* Left Column: 3D Digital Twin Viewport + Command Console */}
        <div className="left-column">
          <div
            className={`viewport-stage ${
              isWhatIfMode ? 'stage-whatif' : ''
            } ${
              homeState.kitchen.smokeDetected ||
              homeState.kitchen.waterLeakDetected
                ? 'stage-emergency'
                : ''
            }`}
          >
            {/* Top-left subtle status chip */}
            <div className="viewport-overlay-top">
              <div className="viewport-hint-pill">
                <Layers className="icon-xs accent-cyan" />
                <span>3D Digital Twin · Click any device to invoke Prolog</span>
              </div>
              {isWhatIfMode && (
                <div className="viewport-whatif-pill">
                  <Sparkles className="icon-xs" />
                  <span>WHAT-IF SANDBOX · LIVE STATE LOCKED</span>
                </div>
              )}
            </div>

            {/* 3D React Three Fiber Scene */}
            <div className="viewport-canvas-wrap">
              <SmartHomeScene
                state={homeState}
                cameraPreset={cameraPreset}
                lastResult={lastResult}
                isWhatIfMode={isWhatIfMode}
                onDeviceClick={(room, device) =>
                  handleDeviceAction(room, device)
                }
              />
            </div>

            {/* Floating Camera Preset Controls (Bottom-Left) */}
            <div
              className="camera-preset-dock"
              role="group"
              aria-label="3D Camera View Presets"
            >
              <span className="camera-dock-icon" aria-hidden="true">
                <Camera className="icon-xs" />
              </span>
              {CAMERA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`camera-preset-btn ${
                    cameraPreset === preset.id ? 'is-active' : ''
                  }`}
                  onClick={() => setCameraPreset(preset.id)}
                  aria-pressed={cameraPreset === preset.id}
                  title={`${preset.label} (${preset.myLabel})`}
                >
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <CommandConsole
            commandText={commandText}
            onCommandTextChange={setCommandText}
            onSubmitCommand={handleSubmitCommand}
            scenarios={DEMO_SCENARIOS}
            activeScenarioId={activeScenarioId}
            onSelectScenario={handleSelectScenario}
            state={homeState}
            discourse={discourse}
            isWhatIfMode={isWhatIfMode}
            isEvaluating={isEvaluating}
            onToggleBalconyDoor={() =>
              handleDeviceAction('living_room', 'balcony_door')
            }
            onToggleSmoke={() => handleDeviceAction('kitchen', 'smoke')}
            onToggleWaterLeak={() =>
              handleDeviceAction('kitchen', 'water_leak')
            }
            onToggleAwayMode={() =>
              handleDeviceAction('living_room', 'away_mode')
            }
            onTogglePeakTariff={handleTogglePeakTariff}
            onResetHome={handleResetHome}
          />
        </div>

        {/* Right Column: Bilingual Proof Inspector, Prolog KB, Devices Matrix */}
        <div className="right-column">
          <ProofInspector
            result={lastResult}
            state={homeState}
            currentWatts={currentWatts}
            prologRules={PROLOG_RULES}
            prologKbSource={PROLOG_KB_SOURCE}
            onDeviceAction={handleDeviceAction}
          />
        </div>
      </main>

      {/* Subtle Group Credit Footer */}
      <footer className="app-footer">
        <span className="footer-project">
          MyanTwin-KE · Knowledge Engineering (KE-9128)
        </span>
        <span className="footer-credits">
          Min Thant Tun • Min Kyi Sin Thant • Nway Yadana Aung • Chaw Su Thwe •
          Aye Moe Thet Aung
        </span>
      </footer>

      <LlmSettingsModal
        isOpen={isLlmModalOpen}
        config={llmConfig}
        onSave={setLlmConfig}
        onClose={() => setIsLlmModalOpen(false)}
      />
    </div>
  );
};

export default App;
