import {
  DEVICE_WATTS,
  POWER_CAPS,
  type InferenceResult,
  type ParsedIntent,
  type PowerMode,
  type PrologRule,
  type ProofNode,
  type RoomId,
  type SmartHomeState,
} from '../types/smartHome';
import { verbalizeProof } from './proofVerbalizer';

/**
 * Exactly 22 declarative Horn-clause rules stratified across 4 strict priority tiers:
 *   Tier 1 (R01–R06): Safety Interlocks
 *   Tier 2 (R07–R13): Energy & Myanmar Power-Mode Constraints
 *   Tier 3 (R14–R18): User Preferences
 *   Tier 4 (R19–R22): Default Routines & Closed-World Safe Abstention
 */
export const PROLOG_RULES: PrologRule[] = [
  // ── Tier 1: Safety Interlocks (R01–R06) ───────────────────────────────────
  {
    id: 'R01',
    tier: 1,
    tierName: 'Safety Interlock',
    name: 'smoke_emergency_override',
    prologClause:
      'override_action(emergency_evac, kitchen, [cut(kettle), cut(stove), cut(tv), activate(vent_fan), unlock(front_door)]) :- sensor(kitchen, smoke, true).',
    summaryEn:
      'Kitchen smoke triggers immediate safety override: cuts kettle, stove, and TV, activates vent fan, and unlocks front door for evacuation.',
    summaryMy:
      'မီးဖိုချောင်တွင် မီးခိုးတွေ့ရှိပါက ရေနွေးအိုး၊ မီးဖိုနှင့် တီဗီတို့ကို ချက်ချင်းဖြတ်တောက်ပြီး လေစုပ်ပန်ကာဖွင့်ကာ အိမ်ရှေ့တံခါးသော့ကို ဖွင့်ပေးသည်။',
  },
  {
    id: 'R02',
    tier: 1,
    tierName: 'Safety Interlock',
    name: 'smoke_blocks_appliances',
    prologClause:
      'block_action(Action, Room, Device, r02_smoke_lockout) :- sensor(kitchen, smoke, true), member(Action, [turn_on, set_temp, lock]), member(Device, [kettle, stove, ac, tv, door_lock]).',
    summaryEn:
      'While kitchen smoke is active, blocks powering on heating/comfort appliances or locking the front evacuation door.',
    summaryMy:
      'မီးခိုးအန္တရာယ် ရှိနေစဉ်အတွင်း ရေနွေးအိုး၊ မီးဖို၊ အဲကွန်း၊ တီဗီ ဖွင့်ခြင်းနှင့် အိမ်ရှေ့တံခါးသော့ခတ်ခြင်းတို့ကို တားမြစ်သည်။',
  },
  {
    id: 'R03',
    tier: 1,
    tierName: 'Safety Interlock',
    name: 'water_leak_interlock',
    prologClause:
      'override_action(water_hazard_cut, kitchen, [cut(kettle), cut(stove)]) :- sensor(kitchen, water_leak, true).',
    summaryEn:
      'Kitchen water-leak detection immediately cuts power to electric kettle and induction stove to prevent electrocution.',
    summaryMy:
      'မီးဖိုချောင်တွင် ရေယိုစိမ့်မှုတွေ့ရှိပါက လျှပ်စစ်အန္တရာယ်ကာကွယ်ရန် ရေနွေးအိုးနှင့် လျှပ်စစ်မီးဖိုတို့ကို ချက်ချင်းပိတ်ပေးသည်။',
  },
  {
    id: 'R04',
    tier: 1,
    tierName: 'Safety Interlock',
    name: 'water_leak_blocks_kitchen_power',
    prologClause:
      'block_action(turn_on, kitchen, Device, r04_water_leak_lockout) :- sensor(kitchen, water_leak, true), member(Device, [kettle, stove, light]).',
    summaryEn:
      'While kitchen water leak is unresolved, blocks powering on kitchen electrical devices (kettle, stove, kitchen light).',
    summaryMy:
      'ရေယိုစိမ့်မှု မရှင်းလင်းသေးမီ မီးဖိုချောင်ရှိ လျှပ်စစ်ပစ္စည်းများ (ရေနွေးအိုး၊ မီးဖို၊ မီးလုံး) ဖွင့်ခြင်းကို တားမြစ်သည်။',
  },
  {
    id: 'R05',
    tier: 1,
    tierName: 'Safety Interlock',
    name: 'away_mode_activation_block',
    prologClause:
      'block_action(Action, _Room, Device, r05_away_mode_guard) :- mode(away, true), member(Action, [turn_on, set_temp, unlock, open]), member(Device, [ac, light, kettle, stove, tv, door_lock, balcony_door, window]).',
    summaryEn:
      'When Away Mode is active, blocks non-emergency appliance activation and door/window unlocking while keeping the front door locked.',
    summaryMy:
      'အပြင်သွားမုဒ် (Away Mode) ဖွင့်ထားစဉ် အရေးပေါ်မဟုတ်သော စက်ပစ္စည်းများဖွင့်ခြင်းနှင့် တံခါး/ပြတင်းဖွင့်ခြင်းတို့ကို တားမြစ်သည်။',
  },
  {
    id: 'R06',
    tier: 1,
    tierName: 'Safety Interlock',
    name: 'emergency_overrides_away_lock',
    prologClause:
      'override_action(evac_unlock_over_away, living_room, [unlock(front_door)]) :- sensor(kitchen, smoke, true), mode(away, true), state(front_door_locked, true).',
    summaryEn:
      'Life-safety evacuation supersedes Away Mode security: smoke detection forces front door unlock even when Away Mode is armed.',
    summaryMy:
      'အသက်ဘေးကင်းရေးသည် လုံခြုံရေးသော့ထက် ဦးစားပေးမြင့်သဖြင့် Away Mode ဖွင့်ထားသော်လည်း မီးခိုးတွေ့လျှင် အိမ်ရှေ့တံခါးသော့ကို အလိုအလျောက်ဖွင့်ပေးသည်။',
  },

  // ── Tier 2: Energy & Myanmar Power-Mode (R07–R13) ─────────────────────────
  {
    id: 'R07',
    tier: 2,
    tierName: 'Energy & Power-Mode',
    name: 'inverter_power_cap',
    prologClause:
      'block_action(Action, Room, Device, r07_inverter_overload) :- power_mode(inverter), projected_watts(Action, Room, Device, W), power_cap(inverter, 1500), W > 1500.',
    summaryEn:
      'In Myanmar Inverter mode (1500W cap), blocks any appliance activation that pushes total household draw above 1500W.',
    summaryMy:
      'မြန်မာ အင်ဗာတာမုဒ် (1500W ကန့်သတ်ချက်) တွင် စုစုပေါင်းလျှပ်စစ်ဝပ် 1500W ကျော်လွန်မည့် စက်ပစ္စည်းဖွင့်ခြင်းကို တားမြစ်သည်။',
  },
  {
    id: 'R08',
    tier: 2,
    tierName: 'Energy & Power-Mode',
    name: 'solar_backup_power_cap',
    prologClause:
      'block_action(Action, Room, Device, r08_solar_overload) :- power_mode(solar_backup), projected_watts(Action, Room, Device, W), power_cap(solar_backup, 1000), W > 1000.',
    summaryEn:
      'In Solar Backup mode (1000W cap), blocks any appliance activation exceeding the 1000W solar inverter budget.',
    summaryMy:
      'ဆိုလာဘက်ထရီမုဒ် (1000W ကန့်သတ်ချက်) တွင် စုစုပေါင်းလျှပ်စစ်ဝပ် 1000W ကျော်လွန်မည့် စက်ပစ္စည်းဖွင့်ခြင်းကို တားမြစ်သည်။',
  },
  {
    id: 'R09',
    tier: 2,
    tierName: 'Energy & Power-Mode',
    name: 'grid_power_cap',
    prologClause:
      'block_action(Action, Room, Device, r09_grid_overload) :- power_mode(grid), projected_watts(Action, Room, Device, W), power_cap(grid, 3500), W > 3500.',
    summaryEn:
      'In Grid power mode (3500W main breaker cap), blocks appliance activation that would overload the 3500W household circuit.',
    summaryMy:
      'ပင်မလျှပ်စစ်မီတာမုဒ် (3500W ကန့်သတ်ချက်) တွင် 3500W ကျော်လွန်မည့် ဝန်ပိုစက်ပစ္စည်းဖွင့်ခြင်းကို တားမြစ်သည်။',
  },
  {
    id: 'R10',
    tier: 2,
    tierName: 'Energy & Power-Mode',
    name: 'living_ac_balcony_interlock',
    prologClause:
      'block_action(Action, living_room, ac, r10_balcony_door_open) :- member(Action, [turn_on, set_temp]), sensor(living_room, balcony_door_open, true).',
    summaryEn:
      'Blocks Living Room AC activation (or pauses AC) while the Balcony Door is open to prevent severe cooling loss.',
    summaryMy:
      'ဧည့်ခန်း ဝရန်တာတံခါး ဖွင့်ထားစဉ် အအေးဓာတ်ဆုံးရှုံးမှုကာကွယ်ရန် ဧည့်ခန်းအဲကွန်း ဖွင့်ခြင်းကို တားမြစ်သည်။',
  },
  {
    id: 'R11',
    tier: 2,
    tierName: 'Energy & Power-Mode',
    name: 'bedroom_ac_window_interlock',
    prologClause:
      'block_action(Action, bedroom, ac, r11_bedroom_window_open) :- member(Action, [turn_on, set_temp]), sensor(bedroom, window_open, true).',
    summaryEn:
      'Blocks Bedroom AC activation (or pauses AC) while the Bedroom Window is open to preserve thermal efficiency.',
    summaryMy:
      'အိပ်ခန်း ပြတင်းပေါက် ဖွင့်ထားစဉ် စွမ်းအင်ချွေတာရန် အိပ်ခန်းအဲကွန်း ဖွင့်ခြင်းကို တားမြစ်သည်။',
  },
  {
    id: 'R12',
    tier: 2,
    tierName: 'Energy & Power-Mode',
    name: 'peak_tariff_ac_floor',
    prologClause:
      'block_action(set_temp, Room, ac, r12_peak_tariff_floor) :- tariff(peak, true), requested_value(T), T < 20.',
    summaryEn:
      'During Peak Tariff periods, blocks AC temperature setpoints below 20°C (recommends 22°C eco floor).',
    summaryMy:
      'လျှပ်စစ်ခနှုန်းမြင့်ချိန် (Peak Tariff) တွင် အဲကွန်းအပူချိန် 20°C အောက် လျှော့ချခြင်းကို တားမြစ်သည်။',
  },
  {
    id: 'R13',
    tier: 2,
    tierName: 'Energy & Power-Mode',
    name: 'power_mode_shed_overload',
    prologClause:
      'override_action(load_shed, house, ShedList) :- intent(set_power_mode, NewMode), current_watts(W), power_cap(NewMode, Cap), W > Cap, compute_shed_plan(W, Cap, ShedList).',
    summaryEn:
      'When switching to a lower-capacity Myanmar power mode (Inverter/Solar), automatically sheds high-draw loads to stay within wattage cap.',
    summaryMy:
      'ဝပ်ကန့်သတ်ချက်နိမ့်သော အင်ဗာတာ/ဆိုလာမုဒ်သို့ ပြောင်းလဲရာတွင် ဝန်ပိုနေပါက ဝပ်အားကြီးစက်ပစ္စည်းများကို အလိုအလျောက် ဖြတ်တောက်ပေးသည်။',
  },

  // ── Tier 3: User Preferences (R14–R18) ────────────────────────────────────
  {
    id: 'R14',
    tier: 3,
    tierName: 'User Preference',
    name: 'user_climate_control',
    prologClause:
      'allow_action(Action, Room, ac, Val) :- member(Action, [turn_on, turn_off, set_temp]), room_has(Room, ac), \\+ blocked_higher_tier(Action, Room, ac).',
    summaryEn:
      'Executes valid user AC on/off and temperature setpoint requests (16–30°C) when all Tier 1 & Tier 2 checks pass.',
    summaryMy:
      'အဆင့် ၁ နှင့် ၂ စည်းမျဉ်းများ ကိုက်ညီပါက အသုံးပြုသူတောင်းဆိုသော အဲကွန်းအဖွင့်/အပိတ်နှင့် အပူချိန်ချိန်ညှိမှုကို ဆောင်ရွက်ပေးသည်။',
  },
  {
    id: 'R15',
    tier: 3,
    tierName: 'User Preference',
    name: 'user_lighting_control',
    prologClause:
      'allow_action(Action, Room, light, Val) :- member(Action, [turn_on, turn_off]), room_has(Room, light), \\+ blocked_higher_tier(Action, Room, light).',
    summaryEn:
      'Executes valid room lighting on/off requests in Living Room, Bedroom, or Kitchen when safe and within wattage budget.',
    summaryMy:
      'ဘေးကင်းပြီး ဝပ်ကန့်သတ်ချက်အတွင်း ရှိပါက ဧည့်ခန်း၊ အိပ်ခန်းနှင့် မီးဖိုချောင် မီးလုံးများကို အဖွင့်/အပိတ် ဆောင်ရွက်ပေးသည်။',
  },
  {
    id: 'R16',
    tier: 3,
    tierName: 'User Preference',
    name: 'user_appliance_control',
    prologClause:
      'allow_action(Action, Room, Device, _) :- member(Action, [turn_on, turn_off]), member(Device, [kettle, stove, tv]), \\+ blocked_higher_tier(Action, Room, Device).',
    summaryEn:
      'Executes valid user commands for Electric Kettle, Induction Stove, and Smart TV when safe and within power cap.',
    summaryMy:
      'ဘေးကင်းပြီး ပါဝါမုဒ်ဝပ်ကန့်သတ်ချက်အတွင်း ရှိပါက ရေနွေးအိုး၊ မီးဖိုနှင့် တီဗီတို့ကို အဖွင့်/အပိတ် ဆောင်ရွက်ပေးသည်။',
  },
  {
    id: 'R17',
    tier: 3,
    tierName: 'User Preference',
    name: 'user_envelope_and_security',
    prologClause:
      'allow_action(Action, Room, Device, _) :- member(Action, [open, close, lock, unlock, turn_on, turn_off]), member(Device, [door_lock, balcony_door, window, away_mode]), \\+ blocked_higher_tier(Action, Room, Device).',
    summaryEn:
      'Executes valid user controls for Front Smart Lock, Balcony Door, Bedroom Window, and Away Mode.',
    summaryMy:
      'အိမ်ရှေ့တံခါးသော့၊ ဝရန်တာတံခါး၊ အိပ်ခန်းပြတင်းပေါက်နှင့် Away Mode တို့ကို အသုံးပြုသူအမိန့်အတိုင်း ဆောင်ရွက်ပေးသည်။',
  },
  {
    id: 'R18',
    tier: 3,
    tierName: 'User Preference',
    name: 'user_power_and_sensor_control',
    prologClause:
      'allow_action(Action, Room, Device, Val) :- member(Action, [set_power_mode, trigger_emergency, clear_emergency, query_status]), \\+ blocked_higher_tier(Action, Room, Device).',
    summaryEn:
      'Executes Myanmar power-mode switching (Grid/Inverter/Solar), safety sensor test/clear actions, and live status queries.',
    summaryMy:
      'လျှပ်စစ်ပါဝါမုဒ် ပြောင်းလဲခြင်း၊ အရေးပေါ်အာရုံခံစက် စမ်းသပ်/ရှင်းလင်းခြင်းနှင့် အခြေအနေစစ်ဆေးခြင်းတို့ကို ဆောင်ရွက်ပေးသည်။',
  },

  // ── Tier 4: Default Routines & Safe Abstention (R19–R22) ──────────────────
  {
    id: 'R19',
    tier: 4,
    tierName: 'Default Routine',
    name: 'unoccupied_room_eco_hint',
    prologClause:
      'default_routine(eco_unoccupied, Room, advise_off) :- room_occupied(Room, false), (device_on(Room, ac) ; device_on(Room, light)), \\+ emergency_active.',
    summaryEn:
      'Detects unoccupied rooms with active AC or lights and appends a Tier 4 eco-standby advisory when no emergency is active.',
    summaryMy:
      'လူမရှိသော အခန်းတွင် အဲကွန်း သို့မဟုတ် မီးဖွင့်ထားပါက စွမ်းအင်ချွေတာရေး အကြံပြုချက် ထုတ်ပြန်ပေးသည်။',
  },
  {
    id: 'R20',
    tier: 4,
    tierName: 'Default Routine',
    name: 'low_ambient_lux_lighting',
    prologClause:
      'default_routine(auto_dim_assist, Room, suggest_light(70)) :- room_occupied(Room, true), ambient_lux(Room, Lux), Lux < 120, device_on(Room, light, false), \\+ mode(away, true).',
    summaryEn:
      'When an occupied room has low ambient illuminance (< 120 lux) and its light is OFF, recommends comfortable 70% lighting.',
    summaryMy:
      'လူရှိနေသော အခန်းတွင် သဘာဝအလင်းရောင်နည်းပါး (< 120 lux) ပြီး မီးပိတ်ထားပါက 70% အလင်းရောင်ဖွင့်ရန် အကြံပြုသည်။',
  },
  {
    id: 'R21',
    tier: 4,
    tierName: 'Default Routine',
    name: 'ventilation_post_cook_routine',
    prologClause:
      'default_routine(cook_ventilation, kitchen, vent_fan_on) :- (device_on(kitchen, kettle) ; device_on(kitchen, stove)), sensor(kitchen, smoke, false), sensor(kitchen, water_leak, false).',
    summaryEn:
      'Automatically enables the kitchen ventilation hood fan when cooking appliances (kettle/stove) operate safely.',
    summaryMy:
      'မီးဖိုချောင်တွင် ရေနွေးအိုး သို့မဟုတ် မီးဖို ဘေးကင်းစွာဖွင့်သုံးစဉ် လေစုပ်ပန်ကာကို အလိုအလျောက် ဖွင့်ပေးသည်။',
  },
  {
    id: 'R22',
    tier: 4,
    tierName: 'Default Routine',
    name: 'safe_abstention_closed_world',
    prologClause:
      'abstain_action(RawGoal, r22_out_of_kb) :- \\+ known_device(RawGoal) ; \\+ known_action(RawGoal).',
    summaryEn:
      'Closed-world epistemic guard: safely abstains with zero state change whenever a requested device or action is outside the KB.',
    summaryMy:
      'အသိပညာအခြေခံ (KB) ပြင်ပရှိ စက်ပစ္စည်း သို့မဟုတ် အမိန့်များအတွက် မှားယွင်းခန့်မှန်းခြင်းမပြုဘဲ ဘေးကင်းစွာ ငြင်းပယ်ရှောင်ကြဉ် (ABSTAINED) ပေးသည်။',
  },
];

