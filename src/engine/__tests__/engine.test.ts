import { describe, expect, it } from 'vitest';
import {
  INITIAL_HOME_STATE,
  POWER_CAPS,
  type DiscourseContext,
  type SmartHomeState,
} from '../../types/smartHome';
import {
  DEMO_SCENARIOS,
  PROLOG_KB_SOURCE,
  PROLOG_RULES,
  cloneHomeState,
  computeTotalWatts,
  evaluateProlog,
  isZawgyi,
  parseCommand,
  runWhatIf,
  zawgyiToUnicode,
} from '../index';

const EMPTY_DISCOURSE: DiscourseContext = { lastRoom: null, lastDevice: null };

describe('Zawgyi Detection & Unicode Normalization', () => {
  it('detects and converts legacy Zawgyi Burmese phrases cleanly to Unicode NFC', () => {
    // Zawgyi for "ဖွင့်ပေးပါ" (\u103C medial wa, \u1039 asat, \u1094 lower dot, pre-posed \u1031 before ပ)
    const zawgyiOpen = '\u1016\u103C\u1004\u1039\u1094\u1031\u1015\u1038\u1015\u102B';
    expect(isZawgyi(zawgyiOpen)).toBe(true);
    expect(zawgyiToUnicode(zawgyiOpen)).toBe('ဖွင့်ပေးပါ');

    // Zawgyi for "ပိတ်လိုက်" (\u1039 visible asat)
    const zawgyiClose = '\u1015\u102D\u1010\u1039\u101C\u102D\u102F\u1000\u1039';
    expect(isZawgyi(zawgyiClose)).toBe(true);
    expect(zawgyiToUnicode(zawgyiClose)).toBe('ပိတ်လိုက်');

    // Zawgyi for "မီးဖိုချောင်" (pre-posed \u1031 before ခ, \u103A medial ya, \u1039 asat)
    const zawgyiKitchen = '\u1019\u102E\u1038\u1016\u102D\u102F\u1031\u1001\u103A\u102C\u1004\u1039';
    expect(isZawgyi(zawgyiKitchen)).toBe(true);
    expect(zawgyiToUnicode(zawgyiKitchen)).toBe('မီးဖိုချောင်');
  });

  it('does NOT falsely flag standard Myanmar Unicode as Zawgyi', () => {
    const unicodePhrases = [
      'ဧည့်ခန်း အဲကွန်း ၂၂ ဖွင့်ပေးပါ',
      'မီးဖိုချောင်မှာ ရေယိုနေတယ်',
      'ကားဂိုဒေါင်တံခါး ဖွင့်ပေးပါ',
      'နေပူလို့ အဲကွန်းဖွင့်ပါ',
      'Inverter mode မှာ kettle ဖွင့်လို့ရလား',
    ];
    for (const phrase of unicodePhrases) {
      expect(isZawgyi(phrase)).toBe(false);
    }
  });

  it('parses Zawgyi commands end-to-end with zawgyiConverted = true', async () => {
    const zawgyiCmd =
      'Living room AC 22 \u1016\u103C\u1004\u1039\u1094\u1031\u1015\u1038\u1015\u102B';
    const { intent } = await parseCommand(zawgyiCmd, EMPTY_DISCOURSE);
    expect(intent.zawgyiConverted).toBe(true);
    expect(intent.normalizedText).toBe('Living room AC 22 ဖွင့်ပေးပါ');
    expect(intent.device).toBe('ac');
    expect(intent.room).toBe('living_room');
    expect(intent.action).toBe('set_temp');
    expect(intent.value).toBe(22);
  });
});

