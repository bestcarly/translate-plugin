import { t } from './i18n.js';
import { LLMError } from './llm.js';

const KEYS = {
    not_configured: 'err_not_configured',
    auth: 'err_auth',
    network: 'err_network',
    timeout: 'err_timeout',
    ollama_origin: 'err_ollama_origin',
    not_found: 'err_not_found',
    rate_limit: 'err_rate_limit',
    empty: 'err_empty',
    aborted: 'err_aborted',
    apple_language: 'err_apple_language',
    apple_os: 'err_apple_os'
};

export function describeError(error) {
    const code = error instanceof LLMError ? error.code : 'unknown';
    const detail = error?.detail || (code === 'unknown' ? error?.message : '') || '';
    const message = KEYS[code] ? t(KEYS[code]) : t('err_generic', detail || '?');
    return { code, message, detail: KEYS[code] ? detail : '' };
}
