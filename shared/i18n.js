export const UI_LANGUAGES = [
    ['en', 'English'],
    ['zh_CN', '简体中文'],
    ['zh_TW', '繁體中文'],
    ['ja', '日本語'],
    ['ko', '한국어'],
    ['fr', 'Français'],
    ['de', 'Deutsch'],
    ['es', 'Español'],
    ['ru', 'Русский']
];

let current = 'auto';
let messages = null;
let fallback = null;

async function load(locale) {
    const response = await fetch(chrome.runtime.getURL(`_locales/${locale}/messages.json`));
    return response.json();
}

export async function initI18n(language) {
    if (language === undefined) {
        ({ uiLanguage: language } = await chrome.storage.sync.get('uiLanguage'));
    }
    current = UI_LANGUAGES.some(([id]) => id === language) ? language : 'auto';
    if (current === 'auto') {
        messages = fallback = null;
        return;
    }
    try {
        [messages, fallback] = await Promise.all([load(current), current === 'en' ? null : load('en')]);
    } catch {
        current = 'auto';
        messages = fallback = null;
    }
}

export function t(key, ...subs) {
    if (!messages) return chrome.i18n.getMessage(key, subs.map(String)) || key;
    const entry = messages[key] || fallback?.[key];
    if (!entry) return key;
    return entry.message.replace(/\$(\d)/g, (_, n) => subs[n - 1] ?? '');
}

export function uiLocale() {
    return (current === 'auto' ? chrome.i18n.getUILanguage() : current).replace('_', '-');
}

export function localize(root = document) {
    for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const attr of ['placeholder', 'title', 'aria-label']) {
        for (const el of root.querySelectorAll(`[data-i18n-${attr}]`)) {
            el.setAttribute(attr, t(el.getAttribute(`data-i18n-${attr}`)));
        }
    }
}
