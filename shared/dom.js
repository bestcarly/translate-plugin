import { t, uiLocale } from './i18n.js';
import { LANGUAGES, isPreset, languageLabel } from './languages.js';

export const $ = (selector, root = document) => root.querySelector(selector);

export function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === false || value == null) continue;
        if (key === 'class') el.className = value;
        else if (key === 'dataset') Object.assign(el.dataset, value);
        else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
        else if (key in el) el[key] = value;
        else el.setAttribute(key, value);
    }
    el.append(...children.flat().filter((child) => child != null && child !== false));
    return el;
}

let toastTimer;
export function toast(message, type = '') {
    let el = $('.toast');
    if (!el) {
        el = h('div', { class: 'toast', role: 'status' });
        document.body.append(el);
    }
    el.textContent = message;
    el.className = `toast ${type}`;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), type === 'error' ? 5000 : 2000);
}

export async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        toast(t('copied'));
    } catch {
        toast(t('copy_failed'), 'error');
    }
}

export function displayLanguage(value) {
    return value === 'auto' || !value ? t('lang_auto') : languageLabel(value, uiLocale());
}

const CUSTOM = '__custom__';

export function bindLanguagePicker(select, input, { value, allowAuto = false, onChange }) {
    select.replaceChildren();
    if (allowAuto) select.append(new Option(t('lang_auto'), 'auto'));
    for (const code of LANGUAGES) select.append(new Option(languageLabel(code, uiLocale()), code));
    select.append(new Option(t('lang_custom'), CUSTOM));

    const get = () => (select.value === CUSTOM ? input.value.trim() : select.value);
    const set = (next) => {
        const listed = next === 'auto' ? allowAuto : isPreset(next);
        select.value = listed ? next : CUSTOM;
        input.hidden = listed;
        input.value = listed ? '' : next || '';
    };
    const emit = () => {
        const next = get();
        if (next) onChange(next);
    };
    select.addEventListener('change', () => {
        input.hidden = select.value !== CUSTOM;
        if (select.value === CUSTOM) input.focus();
        emit();
    });
    input.addEventListener('change', emit);
    set(value);
    return { get, set };
}

export function formatTime(timestamp) {
    return new Intl.DateTimeFormat(uiLocale(), { hour: '2-digit', minute: '2-digit' }).format(timestamp);
}

export function formatDay(timestamp) {
    const startOf = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const days = Math.round((startOf(new Date(timestamp)) - startOf(new Date())) / 86400000);
    if (days >= -1) return new Intl.RelativeTimeFormat(uiLocale(), { numeric: 'auto' }).format(days, 'day');
    const sameYear = new Date(timestamp).getFullYear() === new Date().getFullYear();
    return new Intl.DateTimeFormat(uiLocale(), {
        year: sameYear ? undefined : 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'short'
    }).format(timestamp);
}

export function hostOf(url) {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return '';
    }
}
