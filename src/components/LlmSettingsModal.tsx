import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Loader2,
  ShieldCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { testLocalLlmConnection } from '../engine';
import { LlmConfig } from '../types/smartHome';

export interface LlmSettingsModalProps {
  isOpen: boolean;
  config: LlmConfig;
  onSave: (nextConfig: LlmConfig) => void;
  onClose: () => void;
}

const PROVIDER_DEFAULTS: Record<
  LlmConfig['provider'],
  { endpoint: string; defaultModel: string; presets: string[]; label: string }
> = {
  ollama: {
    label: 'Ollama',
    endpoint: 'http://127.0.0.1:11434',
    defaultModel: 'gemma2',
    presets: ['gemma2', 'sea-lion', 'llama3.2'],
  },
  lmstudio: {
    label: 'LM Studio',
    endpoint: 'http://127.0.0.1:1234',
    defaultModel: 'qwen/qwen3.5-9b',
    presets: ['qwen/qwen3.5-9b', 'gemma-2-9b-it'],
  },
};

export const LlmSettingsModal: React.FC<LlmSettingsModalProps> = ({
  isOpen,
  config,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<LlmConfig>(config);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(config);
      setTestResult(null);
    }
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleProviderChange = (provider: LlmConfig['provider']) => {
    const preset = PROVIDER_DEFAULTS[provider];
    setDraft((prev) => ({
      ...prev,
      provider,
      endpoint: preset.endpoint,
      model: preset.defaultModel,
    }));
    setTestResult(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testLocalLlmConnection({ ...draft, enabled: true });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Unable to reach local server.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  const activePreset = PROVIDER_DEFAULTS[draft.provider];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="llm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-group">
            <div className="modal-icon-badge">
              <Cpu className="icon-md" />
            </div>
            <div>
              <h2 id="llm-modal-title">Local LLM Intent Parser</h2>
              <p className="modal-subtitle">
                Optional local neural parser backed by our deterministic 22-rule Prolog engine
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X className="icon-sm" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          {/* Master Enable Toggle */}
          <label className="llm-switch-row">
            <div>
              <div className="switch-title">Enable Local LLM Parsing</div>
              <div className="switch-desc">
                Off = 100% deterministic Offline Burmese NLP (instant, zero setup)
              </div>
            </div>
            <input
              type="checkbox"
              className="toggle-checkbox"
              checked={draft.enabled}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, enabled: e.target.checked }))
              }
            />
          </label>

          {/* Provider Cards */}
          <div className="field-group">
            <span className="field-label">Local Inference Runtime</span>
            <div className="provider-grid">
              {(['ollama', 'lmstudio'] as const).map((providerKey) => {
                const info = PROVIDER_DEFAULTS[providerKey];
                const selected = draft.provider === providerKey;
                return (
                  <button
                    key={providerKey}
                    type="button"
                    className={`provider-card ${selected ? 'is-selected' : ''}`}
                    onClick={() => handleProviderChange(providerKey)}
                  >
                    <span className="provider-name">{info.label}</span>
                    <span className="provider-url">{info.endpoint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Endpoint Input */}
          <div className="field-group">
            <label htmlFor="llm-endpoint" className="field-label">
              Localhost Endpoint
            </label>
            <input
              id="llm-endpoint"
              type="url"
              className="modal-input"
              value={draft.endpoint}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, endpoint: e.target.value }))
              }
              placeholder={activePreset.endpoint}
              required
            />
          </div>

          {/* Model Input + Presets */}
          <div className="field-group">
            <label htmlFor="llm-model" className="field-label">
              Model Identifier
            </label>
            <input
              id="llm-model"
              type="text"
              className="modal-input"
              value={draft.model}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, model: e.target.value }))
              }
              placeholder={activePreset.defaultModel}
              required
            />
            <div className="preset-chips">
              {activePreset.presets.map((modelName) => (
                <button
                  key={modelName}
                  type="button"
                  className={`preset-chip ${
                    draft.model === modelName ? 'is-selected' : ''
                  }`}
                  onClick={() =>
                    setDraft((prev) => ({ ...prev, model: modelName }))
                  }
                >
                  {modelName}
                </button>
              ))}
            </div>
          </div>

          {/* Test Connection */}
          <div className="test-row">
            <button
              type="button"
              className="test-conn-btn"
              onClick={handleTest}
              disabled={testing}
            >
              {testing ? (
                <Loader2 className="icon-sm spin" />
              ) : (
                <Wifi className="icon-sm" />
              )}
              <span>{testing ? 'Testing Localhost...' : 'Test Connection'}</span>
            </button>

            {testResult && (
              <div
                className={`test-status ${
                  testResult.ok ? 'status-ok' : 'status-fail'
                }`}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="icon-sm" />
                ) : (
                  <WifiOff className="icon-sm" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}
          </div>

          {/* Privacy Note */}
          <div className="privacy-callout">
            <ShieldCheck className="icon-sm accent-emerald" />
            <p>
              <strong>100% localhost — zero cloud egress.</strong> All Burmese NLP,
              optional Ollama / LM Studio calls, and Prolog safety proofs stay strictly
              on your device. If the local server is unreachable, MyanTwin-KE seamlessly
              falls back to the deterministic offline engine.
            </p>
          </div>

          {/* Footer Buttons */}
          <div className="modal-footer">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
