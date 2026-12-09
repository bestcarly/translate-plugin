export const LANGUAGES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'pt', 'it', 'ar', 'vi', 'th', 'id', 'tr', 'hi'];

const DISPLAY_TAG = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant' };

const PROMPT_NAME = {
    'zh-CN': 'Simplified Chinese',
    'zh-TW': 'Traditional Chinese',
    zh: 'Chinese',
    en: 'English',
    ja: 'Japanese',
    ko: 'Korean',
    fr: 'French',
    de: 'German',
    es: 'Spanish',
    ru: 'Russian',
    pt: 'Portuguese',
    it: 'Italian',
    ar: 'Arabic',
    vi: 'Vietnamese',
    th: 'Thai',
    id: 'Indonesian',
    tr: 'Turkish',
    hi: 'Hindi'
};

const LEGACY_NAMES = {
    简体中文: 'zh-CN',
    繁体中文: 'zh-TW',
    中文: 'zh',
    英语: 'en',
    日语: 'ja',
    韩语: 'ko',
    法语: 'fr',
    德语: 'de',
    西班牙语: 'es',
    俄语: 'ru'
};

const SCRIPTS = [
    ['ja', /[\u3040-\u30ff]/g],
    ['ko', /[\uac00-\ud7af\u1100-\u11ff]/g],
    ['zh', /[\u4e00-\u9fff\u3400-\u4dbf]/g],
    ['ru', /[\u0400-\u04ff]/g],
    ['ar', /[\u0600-\u06ff]/g],
    ['th', /[\u0e00-\u0e7f]/g],
    ['hi', /[\u0900-\u097f]/g]
];

const COMMON = new Set([
    ...LANGUAGES.map((code) => code.split('-')[0]),
    'nl', 'pl', 'sv', 'da', 'no', 'fi', 'cs', 'el', 'he', 'uk', 'ro', 'hu', 'ms', 'bg', 'fa'
]);
const RARE_MIN_LETTERS = 80;

const displayNames = new Map();

export function isPreset(value) {
    return LANGUAGES.includes(value);
}

export function languageLabel(value, locale = 'en') {
    if (!value) return '';
    if (!isPreset(value) && !/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(value)) return value;
    try {
        if (!displayNames.has(locale)) displayNames.set(locale, new Intl.DisplayNames([locale], { type: 'language' }));
        return displayNames.get(locale).of(DISPLAY_TAG[value] || value) || value;
    } catch {
        return value;
    }
}

export function promptName(value) {
    return PROMPT_NAME[value] || languageLabel(value, 'en');
}

export function legacyToCode(name) {
    return LEGACY_NAMES[name] || null;
}

export function detectScript(text) {
    const letters = (text.match(/\p{L}/gu) || []).length;
    if (!letters) return null;
    const count = Object.fromEntries(SCRIPTS.map(([code, re]) => [code, (text.match(re) || []).length]));
    if (count.ja && (count.ja + count.zh) / letters >= 0.4) return 'ja';
    for (const code of ['ko', 'zh', 'ru', 'ar', 'th', 'hi']) {
        if (count[code] / letters >= 0.4) return code;
    }
    return null;
}

function normalizeDetected(code) {
    if (!code || code === 'und') return null;
    const lower = code.toLowerCase();
    if (lower === 'zh-tw' || lower === 'zh-hant') return 'zh-TW';
    if (lower.startsWith('zh')) return 'zh';
    if (lower === 'iw') return 'he';
    return lower.split('-')[0];
}

export async function detectLanguage(text) {
    const sample = String(text || '').trim().slice(0, 1000);
    if (!sample) return null;
    const script = detectScript(sample);
    if (script && script !== 'ru' && script !== 'ar') return script;
    const letters = sample.match(/\p{L}/gu) || [];
    const detect = globalThis.chrome?.i18n?.detectLanguage;
    if (detect) {
        try {
            const result = await chrome.i18n.detectLanguage(sample);
            const lengthy = result?.isReliable && letters.length >= RARE_MIN_LETTERS;
            for (const { language, percentage } of result?.languages || []) {
                const code = normalizeDetected(language);
                if (!code || !(result.isReliable || percentage >= 50)) continue;
                if (lengthy || COMMON.has(code.split('-')[0])) return code;
            }
        } catch {}
    }
    if (script) return script;
    return letters.every((letter) => /[a-z]/i.test(letter)) && /[a-z]{2}/i.test(sample) ? 'en' : null;
}

export function sameLanguage(detected, target) {
    if (!detected || !target || !isPreset(target)) return false;
    if (detected === target) return true;
    const [dBase, dRegion] = detected.split('-');
    const [tBase] = target.split('-');
    return dBase === tBase && !dRegion;
}
