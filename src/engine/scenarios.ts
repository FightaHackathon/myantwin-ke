import { INITIAL_HOME_STATE, type DemoScenario } from '../types/smartHome';

/**
 * 8 curated 1-click Demo Scenarios showcasing MyanTwin-KE's Neuro-Symbolic
 * Burmese NLP, 4-Tier Horn-Clause Conflict Resolution, Myanmar Power-Mode
 * Load Interlocks, Counterfactual What-If Sandbox, and Safe Abstention.
 *
 * Note: Nested room objects in `setupState` are always complete so shallow
 * object merges preserve every room field cleanly.
 */
export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'balcony-ac-conflict',
    titleEn: 'Balcony Open + AC 18°C Conflict',
    titleMy: 'ဝရန်တာတံခါးဖွင့် + AC 18°C ပဋိပက္ခ',
    badge: 'Tier 2 • R10 Block',
    tierHint: 2,
    command: 'Living room AC 18 ဖွင့်ပေးပါ',
    setupState: {
      powerMode: 'grid',
      peakTariff: false,
      awayMode: false,
      frontDoorLocked: true,
      livingRoom: {
        ...INITIAL_HOME_STATE.livingRoom,
        acOn: false,
        balconyDoorOpen: true,
      },
    },
    descriptionEn:
      'Burmese–English code-switch requesting Living Room AC at 18°C while the Balcony Door is open — blocked by Tier 2 thermal interlock R10.',
  },
  {
    id: 'inverter-overload',
    titleEn: 'Inverter 1500W Overload (AC + Kettle)',
    titleMy: 'အင်ဗာတာ 1500W ဝန်ပိုကာကွယ်မှု',
    badge: 'Tier 2 • R07 Cap',
    tierHint: 2,
    command: 'Kettle ဖွင့်ပေးပါ',
    setupState: {
      powerMode: 'inverter',
      peakTariff: false,
      awayMode: false,
      frontDoorLocked: true,
      livingRoom: {
        ...INITIAL_HOME_STATE.livingRoom,
        acOn: true,
        acTemp: 24,
        balconyDoorOpen: false,
        lightOn: true,
        lightLevel: 70,
      },
      kitchen: {
        ...INITIAL_HOME_STATE.kitchen,
        kettleOn: false,
        smokeDetected: false,
        waterLeakDetected: false,
      },
    },
    descriptionEn:
      'In Myanmar Inverter mode (1500W cap) with Living AC (1200W) + Light (30W) running, turning on the Kettle (+1500W = 2730W) is blocked by R07.',
  },
  {
    id: 'kitchen-smoke-override',
    titleEn: 'Kitchen Smoke Emergency Override',
    titleMy: 'မီးဖိုချောင် မီးခိုးအရေးပေါ် ဦးစားပေး',
    badge: 'Tier 1 • R01 + R06',
    tierHint: 1,
    command: 'Kitchen smoke စမ်းကြည့်မယ်',
    setupState: {
      powerMode: 'grid',
      peakTariff: false,
      awayMode: true,
      frontDoorLocked: true,
      livingRoom: {
        ...INITIAL_HOME_STATE.livingRoom,
        tvOn: true,
      },
      kitchen: {
        ...INITIAL_HOME_STATE.kitchen,
        kettleOn: true,
        stoveOn: true,
        smokeDetected: false,
        waterLeakDetected: false,
        ventFanOn: false,
      },
    },
    descriptionEn:
      'Simulates kitchen smoke while Away Mode is armed and Front Door is locked: Tier 1 R01+R06 cuts kettle/stove/TV, starts vent fan, and forces Front Door UNLOCKED.',
  },
  {
    id: 'water-leak-interlock',
    titleEn: 'Kitchen Water-Leak Safety Interlock',
    titleMy: 'မီးဖိုချောင် ရေယိုစိမ့်မှု လျှပ်စစ်ဖြတ်တောက်',
    badge: 'Tier 1 • R03 Cut',
    tierHint: 1,
    command: 'မီးဖိုချောင်မှာ ရေယိုနေတယ်',
    setupState: {
      powerMode: 'grid',
      peakTariff: false,
      awayMode: false,
      kitchen: {
        ...INITIAL_HOME_STATE.kitchen,
        kettleOn: true,
        stoveOn: true,
        smokeDetected: false,
        waterLeakDetected: false,
      },
    },
    descriptionEn:
      'Colloquial Burmese water-leak report triggers Tier 1 electrical hazard interlock R03, immediately cutting Kettle and Induction Stove power.',
  },
  {
    id: 'burmese-pro-drop',
    titleEn: 'Colloquial Burmese Pro-Drop Follow-Up',
    titleMy: 'ကတ္တားမြှုပ် မြန်မာစကားသုံး (Pro-Drop)',
    badge: 'Tier 3 • Pro-Drop',
    tierHint: 3,
    command: 'ပိတ်လိုက်ပါ',
    descriptionEn:
      'Subject-omitted colloquial Burmese ("Turn it off") — resolves the previously referenced room and device from discourse memory (try right after Bedroom AC or any device command).',
  },
  {
    id: 'bedroom-comfort-codeswitch',
    titleEn: 'Bedroom Code-Switch AC 22°C (Safe)',
    titleMy: 'အိပ်ခန်း AC 22°C ဖွင့်ခြင်း (ခွင့်ပြု)',
    badge: 'Tier 3 • R14 Allow',
    tierHint: 3,
    command: 'Bedroom AC 22 ဖွင့်ပေးပါ',
    setupState: {
      powerMode: 'grid',
      peakTariff: false,
      awayMode: false,
      bedroom: {
        ...INITIAL_HOME_STATE.bedroom,
        occupied: true,
        acOn: false,
        acTemp: 24,
        windowOpen: false,
      },
      kitchen: {
        ...INITIAL_HOME_STATE.kitchen,
        smokeDetected: false,
        waterLeakDetected: false,
      },
    },
    descriptionEn:
      'Valid Burmese–English code-switch with Bedroom Window closed and Grid power available: cleanly ALLOWED under Tier 3 R14.',
  },
  {
    id: 'what-if-inverter-kettle',
    titleEn: 'What-If: Kettle on Inverter Mode?',
    titleMy: 'What-If — အင်ဗာတာမုဒ်မှာ ရေနွေးအိုးဖွင့်ရင်?',
    badge: 'What-If • Sandbox',
    tierHint: 2,
    isWhatIf: true,
    command: 'Inverter mode မှာ kettle ဖွင့်လို့ရလား',
    setupState: {
      powerMode: 'grid',
      peakTariff: false,
      awayMode: false,
      livingRoom: {
        ...INITIAL_HOME_STATE.livingRoom,
        acOn: true,
        acTemp: 24,
        balconyDoorOpen: false,
        lightOn: true,
        lightLevel: 70,
      },
      kitchen: {
        ...INITIAL_HOME_STATE.kitchen,
        kettleOn: false,
        smokeDetected: false,
        waterLeakDetected: false,
      },
    },
    descriptionEn:
      'Counterfactual Burmese What-If query testing Kettle (1500W) under hypothetical Inverter mode (1500W cap) without mutating the live Grid-mode home.',
  },
  {
    id: 'safe-abstention-garage',
    titleEn: 'Out-of-KB Safe Abstention (Garage)',
    titleMy: 'KB ပြင်ပ အမိန့် ငြင်းပယ်ရှောင်ကြဉ်မှု',
    badge: 'Epistemic • R22',
    tierHint: 0,
    command: 'ကားဂိုဒေါင်တံခါး ဖွင့်ပေးပါ',
    descriptionEn:
      'Burmese request to open a Garage Door (not in the 3-room ontology) — cleanly ABSTAINED under R22 with zero hallucination and zero state mutation.',
  },
];
