import { boot } from '../shared/boot.js';
import { setSettings, llmConfig, isConfigured } from '../shared/settings.js';
import { normalizeEndpoint } from '../shared/llm.js';
import { t, uiLocale } from '../shared/i18n.js';
import { LANGUAGES, isPreset, languageLabel } from '../shared/languages.js';
import { $ } from '../shared/dom.js';

const CUSTOM = '__custom__';
const settings = await boot({ topbar: false });

const open = (path) => {
    chrome.tabs.create({ url: chrome.runtime.getURL(path) });
    window.close();
};

let windowId;
let activeTabId = '';
chrome.windows.getCurrent().then((win) => {
    windowId = win.id;
});
chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
    activeTabId = tab?.id ?? '';
});

async function renderStatus() {
    const status = $('#status');
    const config = llmConfig(settings);
    const configured = isConfigured(settings);
    $('#setup').hidden = configured;
    if (!configured) {
        status.dataset.state = 'warn';
        status.textContent = t('status_unconfigured');
        return;
    }
    status.dataset.state = 'ready';
    status.textContent = `${config.model} · ${t('status_ready')}`;
    if (config.provider !== 'ollama') return;
    try {
        const response = await fetch(`${normalizeEndpoint(config.endpoint, 'ollama')}/api/tags`, {
            signal: AbortSignal.timeout(1500)
        });
        if (!response.ok) throw new Error(String(response.status));
    } catch {
        status.dataset.state = 'error';
        status.textContent = t('status_ollama_down');
    }
}

function renderTarget() {
    const select = $('#pageTarget');
    const current = settings.pageTargetLanguage;
    for (const code of LANGUAGES) select.append(new Option(languageLabel(code, uiLocale()), code));
    if (!isPreset(current)) select.append(new Option(current, current));
    select.append(new Option(t('lang_custom'), CUSTOM));
    select.value = current;
    select.addEventListener('change', () => {
        if (select.value === CUSTOM) open('options/options.html#page');
        else setSettings({ pageTargetLanguage: select.value });
    });
}

for (const key of ['selectionEnabled', 'hoverEnabled']) {
    const input = $(`#${key}`);
    input.checked = settings[key];
    input.addEventListener('change', () => setSettings({ [key]: input.checked }));
}

for (const button of document.querySelectorAll('[data-open]')) {
    button.addEventListener('click', () => open(button.dataset.open));
}

$('#cookiesBtn').addEventListener('click', async () => {
    try {
        await chrome.sidePanel.open({ windowId });
        window.close();
    } catch {
        open(`cookies/cookies.html?tabId=${activeTabId}`);
    }
});

$('#setupBtn').addEventListener('click', () => open('options/options.html#service'));
$('#settingsBtn').addEventListener('click', () => open('options/options.html'));

$('#bookmarkBtn').addEventListener('click', async () => {
    const button = $('#bookmarkBtn');
    button.disabled = true;
    button.textContent = t('bookmark_saving');
    const result = await chrome.runtime.sendMessage({ type: 'bookmark:add' }).catch(() => null);
    button.textContent = t(`bookmark_${result?.status || 'failed'}`);
    setTimeout(() => {
        button.textContent = t('popup_bookmark');
        button.disabled = false;
    }, 1800);
});

renderTarget();
renderStatus();
