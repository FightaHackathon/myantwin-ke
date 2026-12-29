import React from 'react';
import {
  Clock,
  DoorOpen,
  Droplets,
  Flame,
  Home,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  DemoScenario,
  DiscourseContext,
  SmartHomeState,
} from '../types/smartHome';

export interface CommandConsoleProps {
  commandText: string;
  onCommandTextChange: (value: string) => void;
  onSubmitCommand: (rawText: string) => void;
  scenarios: DemoScenario[];
  activeScenarioId: string | null;
  onSelectScenario: (scenario: DemoScenario) => void;
  state: SmartHomeState;
  discourse: DiscourseContext;
  isWhatIfMode: boolean;
  isEvaluating: boolean;
  onToggleBalconyDoor: () => void;
  onToggleSmoke: () => void;
  onToggleWaterLeak: () => void;
  onToggleAwayMode: () => void;
  onTogglePeakTariff: () => void;
  onResetHome: () => void;
}

const TIER_CLASS: Record<number, string> = {
  1: 'tier-1',
  2: 'tier-2',
  3: 'tier-3',
  4: 'tier-4',
  0: 'tier-0',
};

function formatRoomShort(room: DiscourseContext['lastRoom']): string {
  if (room === 'living_room') return 'Living Room';
  if (room === 'bedroom') return 'Bedroom';
  if (room === 'kitchen') return 'Kitchen';
  return 'None';
}