export const PROLOG_KB_SOURCE: string = [
  '% ============================================================================',
  '% MyanTwin-KE — Stratified 22-Rule Horn-Clause Prolog Knowledge Base (SWI-Prolog)',
  '% Priority Hierarchy: Tier 1 (Safety) > Tier 2 (Energy/Myanmar Power-Mode)',
  '%                     > Tier 3 (User Preferences) > Tier 4 (Default Routines)',
  '% ============================================================================',
  '',
  'power_cap(grid, 3500).',
  'power_cap(inverter, 1500).',
  'power_cap(solar_backup, 1000).',
  '',
  'device_watts(living_room, ac, 1200).',
  'device_watts(bedroom, ac, 900).',
  'device_watts(living_room, light, 30).',
  'device_watts(bedroom, light, 30).',
  'device_watts(kitchen, light, 30).',
  'device_watts(kitchen, kettle, 1500).',
  'device_watts(kitchen, stove, 1400).',
  'device_watts(living_room, tv, 150).',
  '',
  'room_has(living_room, ac).',
  'room_has(living_room, light).',
  'room_has(living_room, tv).',
  'room_has(living_room, balcony_door).',
  'room_has(living_room, door_lock).',
  'room_has(bedroom, ac).',
  'room_has(bedroom, light).',
  'room_has(bedroom, window).',
  'room_has(kitchen, light).',
  'room_has(kitchen, kettle).',
  'room_has(kitchen, stove).',
  'room_has(kitchen, smoke).',
  'room_has(kitchen, water_leak).',
  '',
  ...PROLOG_RULES.flatMap((r) => [
    `% [${r.id}] Tier ${r.tier} (${r.tierName}) — ${r.name}`,
    r.prologClause,
    '',
  ]),
  '% Master SLDNF Decision Tree Predicate',
  'solve_tree(Action, Room, Device, Val, Decision, Proof) :-',
  '    ( abstain_action(Device, Reason) -> Decision = abstained, Proof = [Reason]',
  '    ; override_action(Tag, Room, Effects) -> Decision = overridden, Proof = [Tag|Effects]',
  '    ; block_action(Action, Room, Device, Reason) -> Decision = blocked, Proof = [Reason]',
  '    ; allow_action(Action, Room, Device, Val) -> Decision = allowed, Proof = [allow(Action, Room, Device)]',
  '    ; Decision = abstained, Proof = [r22_out_of_kb]',
  '    ).',
].join('\n');

