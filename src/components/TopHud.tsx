import React from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  Cpu,
  Droplets,
  Flame,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  LlmConfig,
  POWER_CAPS,
  PowerMode,
  SmartHomeState,
} from '../types/smartHome';

export interface TopHudProps {
  state: SmartHomeState;
  currentWatts: number;
  isWhatIfMode: boolean;
  llmConfig: LlmConfig;
  onSelectPowerMode: (mode: PowerMode) => void;
  onToggleWhatIf: () => void;
  onOpenLlmModal: () => void;
}

const POWER_MODES: Array<{
  id: PowerMode;
  label: string;
  wattsLabel: string;
  myLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'grid',
    label: 'Grid',
    wattsLabel: '3500W',
    myLabel: 'မီးလိုင်း',
    icon: PlugZap,
  },
  {
    id: 'inverter',
    label: 'Inverter',
    wattsLabel: '1500W',
    myLabel: 'အင်ဗာတာ',
    icon: BatteryCharging,
  },
  {
    id: 'solar_backup',
    label: 'Solar',
    wattsLabel: '1000W',
    myLabel: 'ဆိုလာ',
    icon: Sun,
  },
];

export const TopHud: React.FC<TopHudProps> = ({
  state,
  currentWatts,
  isWhatIfMode,
  llmConfig,
  onSelectPowerMode,
  onToggleWhatIf,
  onOpenLlmModal,
}) => {
  const cap = POWER_CAPS[state.powerMode];
  const loadRatio = cap > 0 ? currentWatts / cap : 0;
  const loadPercent = Math.min(100, Math.round(loadRatio * 100));

  const meterTone =
    loadRatio >= 0.85
      ? 'meter-critical'
      : loadRatio >= 0.55
        ? 'meter-warning'
        : 'meter-safe';

  const hasSmoke = state.kitchen.smokeDetected;
  const hasLeak = state.kitchen.waterLeakDetected;

  const safetyVariant = hasSmoke
    ? 'safety-smoke'
    : hasLeak
      ? 'safety-leak'
      : 'safety-ok';

  const safetyLabel =
    hasSmoke && hasLeak
      ? 'SMOKE + WATER LEAK'
      : hasSmoke
        ? 'SMOKE OVERRIDE'
        : hasLeak
          ? 'WATER LEAK'
          : 'SAFE';

  return (
    <header className="top-hud">
      {/* Left: Brand Logo & Title */}
      <div className="hud-brand">
        <div className="brand-mark" aria-hidden="true">
          <Activity className="brand-icon" />
        </div>
        <div className="brand-text">
          <div className="brand-title-row">
            <h1 className="brand-name">MyanTwin-KE</h1>
            <span className="brand-badge">KE-9128</span>
          </div>
          <p className="brand-subtitle">
            Neuro-Symbolic Burmese Smart-Home Digital Twin
          </p>
        </div>
      </div>

      {/* Center: Myanmar Power-Mode Selector + Live Wattmeter */}
      <div className="hud-power-cluster">
        <div
          className="power-mode-selector"
          role="group"
          aria-label="Myanmar Power Mode"
        >
          {POWER_MODES.map((mode) => {
            const Icon = mode.icon;
            const active = state.powerMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                className={`power-mode-btn mode-${mode.id} ${active ? 'is-active' : ''}`}
                onClick={() => onSelectPowerMode(mode.id)}
                title={`${mode.label} ${mode.wattsLabel} (${mode.myLabel})`}
                aria-pressed={active}
              >
                <Icon className="icon-xs" />
                <span className="power-mode-name">{mode.label}</span>
                <span className="power-mode-cap">{mode.wattsLabel}</span>
              </button>
            );
          })}
        </div>

        <div className="wattmeter-box" title="Live power consumption vs active Myanmar power cap">
          <div className="wattmeter-header">
            <span className="wattmeter-label">
              LIVE LOAD
              {state.peakTariff && (
                <span className="peak-tag" title="Peak tariff active (AC >= 22°C)">
                  PEAK
                </span>
              )}
            </span>
            <span className={`wattmeter-readout ${meterTone}`}>
              <strong>{currentWatts} W</strong>
              <span className="wattmeter-cap"> / {cap} W</span>
            </span>
          </div>
          <div
            className="wattmeter-track"
            role="progressbar"
            aria-valuenow={currentWatts}
            aria-valuemin={0}
            aria-valuemax={cap}
          >
            <div
              className={`wattmeter-fill ${meterTone}`}
              style={{ width: `${loadPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Right: Safety Pill + What-If Toggle + Local LLM Button */}
      <div className="hud-controls">
        <div className={`safety-pill ${safetyVariant}`} role="status" aria-live="polite">
          {hasSmoke ? (
            <Flame className="icon-sm pulse-icon" />
          ) : hasLeak ? (
            <Droplets className="icon-sm pulse-icon" />
          ) : (
            <ShieldCheck className="icon-sm" />
          )}
          <span>{safetyLabel}</span>
          {state.awayMode && !hasSmoke && !hasLeak && (
            <span className="away-mini-tag" title="Away Mode Armed">
              AWAY
            </span>
          )}
        </div>

        <button
          type="button"
          className={`hud-action-btn whatif-btn ${isWhatIfMode ? 'is-active' : ''}`}
          onClick={onToggleWhatIf}
          aria-pressed={isWhatIfMode}
          title="Counterfactual What-If Sandbox: simulate commands without mutating the live smart home"
        >
          <Sparkles className="icon-sm" />
          <span>What-If</span>
          <span className="pill-state">{isWhatIfMode ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          className={`hud-action-btn llm-btn ${llmConfig.enabled ? 'is-llm-on' : ''}`}
          onClick={onOpenLlmModal}
          title={
            llmConfig.enabled
              ? `Local LLM active (${llmConfig.provider}: ${llmConfig.model})`
              : 'Using 100% deterministic offline Burmese NLP engine — click to configure local Ollama / LM Studio'
          }
        >
          <span
            className={`status-dot ${llmConfig.enabled ? 'dot-llm' : 'dot-offline'}`}
            aria-hidden="true"
          />
          <Cpu className="icon-sm" />
          <span className="llm-btn-label">
            {llmConfig.enabled ? 'Local LLM' : 'Offline Engine'}
          </span>
        </button>

        {(hasSmoke || hasLeak) && (
          <span className="sr-only">
            <AlertTriangle /> Emergency interlock active
          </span>
        )}
      </div>
    </header>
  );
};