export const CommandConsole: React.FC<CommandConsoleProps> = ({
  commandText,
  onCommandTextChange,
  onSubmitCommand,
  scenarios,
  activeScenarioId,
  onSelectScenario,
  state,
  discourse,
  isWhatIfMode,
  isEvaluating,
  onToggleBalconyDoor,
  onToggleSmoke,
  onToggleWaterLeak,
  onToggleAwayMode,
  onTogglePeakTariff,
  onResetHome,
}) => {
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commandText.trim();
    if (!trimmed || isEvaluating) return;
    onSubmitCommand(trimmed);
  };

  return (
    <section
      className={`command-console ${isWhatIfMode ? 'is-whatif' : ''}`}
      aria-label="Bilingual Command Console"
    >
      {/* Top Bar: What-If Indicator + Discourse Context */}
      <div className="console-meta-row">
        <div className="console-heading">
          <Zap className="icon-xs accent-cyan" />
          <span>Bilingual Neuro-Symbolic Command Bar</span>
          {isWhatIfMode && (
            <span className="whatif-inline-pill">
              <Sparkles className="icon-xs" />
              What-If Sandbox Active — Live State Protected
            </span>
          )}
        </div>

        {(discourse.lastRoom || discourse.lastDevice) && (
          <div
            className="discourse-pill"
            title="Active pro-drop discourse context for omitted Burmese subjects"
          >
            <span className="discourse-label">Context:</span>
            <span className="discourse-val">
              {formatRoomShort(discourse.lastRoom)}
              {discourse.lastDevice ? ` · ${discourse.lastDevice}` : ''}
            </span>
          </div>
        )}
      </div>

      {/* Bilingual Input Form */}
      <form className="command-form" onSubmit={handleFormSubmit}>
        <div className="command-input-wrap">
          <input
            type="text"
            className="command-input my-text"
            value={commandText}
            onChange={(e) => onCommandTextChange(e.target.value)}
            placeholder="Type Burmese, Code-Switch, or English... e.g. Living room AC 18 ဖွင့်ပေးပါ"
            aria-label="Smart home command in Burmese, Code-Switch, or English"
            disabled={isEvaluating}
          />
        </div>
        <button
          type="submit"
          className={`command-submit-btn ${isWhatIfMode ? 'btn-whatif' : ''}`}
          disabled={isEvaluating || !commandText.trim()}
        >
          {isEvaluating ? (
            <Loader2 className="icon-sm spin" />
          ) : isWhatIfMode ? (
            <Sparkles className="icon-sm" />
          ) : (
            <Send className="icon-sm" />
          )}
          <span>{isWhatIfMode ? 'Simulate' : 'Execute'}</span>
        </button>
      </form>

      {/* 1-Click Demo Scenarios */}
      <div className="scenarios-block">
        <div className="section-mini-label">
          <span>1-Click Demo Scenarios</span>
          <span className="mini-hint">Test Prolog Tiers 1–4, Zawgyi/Pro-Drop & What-If</span>
        </div>
        <div className="scenario-chips" role="list">
          {scenarios.map((scenario) => {
            const tierCls = scenario.isWhatIf
              ? 'tier-whatif'
              : (TIER_CLASS[scenario.tierHint] ?? 'tier-0');
            const isSelected = activeScenarioId === scenario.id;
            return (
              <button
                key={scenario.id}
                type="button"
                role="listitem"
                className={`scenario-chip ${tierCls} ${isSelected ? 'is-selected' : ''}`}
                onClick={() => onSelectScenario(scenario)}
                title={`${scenario.descriptionEn}\nCommand: ${scenario.command}`}
              >
                <span className={`scenario-badge ${tierCls}`}>
                  {scenario.badge}
                </span>
                <span className="scenario-titles">
                  <span className="scenario-title-en">{scenario.titleEn}</span>
                  <span className="scenario-title-my my-text">{scenario.titleMy}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Fault & Sensor Toggles */}
      <div className="fault-toggles-bar" role="group" aria-label="Quick Fault and Sensor Toggles">
        <button
          type="button"
          className={`fault-toggle-btn ${state.livingRoom.balconyDoorOpen ? 'is-warn' : ''}`}
          onClick={onToggleBalconyDoor}
          aria-pressed={state.livingRoom.balconyDoorOpen}
        >
          <DoorOpen className="icon-xs" />
          <span>
            {state.livingRoom.balconyDoorOpen ? 'Close Balcony Door' : 'Open Balcony Door'}
          </span>
        </button>

        <button
          type="button"
          className={`fault-toggle-btn ${state.kitchen.smokeDetected ? 'is-danger' : ''}`}
          onClick={onToggleSmoke}
          aria-pressed={state.kitchen.smokeDetected}
        >
          <Flame className="icon-xs" />
          <span>
            {state.kitchen.smokeDetected ? 'Clear Kitchen Smoke' : 'Trigger Kitchen Smoke'}
          </span>
        </button>

        <button
          type="button"
          className={`fault-toggle-btn ${state.kitchen.waterLeakDetected ? 'is-danger' : ''}`}
          onClick={onToggleWaterLeak}
          aria-pressed={state.kitchen.waterLeakDetected}
        >
          <Droplets className="icon-xs" />
          <span>
            {state.kitchen.waterLeakDetected ? 'Clear Water Leak' : 'Trigger Water Leak'}
          </span>
        </button>

        <button
          type="button"
          className={`fault-toggle-btn ${state.awayMode ? 'is-cyan' : ''}`}
          onClick={onToggleAwayMode}
          aria-pressed={state.awayMode}
        >
          <Home className="icon-xs" />
          <span>{state.awayMode ? 'Away Mode: ON' : 'Toggle Away Mode'}</span>
        </button>

        <button
          type="button"
          className={`fault-toggle-btn ${state.peakTariff ? 'is-warn' : ''}`}
          onClick={onTogglePeakTariff}
          aria-pressed={state.peakTariff}
        >
          <Clock className="icon-xs" />
          <span>{state.peakTariff ? 'Peak Tariff: ON' : 'Toggle Peak Tariff'}</span>
        </button>

        <button
          type="button"
          className="fault-toggle-btn is-reset"
          onClick={onResetHome}
          title="Reset all rooms, sensors, power mode, and discourse context"
        >
          <RotateCcw className="icon-xs" />
          <span>Reset Home</span>
        </button>
      </div>
    </section>
  );
};