export function cloneHomeState(state: SmartHomeState): SmartHomeState {
  return {
    ...state,
    livingRoom: { ...state.livingRoom },
    bedroom: { ...state.bedroom },
    kitchen: { ...state.kitchen },
  };
}

/**
 * Deterministically computes total active household electrical load in Watts.
 */
export function computeTotalWatts(state: SmartHomeState): number {
  let watts = 0;
  if (state.livingRoom.acOn) watts += DEVICE_WATTS.livingAc;
  if (state.bedroom.acOn) watts += DEVICE_WATTS.bedroomAc;
  if (state.livingRoom.lightOn) watts += DEVICE_WATTS.livingLight;
  if (state.bedroom.lightOn) watts += DEVICE_WATTS.bedroomLight;
  if (state.kitchen.lightOn) watts += DEVICE_WATTS.kitchenLight;
  if (state.kitchen.kettleOn) watts += DEVICE_WATTS.kettle;
  if (state.kitchen.stoveOn) watts += DEVICE_WATTS.stove;
  if (state.livingRoom.tvOn) watts += DEVICE_WATTS.tv;
  return watts;
}

function buildPrologQuery(intent: ParsedIntent): string {
  const roomTerm = intent.room ?? 'none';
  const valTerm =
    intent.value !== undefined
      ? typeof intent.value === 'string'
        ? intent.value
        : String(intent.value)
      : 'none';
  return `?- solve_tree(${intent.action}, ${roomTerm}, ${intent.device}, ${valTerm}, Decision, Proof).`;
}

function getEffectiveRoom(intent: ParsedIntent): RoomId {
  if (intent.room) return intent.room;
  switch (intent.device) {
    case 'kettle':
    case 'stove':
    case 'smoke':
    case 'water_leak':
      return 'kitchen';
    case 'window':
      return 'bedroom';
    default:
      return 'living_room';
  }
}

function getAddedWatts(state: SmartHomeState, intent: ParsedIntent, room: RoomId): number {
  if (intent.action !== 'turn_on' && intent.action !== 'set_temp') {
    return 0;
  }
  switch (intent.device) {
    case 'ac':
      if (room === 'bedroom') {
        return state.bedroom.acOn ? 0 : DEVICE_WATTS.bedroomAc;
      }
      return state.livingRoom.acOn ? 0 : DEVICE_WATTS.livingAc;
    case 'light':
      if (room === 'bedroom') {
        return state.bedroom.lightOn ? 0 : DEVICE_WATTS.bedroomLight;
      }
      if (room === 'kitchen') {
        return state.kitchen.lightOn ? 0 : DEVICE_WATTS.kitchenLight;
      }
      return state.livingRoom.lightOn ? 0 : DEVICE_WATTS.livingLight;
    case 'kettle':
      return state.kitchen.kettleOn ? 0 : DEVICE_WATTS.kettle;
    case 'stove':
      return state.kitchen.stoveOn ? 0 : DEVICE_WATTS.stove;
    case 'tv':
      return state.livingRoom.tvOn ? 0 : DEVICE_WATTS.tv;
    default:
      return 0;
  }
}

