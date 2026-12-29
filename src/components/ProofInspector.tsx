import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Coffee,
  Copy,
  Cpu,
  DoorOpen,
  Droplets,
  Eye,
  Flame,
  GitBranch,
  HelpCircle,
  Lightbulb,
  Lock,
  Search,
  ShieldAlert,
  Sliders,
  Sparkles,
  Terminal,
  Tv,
  Unlock,
  Wind,
  XCircle,
} from 'lucide-react';
import {
  DEVICE_WATTS,
  DecisionStatus,
  InferenceResult,
  POWER_CAPS,
  ParsedIntent,
  PriorityTier,
  PrologRule,
  ProofNode,
  RoomId,
  SmartHomeState,
  TargetDevice,
} from '../types/smartHome';

export interface ProofInspectorProps {
  result: InferenceResult | null;
  state: SmartHomeState;
  currentWatts: number;
  prologRules: PrologRule[];
  prologKbSource: string;
  onDeviceAction: (
    room: RoomId,
    device: TargetDevice,
    overrideAction?: ParsedIntent['action'],
    value?: number
  ) => void;
}

type InspectorTab = 'trace' | 'prolog' | 'devices';

const TIER_META: Record<
  PriorityTier,
  { label: string; short: string; cls: string }
> = {
  1: { label: 'Tier 1 · Safety Interlock', short: 'T1 SAFETY', cls: 'tier-1' },
  2: {
    label: 'Tier 2 · Energy & Power-Mode',
    short: 'T2 ENERGY',
    cls: 'tier-2',
  },
  3: { label: 'Tier 3 · User Preference', short: 'T3 USER', cls: 'tier-3' },
  4: { label: 'Tier 4 · Default Routine', short: 'T4 DEFAULT', cls: 'tier-4' },
};

const LANG_LABEL: Record<ParsedIntent['detectedLanguage'], string> = {
  my_colloquial: 'Colloquial Burmese (စကားသုံး)',
  my_literary: 'Literary Burmese (စာသုံး)',
  code_switch: 'Burmese–English Code-Switch',
  en: 'English',
};

const DECISION_META: Record<
  DecisionStatus,
  { label: string; myLabel: string; cls: string }
> = {
  ALLOWED: { label: 'ALLOWED', myLabel: 'ခွင့်ပြုသည်', cls: 'verdict-allowed' },
  BLOCKED: { label: 'BLOCKED', myLabel: 'တားဆီးထားသည်', cls: 'verdict-blocked' },
  OVERRIDDEN: {
    label: 'OVERRIDDEN',
    myLabel: 'ဘေးကင်းရေး ဦးစားပေး',
    cls: 'verdict-overridden',
  },
  ABSTAINED: {
    label: 'ABSTAINED',
    myLabel: 'KB ပြင်ပ (မလုပ်ဆောင်ပါ)',
    cls: 'verdict-abstained',
  },
};

interface ProofNodeItemProps {
  node: ProofNode;
  depth?: number;
}

