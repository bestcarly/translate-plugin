import { boot } from '../shared/boot.js';
import { getSettings, setSettings, resetSettings, llmConfig, isConfigured, isSafari } from '../shared/settings.js';
import { t, uiLocale, UI_LANGUAGES } from '../shared/i18n.js';
import { translate, listModels, LLMError } from '../shared/llm.js';
import { describeError } from '../shared/errors.js';
import { promptName } from '../shared/languages.js';
import { $, h, toast, copyText, bindLanguagePicker, displayLanguage } from '../shared/dom.js';
import {
    ocrHostStatus, ocrLanguage, ocrInstallCommand, detectOcrBrowser, OCR_LANGUAGES, OCR_BROWSERS
} from '../ocr/service.js';
import { exportData, importData, BACKUP_FORMAT, MAX_BACKUP_BYTES } from '../shared/backup.js';

const settings = await boot({ page: 'options', titleKey: 'nav_settings' });
const isMac = /mac/i.test(navigator.userAgentData?.platform || navigator.platform);

const saved = h('span', { class: 'saved' }, t('saved'));
$('#topbarEnd').append(saved);

let pending = {};
let saveTimer = 0;
let savedTimer = 0;

async function flush() {
    clearTimeout(saveTimer);
    const patch = pending;
    pending = {};
    if (!Object.keys(patch).length) return;
    try {
        await setSettings(patch);
        saved.classList.add('show');
        clearTimeout(savedTimer);
        savedTimer = setTimeout(() => saved.classList.remove('show'), 1600);
    } catch (error) {
        toast(t('err_generic', error.message), 'error');
    }
}

function save(key, value) {
    settings[key] = value;
    pending[key] = value;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 350);
    refresh();
}

function readControl(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'number' || el.type === 'range') {
        const value = Number(el.value);
        if (!Number.isFinite(value) || el.value === '') return undefined;
        return Math.min(Number(el.max), Math.max(Number(el.min), value));
    }
    return el.value.trim();
}

function writeControl(el, value) {
    if (el.type === 'checkbox') el.checked = Boolean(value);
    else if (el.type === 'radio') el.checked = el.value === String(value);
    else el.value = value ?? '';
}

function refresh() {
    const provider = llmConfig(settings).provider;
    for (const el of document.querySelectorAll('[data-provider]')) {
        el.hidden = !el.dataset.provider.split(' ').includes(provider);
    }
    $('#hoverOptions').hidden = !settings.hoverEnabled;
    for (const el of document.querySelectorAll('[data-hover-auto]')) {
        el.hidden = settings.hoverModifier !== 'none';
    }
    $('#ocrOptions').hidden = !settings.hoverOcrEnabled;
    $('#overlayCustom').hidden = settings.overlayTheme !== 'custom';
    $('#opacityValue').textContent = `${Math.round(settings.overlayOpacity * 100)}%`;

    const preview = $('#preview');
    const custom = settings.overlayTheme === 'custom';
    preview.dataset.theme = settings.overlayTheme;
    preview.style.setProperty('--bg', custom
        ? `color-mix(in srgb, ${settings.overlayBg} ${Math.round(settings.overlayOpacity * 100)}%, transparent)`
        : '');
    preview.style.setProperty('--fg', custom ? settings.overlayText : '');
    $('#previewDir').textContent = `${displayLanguage('en')} \u2192 ${displayLanguage(settings.pageTargetLanguage)}`;
}

function fillSelects() {
    const modifiers = [
        ['none', t('hover_trigger_auto')],
        ['alt', t('hover_trigger_hold', isMac ? 'Option' : 'Alt')],
        ['ctrl', t('hover_trigger_hold', isMac ? 'Control' : 'Ctrl')],
        ['shift', t('hover_trigger_hold', 'Shift')]
    ];
    $('#hoverModifier').append(...modifiers.map(([value, label]) => new Option(label, value)));
    $('#hoverOcrLanguage').append(
        new Option(t('ui_language_auto'), 'auto'),
        ...Object.entries(OCR_LANGUAGES).map(([value, label]) => new Option(label, value))
    );
    $('#uiLanguage').append(
        new Option(t('ui_language_auto'), 'auto'),
        ...UI_LANGUAGES.map(([value, label]) => new Option(label, value))
    );
}

function bindControls() {
    for (const el of document.querySelectorAll('[data-setting]')) {
        const key = el.dataset.setting;
        writeControl(el, key === 'hoverOcrLanguage' ? ocrLanguage(settings[key]) : settings[key]);
        const live = ['text', 'url', 'password', 'range', 'color', 'number', ''].includes(el.type) && el.tagName === 'INPUT';
        el.addEventListener(live ? 'input' : 'change', () => {
            if (el.type === 'radio' && !el.checked) return;
            const value = readControl(el);
            if (value !== undefined) save(key, value);
        });
        if (el.type === 'number') {
            el.addEventListener('blur', () => writeControl(el, settings[key]));
        }
    }

    bindLanguagePicker($('#pageTarget'), $('#pageTargetCustom'), {
        value: settings.pageTargetLanguage,
        onChange: (value) => save('pageTargetLanguage', value)
    });
    bindLanguagePicker($('#translatorSource'), $('#translatorSourceCustom'), {
        value: settings.translatorSourceLanguage,
        allowAuto: true,
        onChange: (value) => save('translatorSourceLanguage', value)
    });
    bindLanguagePicker($('#translatorTarget'), $('#translatorTargetCustom'), {
        value: settings.translatorTargetLanguage,
        onChange: (value) => save('translatorTargetLanguage', value)
    });
}