describe('Diglossic Burmese, Code-Switching, English & Pro-Drop NLP', () => {
  it('parses Colloquial Burmese (စကားသုံး) with Myanmar numerals', async () => {
    const { intent } = await parseCommand('ဧည့်ခန်း အဲကွန်း ၂၂ ဖွင့်ပေးပါ', EMPTY_DISCOURSE);
    expect(intent.detectedLanguage).toBe('my_colloquial');
    expect(intent.room).toBe('living_room');
    expect(intent.device).toBe('ac');
    expect(intent.action).toBe('set_temp');
    expect(intent.value).toBe(22);
  });

  it('parses Literary Burmese (စာသုံး)', async () => {
    const { intent } = await parseCommand('အိပ်ခန်းတွင် မီးဖွင့်ပါ', EMPTY_DISCOURSE);
    expect(intent.detectedLanguage).toBe('my_literary');
    expect(intent.room).toBe('bedroom');
    expect(intent.device).toBe('light');
    expect(intent.action).toBe('turn_on');
  });

  it('parses Burmese-English code-switching and What-If hypothetical power mode', async () => {
    const { intent } = await parseCommand(
      'Inverter mode မှာ kettle ဖွင့်လို့ရလား',
      EMPTY_DISCOURSE
    );
    expect(intent.detectedLanguage).toBe('code_switch');
    expect(intent.device).toBe('kettle');
    expect(intent.room).toBe('kitchen');
    expect(intent.action).toBe('turn_on');
    expect(intent.isWhatIf).toBe(true);
    expect(intent.hypotheticalPowerMode).toBe('inverter');
  });

  it('resolves omitted subject/room via pro-drop discourse context (Burmese & English)', async () => {
    const turn1 = await parseCommand('Living room AC 22 ဖွင့်ပေးပါ', EMPTY_DISCOURSE);
    expect(turn1.nextDiscourse).toEqual({ lastRoom: 'living_room', lastDevice: 'ac' });

    const turn2My = await parseCommand('ပိတ်လိုက်ပါ', turn1.nextDiscourse);
    expect(turn2My.intent.proDropResolved).toBe(true);
    expect(turn2My.intent.room).toBe('living_room');
    expect(turn2My.intent.device).toBe('ac');
    expect(turn2My.intent.action).toBe('turn_off');

    const turn2En = await parseCommand('turn it off', turn1.nextDiscourse);
    expect(turn2En.intent.proDropResolved).toBe(true);
    expect(turn2En.intent.room).toBe('living_room');
    expect(turn2En.intent.device).toBe('ac');
    expect(turn2En.intent.action).toBe('turn_off');
  });

  it('does NOT pro-drop resolve explicit out-of-KB devices even when discourse is populated', async () => {
    const discourse: DiscourseContext = { lastRoom: 'living_room', lastDevice: 'ac' };
    const { intent } = await parseCommand('ကားဂိုဒေါင်တံခါး ဖွင့်ပေးပါ', discourse);
    expect(intent.device).toBe('unknown');
    expect(intent.proDropResolved).toBe(false);
  });
});

