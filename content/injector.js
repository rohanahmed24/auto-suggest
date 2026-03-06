// content/injector.js

(function () {
    if (window.__AutoSuggestInitialized) return;
    window.__AutoSuggestInitialized = true;

    window.AutoSuggest = window.AutoSuggest || {};

    // Extension initialized
    chrome.runtime.sendMessage({ type: 'INIT', url: window.location.href }).catch(() => {});

    let activeInput = null;
    let shadowRoot = null;
    let fabContainer = null;
    let fabInner = null;
    let fabMenu = null;
    let resizeObserver = null;
    let ghostTextElement = null;
    let currentGhostSuggestion = null;
    let autocompleteTimer = null;

    // --- 1. Shadow DOM Injection ---
    function injectShadowDOM() {
        try {
            const hostElement = document.createElement('div');
            hostElement.id = 'auto-suggest-extension-root';
            hostElement.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2147483647;';
            document.body.appendChild(hostElement);

            shadowRoot = hostElement.attachShadow({ mode: 'closed' });
            window.AutoSuggest._shadowRoot = shadowRoot;

            const style = document.createElement('style');
            style.textContent = `
                :host {
                    --as-brand-primary: #6366f1;
                    --as-brand-hover: #4f46e5;
                    --as-font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                    --as-color-typo: #ef4444;
                    --as-color-grammar: #3b82f6;
                    --as-color-style: #10b981;
                    --as-glass-bg: rgba(255,255,255,0.14);
                    --as-glass-border: rgba(255,255,255,0.22);
                    --as-glass-shadow: 0 8px 32px rgba(0,0,0,0.12), 0 2px 8px rgba(0,0,0,0.08);
                    --as-ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1);
                    --as-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
                }
                .as-fab-container {
                    position: absolute;
                    display: none;
                    pointer-events: none;
                    z-index: 2147483647;
                }
                .as-fab {
                    position: relative;
                    width: 40px;
                    height: 40px;
                    background: linear-gradient(135deg, rgba(99,102,241,0.28) 0%, rgba(168,85,247,0.22) 100%);
                    backdrop-filter: blur(20px);
                    -webkit-backdrop-filter: blur(20px);
                    border-radius: 14px;
                    box-shadow: var(--as-glass-shadow), inset 0 1px 0 var(--as-glass-border);
                    border: 1px solid var(--as-glass-border);
                    display: none;
                    align-items: center;
                    justify-content: center;
                    color: #fff;
                    font-family: var(--as-font-family);
                    font-weight: 600;
                    font-size: 15px;
                    letter-spacing: 0.02em;
                    cursor: pointer;
                    pointer-events: auto;
                    transition: transform 0.4s var(--as-ease-out-expo), opacity 0.4s var(--as-ease-out-expo),
                        box-shadow 0.35s var(--as-ease-out-expo), background 0.3s ease;
                    transform: scale(0.85) translateY(6px);
                    opacity: 0;
                    user-select: none;
                }
                .as-fab::before {
                    content: '';
                    position: absolute;
                    inset: 0;
                    border-radius: 14px;
                    padding: 1px;
                    background: linear-gradient(135deg, rgba(255,255,255,0.4) 0%, rgba(255,255,255,0.05) 50%);
                    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
                    mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
                    -webkit-mask-composite: xor;
                    mask-composite: exclude;
                    pointer-events: none;
                }
                .as-fab:hover {
                    transform: scale(1.02) translateY(-1px);
                    box-shadow: 0 12px 40px rgba(99,102,241,0.25), 0 4px 12px rgba(0,0,0,0.1), inset 0 1px 0 var(--as-glass-border);
                    background: linear-gradient(135deg, rgba(99,102,241,0.38) 0%, rgba(168,85,247,0.32) 100%);
                }
                .as-fab.visible {
                    display: flex;
                    transform: scale(1) translateY(0);
                    opacity: 1;
                    animation: as-fab-enter 0.5s var(--as-ease-spring) forwards;
                }
                @keyframes as-fab-enter {
                    0% { transform: scale(0.85) translateY(6px); opacity: 0; }
                    100% { transform: scale(1) translateY(0); opacity: 1; }
                }
                .as-fab.loading {
                    animation: as-glow 2s ease-in-out infinite;
                }
                @keyframes as-glow {
                    0%, 100% { box-shadow: var(--as-glass-shadow), inset 0 1px 0 var(--as-glass-border); }
                    50% { box-shadow: 0 8px 36px rgba(99,102,241,0.35), 0 2px 12px rgba(0,0,0,0.1), inset 0 1px 0 var(--as-glass-border); }
                }
                .as-fab-menu {
                    position: absolute;
                    bottom: 52px;
                    right: 0;
                    background: var(--as-glass-bg);
                    backdrop-filter: blur(24px);
                    -webkit-backdrop-filter: blur(24px);
                    border-radius: 16px;
                    box-shadow: var(--as-glass-shadow), inset 0 1px 0 var(--as-glass-border);
                    border: 1px solid var(--as-glass-border);
                    display: none;
                    flex-direction: column;
                    overflow: hidden;
                    pointer-events: auto;
                    min-width: 200px;
                    padding: 6px;
                }
                .as-fab-menu.visible {
                    display: flex;
                    animation: as-menu-enter 0.4s var(--as-ease-spring) forwards;
                }
                @keyframes as-menu-enter {
                    from { opacity: 0; transform: translateY(12px) scale(0.96); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }
                .as-fab-menu .as-menu-label {
                    padding: 8px 14px 6px;
                    font-size: 10px;
                    font-weight: 600;
                    letter-spacing: 0.12em;
                    text-transform: uppercase;
                    color: rgba(255,255,255,0.5);
                }
                .as-fab-menu button {
                    background: transparent;
                    border: none;
                    padding: 12px 14px;
                    text-align: left;
                    cursor: pointer;
                    font-family: var(--as-font-family);
                    font-size: 13px;
                    font-weight: 500;
                    letter-spacing: 0.02em;
                    border-radius: 10px;
                    color: rgba(255,255,255,0.95);
                    transition: background 0.25s var(--as-ease-out-expo), color 0.2s ease, transform 0.2s var(--as-ease-out-expo);
                    display: flex;
                    align-items: center;
                    gap: 10px;
                }
                .as-fab-menu button:hover {
                    background: rgba(255,255,255,0.12);
                    color: #fff;
                    transform: translateX(2px);
                }
                .as-fab-menu button:disabled {
                    opacity: 0.5;
                    cursor: wait;
                    transform: none;
                }
                .as-ghost-text {
                    position: absolute;
                    pointer-events: none;
                    color: rgba(255,255,255,0.45);
                    overflow: hidden;
                    white-space: pre-wrap;
                    letter-spacing: 0.01em;
                }
                @media (prefers-color-scheme: light) {
                    :host {
                        --as-glass-bg: rgba(255,255,255,0.72);
                        --as-glass-border: rgba(255,255,255,0.85);
                        --as-glass-shadow: 0 8px 32px rgba(0,0,0,0.08), 0 2px 8px rgba(0,0,0,0.04);
                    }
                    .as-fab { color: #334155; }
                    .as-fab-menu .as-menu-label { color: rgba(0,0,0,0.45); }
                    .as-fab-menu button { color: #1e293b; }
                    .as-fab-menu button:hover { background: rgba(0,0,0,0.06); color: #0f172a; }
                    .as-ghost-text { color: rgba(0,0,0,0.35); }
                }
            `;
            shadowRoot.appendChild(style);

            fabContainer = document.createElement('div');
            fabContainer.className = 'as-fab-container';
            shadowRoot.appendChild(fabContainer);

            fabInner = document.createElement('div');
            fabInner.className = 'as-fab';
            fabInner.textContent = 'A';
            fabInner.setAttribute('aria-label', 'Refine tone');
            fabInner.addEventListener('click', (e) => {
                e.stopPropagation();
                fabMenu.classList.toggle('visible');
            });
            fabContainer.appendChild(fabInner);

            fabMenu = document.createElement('div');
            fabMenu.className = 'as-fab-menu';
            const menuLabel = document.createElement('div');
            menuLabel.className = 'as-menu-label';
            menuLabel.textContent = 'Refine tone';
            fabMenu.appendChild(menuLabel);
            [
                { tone: 'professional', label: 'Professional' },
                { tone: 'friendly', label: 'Warm & casual' },
                { tone: 'concise', label: 'Concise' }
            ].forEach(t => {
                const btn = document.createElement('button');
                btn.className = 'as-tone-btn';
                btn.dataset.tone = t.tone;
                btn.textContent = t.label;
                fabMenu.appendChild(btn);
            });
            fabMenu.addEventListener('click', handleToneRewrite);
            fabContainer.appendChild(fabMenu);
        } catch (err) {
            console.error('Auto Suggest: Failed to inject Shadow DOM', err instanceof Error ? err.message : 'Unknown error');
        }
    }

    // --- Tone Rewrite Handler ---
    function handleToneRewrite(e) {
        const btn = e.target.closest('.as-tone-btn');
        if (!btn || btn.disabled) return;

        const tone = btn.dataset.tone;
        if (!activeInput || !tone) return;

        fabMenu.classList.remove('visible');
        const extractor = window.AutoSuggest.TextExtractor;
        if (!extractor) return;

        const textObj = extractor.currentExtraction || extractor.extractData(activeInput);
        if (!textObj?.text?.trim()) return;

        const buttons = fabMenu.querySelectorAll('button');
        buttons.forEach(b => { b.disabled = true; });
        fabInner.classList.add('loading');

        chrome.runtime.sendMessage(
            { type: 'REWRITE_REQUEST', id: Date.now().toString(), text: textObj.text, tone },
            (response) => {
                fabInner.classList.remove('loading');
                buttons.forEach(b => { b.disabled = false; });
                if (chrome.runtime.lastError) {
                    console.error('Auto Suggest: Rewrite failed —', chrome.runtime.lastError?.message || 'Unknown');
                    return;
                }
                if (response?.generatedText) {
                    replaceFullValue(activeInput, response.generatedText);
                }
            }
        );
    }

    // --- SPA-safe full value replacement ---
    function replaceFullValue(inputEl, newText) {
        if (!inputEl || !newText) return;
        try {
            if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
                const proto = inputEl.tagName === 'TEXTAREA'
                    ? HTMLTextAreaElement.prototype
                    : HTMLInputElement.prototype;
                const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                if (setter) {
                    setter.call(inputEl, newText);
                } else {
                    inputEl.value = newText;
                }
            } else if (inputEl.isContentEditable) {
                inputEl.textContent = newText;
            }
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (err) {
            console.error('Auto Suggest: replaceFullValue error', err instanceof Error ? err.message : 'Unknown');
        }
    }

    // --- 2. Input Identification ---
    function isValidInput(element) {
        if (!element) return false;
        if (element.type === 'password' || element.getAttribute('autocomplete') === 'cc-number') return false;
        if (element.closest?.('#auto-suggest-extension-root')) return false;
        const tag = element.tagName?.toUpperCase();
        return (
            tag === 'TEXTAREA' ||
            (tag === 'INPUT' && ['text', 'email', 'search', 'url'].includes(element.type)) ||
            element.isContentEditable
        );
    }

    // --- 3. FAB Positioning ---
    function positionFAB() {
        if (!activeInput || !fabContainer) return;
        const rect = activeInput.getBoundingClientRect();
        fabContainer.style.top = (rect.bottom + window.scrollY - 44) + 'px';
        fabContainer.style.left = (rect.right + window.scrollX - 44) + 'px';
    }

    function showFAB(inputEl) {
        activeInput = inputEl;
        if (!fabContainer || !fabInner) return;
        positionFAB();
        fabContainer.style.display = 'block';
        fabInner.classList.add('visible');

        if (!resizeObserver) {
            resizeObserver = new ResizeObserver(() => requestAnimationFrame(positionFAB));
        }
        resizeObserver.observe(activeInput);
        window.addEventListener('scroll', positionFAB, { passive: true });
        activeInput.addEventListener('scroll', positionFAB, { passive: true });
    }

    function hideFAB() {
        if (fabContainer) {
            fabInner?.classList.remove('visible');
            fabInner?.classList.remove('loading');
            fabContainer.style.display = 'none';
            fabMenu?.classList.remove('visible');
        }
        if (activeInput && resizeObserver) {
            resizeObserver.unobserve(activeInput);
        }
        window.removeEventListener('scroll', positionFAB);
        if (activeInput) {
            activeInput.removeEventListener('scroll', positionFAB);
        }
        activeInput = null;
    }

    // --- 4. Ghost Text ---
    function renderGhostText(suggestion) {
        if (!activeInput || !suggestion || !shadowRoot) return;
        removeGhostText();

        if (activeInput.tagName !== 'TEXTAREA' && activeInput.tagName !== 'INPUT') return;

        try {
            const rect = activeInput.getBoundingClientRect();
            const cs = window.getComputedStyle(activeInput);

            ghostTextElement = document.createElement('div');
            ghostTextElement.className = 'as-ghost-text';

            ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight',
                'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
                'textAlign', 'textIndent', 'wordSpacing', 'wordWrap',
                'boxSizing', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'
            ].forEach(p => { ghostTextElement.style[p] = cs[p]; });

            ghostTextElement.style.top = (rect.top + window.scrollY) + 'px';
            ghostTextElement.style.left = (rect.left + window.scrollX) + 'px';
            ghostTextElement.style.width = rect.width + 'px';
            ghostTextElement.style.height = rect.height + 'px';
            ghostTextElement.style.borderStyle = 'solid';
            ghostTextElement.style.borderColor = 'transparent';

            const textToCursor = activeInput.value.substring(0, activeInput.selectionStart);
            const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
            /* User content (textToCursor, suggestion) is escaped via esc() before innerHTML. */
            ghostTextElement.innerHTML =
                '<span style="color:transparent;">' + esc(textToCursor) + '</span>' + esc(suggestion);

            currentGhostSuggestion = suggestion;
            shadowRoot.appendChild(ghostTextElement);
        } catch (err) {
            console.error('Auto Suggest: Ghost text render error', err instanceof Error ? err.message : 'Unknown');
        }
    }

    function removeGhostText() {
        if (ghostTextElement) {
            ghostTextElement.remove();
            ghostTextElement = null;
        }
        currentGhostSuggestion = null;
    }

    // --- 5. Event Delegation ---
    document.addEventListener('focusin', (e) => {
        if (isValidInput(e.target)) showFAB(e.target);
    });

    document.addEventListener('focusout', () => {
        setTimeout(() => {
            const focused = document.activeElement;
            if (!focused || !isValidInput(focused)) {
                hideFAB();
                removeGhostText();
                window.AutoSuggest.UI?.hidePopover();
            }
        }, 200);
    });

    document.addEventListener('keydown', (e) => {
        if (currentGhostSuggestion && e.key === 'Tab') {
            e.preventDefault();
            if (activeInput) {
                const start = activeInput.selectionStart;
                const val = activeInput.value;
                const newVal = val.substring(0, start) + currentGhostSuggestion + val.substring(activeInput.selectionEnd);

                const proto = activeInput.tagName === 'TEXTAREA'
                    ? HTMLTextAreaElement.prototype
                    : HTMLInputElement.prototype;
                const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                if (setter) setter.call(activeInput, newVal);
                else activeInput.value = newVal;

                activeInput.selectionStart = activeInput.selectionEnd = start + currentGhostSuggestion.length;
                activeInput.dispatchEvent(new Event('input', { bubbles: true }));
            }
            removeGhostText();
        } else if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
            removeGhostText();
        }
    });

    document.addEventListener('click', () => {
        fabMenu?.classList.remove('visible');
    });

    document.addEventListener('input', (e) => {
        if (!activeInput || e.target !== activeInput) return;

        window.AutoSuggest.TextExtractor?.debounceAnalysis(activeInput);
        window.AutoSuggest.UI?.hidePopover();
        removeGhostText();

        if (autocompleteTimer) clearTimeout(autocompleteTimer);
        const val = activeInput.value ?? activeInput.innerText ?? '';
        if (val.length > 5 && val.endsWith(' ')) {
            autocompleteTimer = setTimeout(() => {
                if (!activeInput) return;
                const textBefore = (activeInput.tagName === 'TEXTAREA' || activeInput.tagName === 'INPUT')
                    ? activeInput.value.substring(0, activeInput.selectionStart)
                    : activeInput.innerText;

                chrome.runtime.sendMessage(
                    { type: 'AUTOCOMPLETE_REQUEST', id: Date.now().toString(), text: textBefore },
                    (response) => {
                        if (chrome.runtime.lastError) return;
                        if (response?.suggestion?.trim()) {
                            renderGhostText(response.suggestion.trim());
                        }
                    }
                );
            }, 800);
        }
    });

    // --- 6. MutationObserver for SPA dynamic inputs ---
    function setupMutationObserver() {
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                for (const node of mutation.addedNodes) {
                    if (node.nodeType !== Node.ELEMENT_NODE) continue;
                    if (node.id === 'auto-suggest-extension-root') continue;

                    if (isValidInput(node) && document.activeElement === node) {
                        showFAB(node);
                    }
                    const inputs = node.querySelectorAll?.(
                        'textarea, input[type="text"], input[type="email"], input[type="search"], [contenteditable="true"]'
                    );
                    inputs?.forEach(input => {
                        if (isValidInput(input) && document.activeElement === input) {
                            showFAB(input);
                        }
                    });
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    // --- Init ---
    function init() {
        injectShadowDOM();
        setupMutationObserver();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