async function fetchModels(listId, { silent = false } = {}) {
    await flush();
    const button = $(`[data-fetch-models="${listId}"]`);
    button.disabled = true;
    try {
        const models = await listModels(llmConfig(await getSettings()));
        $(`#${listId}`).replaceChildren(...models.map((model) => h('option', { value: model })));
        if (!silent) toast(t('models_found', models.length));
        if (listId === 'ollamaModels' && !settings.ollamaModel && models.length) {
            $('#ollamaModel').value = models[0];
            save('ollamaModel', models[0]);
        }
    } catch (error) {
        if (!silent) toast(describeError(error).message, 'error');
    } finally {
        button.disabled = false;
    }
}

async function testConnection() {
    await flush();
    const button = $('#testBtn');
    const result = $('#testResult');
    button.disabled = true;
    result.dataset.state = '';
    result.textContent = t('test_running');
    try {
        const current = await getSettings();
        if (!isConfigured(current)) throw new LLMError('not_configured');
        const started = performance.now();
        const reply = await translate(llmConfig(current), {
            text: 'Hello, world!',
            to: promptName(current.pageTargetLanguage),
            source: 'en',
            target: current.pageTargetLanguage
        });
        result.dataset.state = 'ok';
        result.textContent = t('test_ok', Math.round(performance.now() - started), reply);
    } catch (error) {
        const { message, detail } = describeError(error);
        result.dataset.state = 'error';
        result.textContent = detail ? `${message}\n${detail}` : message;
    } finally {
        button.disabled = false;
    }
}

function watchSections() {
    const links = new Map([...$('#side').querySelectorAll('a')].map((a) => [a.hash.slice(1), a]));
    const activate = (id) => {
        for (const [key, link] of links) link.classList.toggle('active', key === id);
    };
    const observer = new IntersectionObserver((entries) => {
        const top = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) activate(top.target.id);
    }, { rootMargin: '-80px 0px -60% 0px' });
    for (const id of links.keys()) observer.observe($(`#${id}`));
    activate(location.hash.slice(1) || 'service');
}

async function checkOcrHost() {
    const button = $('#ocrCheck');
    const status = $('#ocrStatus');
    button.disabled = true;
    status.textContent = '';
    const result = await ocrHostStatus();
    status.textContent = t(`ocr_host_${result}`);
    button.disabled = false;
}

async function bindOcrInstall() {
    if (!isMac || isSafari()) return;
    const files = ['install.sh', 'ocr.swift'].map(async (name) => {
        const response = await fetch(chrome.runtime.getURL(`native/macos/${name}`));
        if (!response.ok) throw new Error(name);
        return response.text();
    });
    let installer, source;
    try {
        [installer, source] = await Promise.all(files);
    } catch {
        return;
    }
    const browser = $('#ocrBrowser');
    browser.append(...Object.entries(OCR_BROWSERS).map(([value, label]) => new Option(label, value)));
    browser.value = detectOcrBrowser(navigator.userAgentData?.brands);
    const update = async () => {
        $('#ocrCommand').value = await ocrInstallCommand({ id: chrome.runtime.id, browser: browser.value, installer, source });
    };
    browser.addEventListener('change', update);
    $('#ocrCommand').addEventListener('focus', ({ target }) => target.select());
    $('#ocrCopy').addEventListener('click', () => copyText($('#ocrCommand').value));
    await update();
    $('#ocrInstall').hidden = false;
}

fillSelects();
bindControls();
refresh();
watchSections();

$('#version').textContent = `v${chrome.runtime.getManifest().version}`;
$('#ocrExtensionId').textContent = chrome.runtime.id;
$('#ocrHost').hidden = isSafari();
$('#providerApple').hidden = !isSafari();
if (isSafari()) $('[data-i18n="opt_ocr_help"]').textContent = t('opt_ocr_help_safari');
$('#ocrCheck').addEventListener('click', checkOcrHost);
bindOcrInstall();
if (settings.hoverOcrEnabled) checkOcrHost();

$('#toggleKey').addEventListener('click', () => {
    const input = $('#apiKey');
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    $('#toggleKey').textContent = t(reveal ? 'hide' : 'show');
});

for (const button of document.querySelectorAll('[data-fetch-models]')) {
    button.addEventListener('click', () => fetchModels(button.dataset.fetchModels));
}
for (const radio of document.querySelectorAll('input[name="provider"]')) {
    radio.addEventListener('change', () => {
        if (radio.checked && radio.value === 'ollama') fetchModels('ollamaModels', { silent: true });
    });
}
if (settings.provider === 'ollama') fetchModels('ollamaModels', { silent: true });

$('#testBtn').addEventListener('click', testConnection);

$('#exportBtn').addEventListener('click', async () => {
    await flush();
    const data = await exportData({ includeApiKey: $('#backupKey').checked });
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    h('a', { href: url, download: `translate-ai-backup-${data.exportedAt.slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('#importBtn').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', async ({ target }) => {
    const [file] = target.files;
    target.value = '';
    if (!file) return;
    let data;
    try {
        if (file.size > MAX_BACKUP_BYTES) throw new Error('too large');
        data = JSON.parse(await file.text());
        if (data?.format !== BACKUP_FORMAT) throw new Error('unknown format');
    } catch {
        toast(t('backup_invalid'), 'error');
        return;
    }
    try {
        await flush();
        const { history, bookmarks } = await importData(data);
        toast(t('backup_imported', history, bookmarks));
        setTimeout(() => location.reload(), 1500);
    } catch (error) {
        toast(t('err_generic', error.message), 'error');
    }
});

$('#resetBtn').addEventListener('click', async () => {
    if (!confirm(t('reset_confirm'))) return;
    pending = {};
    await resetSettings();
    location.reload();
});

window.addEventListener('pagehide', flush);