describe('22-Rule Stratified Horn-Clause Prolog Engine', () => {
  it('defines exactly 22 rules across Priority Tiers 1 to 4 and exports full Prolog KB', () => {
    expect(PROLOG_RULES).toHaveLength(22);
    expect(PROLOG_RULES.filter((r) => r.tier === 1)).toHaveLength(6);
    expect(PROLOG_RULES.filter((r) => r.tier === 2)).toHaveLength(7);
    expect(PROLOG_RULES.filter((r) => r.tier === 3)).toHaveLength(5);
    expect(PROLOG_RULES.filter((r) => r.tier === 4)).toHaveLength(4);
    expect(PROLOG_KB_SOURCE).toContain('solve_tree(');
    expect(PROLOG_KB_SOURCE).toContain('R22');
  });

  it('Tier 1 (R01 + R06): Kitchen smoke overrides Away Mode lock, cuts kettle/stove/TV, and runs vent fan', async () => {
    const state = cloneHomeState(INITIAL_HOME_STATE);
    state.awayMode = true;
    state.frontDoorLocked = true;
    state.livingRoom.tvOn = true;
    state.kitchen.kettleOn = true;
    state.kitchen.stoveOn = true;

    const { intent } = await parseCommand('Kitchen smoke စမ်းကြည့်မယ်', EMPTY_DISCOURSE);
    const res = evaluateProlog(state, intent);

    expect(res.decision).toBe('OVERRIDDEN');
    expect(res.firedRuleIds).toContain('R01');
    expect(res.firedRuleIds).toContain('R06');
    expect(res.nextState.kitchen.smokeDetected).toBe(true);
    expect(res.nextState.kitchen.kettleOn).toBe(false);
    expect(res.nextState.kitchen.stoveOn).toBe(false);
    expect(res.nextState.livingRoom.tvOn).toBe(false);
    expect(res.nextState.kitchen.ventFanOn).toBe(true);
    expect(res.nextState.frontDoorLocked).toBe(false);
    expect(res.explanationEn).toContain('R01');
    expect(res.explanationMy).toContain('R01');

    // Tier 1 (R02): While smoke is active, turning on Kettle is BLOCKED
    const followUp = await parseCommand('Turn on kitchen kettle', EMPTY_DISCOURSE);
    const blocked = evaluateProlog(res.nextState, followUp.intent);
    expect(blocked.decision).toBe('BLOCKED');
    expect(blocked.blockedByRuleId).toBe('R02');
  });

  it('Tier 1 (R03 + R04): Kitchen water leak cuts kettle & stove and blocks kitchen power', async () => {
    const state = cloneHomeState(INITIAL_HOME_STATE);
    state.kitchen.kettleOn = true;
    state.kitchen.stoveOn = true;

    const { intent } = await parseCommand('မီးဖိုချောင်မှာ ရေယိုနေတယ်', EMPTY_DISCOURSE);
    const res = evaluateProlog(state, intent);

    expect(res.decision).toBe('OVERRIDDEN');
    expect(res.firedRuleIds).toContain('R03');
    expect(res.nextState.kitchen.waterLeakDetected).toBe(true);
    expect(res.nextState.kitchen.kettleOn).toBe(false);
    expect(res.nextState.kitchen.stoveOn).toBe(false);

    const retry = await parseCommand('Turn on stove', EMPTY_DISCOURSE);
    const blocked = evaluateProlog(res.nextState, retry.intent);
    expect(blocked.decision).toBe('BLOCKED');
    expect(blocked.blockedByRuleId).toBe('R04');
  });

  it('Tier 1 (R05): Away Mode blocks non-emergency appliance activation & enforces frontDoorLocked', async () => {
    const state = cloneHomeState(INITIAL_HOME_STATE);
    state.awayMode = true;
    state.frontDoorLocked = true;

    const { intent } = await parseCommand('Turn on living room TV', EMPTY_DISCOURSE);
    const res = evaluateProlog(state, intent);

    expect(res.decision).toBe('BLOCKED');
    expect(res.blockedByRuleId).toBe('R05');
    expect(res.nextState.livingRoom.tvOn).toBe(false);
    expect(res.nextState.frontDoorLocked).toBe(true);
  });

  it('Tier 2 (R07): Myanmar Inverter 1500W cap blocks Kettle (1500W) while Living AC (1200W) + Light (30W) are ON', async () => {
    const state = cloneHomeState(INITIAL_HOME_STATE);
    state.powerMode = 'inverter';
    state.livingRoom.acOn = true;
    state.livingRoom.lightOn = true;

    expect(computeTotalWatts(state)).toBe(1230);

    const { intent } = await parseCommand('Kettle ဖွင့်ပေးပါ', EMPTY_DISCOURSE);
    const res = evaluateProlog(state, intent);

    expect(res.decision).toBe('BLOCKED');
    expect(res.blockedByRuleId).toBe('R07');
    expect(res.currentWatts).toBe(1230);
    expect(res.projectedWatts).toBe(2730);
    expect(res.powerCapWatts).toBe(POWER_CAPS.inverter);
    expect(res.nextState.kitchen.kettleOn).toBe(false);
    expect(res.explanationEn).toContain('2730W');
    expect(res.explanationMy).toContain('2730W');
  });

  it('Tier 2 (R10, R11, R12): Blocks AC on open Balcony Door, open Bedroom Window, and Peak Tariff < 20°C', async () => {
    // R10: Balcony Door Open
    const sBalcony = cloneHomeState(INITIAL_HOME_STATE);
    sBalcony.livingRoom.balconyDoorOpen = true;
    const iLiving = (await parseCommand('Living room AC 18 ဖွင့်ပေးပါ', EMPTY_DISCOURSE)).intent;
    const r10 = evaluateProlog(sBalcony, iLiving);
    expect(r10.decision).toBe('BLOCKED');
    expect(r10.blockedByRuleId).toBe('R10');

    // R11: Bedroom Window Open
    const sWindow = cloneHomeState(INITIAL_HOME_STATE);
    sWindow.bedroom.windowOpen = true;
    const iBed = (await parseCommand('Bedroom AC 22 ဖွင့်ပေးပါ', EMPTY_DISCOURSE)).intent;
    const r11 = evaluateProlog(sWindow, iBed);
    expect(r11.decision).toBe('BLOCKED');
    expect(r11.blockedByRuleId).toBe('R11');

    // R12: Peak Tariff AC < 20°C
    const sPeak = cloneHomeState(INITIAL_HOME_STATE);
    sPeak.peakTariff = true;
    const r12 = evaluateProlog(sPeak, iLiving);
    expect(r12.decision).toBe('BLOCKED');
    expect(r12.blockedByRuleId).toBe('R12');
  });

  it('Tier 2 (R13): Switching from Grid to Solar Backup auto-sheds heavy loads', async () => {
    const state = cloneHomeState(INITIAL_HOME_STATE);
    state.powerMode = 'grid';
    state.livingRoom.acOn = true; // 1200W
    state.kitchen.kettleOn = true; // 1500W
    state.livingRoom.lightOn = true; // 30W -> 2730W

    const { intent } = await parseCommand('Switch to solar backup mode', EMPTY_DISCOURSE);
    const res = evaluateProlog(state, intent);

    expect(res.decision).toBe('OVERRIDDEN');
    expect(res.firedRuleIds).toContain('R13');
    expect(res.nextState.powerMode).toBe('solar_backup');
    expect(computeTotalWatts(res.nextState)).toBeLessThanOrEqual(POWER_CAPS.solar_backup);
  });

  it('Tier 3 (R14) & Tier 4 (R21): Executes valid AC/Kettle commands and triggers cook ventilation routine', async () => {
    const state = cloneHomeState(INITIAL_HOME_STATE);
    state.bedroom.occupied = true;

    const acCmd = await parseCommand('Bedroom AC 22 ဖွင့်ပေးပါ', EMPTY_DISCOURSE);
    const acRes = evaluateProlog(state, acCmd.intent);
    expect(acRes.decision).toBe('ALLOWED');
    expect(acRes.firedRuleIds).toContain('R14');
    expect(acRes.nextState.bedroom.acOn).toBe(true);
    expect(acRes.nextState.bedroom.acTemp).toBe(22);

    const kettleCmd = await parseCommand('Turn on kitchen kettle', EMPTY_DISCOURSE);
    const kettleRes = evaluateProlog(acRes.nextState, kettleCmd.intent);
    expect(kettleRes.decision).toBe('ALLOWED');
    expect(kettleRes.firedRuleIds).toContain('R16');
    expect(kettleRes.firedRuleIds).toContain('R21');
    expect(kettleRes.nextState.kitchen.kettleOn).toBe(true);
    expect(kettleRes.nextState.kitchen.ventFanOn).toBe(true);
  });
});

