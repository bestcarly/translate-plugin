import { boot } from '../shared/boot.js';
import { t, uiLocale } from '../shared/i18n.js';
import { $, h, copyText } from '../shared/dom.js';
import { siteOf, domainMatches } from './domains.js';

await boot({ topbar: false, titleKey: 'nav_cookies' });

const fixedTabId = Number(new URLSearchParams(location.search).get('tabId')) || null;
const SAME_SITE = { no_restriction: 'None', lax: 'Lax', strict: 'Strict' };
const expiryFormat = new Intl.DateTimeFormat(uiLocale(), { dateStyle: 'medium', timeStyle: 'short' });

let cookies = [];
let pageSite = '';
let loadId = 0;
let refreshTimer = 0;

const views = { grant: $('#grant'), unsupported: $('#unsupported'), content: $('#content') };
function show(name) {
    for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
    $('#refresh').hidden = name === 'grant';
}

async function targetTab() {
    if (fixedTabId) return chrome.tabs.get(fixedTabId).catch(() => null);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab || null;
}

function collectPageUrls() {
    return [location.href, ...performance.getEntriesByType('resource').map((entry) => entry.name)];
}

async function pageHosts(tab) {
    const hosts = new Set([new URL(tab.url).hostname]);
    const frames = await chrome.scripting
        .executeScript({ target: { tabId: tab.id, allFrames: true }, func: collectPageUrls })
        .catch(() => []);
    for (const frame of frames) {
        for (const url of frame.result || []) {
            try {
                const parsed = new URL(url);
                if (parsed.protocol === 'http:' || parsed.protocol === 'https:') hosts.add(parsed.hostname);
            } catch {}
        }
    }
    return [...hosts];
}

async function cookiesForSite(site) {
    try {
        return await chrome.cookies.getAll({ domain: site, partitionKey: {} });
    } catch {
        return chrome.cookies.getAll({ domain: site });
    }
}

async function load() {
    const id = ++loadId;
    if (!(await chrome.permissions.contains({ permissions: ['cookies'] }))) {
        show('grant');
        return;
    }
    const tab = await targetTab();
    if (id !== loadId) return;
    if (!tab?.url || !/^https?:/.test(tab.url)) {
        $('#site').textContent = '';
        show('unsupported');
        return;
    }

    const hosts = await pageHosts(tab);
    const sites = [...new Set(hosts.map(siteOf))];
    const found = (await Promise.all(sites.map(cookiesForSite))).flat();
    if (id !== loadId) return;

    const unique = new Map();
    for (const cookie of found) {
        if (!hosts.some((host) => domainMatches(host, cookie.domain, cookie.hostOnly))) continue;
        const key = [cookie.name, cookie.domain, cookie.path, cookie.partitionKey?.topLevelSite || ''].join('\n');
        unique.set(key, cookie);
    }

    pageSite = siteOf(new URL(tab.url).hostname);
    cookies = [...unique.values()].map((cookie) => {
        const domain = cookie.domain.replace(/^\./, '');
        return { ...cookie, domain, firstParty: siteOf(domain) === pageSite };
    });
    $('#site').textContent = new URL(tab.url).hostname;
    show('content');
    render();
}

function renderCookie(cookie) {
    const flags = [
        cookie.secure && 'Secure',
        cookie.httpOnly && 'HttpOnly',
        SAME_SITE[cookie.sameSite] && `SameSite=${SAME_SITE[cookie.sameSite]}`,
        cookie.partitionKey && 'Partitioned'
    ].filter(Boolean);
    const expires = cookie.session || !cookie.expirationDate
        ? t('cookie_session')
        : expiryFormat.format(cookie.expirationDate * 1000);

    return h('details', { class: 'cookie' },
        h('summary', {},
            h('span', { class: 'name' }, cookie.name || t('cookie_unnamed')),
            h('span', { class: 'flags' }, flags.map((flag) => h('span', { class: 'badge' }, flag)))),
        h('dl', {},
            h('dt', {}, t('cookie_value')),
            h('dd', { class: 'value-row' },
                h('div', { class: 'value' }, cookie.value || '\u2205'),
                cookie.value
                    ? h('button', { class: 'btn btn-ghost btn-sm copy', type: 'button', onclick: () => copyText(cookie.value) }, t('copy'))
                    : null),
            h('dt', {}, t('cookie_domain')),
            h('dd', {}, cookie.hostOnly ? cookie.domain : `.${cookie.domain}`),
            h('dt', {}, t('cookie_path')),
            h('dd', {}, cookie.path),
            h('dt', {}, t('cookie_expires')),
            h('dd', {}, expires)));
}

function render() {
    const first = cookies.filter((cookie) => cookie.firstParty).length;
    $('#statTotal').textContent = cookies.length;
    $('#statFirst').textContent = first;
    $('#statThird').textContent = cookies.length - first;

    const query = $('#search').value.trim().toLowerCase();
    const scope = $('input[name="scope"]:checked').value;
    const matched = cookies.filter((cookie) => {
        if (scope === 'first' && !cookie.firstParty) return false;
        if (scope === 'third' && cookie.firstParty) return false;
        return !query || cookie.name.toLowerCase().includes(query) || cookie.domain.includes(query);
    });

    const groups = $('#groups');
    if (!matched.length) {
        groups.replaceChildren(h('div', { class: 'empty' },
            h('h2', {}, t(cookies.length ? 'no_results' : 'cookies_none'))));
        return;
    }

    const byDomain = new Map();
    for (const cookie of matched) {
        if (!byDomain.has(cookie.domain)) byDomain.set(cookie.domain, []);
        byDomain.get(cookie.domain).push(cookie);
    }
    const ordered = [...byDomain].sort(([a, ca], [b, cb]) =>
        Number(cb[0].firstParty) - Number(ca[0].firstParty) || a.localeCompare(b));

    groups.replaceChildren(...ordered.map(([domain, items]) => h('section', { class: 'group' },
        h('h2', {},
            h('span', { class: 'domain' }, domain),
            h('span', { class: `badge ${items[0].firstParty ? 'badge-accent' : ''}` },
                t(items[0].firstParty ? 'cookies_first_party' : 'cookies_third_party')),
            h('span', { class: 'n' }, String(items.length))),
        h('div', { class: 'card' },
            items.sort((a, b) => a.name.localeCompare(b.name)).map(renderCookie)))));
}

function scheduleLoad() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(load, 400);
}

$('#search').addEventListener('input', render);
$('#scope').addEventListener('change', render);
$('#refresh').addEventListener('click', load);
$('#grantBtn').addEventListener('click', async () => {
    const granted = await chrome.permissions.request({ permissions: ['cookies'] }).catch(() => false);
    if (granted) location.reload();
});

if (!fixedTabId) {
    chrome.tabs.onActivated.addListener(scheduleLoad);
    chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
        if (tab.active && change.status === 'complete') scheduleLoad();
    });
}

load();
