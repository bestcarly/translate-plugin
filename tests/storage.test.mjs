import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installChrome } from './helpers.mjs';
import { listHistory, addHistory, findCached, removeHistory, clearHistory } from '../shared/history.js';
import { addBookmark, listBookmarks, updateBookmark, removeBookmark, getThumbnail } from '../shared/bookmarks.js';
import { exportData, importData } from '../shared/backup.js';
import { siteOf, domainMatches } from '../cookies/domains.js';

test('legacy history entries are readable', async () => {
    installChrome({
        local: { translationHistory: [{ original: 'Hello', translation: '你好', timestamp: 1700000000000, fromLang: '英语', toLang: '简体中文' }] }
    });
    const [entry] = await listHistory();
    assert.equal(entry.from, 'en');
    assert.equal(entry.to, 'zh-CN');
    assert.ok(entry.id);
    assert.equal((await findCached('Hello', 'zh-CN')).translation, '你好');
    assert.equal(await findCached('Hello', 'ja'), null);
});

test('history survives concurrent writes and replaces duplicates', async () => {
    installChrome();
    await Promise.all([
        addHistory({ original: 'a', translation: '1', to: 'zh-CN' }),
        addHistory({ original: 'b', translation: '2', to: 'zh-CN' }),
        addHistory({ original: 'a', translation: '3', to: 'zh-CN' })
    ]);
    const entries = await listHistory();
    assert.equal(entries.length, 2);
    assert.equal((await findCached('a', 'zh-CN')).translation, '3');
    await removeHistory(entries[0].id);
    assert.equal((await listHistory()).length, 1);
    await clearHistory();
    assert.equal((await listHistory()).length, 0);
});

test('an explicit source language only matches entries with that source', async () => {
    installChrome();
    await addHistory({ original: 'chat', translation: '猫', from: 'fr', to: 'zh-CN' });
    assert.ok(await findCached('chat', 'zh-CN', 'auto'));
    assert.ok(await findCached('chat', 'zh-CN', 'fr'));
    assert.equal(await findCached('chat', 'zh-CN', 'en'), null);
});

test('bookmarks: add, deduplicate, tag, remove with thumbnail cleanup', async () => {
    const chrome = installChrome();
    assert.equal(await addBookmark({ title: 'A', url: 'https://a.com/', thumbnail: 'data:image/jpeg;base64,xx' }), 'saved');
    assert.equal(await addBookmark({ title: 'A', url: 'https://a.com/' }), 'exists');
    await updateBookmark('https://a.com/', { tags: ['x'], sentiment: 'positive' });
    const [bookmark] = await listBookmarks();
    assert.deepEqual(bookmark.tags, ['x']);
    assert.equal(await getThumbnail(bookmark.thumbnailId), 'data:image/jpeg;base64,xx');
    await removeBookmark('https://a.com/');
    assert.equal((await listBookmarks()).length, 0);
    assert.equal(bookmark.thumbnailId in chrome.storage.local.store, false);
});

test('a backup restores settings, history and bookmarks in another browser profile', async () => {
    installChrome({ sync: { pageTargetLanguage: 'ja', hoverDelay: 900 }, local: { apiKey: 'sk-user' } });
    await addHistory({ original: 'Hello', translation: 'こんにちは', from: 'en', to: 'ja' });
    await addBookmark({ title: 'A', url: 'https://a.com/', thumbnail: 'data:image/jpeg;base64,xx' });
    const backup = JSON.parse(JSON.stringify(await exportData()));
    assert.equal('apiKey' in backup, false);
    assert.equal((await exportData({ includeApiKey: true })).apiKey, 'sk-user');

    const chrome = installChrome({ sync: { schemaVersion: 2, hoverDelay: 300 } });
    await addHistory({ original: 'Local', translation: 'ローカル', to: 'ja' });
    await addBookmark({ title: 'Mine', url: 'https://a.com/' });
    await addBookmark({ title: 'B', url: 'https://b.com/' });
    backup.settings.hoverModifier = 42;
    backup.settings.unknown = 'x';
    backup.bookmarks.push({ title: 'bad', url: 'javascript:alert(1)' });
    assert.deepEqual(await importData(backup), { history: 1, bookmarks: 0 });
    assert.deepEqual(await importData(backup), { history: 1, bookmarks: 0 });
    assert.equal(chrome.storage.sync.store.pageTargetLanguage, 'ja');
    assert.equal(chrome.storage.sync.store.hoverDelay, 900);
    assert.equal('hoverModifier' in chrome.storage.sync.store, false);
    assert.equal('unknown' in chrome.storage.sync.store, false);
    assert.equal('apiKey' in chrome.storage.local.store, false);
    assert.deepEqual((await listHistory()).map((e) => e.original).sort(), ['Hello', 'Local']);
    assert.deepEqual((await listBookmarks()).map((b) => b.title).sort(), ['B', 'Mine']);

    installChrome();
    assert.deepEqual(await importData(backup), { history: 1, bookmarks: 1 });
    const [bookmark] = await listBookmarks();
    assert.equal(await getThumbnail(bookmark.thumbnailId), 'data:image/jpeg;base64,xx');
    await assert.rejects(importData({ format: 'other' }));
    await assert.rejects(importData({ format: 'translate-ai-backup', version: 99 }));
});

test('cookie domain helpers', () => {
    assert.equal(siteOf('www.example.com'), 'example.com');
    assert.equal(siteOf('a.b.example.co.uk'), 'example.co.uk');
    assert.equal(siteOf('.example.com'), 'example.com');
    assert.equal(siteOf('localhost'), 'localhost');
    assert.equal(siteOf('192.168.1.10'), '192.168.1.10');
    assert.equal(domainMatches('www.example.com', '.example.com'), true);
    assert.equal(domainMatches('www.example.com', 'example.com', true), false);
    assert.equal(domainMatches('example.com', 'example.com', true), true);
    assert.equal(domainMatches('evilexample.com', 'example.com'), false);
});