describe('Counterfactual What-If Sandbox & Safe Abstention', () => {
  it('evaluates What-If Kettle on Inverter mode without EVER mutating liveState', async () => {
    const liveState: SmartHomeState = cloneHomeState(INITIAL_HOME_STATE);
    liveState.powerMode = 'grid';
    liveState.livingRoom.acOn = true;
    liveState.livingRoom.lightOn = true;
    const beforeJson = JSON.stringify(liveState);

    const { intent } = await parseCommand(
      'Inverter mode မှာ kettle ဖွင့်လို့ရလား',
      EMPTY_DISCOURSE
    );
    const res = runWhatIf(liveState, intent);

    expect(res.isWhatIf).toBe(true);
    expect(res.decision).toBe('BLOCKED');
    expect(res.blockedByRuleId).toBe('R07');
    expect(res.powerCapWatts).toBe(1500);
    expect(res.projectedWatts).toBe(2730);
    expect(res.assumptions.length).toBeGreaterThan(0);
    expect(res.whatIfDiff.length).toBeGreaterThan(0);

    // Strict non-mutation checks
    expect(JSON.stringify(liveState)).toBe(beforeJson);
    expect(res.nextState).toEqual(liveState);
  });

  it('safely abstains (ABSTAINED / R22) for unknown Burmese and English out-of-KB requests', async () => {
    const state = cloneHomeState(INITIAL_HOME_STATE);

    const myCmd = await parseCommand('ကားဂိုဒေါင်တံခါး ဖွင့်ပေးပါ', EMPTY_DISCOURSE);
    const myRes = evaluateProlog(state, myCmd.intent);
    expect(myRes.decision).toBe('ABSTAINED');
    expect(myRes.blockedByRuleId).toBe('R22');
    expect(myRes.nextState).toEqual(state);

    const enCmd = await parseCommand('brew espresso in the bathroom', EMPTY_DISCOURSE);
    const enRes = evaluateProlog(state, enCmd.intent);
    expect(enRes.decision).toBe('ABSTAINED');
    expect(enRes.blockedByRuleId).toBe('R22');
    expect(enRes.nextState).toEqual(state);
  });

  it('ships 8 complete Demo Scenarios that all execute cleanly', async () => {
    expect(DEMO_SCENARIOS).toHaveLength(8);
    let discourse: DiscourseContext = { lastRoom: 'bedroom', lastDevice: 'ac' };

    for (const scenario of DEMO_SCENARIOS) {
      const state: SmartHomeState = {
        ...cloneHomeState(INITIAL_HOME_STATE),
        ...(scenario.setupState ?? {}),
      };
      const parsed = await parseCommand(scenario.command, discourse);
      discourse = parsed.nextDiscourse;
      const result = scenario.isWhatIf
        ? runWhatIf(state, parsed.intent)
        : evaluateProlog(state, parsed.intent);

      expect(result.explanationEn.length).toBeGreaterThan(10);
      expect(result.explanationMy.length).toBeGreaterThan(10);
      expect(result.proofTree.length).toBeGreaterThan(0);
    }
  });
});
