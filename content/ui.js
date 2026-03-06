// content/ui.js

window.AutoSuggest = window.AutoSuggest || {};

(function () {
    let hideTimer = null;

    const UI = {
        popover: null,
        currentSuggestion: null,

        init() {},

        createPopover() {
            if (this.popover) return;

            const sr = window.AutoSuggest._shadowRoot;
            if (!sr) return;

            this.popover = document.createElement('div');
            this.popover.className = 'as-popover';

            const style = document.createElement('style');
            style.textContent = `
                .as-popover {
                    --as-popover-glass: rgba(255,255,255,0.12);
                    --as-popover-border: rgba(255,255,255,0.18);
                    --as-popover-shadow: 0 12px 40px rgba(0,0,0,0.18), 0 4px 16px rgba(0,0,0,0.1);
                    position: absolute;
                    width: 300px;
                    background: var(--as-popover-glass);
                    backdrop-filter: blur(24px);
                    -webkit-backdrop-filter: blur(24px);
                    border: 1px solid var(--as-popover-border);
                    border-radius: 14px;
                    box-shadow: var(--as-popover-shadow), inset 0 1px 0 rgba(255,255,255,0.08);
                    font-family: var(--as-font-family);
                    color: rgba(255,255,255,0.95);
                    display: none;
                    flex-direction: column;
                    z-index: 2147483647;
                    overflow: hidden;
                    transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.35s cubic-bezier(0.16, 1, 0.3, 1);
                    transform: scale(0.94) translateY(-4px);
                    opacity: 0;
                    pointer-events: auto;
                }
                .as-popover.visible {
                    display: flex;
                    transform: scale(1) translateY(0);
                    opacity: 1;
                }
                .as-popover-header {
                    padding: 12px 16px;
                    font-weight: 600;
                    font-size: 11px;
                    letter-spacing: 0.1em;
                    text-transform: uppercase;
                    border-bottom: 1px solid rgba(255,255,255,0.08);
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                .as-popover-body {
                    padding: 16px;
                    font-size: 14px;
                    letter-spacing: 0.01em;
                }
                .as-original {
                    text-decoration: line-through;
                    color: rgba(255,255,255,0.5);
                    margin-bottom: 10px;
                    font-size: 13px;
                }
                .as-suggestion {
                    font-weight: 600;
                    color: rgba(255,255,255,0.98);
                    margin-bottom: 12px;
                    font-size: 14px;
                }
                .as-desc {
                    font-size: 12px;
                    color: rgba(255,255,255,0.55);
                    margin-bottom: 14px;
                    line-height: 1.55;
                }
                .as-accept-btn {
                    width: 100%;
                    padding: 10px 14px;
                    background: rgba(255,255,255,0.14);
                    color: #fff;
                    border: 1px solid rgba(255,255,255,0.2);
                    border-radius: 10px;
                    cursor: pointer;
                    font-weight: 600;
                    font-size: 12px;
                    letter-spacing: 0.04em;
                    font-family: var(--as-font-family);
                    transition: background 0.3s cubic-bezier(0.16, 1, 0.3, 1), transform 0.2s ease, box-shadow 0.25s ease;
                }
                .as-accept-btn:hover {
                    background: rgba(255,255,255,0.22);
                    transform: translateY(-1px);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                }
                @media (prefers-color-scheme: light) {
                    .as-popover {
                        --as-popover-glass: rgba(255,255,255,0.78);
                        --as-popover-border: rgba(255,255,255,0.9);
                        --as-popover-shadow: 0 12px 40px rgba(0,0,0,0.08), 0 4px 16px rgba(0,0,0,0.04);
                        color: #1e293b;
                    }
                    .as-popover-header { border-bottom-color: rgba(0,0,0,0.06); }
                    .as-original { color: #64748b; }
                    .as-suggestion { color: #0f172a; }
                    .as-desc { color: #475569; }
                    .as-accept-btn {
                        background: rgba(99,102,241,0.12);
                        color: #4f46e5;
                        border-color: rgba(99,102,241,0.2);
                    }
                    .as-accept-btn:hover {
                        background: rgba(99,102,241,0.2);
                    }
                }
            `;
            sr.appendChild(style);
            sr.appendChild(this.popover);

            this.popover.addEventListener('click', (e) => {
                if (e.target.classList.contains('as-accept-btn')) {
                    this.acceptSuggestion();
                }
            });

            this.popover.addEventListener('mousedown', (e) => e.preventDefault());

            this.popover.addEventListener('mouseenter', () => {
                if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
            });

            this.popover.addEventListener('mouseleave', () => {
                hideTimer = setTimeout(() => this.hidePopover(), 400);
            });
        },

        showPopover(rect, result, inputEl) {
            try {
                if (!this.popover) this.createPopover();
                if (!this.popover) return;

                if (this.currentSuggestion &&
                    this.currentSuggestion.result.start === result.start &&
                    this.currentSuggestion.result.end === result.end) {
                    return;
                }

                if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }

                this.currentSuggestion = { result, inputEl };

                const safeType = (t) => (t === 'typo' || t === 'grammar' || t === 'style' ? t : 'grammar');
                const typeColors = { typo: '#ef4444', grammar: '#3b82f6', style: '#10b981' };
                const typeLabels = { typo: 'Spelling', grammar: 'Grammar', style: 'Style' };

                const type = safeType(result.type);
                const color = typeColors[type];
                const typeLabel = typeLabels[type];
                const suggestedText = result.suggestions?.[0] || '';
                const esc = s => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                /* All user-derived values (result.original, suggestedText, result.description) are escaped via esc() to prevent XSS. */

                this.popover.innerHTML = `
                    <div class="as-popover-header" style="color: ${color}">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                        ${typeLabel}
                    </div>
                    <div class="as-popover-body">
                        <div class="as-original">${esc(result.original)}</div>
                        ${suggestedText ? `<div class="as-suggestion">${esc(suggestedText)}</div>` : ''}
                        <div class="as-desc">${esc(result.description)}</div>
                        ${suggestedText ? `<button class="as-accept-btn">Apply suggestion</button>` : ''}
                    </div>
                `;

                const top = rect.bottom + window.scrollY + 8;
                let left = rect.left + window.scrollX;
                if (left + 300 > window.innerWidth) left = window.innerWidth - 310;
                if (left < 4) left = 4;

                this.popover.style.top = top + 'px';
                this.popover.style.left = left + 'px';
                this.popover.classList.add('visible');

                hideTimer = setTimeout(() => this.hidePopover(), 8000);
            } catch (err) {
                console.error('Auto Suggest: showPopover error', err instanceof Error ? err.message : 'Unknown');
            }
        },

        hidePopover() {
            if (this.popover) {
                this.popover.classList.remove('visible');
            }
            this.currentSuggestion = null;
            if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
        },

        acceptSuggestion() {
            if (!this.currentSuggestion) return;
            const { result, inputEl } = this.currentSuggestion;
            const suggestion = result.suggestions?.[0];
            if (!suggestion) return;

            try {
                if (inputEl.tagName === 'TEXTAREA' || inputEl.tagName === 'INPUT') {
                    const val = inputEl.value;
                    const newVal = val.substring(0, result.start) + suggestion + val.substring(result.end);

                    const proto = inputEl.tagName === 'TEXTAREA'
                        ? HTMLTextAreaElement.prototype
                        : HTMLInputElement.prototype;
                    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
                    if (setter) setter.call(inputEl, newVal);
                    else inputEl.value = newVal;

                    this.triggerInputEvent(inputEl);
                } else if (inputEl.isContentEditable) {
                    const extraction = window.AutoSuggest.TextExtractor?.currentExtraction;
                    if (extraction?.map) {
                        for (const mapping of extraction.map) {
                            if (result.start >= mapping.globalStart && result.start < mapping.globalEnd) {
                                const nodeLen = mapping.node.nodeValue?.length || 0;
                                const localStart = result.start - mapping.globalStart;
                                const localEnd = Math.min(result.end - mapping.globalStart, nodeLen);
                                mapping.node.nodeValue =
                                    mapping.node.nodeValue.substring(0, localStart) +
                                    suggestion +
                                    mapping.node.nodeValue.substring(localEnd);
                                this.triggerInputEvent(inputEl);
                                break;
                            }
                        }
                    }
                }
            } catch (err) {
                console.error('Auto Suggest: acceptSuggestion error', err instanceof Error ? err.message : 'Unknown');
            }

            this.hidePopover();
            setTimeout(() => {
                window.AutoSuggest.TextExtractor?.debounceAnalysis(inputEl);
            }, 50);
        },

        triggerInputEvent(element) {
            element.dispatchEvent(new Event('input', { bubbles: true }));
            element.dispatchEvent(new Event('change', { bubbles: true }));
        }
    };

    window.AutoSuggest.UI = UI;
    UI.init();
})();
