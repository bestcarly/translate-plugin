import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installChrome } from './helpers.mjs';
import {
    DEFAULTS, getSettings, setSettings, migrateSettings, migrateLegacy, llmConfig, isConfigured, defaultTargetLanguage
} from '../shared/settings.js';

test('fresh install picks the target language from the browser language', async () => {
    const chrome = installChrome({ uiLanguage: 'ja' });
    assert.equal(await migrateSettings(), 'fresh');
    assert.equal(chrome.storage.sync.store.pageTargetLanguage, 'ja');
    assert.equal(chrome.storage.sync.store.translatorTargetLanguage, 'ja');
    assert.equal((await getSettings()).apiKey, '');
});

test('legacy settings migrate without losing the user configuration', async () => {
    const chrome = installChrome({
        sync: {
            serviceType: 'openai',
            apiKey: 'sk-user',
            llmEndpoint: 'https://example.com/v1/',
            model: 'my-model',
            customModel: 'my-model',
            maxTokens: 1500,
            targetLanguage: 'custom',
            customLanguage: '泰语',
            hoverEnabled: false,
            selectionEnabled: true,
            hoverDelay: 900,
            backgroundColor: '#112233',
            textColor: '#ffffff',
            opacity: '0.6',
            cookieDetectionEnabled: true
        }
    });
    assert.equal(await migrateSettings(), 'migrated');
    const settings = await getSettings();
    assert.equal(settings.apiKey, 'sk-user');
    assert.equal(chrome.storage.sync.store.apiKey, undefined, 'the key must leave synced storage');
    assert.equal(settings.openaiEndpoint, 'https://example.com/v1');
    assert.equal(settings.openaiModel, 'my-model');
    assert.equal(settings.maxTokens, 1500);
    assert.equal(settings.pageTargetLanguage, '泰语');
    assert.equal(settings.translatorTargetLanguage, '泰语');
    assert.equal(settings.hoverEnabled, false);
    assert.equal(settings.hoverDelay, 900);
    assert.equal(settings.overlayTheme, 'custom');
    assert.equal(settings.overlayBg, '#112233');
    assert.equal(settings.overlayOpacity, 0.6);
    assert.equal(await migrateSettings(), 'current');
});

test('legacy defaults keep the new automatic card style and drop the Ollama placeholder key', () => {
    const { next, apiKey } = migrateLegacy({
        serviceType: 'ollama',
        apiKey: 'ThanksforOllamaopensource',
        llmEndpoint: 'http://localhost:11434/',
        ollamaEndpoint: 'http://localhost:11434/',
        ollamaModel: 'qwen2.5',
        backgroundColor: 'rgba(135, 206, 235, 0.8)',
        textColor: '#000000',
        targetLanguage: 'zh-CN'
    });
    assert.equal(apiKey, '');
    assert.equal(next.provider, 'ollama');
    assert.equal(next.ollamaEndpoint, 'http://localhost:11434');
    assert.equal(next.openaiEndpoint, undefined);
    assert.equal(next.overlayTheme, undefined);
});

test('page and translator target languages are stored independently', async () => {
    installChrome({ sync: { schemaVersion: 2 } });
    await setSettings({ translatorTargetLanguage: 'en' });
    let settings = await getSettings();
    assert.equal(settings.translatorTargetLanguage, 'en');
    assert.equal(settings.pageTargetLanguage, DEFAULTS.pageTargetLanguage);
    await setSettings({ pageTargetLanguage: 'ja' });
    settings = await getSettings();
    assert.equal(settings.translatorTargetLanguage, 'en');
    assert.equal(settings.pageTargetLanguage, 'ja');
});

test('the API key lives in local storage only', async () => {
    const chrome = installChrome({ sync: { schemaVersion: 2 } });
    await setSettings({ apiKey: 'sk-secret', openaiModel: 'm' });
    assert.equal(chrome.storage.local.store.apiKey, 'sk-secret');
    assert.equal(JSON.stringify(chrome.storage.sync.store).includes('sk-secret'), false);
});

test('configuration checks', () => {
    const base = { ...DEFAULTS, apiKey: '' };
    assert.equal(isConfigured(base), false);
    assert.equal(isConfigured({ ...base, apiKey: 'k' }), true);
    assert.equal(isConfigured({ ...base, openaiEndpoint: 'http://localhost:1234/v1' }), true);
    assert.equal(isConfigured({ ...base, provider: 'ollama' }), false);
    assert.equal(isConfigured({ ...base, provider: 'ollama', ollamaModel: 'qwen2.5' }), true);
    assert.equal(llmConfig({ ...base, provider: 'ollama', apiKey: 'k', ollamaModel: 'm' }).apiKey, '');
});

test('default target language', () => {
    assert.equal(defaultTargetLanguage('zh-CN'), 'zh-CN');
    assert.equal(defaultTargetLanguage('zh_TW'), 'zh-TW');
    assert.equal(defaultTargetLanguage('en-US'), 'en');
    assert.equal(defaultTargetLanguage('pl'), 'en');
});

test('no secrets are shipped in the default settings', () => {
    assert.equal('apiKey' in DEFAULTS, false);
    assert.equal(/sk-[a-z0-9]{16,}/i.test(JSON.stringify(DEFAULTS)), false);
});

test('Apple Translation is only offered inside Safari', () => {
    const apple = { ...DEFAULTS, apiKey: 'k', provider: 'apple' };
    installChrome().runtime = { getURL: () => 'chrome-extension://abc/' };
    assert.equal(llmConfig(apple).provider, 'openai');
    installChrome().runtime = { getURL: () => 'safari-web-extension://abc/' };
    assert.equal(llmConfig(apple).provider, 'apple');
    assert.equal(isConfigured({ ...apple, apiKey: '' }), true);
});
