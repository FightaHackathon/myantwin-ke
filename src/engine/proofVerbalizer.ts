import type { InferenceResult, PriorityTier, ProofNode } from '../types/smartHome';

const TIER_LABELS_EN: Record<PriorityTier, string> = {
  1: 'Tier 1 (Safety Interlock)',
  2: 'Tier 2 (Energy & Power-Mode)',
  3: 'Tier 3 (User Preference)',
  4: 'Tier 4 (Default Routine)',
};

const TIER_LABELS_MY: Record<PriorityTier, string> = {
  1: 'အဆင့် ၁ (ဘေးကင်းလုံခြုံရေး)',
  2: 'အဆင့် ၂ (စွမ်းအင်နှင့် ပါဝါမုဒ်)',
  3: 'အဆင့် ၃ (အသုံးပြုသူ စိတ်ကြိုက်)',
  4: 'အဆင့် ၄ (အလိုအလျောက် စနစ်)',
};

function flattenProofNodes(nodes: ProofNode[]): ProofNode[] {
  const out: ProofNode[] = [];
  for (const node of nodes) {
    out.push(node);
    if (node.children && node.children.length > 0) {
      out.push(...flattenProofNodes(node.children));
    }
  }
  return out;
}

export type VerbalizableResult = Pick<
  InferenceResult,
  | 'intent'
  | 'decision'
  | 'firedRuleIds'
  | 'blockedByRuleId'
  | 'proofTree'
  | 'currentWatts'
  | 'projectedWatts'
  | 'powerCapWatts'
  | 'isWhatIf'
>;

/**
 * Deterministically verbalizes a symbolic Prolog proof tree into 100% faithful
 * English and Myanmar Unicode explanations citing exact Rule IDs (R01–R22)
 * and Priority Tiers (1–4). Zero LLM hallucination.
 */
