import { isPreset } from './languages.js';

const API_KEY = 'apiKey';
const LEGACY_KEYS = [
    'serviceType', 'apiKey', 'llmEndpoint', 'model', 'customModel', 'backgroundColor', 'opacity', 'textColor',
    'cookieDetectionEnabled', 'debounceDelay', 'targetLanguage', 'customLanguage', 'bookmarks'
];
const LEGACY_PLACEHOLDER_KEY = 'ThanksforOllamaopensource';

export const DEFAULTS = Object.freeze({
    schemaVersion: 2,
    uiLanguage: 'auto',
    theme: 'auto',
    provider: 'openai',
    openaiEndpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    openaiModel: 'qwen-plus',
    ollamaEndpoint: 'http://localhost:11434',
    ollamaModel: '',
    maxTokens: 4096,
    pageTargetLanguage: 'zh-CN',
    selectionEnabled: true,
    hoverEnabled: true,
    hoverModifier: 'none',
    hoverDelay: 2000,
    hoverOcrEnabled: false,
    hoverOcrLanguage: 'auto',
    translationCooldown: 2000,
    translatorSourceLanguage: 'auto',
    translatorTargetLanguage: 'zh-CN',
    overlayTheme: 'auto',
    overlayBg: '#ffffff',
    overlayText: '#14171c',
    overlayOpacity: 1,
    historyEnabled: true
});

export function isSafari() {
    return Boolean(globalThis.chrome?.runtime?.getURL?.('').startsWith('safari-web-extension:'));
}

export async function getSettings() {
    const [sync, local] = await Promise.all([chrome.storage.sync.get(null), chrome.storage.local.get(API_KEY)]);
    const settings = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) {
        if (sync[key] !== undefined) settings[key] = sync[key];
    }
    settings.apiKey = local[API_KEY] || '';
    return settings;
}

export async function setSettings(patch) {
    const { apiKey, ...rest } = patch;
    const tasks = [];
    if (apiKey !== undefined) tasks.push(chrome.storage.local.set({ [API_KEY]: apiKey }));
    if (Object.keys(rest).length) tasks.push(chrome.storage.sync.set(rest));
    await Promise.all(tasks);
}

export async function resetSettings() {
    const target = defaultTargetLanguage(chrome.i18n.getUILanguage());
    await chrome.storage.sync.clear();
    await chrome.storage.sync.set({
        schemaVersion: DEFAULTS.schemaVersion,
        pageTargetLanguage: target,
        translatorTargetLanguage: target
    });
}

export function onSettingsChanged(callback) {
    const listener = (changes, area) => {
        const patch = {};
        for (const [key, { newValue }] of Object.entries(changes)) {
            if (area === 'sync' && key in DEFAULTS) patch[key] = newValue === undefined ? DEFAULTS[key] : newValue;
            if (area === 'local' && key === API_KEY) patch.apiKey = newValue || '';
        }
        if (Object.keys(patch).length) callback(patch);
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
}

export function llmConfig(settings) {
    if (settings.provider === 'apple' && isSafari()) {
        return { provider: 'apple', endpoint: '', apiKey: '', model: 'Apple Translation', maxTokens: DEFAULTS.maxTokens };
    }
    const ollama = settings.provider === 'ollama';
    return {
        provider: ollama ? 'ollama' : 'openai',
        endpoint: ollama ? settings.ollamaEndpoint : settings.openaiEndpoint,
        apiKey: ollama ? '' : settings.apiKey,
        model: ollama ? settings.ollamaModel : settings.openaiModel,
        maxTokens: Number(settings.maxTokens) || DEFAULTS.maxTokens
    };
}

export function isLocalEndpoint(url) {
    try {
        const { hostname } = new URL(url);
        return hostname === 'localhost' || hostname.endsWith('.local') || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)/.test(hostname);
    } catch {
        return false;
    }
}