function powerModeRuleId(mode: PowerMode): 'R07' | 'R08' | 'R09' {
  if (mode === 'inverter') return 'R07';
  if (mode === 'solar_backup') return 'R08';
  return 'R09';
}

function powerModeLabelEn(mode: PowerMode): string {
  if (mode === 'inverter') return 'Inverter';
  if (mode === 'solar_backup') return 'Solar Backup';
  return 'Grid';
}

function powerModeLabelMy(mode: PowerMode): string {
  if (mode === 'inverter') return 'အင်ဗာတာ';
  if (mode === 'solar_backup') return 'ဆိုလာဘက်ထရီ';
  return 'ပင်မလျှပ်စစ်မီတာ';
}

function roomLabelEn(room: RoomId): string {
  if (room === 'living_room') return 'Living Room';
  if (room === 'bedroom') return 'Bedroom';
  return 'Kitchen';
}

function roomLabelMy(room: RoomId): string {
  if (room === 'living_room') return 'ဧည့်ခန်း';
  if (room === 'bedroom') return 'အိပ်ခန်း';
  return 'မီးဖိုချောင်';
}

function finalizeResult(
  partial: Omit<InferenceResult, 'explanationEn' | 'explanationMy'>
): InferenceResult {
  const { explanationEn, explanationMy } = verbalizeProof(partial);
  return {
    ...partial,
    explanationEn,
    explanationMy,
  };
}

/**
 * Deterministic backward-chaining SLDNF Prolog solver evaluating:
 *   Safe Abstention (Closed-World R22) →
 *   Tier 1 (Safety Interlocks R01–R06) →
 *   Tier 2 (Energy & Myanmar Power-Mode R07–R13) →
 *   Tier 3 (User Preferences R14–R18) →
 *   Tier 4 (Default Routines R19–R21).
 */
