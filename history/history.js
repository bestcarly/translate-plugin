import { boot } from '../shared/boot.js';
import { t } from '../shared/i18n.js';
import { listHistory, removeHistory, clearHistory, onHistoryChanged } from '../shared/history.js';
import { $, h, copyText, displayLanguage, formatDay, formatTime, hostOf } from '../shared/dom.js';

const PAGE_SIZE = 100;
const SOURCE_KEYS = { selection: 'source_selection', hover: 'source_hover', menu: 'source_selection', translator: 'nav_translator' };

await boot({ page: 'history', titleKey: 'nav_history' });

const list = $('#list');
const search = $('#search');
let entries = [];
let limit = PAGE_SIZE;

function renderItem(entry) {
    const link = entry.url && /^https?:/.test(entry.url)
        ? h('a', { href: entry.url, target: '_blank', rel: 'noopener', title: entry.url }, hostOf(entry.url))
        : null;
    const texts = h('div', { class: 'texts', onclick: () => item.classList.toggle('open') },
        h('p', { class: 'original' }, entry.original),
        h('p', { class: 'translation' }, entry.translation));
    const item = h('article', { class: 'item' },
        h('div', { class: 'meta' },
            h('span', { class: 'dir' }, `${displayLanguage(entry.from)} \u2192 ${displayLanguage(entry.to)}`),
            h('time', {}, formatTime(entry.timestamp)),
            SOURCE_KEYS[entry.source] ? h('span', {}, t(SOURCE_KEYS[entry.source])) : null,
            link,
            h('span', { class: 'actions' },
                h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => copyText(entry.translation) }, t('copy')),
                h('button', { class: 'btn btn-ghost btn-sm btn-danger', type: 'button', onclick: () => removeHistory(entry.id) }, t('delete')))),
        texts);
    return item;
}

function render() {
    const query = search.value.trim().toLowerCase();
    const matched = query
        ? entries.filter((e) => e.original.toLowerCase().includes(query) || e.translation.toLowerCase().includes(query))
        : entries;

    $('#count').textContent = entries.length ? String(matched.length) : '';
    $('#clear').hidden = !entries.length;
    search.hidden = !entries.length;
    $('#more').hidden = matched.length <= limit;

    if (!matched.length) {
        list.replaceChildren(h('div', { class: 'empty' },
            h('h2', {}, t(entries.length ? 'no_results' : 'history_empty_title')),
            entries.length ? null : h('p', {}, t('history_empty_text'))));
        return;
    }

    const days = new Map();
    for (const entry of matched.slice(0, limit)) {
        const day = formatDay(entry.timestamp);
        if (!days.has(day)) days.set(day, []);
        days.get(day).push(entry);
    }
    list.replaceChildren(...[...days].map(([day, items]) => h('section', { class: 'day' },
        h('h2', {}, day),
        h('div', { class: 'card' }, items.map(renderItem)))));
}

async function load() {
    entries = await listHistory();
    render();
}

search.addEventListener('input', () => {
    limit = PAGE_SIZE;
    render();
});
$('#more').addEventListener('click', () => {
    limit += PAGE_SIZE;
    render();
});
$('#clear').addEventListener('click', () => {
    if (confirm(t('history_clear_confirm'))) clearHistory();
});

onHistoryChanged(load);
load();