export function verbalizeProof(result: VerbalizableResult): {
  explanationEn: string;
  explanationMy: string;
} {
  const allNodes = flattenProofNodes(result.proofTree);
  const rulesCite =
    result.firedRuleIds.length > 0 ? result.firedRuleIds.join(', ') : 'None';

  const whatIfPrefixEn = result.isWhatIf ? '[What-If Sandbox — Live Home Unchanged] ' : '';
  const whatIfPrefixMy = result.isWhatIf
    ? '[စမ်းသပ်တွက်ချက်မှု (What-If) — လက်ရှိအိမ်အခြေအနေ မပြောင်းလဲပါ] '
    : '';

  // Find primary decisive node
  const blockingNode =
    allNodes.find((n) => n.ruleId === result.blockedByRuleId) ??
    allNodes.find((n) => n.status === 'BLOCKED');
  const overrideNodes = allNodes.filter((n) => n.status === 'OVERRIDDEN');
  const provedNodes = allNodes.filter((n) => n.status === 'PROVED');

  if (result.decision === 'ABSTAINED') {
    const primary = blockingNode ?? allNodes[0];
    const detailEn =
      primary?.detailEn ??
      'Requested device or action is outside the verified MyanTwin-KE knowledge base.';
    const detailMy =
      primary?.detailMy ??
      'တောင်းဆိုထားသော စက်ပစ္စည်း သို့မဟုတ် လုပ်ဆောင်ချက်သည် MyanTwin-KE အသိပညာအခြေခံ (KB) ပြင်ပတွင် ရှိနေပါသည်။';
    return {
      explanationEn: `${whatIfPrefixEn}ABSTAINED by ${primary?.ruleId ?? 'R22'} [${
        TIER_LABELS_EN[primary?.tier ?? 4]
      }]: ${detailEn} No device state was modified.`,
      explanationMy: `${whatIfPrefixMy}စည်းမျဉ်း ${primary?.ruleId ?? 'R22'} [${
        TIER_LABELS_MY[primary?.tier ?? 4]
      }] အရ ငြင်းပယ်ရှောင်ကြဉ် (ABSTAINED) လိုက်ပါသည် — ${detailMy} မည်သည့်စက်ပစ္စည်းကိုမျှ မပြောင်းလဲပါ။`,
    };
  }

  if (result.decision === 'BLOCKED' && blockingNode) {
    const loadNoteEn = `Load check: ${result.currentWatts}W current → ${result.projectedWatts}W projected (Cap: ${result.powerCapWatts}W).`;
    const loadNoteMy = `လျှပ်စစ်ဝပ်စစ်ဆေးချက် — လက်ရှိ ${result.currentWatts}W → ခန့်မှန်း ${result.projectedWatts}W (ကန့်သတ်ချက် ${result.powerCapWatts}W)။`;
    return {
      explanationEn: `${whatIfPrefixEn}BLOCKED by ${blockingNode.ruleId} [${
        TIER_LABELS_EN[blockingNode.tier]
      }]: ${blockingNode.detailEn} ${loadNoteEn}`,
      explanationMy: `${whatIfPrefixMy}စည်းမျဉ်း ${blockingNode.ruleId} [${
        TIER_LABELS_MY[blockingNode.tier]
      }] ဖြင့် တားမြစ် (BLOCKED) လိုက်ပါသည် — ${blockingNode.detailMy} ${loadNoteMy}`,
    };
  }

  if (result.decision === 'OVERRIDDEN' && overrideNodes.length > 0) {
    const topNode = overrideNodes[0];
    const detailsEn = overrideNodes.map((n) => `[${n.ruleId}] ${n.detailEn}`).join(' ');
    const detailsMy = overrideNodes.map((n) => `[${n.ruleId}] ${n.detailMy}`).join(' ');
    return {
      explanationEn: `${whatIfPrefixEn}OVERRIDDEN by ${rulesCite} [${
        TIER_LABELS_EN[topNode.tier]
      }]: ${detailsEn} Active load is now ${result.projectedWatts}W / ${result.powerCapWatts}W.`,
      explanationMy: `${whatIfPrefixMy}စည်းမျဉ်း ${rulesCite} [${
        TIER_LABELS_MY[topNode.tier]
      }] ဖြင့် ဦးစားပေးအစားထိုး (OVERRIDDEN) လိုက်ပါသည် — ${detailsMy} လက်ရှိလျှပ်စစ်ဝပ်သုံးစွဲမှု ${result.projectedWatts}W / ${result.powerCapWatts}W ဖြစ်ပါသည်။`,
    };
  }

  // ALLOWED
  const mainNode = provedNodes[0] ?? allNodes[0];
  const tier = mainNode?.tier ?? 3;
  const routines = provedNodes.filter((n) => n.tier === 4);
  const routineSuffixEn =
    routines.length > 0
      ? ` Routine note: ${routines.map((r) => `[${r.ruleId}] ${r.detailEn}`).join(' ')}`
      : '';
  const routineSuffixMy =
    routines.length > 0
      ? ` အလိုအလျောက်မှတ်ချက် — ${routines.map((r) => `[${r.ruleId}] ${r.detailMy}`).join(' ')}`
      : '';

  return {
    explanationEn: `${whatIfPrefixEn}ALLOWED by ${rulesCite} [${TIER_LABELS_EN[tier]}]: ${
      mainNode?.detailEn ?? 'Command executed safely within all policy constraints.'
    } Total load: ${result.projectedWatts}W / ${result.powerCapWatts}W.${routineSuffixEn}`,
    explanationMy: `${whatIfPrefixMy}စည်းမျဉ်း ${rulesCite} [${TIER_LABELS_MY[tier]}] အရ ခွင့်ပြု (ALLOWED) လိုက်ပါသည် — ${
      mainNode?.detailMy ?? 'စည်းမျဉ်းအားလုံးနှင့် ကိုက်ညီသဖြင့် ဆောင်ရွက်ပြီးပါပြီ။'
    } စုစုပေါင်းလျှပ်စစ်ဝပ် — ${result.projectedWatts}W / ${result.powerCapWatts}W။${routineSuffixMy}`,
  };
}
