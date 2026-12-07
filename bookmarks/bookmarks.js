import { boot } from '../shared/boot.js';
import { t, uiLocale } from '../shared/i18n.js';
import { listBookmarks, removeBookmark, getThumbnail, onBookmarksChanged } from '../shared/bookmarks.js';
import { $, h, toast, hostOf } from '../shared/dom.js';

const MAX_FILTER_TAGS = 12;

await boot({ page: 'bookmarks', titleKey: 'nav_bookmarks' });

const grid = $('#grid');
const filters = $('#filters');
const search = $('#search');
const dateFormat = new Intl.DateTimeFormat(uiLocale(), { year: 'numeric', month: 'short', day: 'numeric' });
let bookmarks = [];
let activeTag = null;

function renderCard(bookmark) {
    const host = hostOf(bookmark.url);
    const thumb = h('a', { class: 'thumb', href: bookmark.url, target: '_blank', rel: 'noopener', tabIndex: -1, 'aria-hidden': 'true' },
        h('span', { class: 'letter' }, (host || bookmark.title || '?').charAt(0)));
    getThumbnail(bookmark.thumbnailId).then((data) => {
        if (data) thumb.replaceChildren(h('img', { src: data, alt: '', loading: 'lazy' }));
    });

    const tags = (bookmark.tags || []).map((tag) => h('span', { class: 'badge' }, tag));
    if (bookmark.sentiment === 'positive' || bookmark.sentiment === 'negative') {
        tags.push(h('span', { class: `badge ${bookmark.sentiment}` }, t(`sentiment_${bookmark.sentiment}`)));
    }

    return h('article', { class: 'card bm' },
        thumb,
        h('div', { class: 'bm-body' },
            h('a', { class: 'bm-title', href: bookmark.url, target: '_blank', rel: 'noopener', title: bookmark.title }, bookmark.title || host),
            h('div', { class: 'bm-meta' }, `${host} · ${dateFormat.format(new Date(bookmark.date))}`),
            tags.length ? h('div', { class: 'bm-tags' }, tags) : null),
        h('button', {
            class: 'btn btn-sm remove',
            type: 'button',
            title: t('delete'),
            'aria-label': t('delete'),
            onclick: async () => {
                await removeBookmark(bookmark.url);
                toast(t('deleted'));
            }
        }, '\u00d7'));
}

function renderFilters() {
    const counts = new Map();
    for (const bookmark of bookmarks) {
        for (const tag of bookmark.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    if (activeTag && !counts.has(activeTag)) activeTag = null;
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_FILTER_TAGS);
    filters.replaceChildren(...top.map(([tag]) => h('button', {
        class: 'chip',
        type: 'button',
        'aria-pressed': String(tag === activeTag),
        onclick: () => {
            activeTag = tag === activeTag ? null : tag;
            render();
        }
    }, tag)));
}

function render() {
    renderFilters();
    const query = search.value.trim().toLowerCase();
    const matched = bookmarks.filter((b) => {
        if (activeTag && !(b.tags || []).includes(activeTag)) return false;
        if (!query) return true;
        return [b.title, b.url, ...(b.tags || [])].some((field) => String(field || '').toLowerCase().includes(query));
    });

    $('#count').textContent = bookmarks.length ? String(matched.length) : '';
    search.hidden = !bookmarks.length;

    if (!matched.length) {
        grid.replaceChildren(h('div', { class: 'empty' },
            h('h2', {}, t(bookmarks.length ? 'no_results' : 'bookmarks_empty_title')),
            bookmarks.length ? null : h('p', {}, t('bookmarks_empty_text'))));
        return;
    }
    grid.replaceChildren(...matched.map(renderCard));
}

async function load() {
    bookmarks = await listBookmarks();
    render();
}

search.addEventListener('input', render);
onBookmarksChanged(load);
load();
