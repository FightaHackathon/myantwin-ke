import type {
  DiscourseContext,
  LlmConfig,
  ParsedIntent,
  PowerMode,
  RoomId,
  TargetDevice,
} from '../types/smartHome';

const MYANMAR_SCRIPT_RE = /[\u1000-\u109F]/;
const LATIN_WORD_RE = /[A-Za-z]{2,}/;

/**
 * Exclusive Zawgyi-One codepoints and structural patterns that never occur in
 * valid standard Myanmar Unicode (NFC).
 */
const ZAWGYI_EXCLUSIVE_CHARS_RE = /[\u105A\u1060-\u1097\u1033\u1034]/;
const ZAWGYI_LEADING_E_RE = /(?:^|[\s\u102B-\u1030\u1032\u1036-\u103A\u1040-\u104F.,!?'"()[\]{}:;-])\u1031/;
const ZAWGYI_VISIBLE_ASAT_RE = /\u1039(?:$|[\s\u102B-\u1032\u1036-\u1038\u1040-\u104F\u1094\u1095.,!?'"()[\]{}:;-])/;
const ZAWGYI_MEDIAL_RA_PRECEDING_RE = /(?:^|[\s\u102B-\u1032\u1036-\u103A\u1040-\u104F])\u103B[\u1000-\u1021]/;
const ZAWGYI_ASAT_WITHOUT_UNICODE_ASAT_RE = /\u1039[\u1000-\u1021].*\u1039/;

/**
 * Detects whether a Burmese string is encoded in legacy Zawgyi-One rather than
 * standard Myanmar Unicode (UTN11 / NFC).
 */
export function isZawgyi(text: string): boolean {
  if (!MYANMAR_SCRIPT_RE.test(text)) {
    return false;
  }
  if (ZAWGYI_EXCLUSIVE_CHARS_RE.test(text)) {
    return true;
  }
  if (ZAWGYI_LEADING_E_RE.test(text)) {
    return true;
  }
  if (ZAWGYI_VISIBLE_ASAT_RE.test(text)) {
    return true;
  }
  if (ZAWGYI_MEDIAL_RA_PRECEDING_RE.test(text)) {
    return true;
  }
  // In Zawgyi, U+1039 is visible asat; if text has U+1039 multiple times and no U+103A
  // (or U+103C after consonants like ဖ/တ/ခ/ဆ followed by င+U+1039), it is Zawgyi.
  if (!text.includes('\u103A') && ZAWGYI_ASAT_WITHOUT_UNICODE_ASAT_RE.test(text)) {
    return true;
  }
  return false;
}

const ZAWGYI_STACK_MAP: Record<string, string> = {
  '\u1060': '\u1039\u1000',
  '\u1061': '\u1039\u1001',
  '\u1062': '\u1039\u1002',
  '\u1063': '\u1039\u1003',
  '\u1065': '\u1039\u1005',
  '\u1066': '\u1039\u1006',
  '\u1067': '\u1039\u1006',
  '\u1068': '\u1039\u1007',
  '\u1069': '\u1039\u1008',
  '\u106C': '\u1039\u100B',
  '\u106D': '\u1039\u100C',
  '\u106E': '\u100F\u1039\u100D',
  '\u106F': '\u100F\u1039\u100F',
  '\u1070': '\u1039\u100F',
  '\u1071': '\u1039\u1010',
  '\u1072': '\u1039\u1010',
  '\u1073': '\u1039\u1011',
  '\u1074': '\u1039\u1011',
  '\u1075': '\u1039\u1012',
  '\u1076': '\u1039\u1013',
  '\u1077': '\u1039\u1014',
  '\u1078': '\u1039\u1015',
  '\u1079': '\u1039\u1016',
  '\u107A': '\u1039\u1017',
  '\u107B': '\u1039\u1018',
  '\u107C': '\u1039\u1019',
  '\u1085': '\u1039\u101C',
  '\u1091': '\u100D\u1039\u100D',
  '\u1092': '\u100D\u1039\u100E',
  '\u1093': '\u1039\u1018',
  '\u1096': '\u1039\u1010\u103D',
  '\u1097': '\u100B\u1039\u100B',
};

/**
 * Pure TypeScript Zawgyi-One to Myanmar Unicode (NFC) converter.
 * Handles Zawgyi codepoint remapping, kinzi reordering, pre-posed vowel-E and
 * medial-RA reordering, stacked consonants, and canonical combining mark order.
 */
export function zawgyiToUnicode(input: string): string {
  let out = input;

  // 1. Normalize Zawgyi glyph variants into canonical pre-reorder placeholders.
  out = out
    .replace(/\u106A/g, '\u1009')
    .replace(/\u106B/g, '\u100A')
    .replace(/\u108F/g, '\u1014')
    .replace(/\u1090/g, '\u101B')
    .replace(/\u105A/g, '\u102B\u1039')
    .replace(/\u108E/g, '\u102D\u1036')
    .replace(/\u1088/g, '\u103D\u102F')
    .replace(/\u1089/g, '\u103D\u1030')
    .replace(/\u1087/g, '\u103D')
    .replace(/\u108A/g, '\u103C\u103D')
    .replace(/\u103E/g, '\u103C\u103D')
    .replace(/\u107D/g, '\u103A')
    .replace(/[\u107E-\u1084]/g, '\u103B')
    .replace(/\u1033/g, '\u102F')
    .replace(/\u1034/g, '\u1030')
    .replace(/[\u1094\u1095]/g, '\u1037');

  // Expand Kinzi combined vowels (still in Zawgyi post-consonant position).
  out = out
    .replace(/\u108B/g, '\u1064\u102D')
    .replace(/\u108C/g, '\u1064\u102E')
    .replace(/\u108D/g, '\u1064\u1036');

  // 2. Use Private Use Area temporary tokens for Zawgyi medials/asat before
  //    structural reordering so Unicode replacements don't collide.
  const T_ASAT = '\uE001';
  const T_YA = '\uE002';
  const T_RA = '\uE003';
  const T_WA = '\uE004';
  const T_HA = '\uE005';
  const T_E = '\uE006';
  const T_KINZI = '\uE007';

  out = out
    .replace(/\u1039/g, T_ASAT)
    .replace(/\u103A/g, T_YA)
    .replace(/\u103B/g, T_RA)
    .replace(/\u103C/g, T_WA)
    .replace(/\u103D/g, T_HA)
    .replace(/\u1031/g, T_E)
    .replace(/\u1064/g, T_KINZI);

  // 3. Reorder pre-posed Vowel E + optional Medial RA + Consonant + trailing medials
  //    In Zawgyi: [E]? [RA]? Consonant [stack]? [YA|WA|HA]*
  //    In Unicode: Consonant [stack]? [YA|RA] [WA] [HA] [E]
  const CONS = '[\u1000-\u1021\u1023-\u102A\u103F\u104E]';
  const STACK = '[\u1060-\u1063\u1065-\u1069\u106C-\u107C\u1085\u1091-\u1093\u1096\u1097]';

  // Move pre-posed RA after consonant (+ optional stack)
  const raRe = new RegExp(`${T_RA}(${CONS}${STACK}?)`, 'g');
  out = out.replace(raRe, `$1${T_RA}`);

  // Move pre-posed Vowel E after consonant (+ optional stack) and any medials
  const eRe = new RegExp(
    `${T_E}(${CONS}${STACK}?[${T_YA}${T_RA}${T_WA}${T_HA}]*)`,
    'g'
  );
  out = out.replace(eRe, `$1${T_E}`);

  // Move post-posed Kinzi BEFORE its base consonant
  const kinziRe = new RegExp(
    `(${CONS})([${T_YA}${T_RA}${T_WA}${T_HA}${T_E}\u102D-\u1030]*)${T_KINZI}`,
    'g'
  );
  out = out.replace(kinziRe, `\u1004\u103A\u1039$1$2`);
  out = out.replace(new RegExp(T_KINZI, 'g'), '\u1004\u103A\u1039');

  // 4. Replace stacked Zawgyi consonant codepoints with Unicode virama + consonant
  out = out.replace(
    /[\u1060-\u1063\u1065-\u1069\u106C-\u107C\u1085\u1091-\u1093\u1096\u1097]/g,
    (ch) => ZAWGYI_STACK_MAP[ch] ?? ch
  );

  // 5. Restore PUA tokens to true Myanmar Unicode codepoints
  out = out
    .replace(new RegExp(T_ASAT, 'g'), '\u103A')
    .replace(new RegExp(T_YA, 'g'), '\u103B')
    .replace(new RegExp(T_RA, 'g'), '\u103C')
    .replace(new RegExp(T_WA, 'g'), '\u103D')
    .replace(new RegExp(T_HA, 'g'), '\u103E')
    .replace(new RegExp(T_E, 'g'), '\u1031');

  // 6. Canonical combining order fixes (Unicode UTN11)
  //    Medials order: YA/RA -> WA -> HA
  out = out
    .replace(/\u103E([\u103B\u103C\u103D])/g, '$1\u103E')
    .replace(/\u103D([\u103B\u103C])/g, '$1\u103D')
    // Vowel U/UU before Vowel I -> I before U/UU (ို)
    .replace(/([\u102F\u1030])([\u102D\u102E])/g, '$2$1')
    // Dot below before Asat -> Asat before Dot below (င့်)
    .replace(/\u1037\u103A/g, '\u103A\u1037')
    // Anusvara before U -> U before Anusvara
    .replace(/\u1036([\u102F\u1030])/g, '$1\u1036')
    // Vowel E after AA -> Vowel E before AA (ော)
    .replace(/([\u102B\u102C])\u1031/g, '\u1031$1');

  return out.normalize('NFC');
}

function normalizeDigits(text: string): string {
  return text.replace(/[\u1040-\u1049]/g, (d) =>
    String.fromCharCode(48 + (d.charCodeAt(0) - 0x1040))
  );
}

const COLLOQUIAL_MARKERS = [
  'ပေးပါ',
  'ပေးဦး',
  'ပေးနော်',
  'လိုက်',
  'ရင်',
  'မှာ',
  'ဘူး',
  'မယ်',
  'လား',
  'တယ်',
  'နေတယ်',
  'လို့',
  'ကြည့်',
  'ချင်',
  'နော်',
  'တော့',
  'ပါဦး',
  'ဗျာ',
  'ရှင်',
  'ကွာ',
];

const LITERARY_MARKERS = [
  'လျှင်',
  'တွင်',
  '၌',
  '၏',
  'သည်',
  'မည်',
  'သော်',
  'အား',
  'သို့',
  'ပါရန်',
  'ပြုလုပ်ပါ',
  'ဖွင့်လှစ်ပါ',
  'ပိတ်သိမ်းပါ',
];

function detectLanguage(text: string): ParsedIntent['detectedLanguage'] {
  const hasMyanmar = MYANMAR_SCRIPT_RE.test(text);
  const hasLatinWord = LATIN_WORD_RE.test(text);

  if (!hasMyanmar) {
    return 'en';
  }
  if (hasLatinWord) {
    return 'code_switch';
  }

  const hasColloquial = COLLOQUIAL_MARKERS.some((m) => text.includes(m));
  const hasLiterary = LITERARY_MARKERS.some((m) => text.includes(m));

  if (hasLiterary && !hasColloquial) {
    return 'my_literary';
  }
  // Formal imperative endings without colloquial particles (e.g. "အဲကွန်း ဖွင့်ပါ", "မီး ပိတ်ပါ")
  if (!hasColloquial && /(?:ဖွင့်ပါ|ပိတ်ပါ|ချိန်ပါ|ခတ်ပါ|ထားပါ)\s*$/.test(text.trim())) {
    return 'my_literary';
  }
  return 'my_colloquial';
}

function detectWhatIf(text: string, lower: string): boolean {
  const enPatterns = [
    /\bwhat\s*-?\s*if\b/,
    /\bsuppose\b/,
    /\bassuming\b/,
    /\bhypothetically\b/,
    /\bsimulate\b/,
    /\bcan\s+i\b/,
    /\bcould\s+i\b/,
    /\bwould\s+it\b/,
    /\bif\s+(?:we|i|power|inverter|solar|grid)\b/,
  ];
  if (enPatterns.some((re) => re.test(lower))) {
    return true;
  }
  const myPatterns = [
    'ဖြစ်ရင်',
    'ဖွင့်ရင်',
    'ပိတ်ရင်',
    'သုံးရင်',
    'ဆိုရင်',
    'ထားရင်',
    'လျှင်',
    'လို့ရလား',
    'ရနိုင်မလား',
    'ရမလား',
    'ဘာဖြစ်မလဲ',
    'စမ်းတွက်',
    'ဆိုပါစို့',
    'ရင် ',
  ];
  return myPatterns.some((m) => text.includes(m));
}

function extractPowerMode(text: string, lower: string): PowerMode | undefined {
  if (/\bsolar(?:\s*_?\s*backup)?\b/.test(lower) || text.includes('ဆိုလာ')) {
    return 'solar_backup';
  }
  if (
    /\binverter\b/.test(lower) ||
    text.includes('အင်ဗာတာ') ||
    text.includes('မီးပျက်') ||
    text.includes('ဘက်ထရီ')
  ) {
    return 'inverter';
  }
  if (
    /\bgrid\b/.test(lower) ||
    text.includes('မီတာမီး') ||
    text.includes('လျှပ်စစ်မီတာ') ||
    text.includes('ပင်မလျှပ်စစ်')
  ) {
    return 'grid';
  }
  return undefined;
}

function extractRoom(text: string, lower: string): RoomId | null {
  if (
    /\bliving(?:\s*_?\s*room)?\b/.test(lower) ||
    /\blounge\b/.test(lower) ||
    text.includes('ဧည့်ခန်း') ||
    text.includes('ဧည့်ခန်း')
  ) {
    return 'living_room';
  }
  if (
    /\bbed\s*_?\s*room\b/.test(lower) ||
    text.includes('အိပ်ခန်း')
  ) {
    return 'bedroom';
  }
  if (
    /\bkitchen\b/.test(lower) ||
    text.includes('မီးဖိုချောင်') ||
    text.includes('မီးဖိုခန်း')
  ) {
    return 'kitchen';
  }
  return null;
}

const OUT_OF_KB_PATTERNS_EN = [
  /\bgarage\b/,
  /\bespresso\b/,
  /\bcoffee\s*(?:maker|machine)?\b/,
  /\bbathroom\b/,
  /\bwash(?:ing)?\s*machine\b/,
  /\bwasher\b/,
  /\bdryer\b/,
  /\bfridge\b/,
  /\brefrigerator\b/,
  /\bmicrowave\b/,
  /\boven\b/,
  /\bcurtain(?:s)?\b/,
  /\bblinds\b/,
  /\bpool\b/,
  /\bgarden\b/,
  /\bsprinkler\b/,
  /\brobot\s*vacuum\b/,
  /\bcar\b/,
];

const OUT_OF_KB_PATTERNS_MY = [
  'ကားဂိုဒေါင်',
  'ဂိုဒေါင်',
  'ကော်ဖီစက်',
  'ကော်ဖီ',
  'ရေချိုးခန်း',
  'အဝတ်လျှော်စက်',
  'ရေခဲသေတ္တာ',
  'မိုက်ခရိုဝေ့',
  'လိုက်ကာ',
  'ရေကူးကန်',
  'ပန်းခြံ',
];

function hasOutOfKbEntity(text: string, lower: string): boolean {
  return (
    OUT_OF_KB_PATTERNS_EN.some((re) => re.test(lower)) ||
    OUT_OF_KB_PATTERNS_MY.some((m) => text.includes(m))
  );
}

function extractDevice(
  text: string,
  lower: string,
  mentionedPowerMode: PowerMode | undefined,
  isWhatIf: boolean
): { device: TargetDevice; explicitlyUnknown: boolean } {
  // Out-of-KB check first so unsupported nouns never get mis-mapped to supported devices
  if (hasOutOfKbEntity(text, lower)) {
    return { device: 'unknown', explicitlyUnknown: true };
  }

  // Emergencies first (so "မီးခိုး" does not trigger "မီး" light)
  if (
    /\bsmoke\b/.test(lower) ||
    /\bfire\b/.test(lower) ||
    text.includes('မီးခိုး') ||
    text.includes('မီးလောင်')
  ) {
    return { device: 'smoke', explicitlyUnknown: false };
  }
  if (
    /\bwater\s*_?\s*leak\b/.test(lower) ||
    /\bleak\b/.test(lower) ||
    /\bflood\b/.test(lower) ||
    text.includes('ရေယို') ||
    text.includes('ရေပိုက်ပေါက်') ||
    text.includes('ရေလျှံ') ||
    text.includes('ရေစိမ့်')
  ) {
    return { device: 'water_leak', explicitlyUnknown: false };
  }

  // Structural doors & locks
  if (
    /\bbalcony(?:\s*_?\s*door)?\b/.test(lower) ||
    /\bpatio\s*door\b/.test(lower) ||
    text.includes('ဝရန်တာ')
  ) {
    return { device: 'balcony_door', explicitlyUnknown: false };
  }
  if (/\bwindow\b/.test(lower) || text.includes('ပြတင်း')) {
    return { device: 'window', explicitlyUnknown: false };
  }
  if (
    /\bfront\s*door\b/.test(lower) ||
    /\bdoor\s*_?\s*lock\b/.test(lower) ||
    /\bsmart\s*lock\b/.test(lower) ||
    /\b(?:un)?lock\b/.test(lower) ||
    text.includes('အိမ်ရှေ့တံခါး') ||
    text.includes('ရှေ့တံခါး') ||
    text.includes('သော့')
  ) {
    return { device: 'door_lock', explicitlyUnknown: false };
  }

  // Appliances
  if (
    /\ba\/?c\b/.test(lower) ||
    /\bair\s*-?\s*con(?:ditioner)?\b/.test(lower) ||
    text.includes('အဲကွန်း') ||
    text.includes('အဲယားကွန်း') ||
    text.includes('လေအေးပေးစက်') ||
    text.includes('အအေးစက်')
  ) {
    return { device: 'ac', explicitlyUnknown: false };
  }
  if (
    /\bkettle\b/.test(lower) ||
    /\bboil(?:er)?\b/.test(lower) ||
    text.includes('ရေနွေးအိုး') ||
    text.includes('ရေနွေး') ||
    text.includes('ကက်တယ်')
  ) {
    return { device: 'kettle', explicitlyUnknown: false };
  }

  // Strip "မီးဖိုချောင်" / "မီးဖိုခန်း" before checking for "မီးဖို" (stove) or "မီး" (light)
  const strippedKitchen = text
    .replace(/မီးဖိုချောင်/g, '')
    .replace(/မီးဖိုခန်း/g, '')
    .replace(/မီးပျက်/g, '')
    .replace(/မီတာမီး/g, '');

  if (
    /\bstove\b/.test(lower) ||
    /\binduction\b/.test(lower) ||
    /\bcooker\b/.test(lower) ||
    /\bburner\b/.test(lower) ||
    strippedKitchen.includes('မီးဖို') ||
    text.includes('စတုပ်')
  ) {
    return { device: 'stove', explicitlyUnknown: false };
  }
  if (
    /\btv\b/.test(lower) ||
    /\btelevision\b/.test(lower) ||
    text.includes('တီဗီ') ||
    text.includes('တီဗွီ') ||
    text.includes('ရုပ်မြင်သံကြား')
  ) {
    return { device: 'tv', explicitlyUnknown: false };
  }
  if (
    /\blight(?:s)?\b/.test(lower) ||
    /\blamp\b/.test(lower) ||
    /\bbulb\b/.test(lower) ||
    strippedKitchen.includes('မီးလုံး') ||
    strippedKitchen.includes('မီးချောင်း') ||
    strippedKitchen.includes('မီး')
  ) {
    return { device: 'light', explicitlyUnknown: false };
  }

  // Modes
  if (
    /\baway(?:\s*_?\s*mode)?\b/.test(lower) ||
    text.includes('အပြင်သွား') ||
    text.includes('အဝေးမုဒ်')
  ) {
    return { device: 'away_mode', explicitlyUnknown: false };
  }

  if (mentionedPowerMode && !isWhatIf) {
    return { device: 'power_mode', explicitlyUnknown: false };
  }
  if (mentionedPowerMode && isWhatIf && /\b(switch|change|mode)\b/.test(lower)) {
    return { device: 'power_mode', explicitlyUnknown: false };
  }

  return { device: 'unknown', explicitlyUnknown: false };
}

function extractTemperature(textWithArabicDigits: string): number | undefined {
  // Explicit degree / AC temp patterns: 16..32
  const degMatch = textWithArabicDigits.match(
    /\b(1[6-9]|2[0-9]|3[0-2])\s*(?:°\s*c?|deg(?:rees?)?|c\b|ဒီဂရီ)/i
  );
  if (degMatch) {
    return Number(degMatch[1]);
  }
  // Standalone temperature number (16..32) when not followed by W/watts/%
  const plainMatch = textWithArabicDigits.match(
    /(?:^|[\s\u1000-\u109F])(1[6-9]|2[0-9]|3[0-2])(?![\d%wW])/
  );
  if (plainMatch) {
    return Number(plainMatch[1]);
  }
  return undefined;
}

function extractAction(
  text: string,
  lower: string,
  device: TargetDevice,
  tempValue: number | undefined,
  mentionedPowerMode: PowerMode | undefined
): ParsedIntent['action'] {
  // Emergency sensors
  if (device === 'smoke' || device === 'water_leak') {
    if (
      /\b(clear|reset|stop|off|safe|resolve|dismiss)\b/.test(lower) ||
      text.includes('ပိတ်') ||
      text.includes('ရှင်း') ||
      text.includes('ရပ်') ||
      text.includes('ငြိမ်း') ||
      text.includes('မရှိတော့') ||
      text.includes('ကင်းစင်')
    ) {
      return 'clear_emergency';
    }
    return 'trigger_emergency';
  }

  // Power mode switch
  if (device === 'power_mode' && mentionedPowerMode) {
    return 'set_power_mode';
  }

  // Door lock
  if (device === 'door_lock') {
    if (
      /\bunlock\b/.test(lower) ||
      /\bopen\b/.test(lower) ||
      text.includes('သော့ဖွင့်') ||
      text.includes('ဖွင့်')
    ) {
      return 'unlock';
    }
    if (
      /\block\b/.test(lower) ||
      /\bclose\b/.test(lower) ||
      text.includes('သော့ခတ်') ||
      text.includes('သော့ပိတ်') ||
      text.includes('ပိတ်') ||
      text.includes('ခတ်')
    ) {
      return 'lock';
    }
  }

  // Doors / Windows
  if (device === 'balcony_door' || device === 'window') {
    if (/\bclose\b|\bshut\b/.test(lower) || text.includes('ပိတ်')) {
      return 'close';
    }
    if (/\bopen\b/.test(lower) || text.includes('ဖွင့်')) {
      return 'open';
    }
  }

  // Explicit OFF / Negation check (handle Burmese "ပိတ်" or true negation "မဖွင့်..." or English "off")
  const wantsOff =
    /\b(turn\s+off|switch\s+off|shut\s+off|shut\s+down|power\s+off|disable|stop|kill)\b/.test(
      lower
    ) ||
    /\boff\b/.test(lower) ||
    text.includes('ပိတ်') ||
    text.includes('ငြှိမ်း') ||
    text.includes('ရပ်လိုက်') ||
    /မဖွင့်(?:နဲ့|ပါနဲ့|ဘူး|ရ|ပါ|\s|$)/.test(text);

  if (wantsOff) {
    return 'turn_off';
  }

  // Temperature setting for AC (or omitted device when temp is given)
  if (tempValue !== undefined && (device === 'ac' || device === 'unknown')) {
    return 'set_temp';
  }

  // Explicit ON check
  const wantsOn =
    /\b(turn\s+on|switch\s+on|power\s+on|start|enable|activate|boil|cook|heat|cool|run|use)\b/.test(
      lower
    ) ||
    /\bon\b/.test(lower) ||
    text.includes('ဖွင့်') ||
    text.includes('ထွန်း') ||
    text.includes('တည်') ||
    text.includes('ချက်') ||
    text.includes('သုံး');

  if (wantsOn) {
    return 'turn_on';
  }

  // Open / Close for unknown devices (e.g. "ကားဂိုဒေါင်တံခါး ဖွင့်ပေးပါ" or "open the garage")
  if (/\bopen\b/.test(lower)) {
    return 'open';
  }
  if (/\bclose\b|\bshut\b/.test(lower)) {
    return 'close';
  }

  // Status query
  if (
    /\b(status|report|check|how\s+many|watts|power\s+usage|state)\b/.test(lower) ||
    text.includes('အခြေအနေ') ||
    text.includes('စစ်ဆေး') ||
    text.includes('ဘယ်လောက်')
  ) {
    return 'query_status';
  }

  return 'unknown';
}

function defaultRoomForDevice(device: TargetDevice): RoomId | null {
  switch (device) {
    case 'kettle':
    case 'stove':
    case 'smoke':
    case 'water_leak':
      return 'kitchen';
    case 'tv':
    case 'balcony_door':
    case 'door_lock':
      return 'living_room';
    case 'window':
      return 'bedroom';
    case 'ac':
    case 'light':
      return 'living_room';
    default:
      return null;
  }
}

function roomSupportsDevice(room: RoomId, device: TargetDevice): boolean {
  if (device === 'ac') {
    return room === 'living_room' || room === 'bedroom';
  }
  if (device === 'light') {
    return true;
  }
  if (device === 'kettle' || device === 'stove' || device === 'smoke' || device === 'water_leak') {
    return room === 'kitchen';
  }
  if (device === 'tv' || device === 'balcony_door' || device === 'door_lock') {
    return room === 'living_room';
  }
  if (device === 'window') {
    return room === 'bedroom';
  }
  return false;
}

function parseOffline(
  rawText: string,
  normalizedText: string,
  zawgyiConverted: boolean,
  discourse: DiscourseContext
): { intent: ParsedIntent; nextDiscourse: DiscourseContext } {
  const digitNormalized = normalizeDigits(normalizedText).trim();
  const lower = digitNormalized.toLowerCase();
  const detectedLanguage = detectLanguage(normalizedText);
  const isWhatIf = detectWhatIf(digitNormalized, lower);
  const mentionedPowerMode = extractPowerMode(digitNormalized, lower);

  let room = extractRoom(digitNormalized, lower);
  const { device: rawDevice, explicitlyUnknown } = extractDevice(
    digitNormalized,
    lower,
    mentionedPowerMode,
    isWhatIf
  );
  let device: TargetDevice = rawDevice;
  const tempValue = extractTemperature(digitNormalized);
  let action = extractAction(digitNormalized, lower, device, tempValue, mentionedPowerMode);

  let proDropResolved = false;

  // Pro-drop resolution (only when no out-of-KB noun was explicitly mentioned!)
  if (!explicitlyUnknown) {
    // Case A: Device omitted (e.g. "ပိတ်လိုက်ပါ", "turn it off", "22 ထားပေးပါ")
    if (
      device === 'unknown' &&
      action !== 'unknown' &&
      action !== 'query_status' &&
      discourse.lastDevice &&
      discourse.lastDevice !== 'unknown' &&
      discourse.lastDevice !== 'power_mode'
    ) {
      device = discourse.lastDevice;
      proDropResolved = true;

      // Adapt generic turn_on/turn_off to door/window/lock/emergency actions if resolved device needs it
      if (device === 'balcony_door' || device === 'window') {
        if (action === 'turn_on') action = 'open';
        if (action === 'turn_off') action = 'close';
      } else if (device === 'door_lock') {
        if (action === 'turn_on') action = 'unlock';
        if (action === 'turn_off') action = 'lock';
      } else if (device === 'smoke' || device === 'water_leak') {
        if (action === 'turn_on') action = 'trigger_emergency';
        if (action === 'turn_off') action = 'clear_emergency';
      }

      if (!room && discourse.lastRoom && roomSupportsDevice(discourse.lastRoom, device)) {
        room = discourse.lastRoom;
      }
    }
    // Case B: Device named (e.g. "AC ပိတ်လိုက်" or "မီးဖွင့်ပေးပါ") without room,
    //         use discourse.lastRoom when compatible
    else if (
      device !== 'unknown' &&
      !room &&
      (device === 'ac' || device === 'light') &&
      discourse.lastRoom &&
      roomSupportsDevice(discourse.lastRoom, device)
    ) {
      room = discourse.lastRoom;
      proDropResolved = true;
    }
  }

  // Assign deterministic default room when still null for known physical devices
  if (!room && device !== 'unknown') {
    room = defaultRoomForDevice(device);
  }

  // Value assignment
  let value: number | PowerMode | undefined;
  if (action === 'set_power_mode' && mentionedPowerMode) {
    value = mentionedPowerMode;
  } else if (device === 'ac' && tempValue !== undefined) {
    value = tempValue;
  }

  // Hypothetical power mode when What-If references a power mode alongside an appliance
  let hypotheticalPowerMode: PowerMode | undefined;
  if (isWhatIf && mentionedPowerMode && device !== 'power_mode') {
    hypotheticalPowerMode = mentionedPowerMode;
  } else if (mentionedPowerMode && device !== 'power_mode' && isWhatIf) {
    hypotheticalPowerMode = mentionedPowerMode;
  }

  const intent: ParsedIntent = {
    rawText,
    normalizedText,
    zawgyiConverted,
    detectedLanguage,
    action,
    room,
    device,
    ...(value !== undefined ? { value } : {}),
    isWhatIf,
    ...(hypotheticalPowerMode ? { hypotheticalPowerMode } : {}),
    proDropResolved,
    parserSource: 'offline_nlp',
  };

  const nextDiscourse: DiscourseContext =
    device !== 'unknown' && device !== 'power_mode' && device !== 'away_mode'
      ? {
          lastRoom: room ?? discourse.lastRoom,
          lastDevice: device,
        }
      : { ...discourse };

  return { intent, nextDiscourse };
}

const VALID_ACTIONS = new Set<ParsedIntent['action']>([
  'turn_on',
  'turn_off',
  'set_temp',
  'set_power_mode',
  'open',
  'close',
  'lock',
  'unlock',
  'trigger_emergency',
  'clear_emergency',
  'query_status',
  'unknown',
]);

const VALID_DEVICES = new Set<TargetDevice>([
  'ac',
  'light',
  'kettle',
  'stove',
  'tv',
  'door_lock',
  'balcony_door',
  'window',
  'smoke',
  'water_leak',
  'power_mode',
  'away_mode',
  'unknown',
]);

const VALID_ROOMS = new Set<RoomId>(['living_room', 'bedroom', 'kitchen']);
const VALID_POWER_MODES = new Set<PowerMode>(['grid', 'inverter', 'solar_backup']);

const LLM_SYSTEM_PROMPT = `You are a strict semantic parser for MyanTwin-KE, a Burmese/English smart-home neuro-symbolic digital twin.
Return ONLY a single JSON object (no markdown, no explanation) with keys:
- "action": one of ["turn_on","turn_off","set_temp","set_power_mode","open","close","lock","unlock","trigger_emergency","clear_emergency","query_status","unknown"]
- "room": one of ["living_room","bedroom","kitchen",null]
- "device": one of ["ac","light","kettle","stove","tv","door_lock","balcony_door","window","smoke","water_leak","power_mode","away_mode","unknown"]
- "value": number (for AC temperature 16-32) or "grid"|"inverter"|"solar_backup" or null
- "isWhatIf": boolean
- "hypotheticalPowerMode": "grid"|"inverter"|"solar_backup"|null
- "proDropResolved": boolean
If the user mentions an unsupported device/room (like garage, espresso machine, bathroom, fridge), you MUST set "device": "unknown".`;

async function tryLocalLlmParse(
  normalizedText: string,
  discourse: DiscourseContext,
  llmConfig: LlmConfig,
  fallback: ParsedIntent
): Promise<ParsedIntent | null> {
  const endpoint = llmConfig.endpoint.replace(/\/+$/, '');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4500);

  const userPayload = JSON.stringify({
    command: normalizedText,
    discourseContext: discourse,
  });

  try {
    let rawContent = '';

    if (llmConfig.provider === 'ollama') {
      const res = await fetch(`${endpoint}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: llmConfig.model,
          stream: false,
          format: 'json',
          options: { temperature: 0 },
          messages: [
            { role: 'system', content: LLM_SYSTEM_PROMPT },
            { role: 'user', content: userPayload },
          ],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { message?: { content?: string } };
      rawContent = data.message?.content ?? '';
    } else {
      const res = await fetch(`${endpoint}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: llmConfig.model,
          temperature: 0,
          messages: [
            { role: 'system', content: LLM_SYSTEM_PROMPT },
            { role: 'user', content: userPayload },
          ],
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawContent = data.choices?.[0]?.message?.content ?? '';
    }

    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    const action = parsed.action as ParsedIntent['action'];
    const device = parsed.device as TargetDevice;

    if (!VALID_ACTIONS.has(action) || !VALID_DEVICES.has(device)) {
      return null;
    }

    const roomRaw = parsed.room;
    const room: RoomId | null =
      typeof roomRaw === 'string' && VALID_ROOMS.has(roomRaw as RoomId)
        ? (roomRaw as RoomId)
        : device !== 'unknown'
        ? defaultRoomForDevice(device)
        : null;

    let value: number | PowerMode | undefined;
    if (typeof parsed.value === 'number' && Number.isFinite(parsed.value)) {
      value = parsed.value;
    } else if (
      typeof parsed.value === 'string' &&
      VALID_POWER_MODES.has(parsed.value as PowerMode)
    ) {
      value = parsed.value as PowerMode;
    }

    const hypRaw = parsed.hypotheticalPowerMode;
    const hypotheticalPowerMode: PowerMode | undefined =
      typeof hypRaw === 'string' && VALID_POWER_MODES.has(hypRaw as PowerMode)
        ? (hypRaw as PowerMode)
        : fallback.hypotheticalPowerMode;

    return {
      ...fallback,
      action,
      room,
      device,
      ...(value !== undefined ? { value } : {}),
      isWhatIf: typeof parsed.isWhatIf === 'boolean' ? parsed.isWhatIf : fallback.isWhatIf,
      ...(hypotheticalPowerMode ? { hypotheticalPowerMode } : {}),
      proDropResolved:
        typeof parsed.proDropResolved === 'boolean'
          ? parsed.proDropResolved
          : fallback.proDropResolved,
      parserSource: 'local_llm',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Parses a raw Burmese (Unicode or Zawgyi, colloquial or literary),
 * Burmese-English code-switched, or English command into a structured
 * ParsedIntent with pro-drop discourse resolution and optional Local LLM
 * acceleration.
 */
export async function parseCommand(
  rawText: string,
  discourse: DiscourseContext,
  llmConfig?: LlmConfig
): Promise<{ intent: ParsedIntent; nextDiscourse: DiscourseContext }> {
  const trimmed = rawText.trim();
  const zawgyiConverted = isZawgyi(trimmed);
  const normalizedText = zawgyiConverted ? zawgyiToUnicode(trimmed) : trimmed.normalize('NFC');

  const offlineResult = parseOffline(trimmed, normalizedText, zawgyiConverted, discourse);

  if (llmConfig?.enabled && llmConfig.endpoint.trim() && llmConfig.model.trim()) {
    const llmIntent = await tryLocalLlmParse(
      normalizedText,
      discourse,
      llmConfig,
      offlineResult.intent
    );
    if (llmIntent) {
      const nextDiscourse: DiscourseContext =
        llmIntent.device !== 'unknown' &&
        llmIntent.device !== 'power_mode' &&
        llmIntent.device !== 'away_mode'
          ? {
              lastRoom: llmIntent.room ?? discourse.lastRoom,
              lastDevice: llmIntent.device,
            }
          : { ...discourse };
      return { intent: llmIntent, nextDiscourse };
    }
  }

  return offlineResult;
}

/**
 * Tests connectivity to a local Ollama or LM Studio inference server on localhost.
 */
export async function testLocalLlmConnection(
  cfg: LlmConfig
): Promise<{ ok: boolean; message: string }> {
  const endpoint = cfg.endpoint.trim().replace(/\/+$/, '');
  if (!endpoint) {
    return { ok: false, message: 'Endpoint URL is empty.' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    if (cfg.provider === 'ollama') {
      const res = await fetch(`${endpoint}/api/tags`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        return { ok: false, message: `Ollama returned HTTP ${res.status}.` };
      }
      const data = (await res.json()) as { models?: Array<{ name?: string }> };
      const names = (data.models ?? []).map((m) => m.name ?? '').filter(Boolean);
      const hasModel =
        !cfg.model ||
        names.some((n) => n === cfg.model || n.startsWith(`${cfg.model}:`));
      return {
        ok: true,
        message: hasModel
          ? `Connected to Ollama (${names.length} models available; "${cfg.model}" ready).`
          : `Connected to Ollama (${names.length} models), but "${cfg.model}" not pulled yet.`,
      };
    }

    const res = await fetch(`${endpoint}/v1/models`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, message: `LM Studio returned HTTP ${res.status}.` };
    }
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const ids = (data.data ?? []).map((m) => m.id ?? '').filter(Boolean);
    return {
      ok: true,
      message:
        ids.length > 0
          ? `Connected to LM Studio (${ids.length} loaded: ${ids.slice(0, 2).join(', ')}).`
          : 'Connected to LM Studio (no model currently loaded).',
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    return {
      ok: false,
      message: `Cannot reach ${cfg.provider} at ${endpoint} (${reason}). Offline NLP fallback remains active.`,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
