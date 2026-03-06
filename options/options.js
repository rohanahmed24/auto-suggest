document.addEventListener('DOMContentLoaded', () => {
    const ollamaUrlEl = document.getElementById('ollamaUrl');
    const modelEl = document.getElementById('model');
    const apiKeyEl = document.getElementById('apiKey');
    const modelCloudEl = document.getElementById('modelCloud');
    const saveBtn = document.getElementById('saveBtn');
    const statusEl = document.getElementById('status');
    const providerBtns = document.querySelectorAll('.provider-btn');
    const ollamaFields = document.querySelector('.ollama-fields');
    const apiFields = document.querySelector('.api-fields');
    const testBtn = document.getElementById('testBtn');

    const defaultCloudModels = {
        openai: 'gpt-4o-mini',
        anthropic: 'claude-3-haiku-20240307',
        gemini: 'gemini-1.5-flash',
        groq: 'llama-3.3-70b-versatile',
        mistral: 'mistral-small-latest',
        openrouter: 'openai/gpt-4o-mini',
        together: 'meta-llama/Llama-3.2-3B-Instruct-Turbo',
        deepseek: 'deepseek-chat',
        cohere: 'command-r-plus'
    };

    let currentProvider = 'ollama';

    function updateProviderUI(provider) {
        currentProvider = provider;
        providerBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.provider === provider);
        });
        if (provider === 'ollama') {
            ollamaFields.style.display = 'block';
            apiFields.style.display = 'none';
        } else {
            ollamaFields.style.display = 'none';
            apiFields.style.display = 'block';
        }
    }

    providerBtns.forEach(btn => {
        btn.addEventListener('click', () => updateProviderUI(btn.dataset.provider));
    });

    chrome.storage.local.get(['config'], (result) => {
        const config = result.config || {};
        updateProviderUI(config.provider || 'ollama');
        ollamaUrlEl.value = config.ollamaUrl || 'http://localhost:11434';
        modelEl.value = (config.provider === 'ollama' ? config.model : '') || 'llama3.2';
        apiKeyEl.value = config.apiKey || '';
        modelCloudEl.value = (config.provider !== 'ollama' ? config.model : '') || '';
    });

    function showStatus(message, isError) {
        statusEl.textContent = message;
        statusEl.style.color = isError ? 'rgba(239, 68, 68, 0.95)' : 'rgba(16, 185, 129, 0.95)';
        if (!isError) {
            setTimeout(() => { statusEl.textContent = ''; }, 3200);
        }
    }

    function validateConfig() {
        if (currentProvider === 'ollama') {
            const url = ollamaUrlEl.value.trim();
            if (!url) {
                showStatus('Ollama server URL is required.', true);
                ollamaUrlEl.focus();
                return false;
            }
            try {
                const parsed = new URL(url);
                if (!['http:', 'https:'].includes(parsed.protocol)) {
                    showStatus('Ollama URL must start with http:// or https://', true);
                    ollamaUrlEl.focus();
                    return false;
                }
            } catch {
                showStatus('Invalid Ollama URL format.', true);
                ollamaUrlEl.focus();
                return false;
            }
            if (!modelEl.value.trim()) {
                showStatus('Model name is required.', true);
                modelEl.focus();
                return false;
            }
        } else {
            if (!apiKeyEl.value.trim()) {
                showStatus('API key is required for ' + currentProvider + '.', true);
                apiKeyEl.focus();
                return false;
            }
            if (!modelCloudEl.value.trim()) {
                showStatus('Model name is required.', true);
                modelCloudEl.focus();
                return false;
            }
        }
        return true;
    }

    saveBtn.addEventListener('click', () => {
        if (!validateConfig()) return;

        const isOllama = currentProvider === 'ollama';
        const defaultModel = defaultCloudModels[currentProvider] || 'gpt-4o-mini';
        const newConfig = {
            provider: currentProvider,
            ollamaUrl: ollamaUrlEl.value.trim(),
            model: isOllama
                ? (modelEl.value.trim() || 'llama3.2')
                : (modelCloudEl.value.trim() || defaultModel),
            apiKey: isOllama ? '' : apiKeyEl.value.trim(),
            features: { grammarCheck: true, toneAnalyzer: true, autoComplete: true },
            customTonePrompts: [],
            blacklistURLs: []
        };

        chrome.storage.local.get(['config'], (result) => {
            const merged = Object.assign({}, result.config || {}, newConfig);
            chrome.storage.local.set({ config: merged }, () => {
                showStatus('Saved.', false);
            });
        });
    });

    if (testBtn) {
        testBtn.addEventListener('click', async () => {
            testBtn.disabled = true;
            testBtn.textContent = 'Testing...';
            statusEl.textContent = '';

            const isOllama = currentProvider === 'ollama';
            const url = isOllama
                ? ollamaUrlEl.value.trim().replace(/\/$/, '') + '/api/chat'
                : null;

            if (isOllama) {
                try {
                    const res = await fetch(url, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            model: modelEl.value.trim() || 'llama3.2',
                            messages: [{ role: 'user', content: 'Say hi in one word.' }],
                            stream: false
                        })
                    });
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    const data = await res.json();
                    if (data?.message?.content) {
                        showStatus('Connected. Response: "' + data.message.content.trim().substring(0, 40) + '..."', false);
                    } else {
                        showStatus('Connected but got unexpected response.', true);
                    }
                } catch (err) {
                    showStatus('Connection failed — ' + err.message, true);
                }
            } else {
                showStatus('Save first, then try in any text field.', false);
            }

            testBtn.disabled = false;
            testBtn.textContent = 'Test Connection';
        });
    }
});
