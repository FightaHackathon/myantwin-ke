import {
  POWER_CAPS,
  type InferenceResult,
  type ParsedIntent,
  type ProofNode,
  type SmartHomeState,
  type WhatIfDiffItem,
} from '../types/smartHome';
import { cloneHomeState, computeTotalWatts, evaluateProlog } from './prologRules';
import { verbalizeProof } from './proofVerbalizer';

function formatBool(v: boolean, onLabel = 'ON', offLabel = 'OFF'): string {
  return v ? onLabel : offLabel;
}

function buildWhatIfDiff(
  liveState: SmartHomeState,
  sandboxInput: SmartHomeState,
  sandboxResult: InferenceResult
): WhatIfDiffItem[] {
  const diffs: WhatIfDiffItem[] = [];
  const hypState = sandboxResult.nextState;

  // 1. Power Mode assumption diff
  if (sandboxInput.powerMode !== liveState.powerMode || hypState.powerMode !== liveState.powerMode) {
    diffs.push({
      label: 'Myanmar Power Mode',
      liveValue: `${liveState.powerMode} (${POWER_CAPS[liveState.powerMode]}W cap)`,
      hypotheticalValue: `${hypState.powerMode} (${POWER_CAPS[hypState.powerMode]}W cap)`,
      impact: sandboxResult.decision === 'BLOCKED' ? 'blocked' : 'safe',
    });
  }

  // 2. Electrical load diff
  const liveWatts = computeTotalWatts(liveState);
  const hypCap = sandboxResult.powerCapWatts;
  const loadImpact: WhatIfDiffItem['impact'] =
    sandboxResult.decision === 'BLOCKED'
      ? 'blocked'
      : sandboxResult.decision === 'OVERRIDDEN'
      ? 'override'
      : 'safe';

  diffs.push({
    label: 'Household Load',
    liveValue: `${liveWatts}W / ${POWER_CAPS[liveState.powerMode]}W`,
    hypotheticalValue:
      sandboxResult.decision === 'BLOCKED'
        ? `${sandboxResult.projectedWatts}W (EXCEEDS ${hypCap}W CAP — BLOCKED)`
        : `${sandboxResult.projectedWatts}W / ${hypCap}W`,
    impact: loadImpact,
  });

  // 3. Decision / Target Outcome
  diffs.push({
    label: 'Policy Verdict',
    liveValue: 'No live change',
    hypotheticalValue:
      sandboxResult.blockedByRuleId
        ? `${sandboxResult.decision} (${sandboxResult.blockedByRuleId})`
        : `${sandboxResult.decision} (${sandboxResult.firedRuleIds.join(', ')})`,
    impact:
      sandboxResult.decision === 'BLOCKED' || sandboxResult.decision === 'ABSTAINED'
        ? 'blocked'
        : sandboxResult.decision === 'OVERRIDDEN'
        ? 'override'
        : 'safe',
  });

  // 4. Device-level state diffs between liveState and hypothetical nextState
  const deviceChecks: Array<{
    label: string;
    live: string;
    hyp: string;
    override?: boolean;
  }> = [
    {
      label: 'Front Door Lock',
      live: formatBool(liveState.frontDoorLocked, 'LOCKED', 'UNLOCKED'),
      hyp: formatBool(hypState.frontDoorLocked, 'LOCKED', 'UNLOCKED'),
      override: liveState.frontDoorLocked !== hypState.frontDoorLocked && sandboxResult.decision === 'OVERRIDDEN',
    },
    {
      label: 'Living Room AC',
      live: liveState.livingRoom.acOn ? `ON (${liveState.livingRoom.acTemp}°C)` : 'OFF',
      hyp: hypState.livingRoom.acOn ? `ON (${hypState.livingRoom.acTemp}°C)` : 'OFF',
    },
    {
      label: 'Living Room Light',
      live: formatBool(liveState.livingRoom.lightOn),
      hyp: formatBool(hypState.livingRoom.lightOn),
    },
    {
      label: 'Living Room TV',
      live: formatBool(liveState.livingRoom.tvOn),
      hyp: formatBool(hypState.livingRoom.tvOn),
    },
    {
      label: 'Balcony Door',
      live: formatBool(liveState.livingRoom.balconyDoorOpen, 'OPEN', 'CLOSED'),
      hyp: formatBool(hypState.livingRoom.balconyDoorOpen, 'OPEN', 'CLOSED'),
    },
    {
      label: 'Bedroom AC',
      live: liveState.bedroom.acOn ? `ON (${liveState.bedroom.acTemp}°C)` : 'OFF',
      hyp: hypState.bedroom.acOn ? `ON (${hypState.bedroom.acTemp}°C)` : 'OFF',
    },
    {
      label: 'Bedroom Window',
      live: formatBool(liveState.bedroom.windowOpen, 'OPEN', 'CLOSED'),
      hyp: formatBool(hypState.bedroom.windowOpen, 'OPEN', 'CLOSED'),
    },
    {
      label: 'Kitchen Kettle',
      live: formatBool(liveState.kitchen.kettleOn),
      hyp: formatBool(hypState.kitchen.kettleOn),
    },
    {
      label: 'Kitchen Stove',
      live: formatBool(liveState.kitchen.stoveOn),
      hyp: formatBool(hypState.kitchen.stoveOn),
    },
    {
      label: 'Kitchen Vent Fan',
      live: formatBool(liveState.kitchen.ventFanOn),
      hyp: formatBool(hypState.kitchen.ventFanOn),
    },
    {
      label: 'Kitchen Smoke Sensor',
      live: formatBool(liveState.kitchen.smokeDetected, 'SMOKE ALERT', 'CLEAR'),
      hyp: formatBool(hypState.kitchen.smokeDetected, 'SMOKE ALERT', 'CLEAR'),
      override: true,
    },
    {
      label: 'Kitchen Water Leak',
      live: formatBool(liveState.kitchen.waterLeakDetected, 'LEAK ALERT', 'CLEAR'),
      hyp: formatBool(hypState.kitchen.waterLeakDetected, 'LEAK ALERT', 'CLEAR'),
      override: true,
    },
  ];

  for (const item of deviceChecks) {
    if (item.live !== item.hyp) {
      diffs.push({
        label: item.label,
        liveValue: item.live,
        hypotheticalValue: item.hyp,
        impact: item.override || sandboxResult.decision === 'OVERRIDDEN' ? 'override' : 'safe',
      });
    }
  }

  return diffs;
}