export function evaluateProlog(
  state: SmartHomeState,
  intent: ParsedIntent
): InferenceResult {
  const currentWatts = computeTotalWatts(state);
  const powerCapWatts = POWER_CAPS[state.powerMode];
  const prologQuery = buildPrologQuery(intent);
  const nextState = cloneHomeState(state);
  const room = getEffectiveRoom(intent);

  // ── 0. Closed-World Safe Abstention (R22) ─────────────────────────────────
  if (intent.device === 'unknown' || intent.action === 'unknown') {
    const proofTree: ProofNode[] = [
      {
        goal: `known_ontology(device=${intent.device}, action=${intent.action})`,
        ruleId: 'R22',
        tier: 4,
        status: 'BLOCKED',
        detailEn: `"${intent.rawText}" references a device or action outside MyanTwin-KE's 3-room smart-home ontology. Closed-world abstention prevents hallucinated execution.`,
        detailMy: `"${intent.normalizedText}" သည် MyanTwin-KE အိမ်သုံးအသိပညာအခြေခံ (KB) ပြင်ပရှိ စက်ပစ္စည်း သို့မဟုတ် အမိန့်ဖြစ်နေသဖြင့် မှားယွင်းလုပ်ဆောင်မှုမဖြစ်စေရန် ဘေးကင်းစွာ ငြင်းပယ်ရှောင်ကြဉ်လိုက်ပါသည်။`,
      },
    ];
    return finalizeResult({
      intent,
      decision: 'ABSTAINED',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R22'],
      blockedByRuleId: 'R22',
      proofTree,
      currentWatts,
      projectedWatts: currentWatts,
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  // ── 1. Tier 1: Emergency Trigger Overrides (R01, R03, R06) ────────────────
  if (
    (intent.action === 'trigger_emergency' || intent.action === 'turn_on') &&
    intent.device === 'smoke'
  ) {
    nextState.kitchen.smokeDetected = true;
    nextState.kitchen.kettleOn = false;
    nextState.kitchen.stoveOn = false;
    nextState.livingRoom.tvOn = false;
    nextState.kitchen.ventFanOn = true;
    nextState.frontDoorLocked = false;

    const firedRuleIds: string[] = ['R01'];
    const children: ProofNode[] = [
      {
        goal: 'sensor(kitchen, smoke, true)',
        ruleId: 'R01',
        tier: 1,
        status: 'PROVED',
        detailEn: 'Kitchen smoke sensor triggered hazardous smoke alert.',
        detailMy: 'မီးဖိုချောင် မီးခိုးအာရုံခံစက်မှ အန္တရာယ်အချက်ပြမှု တွေ့ရှိသည်။',
      },
    ];

    if (state.awayMode && state.frontDoorLocked) {
      firedRuleIds.push('R06');
      children.push({
        goal: 'override_action(evac_unlock_over_away, living_room, [unlock(front_door)])',
        ruleId: 'R06',
        tier: 1,
        status: 'OVERRIDDEN',
        detailEn:
          'Life-safety evacuation superseded armed Away Mode lock: Front Smart Lock forced UNLOCKED.',
        detailMy:
          'Away Mode သော့ခတ်ထားသော်လည်း အသက်ဘေးကင်းရေးဦးစားပေးအရ အိမ်ရှေ့တံခါးသော့ကို အလိုအလျောက် ဖွင့်ပေးလိုက်သည်။',
      });
    }

    const proofTree: ProofNode[] = [
      {
        goal: 'override_action(emergency_evac, kitchen, [cut(kettle), cut(stove), cut(tv), activate(vent_fan), unlock(front_door)])',
        ruleId: 'R01',
        tier: 1,
        status: 'OVERRIDDEN',
        detailEn:
          'Kitchen smoke emergency activated: cut Kettle, Stove, and TV power; turned ON Ventilation Fan; unlocked Front Door for safe egress.',
        detailMy:
          'မီးဖိုချောင်မီးခိုး အရေးပေါ်အခြေအနေကြောင့် ရေနွေးအိုး၊ မီးဖိုနှင့် တီဗီတို့ကို ဖြတ်တောက်ပြီး လေစုပ်ပန်ကာဖွင့်ကာ အိမ်ရှေ့တံခါးသော့ကို ဖွင့်ပေးလိုက်သည်။',
        children,
      },
    ];

    const projectedWatts = computeTotalWatts(nextState);
    return finalizeResult({
      intent,
      decision: 'OVERRIDDEN',
      prologQuery,
      assumptions: [],
      firedRuleIds,
      blockedByRuleId: null,
      proofTree,
      currentWatts,
      projectedWatts,
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  if (
    (intent.action === 'trigger_emergency' || intent.action === 'turn_on') &&
    intent.device === 'water_leak'
  ) {
    nextState.kitchen.waterLeakDetected = true;
    nextState.kitchen.kettleOn = false;
    nextState.kitchen.stoveOn = false;

    const proofTree: ProofNode[] = [
      {
        goal: 'override_action(water_hazard_cut, kitchen, [cut(kettle), cut(stove)])',
        ruleId: 'R03',
        tier: 1,
        status: 'OVERRIDDEN',
        detailEn:
          'Kitchen water leak detected: immediately cut power to Electric Kettle and Induction Stove to eliminate electrocution hazard.',
        detailMy:
          'မီးဖိုချောင်တွင် ရေယိုစိမ့်မှုတွေ့ရှိသဖြင့် လျှပ်စစ်အန္တရာယ်ကာကွယ်ရန် ရေနွေးအိုးနှင့် လျှပ်စစ်မီးဖိုတို့ကို ချက်ချင်းပိတ်လိုက်သည်။',
        children: [
          {
            goal: 'sensor(kitchen, water_leak, true)',
            ruleId: 'R03',
            tier: 1,
            status: 'PROVED',
            detailEn: 'Kitchen floor water-leak sensor reported active moisture hazard.',
            detailMy: 'မီးဖိုချောင်ကြမ်းပြင် ရေယိုအာရုံခံစက်မှ ရေစိုအန္တရာယ် အချက်ပြသည်။',
          },
        ],
      },
    ];

    const projectedWatts = computeTotalWatts(nextState);
    return finalizeResult({
      intent,
      decision: 'OVERRIDDEN',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R03'],
      blockedByRuleId: null,
      proofTree,
      currentWatts,
      projectedWatts,
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  // Allow clearing emergencies immediately (Tier 3 R18)
  if (
    intent.action === 'clear_emergency' ||
    (intent.action === 'turn_off' &&
      (intent.device === 'smoke' || intent.device === 'water_leak'))
  ) {
    if (intent.device === 'smoke') {
      nextState.kitchen.smokeDetected = false;
      if (!nextState.kitchen.kettleOn && !nextState.kitchen.stoveOn) {
        nextState.kitchen.ventFanOn = false;
      }
    } else if (intent.device === 'water_leak') {
      nextState.kitchen.waterLeakDetected = false;
    }
    const labelEn = intent.device === 'smoke' ? 'Kitchen smoke alert' : 'Kitchen water-leak alert';
    const labelMy =
      intent.device === 'smoke' ? 'မီးဖိုချောင် မီးခိုးအချက်ပြမှု' : 'မီးဖိုချောင် ရေယိုအချက်ပြမှု';
    const proofTree: ProofNode[] = [
      {
        goal: `allow_action(clear_emergency, kitchen, ${intent.device}, none)`,
        ruleId: 'R18',
        tier: 3,
        status: 'PROVED',
        detailEn: `${labelEn} cleared; safety interlocks restored to normal standby.`,
        detailMy: `${labelMy}ကို ရှင်းလင်းပြီး ဘေးကင်းရေးစနစ်ကို ပုံမှန်အခြေအနေသို့ ပြန်လည်ထားရှိလိုက်သည်။`,
      },
    ];
    return finalizeResult({
      intent,
      decision: 'ALLOWED',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R18'],
      blockedByRuleId: null,
      proofTree,
      currentWatts,
      projectedWatts: computeTotalWatts(nextState),
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  // ── 2. Tier 1: Active Safety Interlock Guards (R02, R04, R05) ─────────────
  if (
    state.kitchen.smokeDetected &&
    ((intent.action === 'turn_on' || intent.action === 'set_temp') &&
      ['kettle', 'stove', 'ac', 'tv'].includes(intent.device) ||
      (intent.action === 'lock' && intent.device === 'door_lock'))
  ) {
    const proofTree: ProofNode[] = [
      {
        goal: `block_action(${intent.action}, ${room}, ${intent.device}, r02_smoke_lockout)`,
        ruleId: 'R02',
        tier: 1,
        status: 'BLOCKED',
        detailEn: `Active kitchen smoke emergency blocks ${intent.action} on ${intent.device}. Clear smoke hazard before resuming normal operation.`,
        detailMy: `မီးဖိုချောင်တွင် မီးခိုးအန္တရာယ် ရှိနေဆဲဖြစ်သဖြင့် ${intent.device} အား ${intent.action} လုပ်ဆောင်ခြင်းကို တားမြစ်ထားပါသည်။`,
      },
    ];
    return finalizeResult({
      intent,
      decision: 'BLOCKED',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R02'],
      blockedByRuleId: 'R02',
      proofTree,
      currentWatts,
      projectedWatts: currentWatts,
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  if (
    state.kitchen.waterLeakDetected &&
    intent.action === 'turn_on' &&
    (intent.device === 'kettle' ||
      intent.device === 'stove' ||
      (intent.device === 'light' && room === 'kitchen'))
  ) {
    const proofTree: ProofNode[] = [
      {
        goal: `block_action(turn_on, kitchen, ${intent.device}, r04_water_leak_lockout)`,
        ruleId: 'R04',
        tier: 1,
        status: 'BLOCKED',
        detailEn: `Active kitchen water leak blocks powering on ${intent.device} to prevent electrical shock.`,
        detailMy: `မီးဖိုချောင်တွင် ရေယိုစိမ့်မှု ရှိနေဆဲဖြစ်သဖြင့် လျှပ်စစ်အန္တရာယ်ကာကွယ်ရန် ${intent.device} ဖွင့်ခြင်းကို တားမြစ်ထားပါသည်။`,
      },
    ];
    return finalizeResult({
      intent,
      decision: 'BLOCKED',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R04'],
      blockedByRuleId: 'R04',
      proofTree,
      currentWatts,
      projectedWatts: currentWatts,
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  if (
    state.awayMode &&
    ['turn_on', 'set_temp', 'unlock', 'open'].includes(intent.action) &&
    ['ac', 'light', 'kettle', 'stove', 'tv', 'door_lock', 'balcony_door', 'window'].includes(
      intent.device
    )
  ) {
    nextState.frontDoorLocked = true;
    const proofTree: ProofNode[] = [
      {
        goal: `block_action(${intent.action}, ${room}, ${intent.device}, r05_away_mode_guard)`,
        ruleId: 'R05',
        tier: 1,
        status: 'BLOCKED',
        detailEn: `Away Mode is armed: non-emergency ${intent.action} on ${intent.device} is blocked and Front Door stays locked.`,
        detailMy: `အပြင်သွားမုဒ် (Away Mode) ဖွင့်ထားသဖြင့် ${intent.device} ဖွင့်ခြင်းကို တားမြစ်ပြီး အိမ်ရှေ့တံခါးသော့ကို ဆက်လက်ခတ်ထားပါသည်။`,
      },
    ];
    return finalizeResult({
      intent,
      decision: 'BLOCKED',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R05'],
      blockedByRuleId: 'R05',
      proofTree,
      currentWatts,
      projectedWatts: currentWatts,
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  // ── 3. Tier 2: Thermal Envelope, Peak Tariff & Myanmar Power-Mode (R07–R13)
  if (intent.device === 'ac' && (intent.action === 'turn_on' || intent.action === 'set_temp')) {
    if (room === 'living_room' && state.livingRoom.balconyDoorOpen) {
      const proofTree: ProofNode[] = [
        {
          goal: `block_action(${intent.action}, living_room, ac, r10_balcony_door_open)`,
          ruleId: 'R10',
          tier: 2,
          status: 'BLOCKED',
          detailEn:
            'Living Room Balcony Door is currently OPEN. Close the balcony door before activating Living Room AC to prevent cooling waste.',
          detailMy:
            'ဧည့်ခန်း ဝရန်တာတံခါး ဖွင့်ထားပါသည်။ ဧည့်ခန်းအဲကွန်း မဖွင့်မီ ဝရန်တာတံခါးကို အရင်ပိတ်ပေးပါ။',
          children: [
            {
              goal: 'sensor(living_room, balcony_door_open, true)',
              ruleId: 'R10',
              tier: 2,
              status: 'PROVED',
              detailEn: 'Balcony door contact sensor reads OPEN.',
              detailMy: 'ဝရန်တာတံခါး အာရုံခံစက်သည် ဖွင့်ထားကြောင်း ပြသနေသည်။',
            },
          ],
        },
      ];
      return finalizeResult({
        intent,
        decision: 'BLOCKED',
        prologQuery,
        assumptions: [],
        firedRuleIds: ['R10'],
        blockedByRuleId: 'R10',
        proofTree,
        currentWatts,
        projectedWatts: currentWatts + getAddedWatts(state, intent, room),
        powerCapWatts,
        nextState,
        isWhatIf: intent.isWhatIf,
        whatIfDiff: [],
      });
    }

    if (room === 'bedroom' && state.bedroom.windowOpen) {
      const proofTree: ProofNode[] = [
        {
          goal: `block_action(${intent.action}, bedroom, ac, r11_bedroom_window_open)`,
          ruleId: 'R11',
          tier: 2,
          status: 'BLOCKED',
          detailEn:
            'Bedroom Window is currently OPEN. Close the window before turning on Bedroom AC.',
          detailMy:
            'အိပ်ခန်း ပြတင်းပေါက် ဖွင့်ထားပါသည်။ အိပ်ခန်းအဲကွန်း မဖွင့်မီ ပြတင်းပေါက်ကို အရင်ပိတ်ပေးပါ။',
          children: [
            {
              goal: 'sensor(bedroom, window_open, true)',
              ruleId: 'R11',
              tier: 2,
              status: 'PROVED',
              detailEn: 'Bedroom window contact sensor reads OPEN.',
              detailMy: 'အိပ်ခန်းပြတင်းပေါက် အာရုံခံစက်သည် ဖွင့်ထားကြောင်း ပြသနေသည်။',
            },
          ],
        },
      ];
      return finalizeResult({
        intent,
        decision: 'BLOCKED',
        prologQuery,
        assumptions: [],
        firedRuleIds: ['R11'],
        blockedByRuleId: 'R11',
        proofTree,
        currentWatts,
        projectedWatts: currentWatts + getAddedWatts(state, intent, room),
        powerCapWatts,
        nextState,
        isWhatIf: intent.isWhatIf,
        whatIfDiff: [],
      });
    }

    if (
      state.peakTariff &&
      typeof intent.value === 'number' &&
      intent.value < 20
    ) {
      const proofTree: ProofNode[] = [
        {
          goal: `block_action(set_temp, ${room}, ac, r12_peak_tariff_floor)`,
          ruleId: 'R12',
          tier: 2,
          status: 'BLOCKED',
          detailEn: `Peak Tariff active: requested AC setpoint ${intent.value}°C is below the 20°C eco floor (recommended ≥ 22°C).`,
          detailMy: `လျှပ်စစ်ခနှုန်းမြင့်ချိန် (Peak Tariff) ဖြစ်သဖြင့် အဲကွန်းအပူချိန် ${intent.value}°C သည် အနိမ့်ဆုံးကန့်သတ်ချက် 20°C အောက်ရောက်နေ၍ တားမြစ်လိုက်သည်။`,
        },
      ];
      return finalizeResult({
        intent,
        decision: 'BLOCKED',
        prologQuery,
        assumptions: [],
        firedRuleIds: ['R12'],
        blockedByRuleId: 'R12',
        proofTree,
        currentWatts,
        projectedWatts: currentWatts + getAddedWatts(state, intent, room),
        powerCapWatts,
        nextState,
        isWhatIf: intent.isWhatIf,
        whatIfDiff: [],
      });
    }
  }

  // Wattage cap check (R07 Inverter / R08 Solar / R09 Grid)
  const deltaWatts = getAddedWatts(state, intent, room);
  const projectedIfApplied = currentWatts + deltaWatts;
  if (deltaWatts > 0 && projectedIfApplied > powerCapWatts) {
    const capRule = powerModeRuleId(state.powerMode);
    const modeEn = powerModeLabelEn(state.powerMode);
    const modeMy = powerModeLabelMy(state.powerMode);
    const proofTree: ProofNode[] = [
      {
        goal: `block_action(${intent.action}, ${room}, ${intent.device}, ${capRule.toLowerCase()}_overload)`,
        ruleId: capRule,
        tier: 2,
        status: 'BLOCKED',
        detailEn: `${modeEn} power cap exceeded: ${currentWatts}W active + ${deltaWatts}W (${intent.device}) = ${projectedIfApplied}W > ${powerCapWatts}W cap.`,
        detailMy: `${modeMy}မုဒ် ဝပ်ကန့်သတ်ချက် ကျော်လွန်နေပါသည် — လက်ရှိ ${currentWatts}W + ${deltaWatts}W (${intent.device}) = ${projectedIfApplied}W ဖြစ်ပြီး ကန့်သတ်ချက် ${powerCapWatts}W ထက် ကျော်လွန်နေပါသည်။`,
        children: [
          {
            goal: `power_cap(${state.powerMode}, ${powerCapWatts})`,
            ruleId: capRule,
            tier: 2,
            status: 'PROVED',
            detailEn: `Active Myanmar power mode is ${modeEn} (${powerCapWatts}W limit).`,
            detailMy: `လက်ရှိပါဝါမုဒ်သည် ${modeMy} (${powerCapWatts}W ကန့်သတ်ချက်) ဖြစ်သည်။`,
          },
          {
            goal: `projected_watts(${currentWatts} + ${deltaWatts} = ${projectedIfApplied}) > ${powerCapWatts}`,
            ruleId: capRule,
            tier: 2,
            status: 'BLOCKED',
            detailEn: `Exceeds budget by ${projectedIfApplied - powerCapWatts}W.`,
            detailMy: `ကန့်သတ်ချက်ထက် ${projectedIfApplied - powerCapWatts}W ပိုလျှံနေသည်။`,
          },
        ],
      },
    ];
    return finalizeResult({
      intent,
      decision: 'BLOCKED',
      prologQuery,
      assumptions: [],
      firedRuleIds: [capRule],
      blockedByRuleId: capRule,
      proofTree,
      currentWatts,
      projectedWatts: projectedIfApplied,
      powerCapWatts,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  // Power mode switching + R13 automatic load shedding
  if (intent.action === 'set_power_mode' && typeof intent.value === 'string') {
    const newMode = intent.value as PowerMode;
    const newCap = POWER_CAPS[newMode];
    nextState.powerMode = newMode;

    const shedDevices: string[] = [];
    if (computeTotalWatts(nextState) > newCap) {
      if (nextState.kitchen.kettleOn && computeTotalWatts(nextState) > newCap) {
        nextState.kitchen.kettleOn = false;
        shedDevices.push('Kettle (1500W)');
      }
      if (nextState.kitchen.stoveOn && computeTotalWatts(nextState) > newCap) {
        nextState.kitchen.stoveOn = false;
        shedDevices.push('Stove (1400W)');
      }
      if (nextState.livingRoom.acOn && computeTotalWatts(nextState) > newCap) {
        nextState.livingRoom.acOn = false;
        shedDevices.push('Living AC (1200W)');
      }
      if (nextState.bedroom.acOn && computeTotalWatts(nextState) > newCap) {
        nextState.bedroom.acOn = false;
        shedDevices.push('Bedroom AC (900W)');
      }
      if (nextState.livingRoom.tvOn && computeTotalWatts(nextState) > newCap) {
        nextState.livingRoom.tvOn = false;
        shedDevices.push('TV (150W)');
      }
    }

    const newWatts = computeTotalWatts(nextState);
    if (shedDevices.length > 0) {
      const proofTree: ProofNode[] = [
        {
          goal: `override_action(load_shed, house, [${shedDevices.join(', ')}])`,
          ruleId: 'R13',
          tier: 2,
          status: 'OVERRIDDEN',
          detailEn: `Switched to ${powerModeLabelEn(newMode)} (${newCap}W cap) and auto-shed high-draw loads [${shedDevices.join(', ')}] to bring load from ${currentWatts}W down to ${newWatts}W.`,
          detailMy: `${powerModeLabelMy(newMode)}မုဒ် (${newCap}W) သို့ ပြောင်းလဲရာတွင် ဝန်ပိုမဖြစ်စေရန် [${shedDevices.join(', ')}] တို့ကို အလိုအလျောက် ပိတ်ချပြီး ${currentWatts}W မှ ${newWatts}W သို့ လျှော့ချပေးလိုက်သည်။`,
        },
      ];
      return finalizeResult({
        intent,
        decision: 'OVERRIDDEN',
        prologQuery,
        assumptions: [],
        firedRuleIds: ['R18', 'R13'],
        blockedByRuleId: null,
        proofTree,
        currentWatts,
        projectedWatts: newWatts,
        powerCapWatts: newCap,
        nextState,
        isWhatIf: intent.isWhatIf,
        whatIfDiff: [],
      });
    }

    const proofTree: ProofNode[] = [
      {
        goal: `allow_action(set_power_mode, house, power_mode, ${newMode})`,
        ruleId: 'R18',
        tier: 3,
        status: 'PROVED',
        detailEn: `Switched Myanmar power mode to ${powerModeLabelEn(newMode)} (${newCap}W cap). Current load ${newWatts}W is safely within budget.`,
        detailMy: `ပါဝါမုဒ်ကို ${powerModeLabelMy(newMode)} (${newCap}W ကန့်သတ်ချက်) သို့ ပြောင်းလဲပြီးပါပြီ။ လက်ရှိ ${newWatts}W သည် ကန့်သတ်ချက်အတွင်း ရှိပါသည်။`,
      },
    ];
    return finalizeResult({
      intent,
      decision: 'ALLOWED',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R18'],
      blockedByRuleId: null,
      proofTree,
      currentWatts,
      projectedWatts: newWatts,
      powerCapWatts: newCap,
      nextState,
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  // ── 4. Tier 3: Valid User Preference Actions (R14–R18) ────────────────────
  const firedRuleIds: string[] = [];
  const proofTree: ProofNode[] = [];
  let decision: InferenceResult['decision'] = 'ALLOWED';

  if (intent.action === 'query_status') {
    firedRuleIds.push('R18');
    proofTree.push({
      goal: 'allow_action(query_status, house, status, none)',
      ruleId: 'R18',
      tier: 3,
      status: 'PROVED',
      detailEn: `System status: ${powerModeLabelEn(state.powerMode)} mode (${currentWatts}W / ${powerCapWatts}W), Front Door ${state.frontDoorLocked ? 'LOCKED' : 'UNLOCKED'}, Safety ${state.kitchen.smokeDetected || state.kitchen.waterLeakDetected ? 'ALERT' : 'SAFE'}.`,
      detailMy: `စနစ်အခြေအနေ — ${powerModeLabelMy(state.powerMode)}မုဒ် (${currentWatts}W / ${powerCapWatts}W)၊ အိမ်ရှေ့တံခါး ${state.frontDoorLocked ? 'သော့ခတ်ထား' : 'ဖွင့်ထား'}၊ ဘေးကင်းရေး ${state.kitchen.smokeDetected || state.kitchen.waterLeakDetected ? 'အန္တရာယ်အချက်ပြ' : 'ဘေးကင်း'}။`,
    });
  } else if (intent.device === 'ac') {
    firedRuleIds.push('R14');
    const targetRoom = room === 'bedroom' ? 'bedroom' : 'living_room';
    const roomObj = targetRoom === 'bedroom' ? nextState.bedroom : nextState.livingRoom;

    if (intent.action === 'turn_off') {
      roomObj.acOn = false;
      proofTree.push({
        goal: `allow_action(turn_off, ${targetRoom}, ac, none)`,
        ruleId: 'R14',
        tier: 3,
        status: 'PROVED',
        detailEn: `${roomLabelEn(targetRoom)} AC turned OFF.`,
        detailMy: `${roomLabelMy(targetRoom)} အဲကွန်းကို ပိတ်လိုက်ပါပြီ။`,
      });
    } else {
      roomObj.acOn = true;
      if (typeof intent.value === 'number') {
        const clamped = Math.max(16, Math.min(30, Math.round(intent.value)));
        roomObj.acTemp = clamped;
      }
      proofTree.push({
        goal: `allow_action(${intent.action}, ${targetRoom}, ac, ${roomObj.acTemp})`,
        ruleId: 'R14',
        tier: 3,
        status: 'PROVED',
        detailEn: `${roomLabelEn(targetRoom)} AC turned ON at ${roomObj.acTemp}°C (envelope closed & within ${powerCapWatts}W cap).`,
        detailMy: `${roomLabelMy(targetRoom)} အဲကွန်းကို ${roomObj.acTemp}°C ဖြင့် ဖွင့်လိုက်ပါပြီ (${powerCapWatts}W ကန့်သတ်ချက်အတွင်း ကိုက်ညီသည်)။`,
      });
    }
  } else if (intent.device === 'light') {
    firedRuleIds.push('R15');
    const targetRoomObj =
      room === 'bedroom'
        ? nextState.bedroom
        : room === 'kitchen'
        ? nextState.kitchen
        : nextState.livingRoom;
    if (intent.action === 'turn_off') {
      targetRoomObj.lightOn = false;
      targetRoomObj.lightLevel = 0;
      proofTree.push({
        goal: `allow_action(turn_off, ${room}, light, 0)`,
        ruleId: 'R15',
        tier: 3,
        status: 'PROVED',
        detailEn: `${roomLabelEn(room)} Light turned OFF.`,
        detailMy: `${roomLabelMy(room)} မီးကို ပိတ်လိုက်ပါပြီ။`,
      });
    } else {
      targetRoomObj.lightOn = true;
      targetRoomObj.lightLevel = targetRoomObj.lightLevel > 0 ? targetRoomObj.lightLevel : 80;
      proofTree.push({
        goal: `allow_action(turn_on, ${room}, light, ${targetRoomObj.lightLevel})`,
        ruleId: 'R15',
        tier: 3,
        status: 'PROVED',
        detailEn: `${roomLabelEn(room)} Light turned ON (${targetRoomObj.lightLevel}%).`,
        detailMy: `${roomLabelMy(room)} မီးကို ဖွင့်လိုက်ပါပြီ (${targetRoomObj.lightLevel}%)။`,
      });
    }
  } else if (intent.device === 'kettle') {
    firedRuleIds.push('R16');
    const turningOn = intent.action === 'turn_on';
    nextState.kitchen.kettleOn = turningOn;
    proofTree.push({
      goal: `allow_action(${intent.action}, kitchen, kettle, none)`,
      ruleId: 'R16',
      tier: 3,
      status: 'PROVED',
      detailEn: `Kitchen Electric Kettle (1500W) turned ${turningOn ? 'ON' : 'OFF'}.`,
      detailMy: `မီးဖိုချောင် ရေနွေးအိုး (1500W) ကို ${turningOn ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ။`,
    });
  } else if (intent.device === 'stove') {
    firedRuleIds.push('R16');
    const turningOn = intent.action === 'turn_on';
    nextState.kitchen.stoveOn = turningOn;
    proofTree.push({
      goal: `allow_action(${intent.action}, kitchen, stove, none)`,
      ruleId: 'R16',
      tier: 3,
      status: 'PROVED',
      detailEn: `Kitchen Induction Stove (1400W) turned ${turningOn ? 'ON' : 'OFF'}.`,
      detailMy: `မီးဖိုချောင် လျှပ်စစ်မီးဖို (1400W) ကို ${turningOn ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ။`,
    });
  } else if (intent.device === 'tv') {
    firedRuleIds.push('R16');
    const turningOn = intent.action === 'turn_on';
    nextState.livingRoom.tvOn = turningOn;
    proofTree.push({
      goal: `allow_action(${intent.action}, living_room, tv, none)`,
      ruleId: 'R16',
      tier: 3,
      status: 'PROVED',
      detailEn: `Living Room Smart TV (150W) turned ${turningOn ? 'ON' : 'OFF'}.`,
      detailMy: `ဧည့်ခန်း စမတ်တီဗီ (150W) ကို ${turningOn ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ။`,
    });
  } else if (intent.device === 'door_lock') {
    firedRuleIds.push('R17');
    const locking = intent.action === 'lock' || intent.action === 'close';
    nextState.frontDoorLocked = locking;
    proofTree.push({
      goal: `allow_action(${locking ? 'lock' : 'unlock'}, living_room, door_lock, none)`,
      ruleId: 'R17',
      tier: 3,
      status: 'PROVED',
      detailEn: `Front Smart Door ${locking ? 'LOCKED' : 'UNLOCKED'}.`,
      detailMy: `အိမ်ရှေ့တံခါးသော့ကို ${locking ? 'ခတ်' : 'ဖွင့်'}လိုက်ပါပြီ။`,
    });
  } else if (intent.device === 'balcony_door') {
    firedRuleIds.push('R17');
    const opening = intent.action === 'open' || intent.action === 'turn_on';
    nextState.livingRoom.balconyDoorOpen = opening;

    if (opening && nextState.livingRoom.acOn) {
      nextState.livingRoom.acOn = false;
      firedRuleIds.push('R10');
      decision = 'OVERRIDDEN';
      proofTree.push({
        goal: 'override_action(pause_ac_on_door_open, living_room, [open(balcony_door), turn_off(ac)])',
        ruleId: 'R10',
        tier: 2,
        status: 'OVERRIDDEN',
        detailEn:
          'Balcony Door opened; Tier 2 interlock (R10) automatically paused Living Room AC to prevent cooling waste.',
        detailMy:
          'ဝရန်တာတံခါး ဖွင့်လိုက်သဖြင့် အအေးဓာတ်မဆုံးရှုံးစေရန် စည်းမျဉ်း R10 အရ ဧည့်ခန်းအဲကွန်းကို အလိုအလျောက် ပိတ်ပေးလိုက်သည်။',
      });
    } else {
      proofTree.push({
        goal: `allow_action(${opening ? 'open' : 'close'}, living_room, balcony_door, none)`,
        ruleId: 'R17',
        tier: 3,
        status: 'PROVED',
        detailEn: `Living Room Balcony Door ${opening ? 'OPENED' : 'CLOSED'}.`,
        detailMy: `ဧည့်ခန်း ဝရန်တာတံခါးကို ${opening ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ။`,
      });
    }
  } else if (intent.device === 'window') {
    firedRuleIds.push('R17');
    const opening = intent.action === 'open' || intent.action === 'turn_on';
    nextState.bedroom.windowOpen = opening;

    if (opening && nextState.bedroom.acOn) {
      nextState.bedroom.acOn = false;
      firedRuleIds.push('R11');
      decision = 'OVERRIDDEN';
      proofTree.push({
        goal: 'override_action(pause_ac_on_window_open, bedroom, [open(window), turn_off(ac)])',
        ruleId: 'R11',
        tier: 2,
        status: 'OVERRIDDEN',
        detailEn:
          'Bedroom Window opened; Tier 2 interlock (R11) automatically paused Bedroom AC to preserve energy.',
        detailMy:
          'အိပ်ခန်းပြတင်းပေါက် ဖွင့်လိုက်သဖြင့် စွမ်းအင်ချွေတာရန် စည်းမျဉ်း R11 အရ အိပ်ခန်းအဲကွန်းကို အလိုအလျောက် ပိတ်ပေးလိုက်သည်။',
      });
    } else {
      proofTree.push({
        goal: `allow_action(${opening ? 'open' : 'close'}, bedroom, window, none)`,
        ruleId: 'R17',
        tier: 3,
        status: 'PROVED',
        detailEn: `Bedroom Window ${opening ? 'OPENED' : 'CLOSED'}.`,
        detailMy: `အိပ်ခန်း ပြတင်းပေါက်ကို ${opening ? 'ဖွင့်' : 'ပိတ်'}လိုက်ပါပြီ။`,
      });
    }
  } else if (intent.device === 'away_mode') {
    firedRuleIds.push('R17');
    const arming = intent.action === 'turn_on';
    nextState.awayMode = arming;
    if (arming) {
      nextState.frontDoorLocked = true;
      nextState.kitchen.kettleOn = false;
      nextState.kitchen.stoveOn = false;
    }
    proofTree.push({
      goal: `allow_action(${arming ? 'turn_on' : 'turn_off'}, house, away_mode, none)`,
      ruleId: 'R17',
      tier: 3,
      status: 'PROVED',
      detailEn: arming
        ? 'Away Mode ARMED: Front Door locked and kitchen heating appliances switched OFF.'
        : 'Away Mode DISARMED: normal home operation restored.',
      detailMy: arming
        ? 'အပြင်သွားမုဒ် (Away Mode) ဖွင့်လိုက်ပါပြီ — အိမ်ရှေ့တံခါးသော့ခတ်ပြီး မီးဖိုချောင်အပူပေးစက်များ ပိတ်ထားပါသည်။'
        : 'အပြင်သွားမုဒ် (Away Mode) ပိတ်လိုက်ပါပြီ — ပုံမှန်အိမ်သုံးအခြေအနေ ပြန်လည်ရရှိပါပြီ။',
    });
  } else {
    return finalizeResult({
      intent,
      decision: 'ABSTAINED',
      prologQuery,
      assumptions: [],
      firedRuleIds: ['R22'],
      blockedByRuleId: 'R22',
      proofTree: [
        {
          goal: `known_ontology(device=${intent.device}, action=${intent.action})`,
          ruleId: 'R22',
          tier: 4,
          status: 'BLOCKED',
          detailEn: `Unsupported action (${intent.action}) for device (${intent.device}); safely abstained.`,
          detailMy: `စက်ပစ္စည်း (${intent.device}) အတွက် လုပ်ဆောင်ချက် (${intent.action}) ကို မပံ့ပိုးသဖြင့် ဘေးကင်းစွာ ငြင်းပယ်ရှောင်ကြဉ်လိုက်ပါသည်။`,
        },
      ],
      currentWatts,
      projectedWatts: currentWatts,
      powerCapWatts,
      nextState: cloneHomeState(state),
      isWhatIf: intent.isWhatIf,
      whatIfDiff: [],
    });
  }

  // ── 5. Tier 4: Default Routines (R19, R20, R21) ───────────────────────────
  const noEmergency = !nextState.kitchen.smokeDetected && !nextState.kitchen.waterLeakDetected;
  if (decision === 'ALLOWED' && noEmergency) {
    // R21: Auto-enable vent fan when cooking appliance turns ON safely
    if (
      (intent.device === 'kettle' || intent.device === 'stove') &&
      intent.action === 'turn_on' &&
      !nextState.kitchen.ventFanOn
    ) {
      nextState.kitchen.ventFanOn = true;
      firedRuleIds.push('R21');
      proofTree.push({
        goal: 'default_routine(cook_ventilation, kitchen, vent_fan_on)',
        ruleId: 'R21',
        tier: 4,
        status: 'PROVED',
        detailEn: 'Kitchen ventilation hood fan auto-enabled for cooking air quality.',
        detailMy: 'ချက်ပြုတ်နေစဉ် လေဝင်လေထွက်ကောင်းမွန်စေရန် မီးဖိုချောင်လေစုပ်ပန်ကာကို အလိုအလျောက် ဖွင့်ပေးလိုက်သည်။',
      });
    }

    // R19: Unoccupied room eco advisory
    if (
      (room === 'bedroom' &&
        !nextState.bedroom.occupied &&
        (nextState.bedroom.acOn || nextState.bedroom.lightOn)) ||
      (room === 'living_room' &&
        !nextState.livingRoom.occupied &&
        (nextState.livingRoom.acOn || nextState.livingRoom.lightOn))
    ) {
      firedRuleIds.push('R19');
      proofTree.push({
        goal: `default_routine(eco_unoccupied, ${room}, advise_off)`,
        ruleId: 'R19',
        tier: 4,
        status: 'PROVED',
        detailEn: `${roomLabelEn(room)} is currently unoccupied; eco routine recommends turning off idle devices when not needed.`,
        detailMy: `${roomLabelMy(room)} တွင် လက်ရှိလူမရှိသေးသဖြင့် မလိုအပ်ပါက စက်ပစ္စည်းများပိတ်ထားရန် စွမ်းအင်ချွေတာရေးစနစ်က အကြံပြုသည်။`,
      });
    }

    // R20: Low ambient lux advisory
    if (
      !nextState.awayMode &&
      ((room === 'living_room' &&
        nextState.livingRoom.occupied &&
        nextState.livingRoom.ambientLux < 120 &&
        !nextState.livingRoom.lightOn) ||
        (room === 'bedroom' &&
          nextState.bedroom.occupied &&
          nextState.bedroom.ambientLux < 120 &&
          !nextState.bedroom.lightOn))
    ) {
      firedRuleIds.push('R20');
      proofTree.push({
        goal: `default_routine(auto_dim_assist, ${room}, suggest_light(70))`,
        ruleId: 'R20',
        tier: 4,
        status: 'PROVED',
        detailEn: `${roomLabelEn(room)} ambient light is below 120 lux; 70% comfort lighting is recommended.`,
        detailMy: `${roomLabelMy(room)} တွင် သဘာဝအလင်းရောင် 120 lux အောက်နည်းပါးနေသဖြင့် 70% မီးဖွင့်ထားရန် အကြံပြုသည်။`,
      });
    }
  }

  return finalizeResult({
    intent,
    decision,
    prologQuery,
    assumptions: [],
    firedRuleIds,
    blockedByRuleId: null,
    proofTree,
    currentWatts,
    projectedWatts: computeTotalWatts(nextState),
    powerCapWatts,
    nextState,
    isWhatIf: intent.isWhatIf,
    whatIfDiff: [],
  });
}
