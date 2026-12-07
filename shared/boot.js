import { getSettings, onSettingsChanged } from './settings.js';
import { initI18n, localize, t, uiLocale } from './i18n.js';
import { h } from './dom.js';

const NAV = [
    ['translator', 'translator/translator.html', 'nav_translator'],
    ['history', 'history/history.html', 'nav_history'],
    ['bookmarks', 'bookmarks/bookmarks.html', 'nav_bookmarks'],
    ['options', 'options/options.html', 'nav_settings']
];

function applyTheme(theme) {
    const explicit = theme === 'light' || theme === 'dark';
    if (explicit) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    try {
        if (explicit) localStorage.setItem('theme', theme);
        else localStorage.removeItem('theme');
    } catch {}
}

function mountTopbar(active) {
    const links = NAV.map(([id, path, key]) => h('a', {
        href: chrome.runtime.getURL(path),
        'aria-current': id === active ? 'page' : null
    }, t(key)));
    const header = h('header', { class: 'topbar' },
        h('a', { class: 'brand', href: chrome.runtime.getURL('translator/translator.html') },
            h('img', { src: chrome.runtime.getURL('assets/icon-48.png'), alt: '' }),
            h('span', {}, 'Translate-AI')),
        h('nav', { class: 'topnav', 'aria-label': 'Translate-AI' }, links),
        h('div', { class: 'topbar-end', id: 'topbarEnd' }));
    document.body.prepend(header);
    header.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

export async function boot({ page, topbar = true, titleKey } = {}) {
    const settings = await getSettings();
    applyTheme(settings.theme);
    await initI18n(settings.uiLanguage);
    document.documentElement.lang = uiLocale();
    if (titleKey) document.title = `${t(titleKey)} · Translate-AI`;
    if (topbar) mountTopbar(page);
    localize();
    document.documentElement.removeAttribute('data-pending');
    onSettingsChanged((patch) => {
        if ('uiLanguage' in patch) location.reload();
        if ('theme' in patch) applyTheme(patch.theme);
    });
    return settings;
}
