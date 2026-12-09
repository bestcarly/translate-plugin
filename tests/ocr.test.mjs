import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { ocrInstallCommand, detectOcrBrowser, ocrHostStatus, ocrLanguage, ocrSourceLanguage, recognizeImage, validImageSource } from '../ocr/service.js';

function installRuntime(os, sendNativeMessage) {
    globalThis.chrome = { runtime: { getPlatformInfo: async () => ({ os }), sendNativeMessage } };
}

test('native OCR validates raster data, normalizes language and caches recognition', async () => {
    const messages = [];
    installRuntime('mac', async (host, request) => {
        messages.push({ host, request });
        return { ok: true, text: 'Recognized image' };
    });
    const source = 'data:image/png;base64,YQ==';
    assert.equal(validImageSource(source), true);
    assert.equal(validImageSource('data:image/svg+xml,%3Csvg%3E'), false);
    assert.equal(validImageSource('data:image/png;base64,invalid!'), false);
    assert.equal(ocrLanguage('jpn'), 'ja');
    assert.equal(ocrLanguage('zh-Hant'), 'zh-Hant');
    assert.equal(ocrLanguage('invalid'), 'auto');
    assert.equal(ocrSourceLanguage('zh-Hans'), 'zh-CN');
    assert.equal(ocrSourceLanguage('eng'), 'en');
    assert.equal(ocrSourceLanguage('auto'), null);
    assert.equal(await recognizeImage('https://example.test/image.png', 'auto'), null);
    assert.equal((await recognizeImage(source, 'chi_sim')).text, 'Recognized image');
    assert.deepEqual(await recognizeImage(source, 'zh-Hans'), { text: 'Recognized image' });
    assert.deepEqual(messages, [
        { host: 'org.translate_ai.ocr', request: { type: 'recognize', image: 'YQ==', language: 'zh-Hans' } }
    ]);
});

test('native helper status distinguishes installed, unavailable and unsupported', async () => {
    installRuntime('mac', async (host, request) => {
        assert.equal(host, 'org.translate_ai.ocr');
        assert.deepEqual(request, { type: 'status' });
        return { ok: true };
    });
    assert.equal(await ocrHostStatus(), 'ready');
    installRuntime('mac', async () => { throw new Error('Specified native messaging host not found.'); });
    assert.equal(await ocrHostStatus(), 'unavailable');
    assert.deepEqual(await recognizeImage('data:image/png;base64,Yg==', 'auto'), { code: 'unavailable' });
    installRuntime('win', async () => assert.fail('must not start a helper on Windows'));
    assert.equal(await ocrHostStatus(), 'unsupported');
    assert.deepEqual(await recognizeImage('data:image/png;base64,Yw==', 'auto'), { code: 'unsupported' });
});

test('native OCR reports recognition errors and retries the same image', async () => {
    const source = 'data:image/png;base64,ZA==';
    for (const reply of [{ ok: false }, { ok: true }]) {
        installRuntime('mac', async () => reply);
        assert.deepEqual(await recognizeImage(source, 'auto'), { code: 'failed' });
    }
    installRuntime('mac', async () => ({ ok: true, text: 'x'.repeat(2001) }));
    assert.equal((await recognizeImage(source, 'auto')).text.length, 2000);
});

test('the settings page offers a self-contained helper install command for the current browser', async () => {
    const id = 'abcdefghijklmnopabcdefghijklmnop';
    const [installer, source] = await Promise.all(['install.sh', 'ocr.swift']
        .map((name) => readFile(new URL(`../native/macos/${name}`, import.meta.url), 'utf8')));
    const command = await ocrInstallCommand({ id, browser: 'sunbrowser', installer, source });
    assert.match(command, new RegExp(`sh "\\$d/install\\.sh" ${id} sunbrowser; rm -rf "\\$d"$`));
    assert.doesNotMatch(command, /\n/);
    const unpacked = command.replace(/ && sh "\$d\/install\.sh".*$/, ' && cat "$d/install.sh" "$d/ocr.swift"; rm -rf "$d"');
    assert.equal(execFileSync('sh', ['-c', unpacked], { encoding: 'utf8' }), installer + source);
    assert.equal(await ocrInstallCommand({ id: 'x; rm -rf ~', browser: 'chrome', installer, source }), '');
    assert.equal(await ocrInstallCommand({ id, browser: 'chrome; id', installer, source }), '');
    assert.equal(detectOcrBrowser([{ brand: 'Chromium' }, { brand: 'Microsoft Edge' }]), 'edge');
    assert.equal(detectOcrBrowser([{ brand: 'Chromium' }, { brand: 'Google Chrome' }]), 'chrome');
    assert.equal(detectOcrBrowser([{ brand: 'Chromium' }, { brand: 'Not?A_Brand' }]), 'chromium');
    assert.equal(detectOcrBrowser(), 'chrome');
});
