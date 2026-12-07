import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installChrome } from './helpers.mjs';
import { listHistory, addHistory, findCached, removeHistory, clearHistory } from '../shared/history.js';
import { addBookmark, listBookmarks, updateBookmark, removeBookmark, getThumbnail } from '../shared/bookmarks.js';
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