/**
 * Counterfactual "What-If" sandbox evaluator.
 * Deep-clones liveState, injects any hypothetical assumptions (such as a
 * hypothetical Myanmar power mode), runs the exact 22-rule Prolog engine,
 * computes a structured What-If diff, and guarantees nextState strictly equals
 * liveState (NEVER mutating live home state).
 */
export function runWhatIf(
  liveState: SmartHomeState,
  intent: ParsedIntent
): InferenceResult {
  const frozenLiveSnapshot = cloneHomeState(liveState);
  const sandboxState = cloneHomeState(liveState);

  const assumptions: string[] = [
    'sandbox_isolation(live_state_immutable)',
  ];
  const assumptionNodes: ProofNode[] = [];

  if (intent.hypotheticalPowerMode) {
    const hypMode = intent.hypotheticalPowerMode;
    const hypCap = POWER_CAPS[hypMode];
    sandboxState.powerMode = hypMode;
    assumptions.push(
      `assume(power_mode(${hypMode})) [cap=${hypCap}W, live=${liveState.powerMode} ${POWER_CAPS[liveState.powerMode]}W]`
    );
    assumptionNodes.push({
      goal: `assume(power_mode(${hypMode}), cap(${hypCap}))`,
      ruleId: hypMode === 'inverter' ? 'R07' : hypMode === 'solar_backup' ? 'R08' : 'R09',
      tier: 2,
      status: 'ASSUMED',
      detailEn: `Counterfactual assumption applied: switched sandbox power mode to ${hypMode} (${hypCap}W cap) while live home remains on ${liveState.powerMode}.`,
      detailMy: `စမ်းသပ်တွက်ချက်မှုအတွက် ပါဝါမုဒ်ကို ${hypMode} (${hypCap}W ကန့်သတ်ချက်) ဟု ယူဆပြီး လက်ရှိအိမ်ကိုမူ ${liveState.powerMode} အတိုင်း မပြောင်းလဲဘဲ ထားရှိသည်။`,
    });
  }

  const sandboxIntent: ParsedIntent = {
    ...intent,
    isWhatIf: true,
  };

  const sandboxResult = evaluateProlog(sandboxState, sandboxIntent);
  const whatIfDiff = buildWhatIfDiff(frozenLiveSnapshot, sandboxState, sandboxResult);

  const combinedProofTree: ProofNode[] = [
    ...assumptionNodes,
    ...sandboxResult.proofTree,
  ];

  const partialResult: Omit<InferenceResult, 'explanationEn' | 'explanationMy'> = {
    ...sandboxResult,
    assumptions,
    proofTree: combinedProofTree,
    nextState: frozenLiveSnapshot, // Strict guarantee: live state is NEVER mutated
    isWhatIf: true,
    whatIfDiff,
  };

  const { explanationEn, explanationMy } = verbalizeProof(partialResult);

  return {
    ...partialResult,
    explanationEn,
    explanationMy,
  };
}
