import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectScript, detectLanguage, sameLanguage, languageLabel, promptName, legacyToCode } from '../shared/languages.js';

test('detects scripts that identify a language', () => {
    assert.equal(detectScript('这是一个测试'), 'zh');
    assert.equal(detectScript('これはテストです'), 'ja');
    assert.equal(detectScript('안녕하세요 세계'), 'ko');
    assert.equal(detectScript('Привет, мир'), 'ru');
    assert.equal(detectScript('Hello world'), null);
    assert.equal(detectScript('1234 !!!'), null);
});

test('mostly-English text with a few CJK characters is not treated as Chinese', () => {
    assert.equal(detectScript('The word 你好 means hello in Mandarin Chinese'), null);
});

test('falls back to English for plain ASCII when no detector is available', async () => {
    delete globalThis.chrome;
    assert.equal(await detectLanguage('Hello world'), 'en');
    assert.equal(await detectLanguage('こんにちは'), 'ja');
    assert.equal(await detectLanguage('   '), null);
});

test('uses the browser detector for Latin text', async () => {
    globalThis.chrome = { i18n: { detectLanguage: async () => ({ isReliable: true, languages: [{ language: 'fr', percentage: 98 }] }) } };
    assert.equal(await detectLanguage('Bonjour tout le monde'), 'fr');
    delete globalThis.chrome;
});

test('short text is never labelled as a rare language by the browser detector', async () => {
    const reply = (isReliable, ...languages) => {
        globalThis.chrome = { i18n: { detectLanguage: async () => ({ isReliable, languages }) } };
    };
    reply(true, { language: 'hmn', percentage: 100 });
    assert.equal(await detectLanguage('Sign in to continue'), 'en');
    assert.equal(await detectLanguage('Sign in — it’s free • 2024'), 'en');
    assert.equal(await detectLanguage('Crème brûlée'), null);
    reply(false, { language: 'hmn', percentage: 62 }, { language: 'fr', percentage: 38 });
    assert.equal(await detectLanguage('Crème brûlée'), null);
    reply(true, { language: 'hmn', percentage: 55 }, { language: 'fr', percentage: 45 });
    assert.equal(await detectLanguage('Crème brûlée'), 'fr');
    reply(true, { language: 'hmn', percentage: 99 });
    assert.equal(await detectLanguage('Kuv nyob zoo thiab kuv xav kawm lus Hmoob txhua hnub. '.repeat(3)), 'hmn');
    reply(false, { language: 'hmn', percentage: 99 });
    assert.equal(await detectLanguage('Kuv nyob zoo thiab kuv xav kawm lus Hmoob txhua hnub. '.repeat(3)), 'en');
    delete globalThis.chrome;
});

test('sameLanguage decides when page translation is skipped', () => {
    assert.equal(sameLanguage('zh', 'zh-CN'), true);
    assert.equal(sameLanguage('zh', 'zh-TW'), true);
    assert.equal(sameLanguage('zh-TW', 'zh-CN'), false);
    assert.equal(sameLanguage('en', 'en'), true);
    assert.equal(sameLanguage('en', 'zh-CN'), false);
    assert.equal(sameLanguage(null, 'en'), false);
    assert.equal(sameLanguage('en', 'Klingon'), false);
});

test('labels and prompt names', () => {
    assert.equal(languageLabel('zh-CN', 'en'), 'Simplified Chinese');
    assert.equal(languageLabel('ja', 'zh-CN'), '日语');
    assert.equal(languageLabel('泰语', 'en'), '泰语');
    assert.equal(promptName('zh-TW'), 'Traditional Chinese');
    assert.equal(promptName('Klingon'), 'Klingon');
    assert.equal(legacyToCode('简体中文'), 'zh-CN');
    assert.equal(legacyToCode('unknown'), null);
});
