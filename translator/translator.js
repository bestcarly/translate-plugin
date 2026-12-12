import { boot } from '../shared/boot.js';
import { getSettings, setSettings, llmConfig, isConfigured, defaultTargetLanguage } from '../shared/settings.js';
import { t, uiLocale } from '../shared/i18n.js';
import { translate, LLMError } from '../shared/llm.js';
import { describeError } from '../shared/errors.js';
import { detectLanguage, promptName } from '../shared/languages.js';
import { addHistory, findCached } from '../shared/history.js';
import { $, bindLanguagePicker, copyText, toast } from '../shared/dom.js';

const settings = await boot({ page: 'translator', titleKey: 'nav_translator' });
const isMac = /mac/i.test(navigator.userAgentData?.platform || navigator.platform);

const source = $('#source');
const output = $('#output');
const info = $('#info');
const runLabel = $('#runLabel');
let controller = null;

const fromPicker = bindLanguagePicker($('#from'), $('#fromCustom'), {
    value: settings.translatorSourceLanguage,
    allowAuto: true,
    onChange: (value) => setSettings({ translatorSourceLanguage: value })
});
const toPicker = bindLanguagePicker($('#to'), $('#toCustom'), {
    value: settings.translatorTargetLanguage,
    onChange: (value) => setSettings({ translatorTargetLanguage: value })
});

function setBusy(busy) {
    runLabel.textContent = t(busy ? 'stop' : 'translate');
    $('#shortcut').hidden = busy;
    output.classList.toggle('busy', busy);
}

function updateCount() {
    $('#count').textContent = source.value.length ? t('char_count', source.value.length) : '';
}

function showError(error) {
    const { code, message, detail } = describeError(error);
    if (code === 'aborted') return;
    output.classList.add('error');
    output.textContent = detail ? `${message}\n${detail}` : message;
    $('#openSettings').hidden = false;
}

async function run() {
    if (controller) {
        controller.abort();
        return;
    }
    const text = source.value.trim();
    const from = fromPicker.get() || 'auto';
    const to = toPicker.get();
    if (!text || !to) {
        (text ? $('#toCustom') : source).focus();
        return;
    }

    controller = new AbortController();
    setBusy(true);
    output.classList.remove('error');
    output.textContent = '';
    info.textContent = '';
    $('#openSettings').hidden = true;

    try {
        const cached = await findCached(text, to, from);
        if (cached) {
            output.textContent = cached.translation;
            info.textContent = t('from_history');
            return;
        }
        const current = await getSettings();
        if (!isConfigured(current)) throw new LLMError('not_configured');
        const translation = await translate(
            llmConfig(current),
            { text, to: promptName(to), from: from === 'auto' ? null : promptName(from), source: from, target: to },
            { signal: controller.signal, onText: (partial) => { output.textContent = partial; } }
        );
        output.textContent = translation;
        if (current.historyEnabled) {
            const detected = from === 'auto' ? await detectLanguage(text) : from;
            await addHistory({ original: text, translation, from: detected || 'auto', to, source: 'translator' });
        }
    } catch (error) {
        showError(error);
    } finally {
        controller = null;
        setBusy(false);
    }
}

async function swap() {
    const from = fromPicker.get();
    const to = toPicker.get();
    let next = from === 'auto' ? await detectLanguage(source.value) : from;
    if (next === 'zh') next = to === 'zh-CN' ? 'zh-TW' : 'zh-CN';
    if (!next || next === to) next = to === 'en' ? defaultTargetLanguage(uiLocale()) : 'en';
    if (next === to) next = to === 'en' ? 'zh-CN' : 'en';

    fromPicker.set(to);
    toPicker.set(next);
    setSettings({ translatorSourceLanguage: to, translatorTargetLanguage: next });

    if (output.textContent && !output.classList.contains('error')) {
        source.value = output.textContent;
        output.textContent = '';
        info.textContent = '';
        updateCount();
    }
}

output.dataset.placeholder = t('translator_output_placeholder');
$('#shortcut').textContent = isMac ? '\u2318\u21b5' : 'Ctrl \u21b5';
setBusy(false);
updateCount();

$('#run').addEventListener('click', run);
$('#swap').addEventListener('click', swap);
source.addEventListener('input', updateCount);
source.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        if (!controller) run();
    }
});

$('#clear').addEventListener('click', () => {
    controller?.abort();
    source.value = '';
    output.textContent = '';
    output.classList.remove('error');
    info.textContent = '';
    $('#openSettings').hidden = true;
    updateCount();
    source.focus();
});

$('#paste').addEventListener('click', async () => {
    try {
        source.value = await navigator.clipboard.readText();
        updateCount();
        source.focus();
    } catch {
        toast(t('paste_failed'), 'error');
    }
});

$('#copy').addEventListener('click', () => {
    if (output.textContent && !output.classList.contains('error')) copyText(output.textContent);
});

$('#openSettings').addEventListener('click', () => chrome.runtime.openOptionsPage());

const { pendingText } = await chrome.storage.session.get('pendingText');
if (pendingText) {
    await chrome.storage.session.remove('pendingText');
    source.value = pendingText;
    updateCount();
    run();
} else {
    source.focus();
}
