// background/llm-service.js
// Runs as a plain background script (no ES modules) — compatible with Firefox/Zen MV3

const LLMService = {
    SYSTEM_PROMPT: `You are a world-class copyeditor. Analyze the following text for spelling, grammar, punctuation, and clarity issues. You must output ONLY a raw JSON array of objects representing the errors. Do not output markdown, do not output explanations outside the JSON. Format: [{"start": int, "end": int, "type": "typo|grammar|style", "original": "string", "suggestions": ["string"], "description": "string"}]. If there are no errors, output an empty array: []`,

    async getConfig() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['config'], (result) => {
                resolve(result.config || {
                    provider: 'ollama',
                    model: 'llama3.2',
                    ollamaUrl: 'http://localhost:11434'
                });
            });
        });
    },

    _validateCloudConfig(config) {
        if (!config.apiKey || config.apiKey.trim().length === 0) {
            throw new Error('API key not configured. Open Auto Suggest settings to add your ' + (config.provider || 'provider') + ' API key.');
        }
    },

    async analyzeText(text) {
        if (!text || text.trim().length === 0) return [];
        const config = await this.getConfig();
        const provider = config.provider || 'ollama';
        if (provider !== 'ollama') this._validateCloudConfig(config);
        if (provider === 'ollama') return this._callOllama(config, this.SYSTEM_PROMPT, text);
        if (provider === 'openai') return this._callOpenAI(config, this.SYSTEM_PROMPT, text);
        if (provider === 'anthropic') return this._callAnthropic(config, this.SYSTEM_PROMPT, text);
        if (provider === 'gemini') return this._callGemini(config, this.SYSTEM_PROMPT, text);
        if (this._openAICompatibleProviders[provider]) return this._callOpenAICompatible(provider, config, this.SYSTEM_PROMPT, text, true);
        if (provider === 'cohere') return this._callCohere(config, this.SYSTEM_PROMPT, text, true);
        throw new Error('Unknown provider: ' + provider);
    },

    async rewriteText(text, tone) {
        if (!text || text.trim().length === 0) return text;
        const config = await this.getConfig();
        const provider = config.provider || 'ollama';
        if (provider !== 'ollama') this._validateCloudConfig(config);
        const allowedTones = { professional: true, friendly: true, concise: true };
        const safeTone = allowedTones[tone] ? tone : 'professional';
        const tonePrompts = {
            professional: 'Rewrite the following text to sound professional and corporate. Keep the same meaning. Output ONLY the rewritten text, nothing else.',
            friendly: 'Rewrite the following text to sound friendly and casual. Keep the same meaning. Output ONLY the rewritten text, nothing else.',
            concise: 'Rewrite the following text to be more concise and punchy. Remove fluff. Output ONLY the rewritten text, nothing else.'
        };
        const systemPrompt = tonePrompts[safeTone];
        if (provider === 'ollama') return this._callOllamaRaw(config, systemPrompt, text);
        if (provider === 'openai') return this._callOpenAIRaw(config, systemPrompt, text);
        if (provider === 'anthropic') return this._callAnthropicRaw(config, systemPrompt, text);
        if (provider === 'gemini') return this._callGeminiRaw(config, systemPrompt, text);
        if (this._openAICompatibleProviders[provider]) return this._callOpenAICompatible(provider, config, systemPrompt, text, false);
        if (provider === 'cohere') return this._callCohere(config, systemPrompt, text, false);
        throw new Error('Tone rewrite not supported for provider: ' + provider);
    },

    async getAutocomplete(textBeforeCursor) {
        if (!textBeforeCursor || textBeforeCursor.trim().length === 0) return '';
        const config = await this.getConfig();
        const provider = config.provider || 'ollama';
        if (provider !== 'ollama') this._validateCloudConfig(config);
        const systemPrompt = 'You are a writing assistant. Given the text before the cursor, provide a short, helpful completion (1-5 words). Output ONLY the completion text, nothing else. No punctuation at the start.';
        if (provider === 'ollama') return this._callOllamaRaw(config, systemPrompt, textBeforeCursor);
        if (provider === 'openai') return this._callOpenAIRaw(config, systemPrompt, textBeforeCursor);
        if (provider === 'anthropic') return this._callAnthropicRaw(config, systemPrompt, textBeforeCursor);
        if (provider === 'gemini') return this._callGeminiRaw(config, systemPrompt, textBeforeCursor);
        if (this._openAICompatibleProviders[provider]) return this._callOpenAICompatible(provider, config, systemPrompt, textBeforeCursor, false);
        if (provider === 'cohere') return this._callCohere(config, systemPrompt, textBeforeCursor, false);
        return '';
    },

    _openAICompatibleProviders: {
        groq: { url: 'https://api.groq.com/openai/v1/chat/completions', defaultModel: 'llama-3.3-70b-versatile' },
        mistral: { url: 'https://api.mistral.ai/v1/chat/completions', defaultModel: 'mistral-small-latest' },
        openrouter: { url: 'https://openrouter.ai/api/v1/chat/completions', defaultModel: 'openai/gpt-4o-mini' },
        together: { url: 'https://api.together.xyz/v1/chat/completions', defaultModel: 'meta-llama/Llama-3.2-3B-Instruct-Turbo' },
        deepseek: { url: 'https://api.deepseek.com/v1/chat/completions', defaultModel: 'deepseek-chat' }
    },

    // ─── Ollama ───────────────────────────────────────────────────────────
    async _callOllama(config, systemPrompt, text) {
        const base = (config.ollamaUrl || 'http://localhost:11434').replace(/\/$/, '');
        const model = config.model || 'llama3.2';
        const res = await this._fetch(base + '/api/chat', {
            model,
            messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: text }],
            stream: false
        });
        return this._cleanAndParseJSON(res?.message?.content || '');
    },

    async _callOllamaRaw(config, systemPrompt, text) {
        const base = (config.ollamaUrl || 'http://localhost:11434').replace(/\/$/, '');
        const model = config.model || 'llama3.2';
        const res = await this._fetch(base + '/api/chat', {
            model,
            messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: text }],
            stream: false
        });
        return this._cleanRawText(res?.message?.content) || '';
    },

    // ─── OpenAI ───────────────────────────────────────────────────────────
    async _callOpenAI(config, systemPrompt, text) {
        const data = await this._fetch('https://api.openai.com/v1/chat/completions', {
            model: config.model || 'gpt-4o-mini',
            messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: text }],
            temperature: 0.1
        }, { Authorization: 'Bearer ' + config.apiKey });
        return this._cleanAndParseJSON(data?.choices?.[0]?.message?.content || '');
    },

    async _callOpenAIRaw(config, systemPrompt, text) {
        const data = await this._fetch('https://api.openai.com/v1/chat/completions', {
            model: config.model || 'gpt-4o-mini',
            messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: text }]
        }, { Authorization: 'Bearer ' + config.apiKey });
        return this._cleanRawText(data?.choices?.[0]?.message?.content) || '';
    },

    // ─── Anthropic ────────────────────────────────────────────────────────
    async _callAnthropic(config, systemPrompt, text) {
        const data = await this._fetch('https://api.anthropic.com/v1/messages', {
            model: config.model || 'claude-3-haiku-20240307',
            system: systemPrompt,
            messages: [{ role: 'user', content: text }],
            max_tokens: 1024
        }, { 'x-api-key': config.apiKey, 'anthropic-version': '2023-06-01' });
        return this._cleanAndParseJSON(data?.content?.[0]?.text || '');
    },

    async _callAnthropicRaw(config, systemPrompt, text) {
        const data = await this._fetch('https://api.anthropic.com/v1/messages', {
            model: config.model || 'claude-3-haiku-20240307',
            system: systemPrompt,
            messages: [{ role: 'user', content: text }],
            max_tokens: 1024
        }, { 'x-api-key': config.apiKey, 'anthropic-version': '2023-06-01' });
        return this._cleanRawText(data?.content?.[0]?.text) || '';
    },

    // ─── Gemini ───────────────────────────────────────────────────────────
    async _callGemini(config, systemPrompt, text) {
        const model = config.model || 'gemini-1.5-flash';
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + config.apiKey;
        const data = await this._fetch(url, {
            contents: [{ parts: [{ text: systemPrompt + '\n\n' + text }] }]
        });
        return this._cleanAndParseJSON(data?.candidates?.[0]?.content?.parts?.[0]?.text || '');
    },

    async _callGeminiRaw(config, systemPrompt, text) {
        const model = config.model || 'gemini-1.5-flash';
        const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + config.apiKey;
        const data = await this._fetch(url, {
            contents: [{ parts: [{ text: systemPrompt + '\n\n' + text }] }]
        });
        return this._cleanRawText(data?.candidates?.[0]?.content?.parts?.[0]?.text) || '';
    },

    // ─── OpenAI-compatible (Groq, Mistral, OpenRouter, Together, DeepSeek) ─
    async _callOpenAICompatible(providerKey, config, systemPrompt, text, parseJSON) {
        const info = this._openAICompatibleProviders[providerKey];
        if (!info) throw new Error('Unknown provider: ' + providerKey);
        const model = config.model || info.defaultModel;
        const data = await this._fetch(info.url, {
            model,
            messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: text }],
            temperature: 0.1
        }, { Authorization: 'Bearer ' + config.apiKey });
        const content = data?.choices?.[0]?.message?.content || '';
        return parseJSON ? this._cleanAndParseJSON(content) : this._cleanRawText(content) || '';
    },

    // ─── Cohere ───────────────────────────────────────────────────────────
    async _callCohere(config, systemPrompt, text, parseJSON) {
        const model = config.model || 'command-r-plus';
        const data = await this._fetch('https://api.cohere.ai/v1/chat', {
            model,
            message: text,
            preamble: systemPrompt
        }, { Authorization: 'Bearer ' + config.apiKey });
        const content = data?.text || data?.reply || (data?.message && (typeof data.message === 'string' ? data.message : data.message.content?.[0]?.text)) || '';
        return parseJSON ? this._cleanAndParseJSON(content) : this._cleanRawText(content) || '';
    },

    // ─── Helpers ──────────────────────────────────────────────────────────
    _cleanAndParseJSON(content) {
        try {
            if (!content) return [];
            const start = content.indexOf('[');
            const end = content.lastIndexOf(']');
            if (start !== -1 && end !== -1 && end > start) {
                content = content.substring(start, end + 1);
            }
            content = content.replace(/```json/g, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(content);
            if (!Array.isArray(parsed)) return [];
            return parsed.filter(item =>
                typeof item.start === 'number' &&
                typeof item.end === 'number' &&
                item.start < item.end
            );
        } catch (e) {
            console.error('Auto Suggest: JSON parse error.', e.message);
            return [];
        }
    },

    _cleanRawText(text) {
        if (!text) return '';
        return text.replace(/```[a-z]*\n?/g, '').replace(/```/g, '').trim();
    },

    // ─── Shared fetch helper ──────────────────────────────────────────────
    async _fetch(url, body, extraHeaders) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        try {
            const headers = Object.assign(
                { 'Content-Type': 'application/json' },
                extraHeaders || {}
            );
            const res = await fetch(url, {
                method: 'POST',
                headers,
                body: JSON.stringify(body),
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            if (!res.ok) {
                if (res.status === 401) throw new Error('Invalid API key. Check your settings.');
                if (res.status === 429) throw new Error('Rate limit exceeded. Try again in a moment.');
                if (res.status === 404) throw new Error('Model not found. Check your model name.');
                const errorBody = await res.text().catch(() => '');
                throw new Error('API error ' + res.status + (errorBody ? ': ' + errorBody.substring(0, 200) : ''));
            }
            const json = await res.json().catch(() => null);
            if (!json) throw new Error('Invalid response from provider. Expected JSON.');
            return json;
        } catch (err) {
            clearTimeout(timeoutId);
            if (err.name === 'AbortError') {
                throw new Error('Request timed out. Check your connection and provider URL.');
            }
            throw err;
        }
    }
};

self.LLMService = LLMService;