const ProofNodeItem: React.FC<ProofNodeItemProps> = ({ node, depth = 0 }) => {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = Boolean(node.children && node.children.length > 0);
  const tierInfo = TIER_META[node.tier];

  return (
    <div className={`proof-node depth-${Math.min(depth, 4)}`}>
      <div className={`proof-node-card status-${node.status.toLowerCase()}`}>
        <div className="proof-node-top">
          <div className="proof-node-left">
            {hasChildren ? (
              <button
                type="button"
                className="proof-expand-btn"
                onClick={() => setExpanded((prev) => !prev)}
                aria-label={expanded ? 'Collapse proof branch' : 'Expand proof branch'}
              >
                {expanded ? (
                  <ChevronDown className="icon-xs" />
                ) : (
                  <ChevronRight className="icon-xs" />
                )}
              </button>
            ) : (
              <span className="proof-leaf-dot" aria-hidden="true" />
            )}
            <span className={`tier-badge ${tierInfo.cls}`}>{tierInfo.short}</span>
            <span className="rule-id-pill">{node.ruleId}</span>
            <span className={`node-status-pill status-${node.status.toLowerCase()}`}>
              {node.status}
            </span>
          </div>
        </div>

        <code className="proof-goal-code">{node.goal}</code>

        <div className="proof-node-details">
          <p className="proof-detail-en">{node.detailEn}</p>
          <p className="proof-detail-my my-text">{node.detailMy}</p>
        </div>
      </div>

      {hasChildren && expanded && (
        <div className="proof-children">
          {node.children!.map((child, idx) => (
            <ProofNodeItem
              key={`${child.ruleId}-${child.goal}-${idx}`}
              node={child}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const ProofInspector: React.FC<ProofInspectorProps> = ({
  result,
  state,
  currentWatts,
  prologRules,
  prologKbSource,
  onDeviceAction,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTab>('trace');
  const [ruleSearch, setRuleSearch] = useState('');
  const [showRawKb, setShowRawKb] = useState(false);
  const [copiedQuery, setCopiedQuery] = useState(false);
  const [copiedKb, setCopiedKb] = useState(false);
  const [openTiers, setOpenTiers] = useState<Record<PriorityTier, boolean>>({
    1: true,
    2: true,
    3: false,
    4: false,
  });

  const rulesByTier = useMemo(() => {
    const query = ruleSearch.trim().toLowerCase();
    const filtered = query
      ? prologRules.filter(
          (r) =>
            r.id.toLowerCase().includes(query) ||
            r.name.toLowerCase().includes(query) ||
            r.prologClause.toLowerCase().includes(query) ||
            r.summaryEn.toLowerCase().includes(query) ||
            r.summaryMy.toLowerCase().includes(query)
        )
      : prologRules;

    const groups: Record<PriorityTier, PrologRule[]> = {
      1: [],
      2: [],
      3: [],
      4: [],
    };
    for (const rule of filtered) {
      groups[rule.tier].push(rule);
    }
    return groups;
  }, [prologRules, ruleSearch]);

  const firedSet = useMemo(
    () => new Set(result?.firedRuleIds ?? []),
    [result?.firedRuleIds]
  );

  const handleCopy = async (text: string, which: 'query' | 'kb') => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'query') {
        setCopiedQuery(true);
        setTimeout(() => setCopiedQuery(false), 1600);
      } else {
        setCopiedKb(true);
        setTimeout(() => setCopiedKb(false), 1600);
      }
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
  };

  const toggleTierGroup = (tier: PriorityTier) => {
    setOpenTiers((prev) => ({ ...prev, [tier]: !prev[tier] }));
  };

  const renderVerdictIcon = (decision: DecisionStatus) => {
    switch (decision) {
      case 'ALLOWED':
        return <CheckCircle2 className="verdict-icon" />;
      case 'BLOCKED':
        return <XCircle className="verdict-icon" />;
      case 'OVERRIDDEN':
        return <ShieldAlert className="verdict-icon" />;
      case 'ABSTAINED':
        return <HelpCircle className="verdict-icon" />;
    }
  };

  const powerCap = POWER_CAPS[state.powerMode];

  return (
    <aside className="proof-inspector" aria-label="Neuro-Symbolic Proof Inspector">
      {/* Tab Navigation */}
      <div className="inspector-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trace'}
          className={`inspector-tab ${activeTab === 'trace' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('trace')}
        >
          <Eye className="icon-sm" />
          <span>Proof Trace</span>
          {result && (
            <span className={`tab-dot verdict-dot-${result.decision.toLowerCase()}`} />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'prolog'}
          className={`inspector-tab ${activeTab === 'prolog' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('prolog')}
        >
          <Code2 className="icon-sm" />
          <span>Prolog Logic &amp; KB</span>
          <span className="tab-count">{prologRules.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'devices'}
          className={`inspector-tab ${activeTab === 'devices' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('devices')}
        >
          <Sliders className="icon-sm" />
          <span>Devices &amp; Watts</span>
          <span className="tab-count">{currentWatts}W</span>
        </button>
      </div>

      {/* Tab Body */}
      <div className="inspector-body">
        {/* TAB 1: PROOF TRACE (BILINGUAL) */}
        {activeTab === 'trace' && (
          <div className="tab-pane trace-pane">
            {!result ? (
              <div className="empty-trace-card">
                <div className="empty-trace-icon">
                  <GitBranch className="icon-lg" />
                </div>
                <h3>Neuro-Symbolic SLDNF Proof Inspector</h3>
                <p>
                  Run any Burmese, code-switched, or English command — or click any
                  3D device or 1-click scenario — to inspect the 4-tier Prolog proof
                  tree and bilingual rule citations in real time.
                </p>
                <p className="my-text empty-my">
                  မြန်မာစာ၊ အင်္ဂလိပ်စာ သို့မဟုတ် 3D ပစ္စည်းများကို နှိပ်၍ Prolog
                  စည်းမျဉ်း (R01–R22) သက်သေပြချက်များကို ချက်ချင်းကြည့်ရှုနိုင်ပါသည်။
                </p>
                <div className="tier-legend-grid">
                  {([1, 2, 3, 4] as PriorityTier[]).map((t) => (
                    <div key={t} className={`tier-legend-item ${TIER_META[t].cls}`}>
                      <span className={`tier-badge ${TIER_META[t].cls}`}>
                        {TIER_META[t].short}
                      </span>
                      <span>{TIER_META[t].label.split('· ')[1]}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {/* Decision Verdict Banner */}
                <div
                  className={`verdict-banner ${DECISION_META[result.decision].cls} ${
                    result.isWhatIf ? 'is-whatif-verdict' : ''
                  }`}
                >
                  <div className="verdict-main">
                    {renderVerdictIcon(result.decision)}
                    <div>
                      <div className="verdict-title-row">
                        <span className="verdict-label">
                          {DECISION_META[result.decision].label}
                        </span>
                        <span className="verdict-my my-text">
                          {DECISION_META[result.decision].myLabel}
                        </span>
                      </div>
                      <div className="verdict-command my-text">
                        &ldquo;{result.intent.rawText}&rdquo;
                      </div>
                    </div>
                  </div>
                  <div className="verdict-watts">
                    <span className="verdict-watts-val">
                      {result.currentWatts}W → {result.projectedWatts}W
                    </span>
                    <span className="verdict-watts-cap">
                      Cap {result.powerCapWatts}W
                    </span>
                  </div>
                </div>

                {/* NLP & Symbolic Metadata Badges */}
                <div className="meta-badges-row">
                  <span className="meta-pill pill-lang my-text">
                    {LANG_LABEL[result.intent.detectedLanguage]}
                  </span>

                  {result.intent.zawgyiConverted && (
                    <span className="meta-pill pill-zawgyi">
                      Zawgyi → Unicode
                    </span>
                  )}

                  {result.intent.proDropResolved && (
                    <span className="meta-pill pill-prodrop">
                      Pro-Drop Resolved
                      {result.intent.room ? ` (${result.intent.room})` : ''}
                    </span>
                  )}

                  {result.isWhatIf && (
                    <span className="meta-pill pill-whatif">
                      <Sparkles className="icon-xs" />
                      What-If Counterfactual
                    </span>
                  )}

                  <span className="meta-pill pill-source">
                    <Cpu className="icon-xs" />
                    {result.intent.parserSource === 'local_llm'
                      ? 'Local LLM'
                      : 'Offline NLP'}
                  </span>

                  {result.blockedByRuleId && (
                    <span className="meta-pill pill-blocked-rule">
                      Blocked by {result.blockedByRuleId}
                    </span>
                  )}
                </div>

                {/* Bilingual Explanations */}
                <div className="explanations-grid">
                  <div className="explanation-card card-my">
                    <div className="explanation-header">
                      <span className="lang-chip my-text">မြန်မာ (Burmese)</span>
                      <span className="cited-count">
                        {result.firedRuleIds.length > 0
                          ? result.firedRuleIds.join(', ')
                          : 'Out of KB'}
                      </span>
                    </div>
                    <p className="explanation-text my-text">
                      {result.explanationMy}
                    </p>
                  </div>

                  <div className="explanation-card card-en">
                    <div className="explanation-header">
                      <span className="lang-chip">English Explanation</span>
                      <span className="cited-count">
                        Action: {result.intent.action}
                      </span>
                    </div>
                    <p className="explanation-text">{result.explanationEn}</p>
                  </div>
                </div>

                {/* Counterfactual What-If Impact Diff Table */}
                {result.isWhatIf && (
                  <div className="whatif-diff-panel">
                    <div className="whatif-diff-header">
                      <div className="whatif-diff-title">
                        <Sparkles className="icon-sm" />
                        <span>Counterfactual What-If Impact Diff</span>
                      </div>
                      <span className="whatif-safe-note">
                        Live Twin Unchanged
                      </span>
                    </div>

                    {result.whatIfDiff.length > 0 ? (
                      <div className="diff-table-wrap">
                        <table className="diff-table">
                          <thead>
                            <tr>
                              <th>Parameter</th>
                              <th>Live State</th>
                              <th>Hypothetical Outcome</th>
                              <th>Impact</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.whatIfDiff.map((item, idx) => (
                              <tr key={`${item.label}-${idx}`}>
                                <td className="diff-param">{item.label}</td>
                                <td className="diff-live">{item.liveValue}</td>
                                <td className="diff-hypo">
                                  {item.hypotheticalValue}
                                </td>
                                <td>
                                  <span
                                    className={`impact-badge impact-${item.impact}`}
                                  >
                                    {item.impact.toUpperCase()}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="whatif-empty-note">
                        No state delta produced under this hypothetical query.
                      </p>
                    )}
                  </div>
                )}

                {/* Interactive SLDNF Proof Tree */}
                <div className="proof-tree-section">
                  <div className="section-subhead">
                    <GitBranch className="icon-xs accent-cyan" />
                    <span>SLDNF Proof Tree ({result.proofTree.length} root nodes)</span>
                  </div>
                  <div className="proof-tree-list">
                    {result.proofTree.map((node, idx) => (
                      <ProofNodeItem
                        key={`${node.ruleId}-${idx}`}
                        node={node}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 2: PROLOG LOGIC & KB */}
        {activeTab === 'prolog' && (
          <div className="tab-pane prolog-pane">
            {/* Generated Prolog Query */}
            <div className="code-panel">
              <div className="code-panel-header">
                <span className="code-panel-title">
                  <Terminal className="icon-xs accent-cyan" />
                  Generated Prolog Query
                </span>
                {result && (
                  <button
                    type="button"
                    className="copy-mini-btn"
                    onClick={() => handleCopy(result.prologQuery, 'query')}
                  >
                    {copiedQuery ? (
                      <>
                        <Check className="icon-xs" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="icon-xs" /> Copy
                      </>
                    )}
                  </button>
                )}
              </div>
              <pre className="prolog-code-block">
                {result
                  ? result.prologQuery
                  : '% Execute a command or click a 3D device to generate a live solve_tree/3 query.'}
              </pre>
            </div>

            {/* Assumptions & Fired/Blocked Rule IDs */}
            <div className="logic-meta-grid">
              <div className="logic-meta-card">
                <div className="logic-meta-title">Hypothetical Assumptions</div>
                {result && result.assumptions.length > 0 ? (
                  <ul className="assumptions-list">
                    {result.assumptions.map((a, idx) => (
                      <li key={idx}>
                        <code>{a}</code>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-note">
                    None (evaluated directly on live sensor ground facts)
                  </p>
                )}
              </div>

              <div className="logic-meta-card">
                <div className="logic-meta-title">Fired &amp; Blocking Rules</div>
                <div className="fired-rules-wrap">
                  {result && result.firedRuleIds.length > 0 ? (
                    result.firedRuleIds.map((id) => (
                      <span
                        key={id}
                        className={`rule-tag ${
                          result.blockedByRuleId === id ? 'is-blocker' : 'is-fired'
                        }`}
                      >
                        {id}
                        {result.blockedByRuleId === id ? ' (BLOCK)' : ''}
                      </span>
                    ))
                  ) : (
                    <span className="muted-note">No rules fired yet</span>
                  )}
                </div>
              </div>
            </div>

            {/* Search & Raw KB Toggle */}
            <div className="kb-toolbar">
              <div className="kb-search-wrap">
                <Search className="icon-xs kb-search-icon" />
                <input
                  type="text"
                  className="kb-search-input"
                  value={ruleSearch}
                  onChange={(e) => setRuleSearch(e.target.value)}
                  placeholder="Filter 22 Horn-clause rules (e.g. R08, inverter, smoke, AC)..."
                  aria-label="Search Prolog rules"
                />
              </div>
              <button
                type="button"
                className={`kb-raw-btn ${showRawKb ? 'is-active' : ''}`}
                onClick={() => setShowRawKb((prev) => !prev)}
              >
                <Code2 className="icon-xs" />
                <span>{showRawKb ? 'Rule Cards' : 'Raw .pl'}</span>
              </button>
            </div>

            {showRawKb ? (
              <div className="code-panel">
                <div className="code-panel-header">
                  <span className="code-panel-title">
                    myantwin_ke_kb.pl ({prologRules.length} Horn Clauses)
                  </span>
                  <button
                    type="button"
                    className="copy-mini-btn"
                    onClick={() => handleCopy(prologKbSource, 'kb')}
                  >
                    {copiedKb ? (
                      <>
                        <Check className="icon-xs" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="icon-xs" /> Copy KB
                      </>
                    )}
                  </button>
                </div>
                <pre className="prolog-code-block kb-raw-pre">
                  {prologKbSource}
                </pre>
              </div>
            ) : (
              <div className="kb-tier-groups">
                {([1, 2, 3, 4] as PriorityTier[]).map((tier) => {
                  const rules = rulesByTier[tier];
                  const isOpen = Boolean(ruleSearch.trim()) || openTiers[tier];
                  const meta = TIER_META[tier];

                  return (
                    <div key={tier} className={`kb-tier-group ${meta.cls}`}>
                      <button
                        type="button"
                        className="kb-tier-header"
                        onClick={() => toggleTierGroup(tier)}
                        aria-expanded={isOpen}
                      >
                        <div className="kb-tier-header-left">
                          {isOpen ? (
                            <ChevronDown className="icon-sm" />
                          ) : (
                            <ChevronRight className="icon-sm" />
                          )}
                          <span className={`tier-badge ${meta.cls}`}>
                            {meta.short}
                          </span>
                          <span className="kb-tier-name">
                            {meta.label.split('· ')[1]}
                          </span>
                        </div>
                        <span className="kb-tier-count">{rules.length} rules</span>
                      </button>

                      {isOpen && (
                        <div className="kb-rules-list">
                          {rules.length === 0 ? (
                            <p className="muted-note kb-empty">
                              No matching rules in this tier.
                            </p>
                          ) : (
                            rules.map((rule) => {
                              const isFired = firedSet.has(rule.id);
                              const isBlocker = result?.blockedByRuleId === rule.id;
                              return (
                                <div
                                  key={rule.id}
                                  className={`kb-rule-card ${
                                    isBlocker
                                      ? 'is-blocker'
                                      : isFired
                                        ? 'is-fired'
                                        : ''
                                  }`}
                                >
                                  <div className="kb-rule-head">
                                    <span className="rule-id-pill">{rule.id}</span>
                                    <span className="kb-rule-name">{rule.name}</span>
                                    {isBlocker && (
                                      <span className="kb-live-flag flag-block">
                                        BLOCKED
                                      </span>
                                    )}
                                    {!isBlocker && isFired && (
                                      <span className="kb-live-flag flag-fired">
                                        FIRED
                                      </span>
                                    )}
                                  </div>
                                  <pre className="kb-clause">{rule.prologClause}</pre>
                                  <p className="kb-summary-en">{rule.summaryEn}</p>
                                  <p className="kb-summary-my my-text">
                                    {rule.summaryMy}
                                  </p>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: DEVICES & WATTS */}
        {activeTab === 'devices' && (
          <div className="tab-pane devices-pane">
            <div className="devices-summary-strip">
              <div>
                <span className="strip-label">Total Active Draw</span>
                <strong className="strip-value">
                  {currentWatts} W / {powerCap} W
                </strong>
              </div>
              <div className="strip-right">
                <span className="strip-label">Front Smart Lock</span>
                <button
                  type="button"
                  className={`mini-toggle-pill ${
                    state.frontDoorLocked ? 'is-locked' : 'is-unlocked'
                  }`}
                  onClick={() => onDeviceAction('living_room', 'door_lock')}
                >
                  {state.frontDoorLocked ? (
                    <>
                      <Lock className="icon-xs" /> Locked
                    </>
                  ) : (
                    <>
                      <Unlock className="icon-xs" /> Unlocked
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Living Room Matrix */}
            <div className="room-matrix-card">
              <div className="room-matrix-head">
                <div>
                  <h4>Living Room</h4>
                  <span className="room-my my-text">ဧည့်ခန်း</span>
                </div>
                <span
                  className={`occ-pill ${
                    state.livingRoom.occupied ? 'is-occ' : ''
                  }`}
                >
                  {state.livingRoom.occupied ? 'Occupied' : 'Vacant'} ·{' '}
                  {state.livingRoom.ambientLux} lux
                </span>
              </div>

              <div className="device-rows">
                <div className="device-row">
                  <div className="device-info">
                    <Wind className="icon-sm accent-cyan" />
                    <div>
                      <div className="device-name">
                        Living AC ({state.livingRoom.acTemp}°C)
                      </div>
                      <div className="device-watts">
                        {state.livingRoom.acOn ? DEVICE_WATTS.livingAc : 0} W /{' '}
                        {DEVICE_WATTS.livingAc} W
                      </div>
                    </div>
                  </div>
                  <div className="device-controls">
                    <button
                      type="button"
                      className="step-btn"
                      onClick={() =>
                        onDeviceAction(
                          'living_room',
                          'ac',
                          'set_temp',
                          Math.max(16, state.livingRoom.acTemp - 2)
                        )
                      }
                      title="Decrease AC temperature by 2°C"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="step-btn"
                      onClick={() =>
                        onDeviceAction(
                          'living_room',
                          'ac',
                          'set_temp',
                          Math.min(30, state.livingRoom.acTemp + 2)
                        )
                      }
                      title="Increase AC temperature by 2°C"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className={`dev-toggle-btn ${
                        state.livingRoom.acOn ? 'is-on' : ''
                      }`}
                      onClick={() => onDeviceAction('living_room', 'ac')}
                    >
                      {state.livingRoom.acOn ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <Lightbulb className="icon-sm accent-amber" />
                    <div>
                      <div className="device-name">Smart Lamp</div>
                      <div className="device-watts">
                        {state.livingRoom.lightOn ? DEVICE_WATTS.livingLight : 0} W /{' '}
                        {DEVICE_WATTS.livingLight} W
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.livingRoom.lightOn ? 'is-on' : ''
                    }`}
                    onClick={() => onDeviceAction('living_room', 'light')}
                  >
                    {state.livingRoom.lightOn ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <Tv className="icon-sm accent-cyan" />
                    <div>
                      <div className="device-name">Smart TV</div>
                      <div className="device-watts">
                        {state.livingRoom.tvOn ? DEVICE_WATTS.tv : 0} W /{' '}
                        {DEVICE_WATTS.tv} W
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.livingRoom.tvOn ? 'is-on' : ''
                    }`}
                    onClick={() => onDeviceAction('living_room', 'tv')}
                  >
                    {state.livingRoom.tvOn ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <DoorOpen className="icon-sm accent-amber" />
                    <div>
                      <div className="device-name">Balcony Glass Door</div>
                      <div className="device-watts">Sensor · Tier 2 AC Interlock</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.livingRoom.balconyDoorOpen ? 'is-warn-on' : ''
                    }`}
                    onClick={() => onDeviceAction('living_room', 'balcony_door')}
                  >
                    {state.livingRoom.balconyDoorOpen ? 'OPEN' : 'CLOSED'}
                  </button>
                </div>
              </div>
            </div>

            {/* Bedroom Matrix */}
            <div className="room-matrix-card">
              <div className="room-matrix-head">
                <div>
                  <h4>Bedroom</h4>
                  <span className="room-my my-text">အိပ်ခန်း</span>
                </div>
                <span
                  className={`occ-pill ${state.bedroom.occupied ? 'is-occ' : ''}`}
                >
                  {state.bedroom.occupied ? 'Occupied' : 'Vacant'} ·{' '}
                  {state.bedroom.ambientLux} lux
                </span>
              </div>

              <div className="device-rows">
                <div className="device-row">
                  <div className="device-info">
                    <Wind className="icon-sm accent-cyan" />
                    <div>
                      <div className="device-name">
                        Bedroom AC ({state.bedroom.acTemp}°C)
                      </div>
                      <div className="device-watts">
                        {state.bedroom.acOn ? DEVICE_WATTS.bedroomAc : 0} W /{' '}
                        {DEVICE_WATTS.bedroomAc} W
                      </div>
                    </div>
                  </div>
                  <div className="device-controls">
                    <button
                      type="button"
                      className="step-btn"
                      onClick={() =>
                        onDeviceAction(
                          'bedroom',
                          'ac',
                          'set_temp',
                          Math.max(16, state.bedroom.acTemp - 2)
                        )
                      }
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="step-btn"
                      onClick={() =>
                        onDeviceAction(
                          'bedroom',
                          'ac',
                          'set_temp',
                          Math.min(30, state.bedroom.acTemp + 2)
                        )
                      }
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className={`dev-toggle-btn ${
                        state.bedroom.acOn ? 'is-on' : ''
                      }`}
                      onClick={() => onDeviceAction('bedroom', 'ac')}
                    >
                      {state.bedroom.acOn ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <Lightbulb className="icon-sm accent-amber" />
                    <div>
                      <div className="device-name">Bedroom Lamp</div>
                      <div className="device-watts">
                        {state.bedroom.lightOn ? DEVICE_WATTS.bedroomLight : 0} W /{' '}
                        {DEVICE_WATTS.bedroomLight} W
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.bedroom.lightOn ? 'is-on' : ''
                    }`}
                    onClick={() => onDeviceAction('bedroom', 'light')}
                  >
                    {state.bedroom.lightOn ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <DoorOpen className="icon-sm accent-amber" />
                    <div>
                      <div className="device-name">Bedroom Window</div>
                      <div className="device-watts">Sensor · Tier 2 AC Interlock</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.bedroom.windowOpen ? 'is-warn-on' : ''
                    }`}
                    onClick={() => onDeviceAction('bedroom', 'window')}
                  >
                    {state.bedroom.windowOpen ? 'OPEN' : 'CLOSED'}
                  </button>
                </div>
              </div>
            </div>

            {/* Kitchen Matrix */}
            <div className="room-matrix-card">
              <div className="room-matrix-head">
                <div>
                  <h4>Kitchen</h4>
                  <span className="room-my my-text">မီးဖိုချောင်</span>
                </div>
                <span
                  className={`occ-pill ${
                    state.kitchen.ventFanOn ? 'is-occ' : ''
                  }`}
                >
                  Vent Fan: {state.kitchen.ventFanOn ? 'SPINNING' : 'Idle'}
                </span>
              </div>

              <div className="device-rows">
                <div className="device-row">
                  <div className="device-info">
                    <Coffee className="icon-sm accent-amber" />
                    <div>
                      <div className="device-name">Electric Kettle</div>
                      <div className="device-watts">
                        {state.kitchen.kettleOn ? DEVICE_WATTS.kettle : 0} W /{' '}
                        {DEVICE_WATTS.kettle} W
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.kitchen.kettleOn ? 'is-on' : ''
                    }`}
                    onClick={() => onDeviceAction('kitchen', 'kettle')}
                  >
                    {state.kitchen.kettleOn ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <Flame className="icon-sm accent-red" />
                    <div>
                      <div className="device-name">Induction Stove</div>
                      <div className="device-watts">
                        {state.kitchen.stoveOn ? DEVICE_WATTS.stove : 0} W /{' '}
                        {DEVICE_WATTS.stove} W
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.kitchen.stoveOn ? 'is-on' : ''
                    }`}
                    onClick={() => onDeviceAction('kitchen', 'stove')}
                  >
                    {state.kitchen.stoveOn ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <Lightbulb className="icon-sm accent-amber" />
                    <div>
                      <div className="device-name">Kitchen Light</div>
                      <div className="device-watts">
                        {state.kitchen.lightOn ? DEVICE_WATTS.kitchenLight : 0} W /{' '}
                        {DEVICE_WATTS.kitchenLight} W
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.kitchen.lightOn ? 'is-on' : ''
                    }`}
                    onClick={() => onDeviceAction('kitchen', 'light')}
                  >
                    {state.kitchen.lightOn ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <AlertTriangle className="icon-sm accent-red" />
                    <div>
                      <div className="device-name">Smoke Sensor</div>
                      <div className="device-watts">Tier 1 Emergency Interlock</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.kitchen.smokeDetected ? 'is-danger-on' : ''
                    }`}
                    onClick={() => onDeviceAction('kitchen', 'smoke')}
                  >
                    {state.kitchen.smokeDetected ? 'SMOKE!' : 'CLEAR'}
                  </button>
                </div>

                <div className="device-row">
                  <div className="device-info">
                    <Droplets className="icon-sm accent-cyan" />
                    <div>
                      <div className="device-name">Water-Leak Sensor</div>
                      <div className="device-watts">Tier 1 Emergency Interlock</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`dev-toggle-btn ${
                      state.kitchen.waterLeakDetected ? 'is-danger-on' : ''
                    }`}
                    onClick={() => onDeviceAction('kitchen', 'water_leak')}
                  >
                    {state.kitchen.waterLeakDetected ? 'LEAK!' : 'DRY'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