export function isConfigured(settings) {
    const config = llmConfig(settings);
    if (config.provider === 'apple') return true;
    if (!config.endpoint || !config.model) return false;
    return config.provider === 'ollama' || Boolean(config.apiKey) || isLocalEndpoint(config.endpoint);
}

export function defaultTargetLanguage(uiLanguage = '') {
    const tag = uiLanguage.replace('_', '-');
    if (/^zh-(TW|HK|MO|Hant)/i.test(tag)) return 'zh-TW';
    if (/^zh/i.test(tag)) return 'zh-CN';
    const base = tag.split('-')[0].toLowerCase();
    return isPreset(base) ? base : 'en';
}

function toHex(color) {
    if (typeof color !== 'string') return null;
    if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
    const rgb = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!rgb) return null;
    return '#' + rgb.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('');
}

export function migrateLegacy(legacy) {
    const next = { schemaVersion: DEFAULTS.schemaVersion };
    const ollama = legacy.serviceType === 'ollama';
    next.provider = ollama ? 'ollama' : 'openai';
    if (!ollama && legacy.llmEndpoint) next.openaiEndpoint = String(legacy.llmEndpoint).replace(/\/+$/, '');
    const model = legacy.customModel || legacy.model;
    if (model && model !== 'custom') next.openaiModel = model;
    if (legacy.ollamaEndpoint) next.ollamaEndpoint = String(legacy.ollamaEndpoint).replace(/\/+$/, '');
    if (legacy.ollamaModel) next.ollamaModel = legacy.ollamaModel;
    if (Number(legacy.maxTokens) > 0) next.maxTokens = Number(legacy.maxTokens);

    const target = legacy.targetLanguage === 'custom' ? String(legacy.customLanguage || '').trim() : legacy.targetLanguage;
    if (target) {
        next.pageTargetLanguage = target;
        next.translatorTargetLanguage = target;
    }
    for (const key of ['hoverEnabled', 'selectionEnabled']) {
        if (typeof legacy[key] === 'boolean') next[key] = legacy[key];
    }
    for (const key of ['hoverDelay', 'translationCooldown']) {
        if (Number(legacy[key]) > 0) next[key] = Number(legacy[key]);
    }

    const bg = toHex(legacy.backgroundColor);
    const text = toHex(legacy.textColor);
    const customBg = bg && bg !== '#87ceeb';
    const customText = text && text !== '#000000';
    if (customBg || customText) {
        next.overlayTheme = 'custom';
        next.overlayBg = bg || '#87ceeb';
        next.overlayText = text || '#000000';
        next.overlayOpacity = Math.min(1, Math.max(0.3, Number(legacy.opacity) || 1));
    }

    const apiKey = legacy.apiKey && legacy.apiKey !== LEGACY_PLACEHOLDER_KEY ? legacy.apiKey : '';
    return { next, apiKey };
}

export async function migrateSettings() {
    const sync = await chrome.storage.sync.get(null);
    if (sync.schemaVersion >= DEFAULTS.schemaVersion) return 'current';

    const isLegacy = ['serviceType', 'llmEndpoint', 'targetLanguage'].some((key) => key in sync);
    if (!isLegacy) {
        const target = defaultTargetLanguage(chrome.i18n.getUILanguage());
        await chrome.storage.sync.set({
            schemaVersion: DEFAULTS.schemaVersion,
            pageTargetLanguage: target,
            translatorTargetLanguage: target
        });
        return 'fresh';
    }

    const { next, apiKey } = migrateLegacy(sync);
    if (Array.isArray(sync.bookmarks) && sync.bookmarks.length) {
        const local = await chrome.storage.local.get('bookmarks');
        if (!local.bookmarks?.length) await chrome.storage.local.set({ bookmarks: sync.bookmarks });
    }
    if (apiKey) await chrome.storage.local.set({ [API_KEY]: apiKey });
    await chrome.storage.sync.remove(LEGACY_KEYS);
    await chrome.storage.sync.set(next);
    return 'migrated';
}
