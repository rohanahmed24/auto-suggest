// background/worker.js
// Runs as a plain background script — compatible with Firefox/Zen MV3
// LLMService is loaded as a global from llm-service.js (declared in manifest.json)

chrome.runtime.onInstalled.addListener(() => {
    chrome.storage.local.get(['config'], (result) => {
        if (!result.config) {
            chrome.storage.local.set({
                config: {
                    apiKey: '',
                    provider: 'ollama',
                    model: 'llama3.2',
                    ollamaUrl: 'http://localhost:11434',
                    features: {
                        grammarCheck: true,
                        toneAnalyzer: true,
                        autoComplete: true
                    },
                    customTonePrompts: [],
                    blacklistURLs: []
                }
            });
        }
    });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (typeof LLMService === 'undefined') {
        sendResponse({ type: 'ERROR', id: request.id, message: 'Extension is still loading. Please try again.' });
        return true;
    }

    if (request.type === 'INIT') {
        sendResponse({ status: 'ok' });

    } else if (request.type === 'ANALYZE_REQUEST') {
        LLMService.analyzeText(request.text)
            .then(results => {
                sendResponse({ type: 'ANALYZE_RESPONSE', id: request.id, results });
            })
            .catch(err => {
                sendResponse({ type: 'ERROR', id: request.id, message: err.message });
            });
        return true;

    } else if (request.type === 'REWRITE_REQUEST') {
        LLMService.rewriteText(request.text, request.tone)
            .then(generatedText => {
                sendResponse({ type: 'REWRITE_RESPONSE', id: request.id, generatedText });
            })
            .catch(err => {
                sendResponse({ type: 'ERROR', id: request.id, message: err.message });
            });
        return true;

    } else if (request.type === 'AUTOCOMPLETE_REQUEST') {
        LLMService.getAutocomplete(request.text)
            .then(suggestion => {
                sendResponse({ type: 'AUTOCOMPLETE_RESPONSE', id: request.id, suggestion });
            })
            .catch(err => {
                sendResponse({ type: 'ERROR', id: request.id, message: err.message });
            });
        return true;

    } else {
        sendResponse({ type: 'ERROR', id: request.id, message: 'Unknown request type: ' + request.type });
    }
    return true;
});
