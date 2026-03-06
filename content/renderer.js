// content/renderer.js

window.AutoSuggest = window.AutoSuggest || {};

(function () {
    const Renderer = {
        overlayContainer: null,

        init() {},

        getShadowRoot() {
            return window.AutoSuggest._shadowRoot || null;
        },

        setupOverlay() {
            if (!this.overlayContainer) {
                this.overlayContainer = document.createElement('div');
                this.overlayContainer.className = 'as-overlay-container';
                const sr = this.getShadowRoot();
                if (sr) sr.appendChild(this.overlayContainer);
            }
            this.overlayContainer.innerHTML = '';
        },

        renderHighlights(inputEl, extractionData, results) {
            if (!results || results.length === 0) {
                if (this.overlayContainer) this.overlayContainer.innerHTML = '';
                return;
            }

            const sr = this.getShadowRoot();
            if (!sr) return;

            if (!this.overlayContainer) {
                this.overlayContainer = document.createElement('div');
                this.overlayContainer.className = 'as-overlay-container';
                this.overlayContainer.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;';
                sr.appendChild(this.overlayContainer);
            }
            this.overlayContainer.innerHTML = '';

            try {
                if (extractionData.type === 'input') {
                    this.renderForInput(inputEl, extractionData.text, results);
                } else if (extractionData.type === 'contenteditable') {
                    this.renderForContentEditable(inputEl, extractionData, results);
                }
            } catch (err) {
                console.error('Auto Suggest: renderHighlights error', err instanceof Error ? err.message : 'Unknown');
            }
        },

        renderForInput(inputEl, text, results) {
            window.AutoSuggest.TextExtractor.setupMirror(inputEl);
            const mirror = window.AutoSuggest.TextExtractor.mirrorDiv;
            if (!mirror) return;

            const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            /* All text and result data are escaped (esc/safeData) before innerHTML to prevent XSS. */
            let html = '';
            let lastIndex = 0;
            const sorted = [...results].sort((a, b) => a.start - b.start);

            const safeType = (t) => (t === 'typo' || t === 'grammar' || t === 'style' ? t : 'grammar');
            const typeToColor = { typo: '#ef4444', grammar: '#3b82f6', style: '#10b981' };

            sorted.forEach(res => {
                if (res.start < lastIndex || res.start >= text.length || res.end > text.length) return;

                html += esc(text.substring(lastIndex, res.start));
                const errorText = esc(text.substring(res.start, res.end));

                const type = safeType(res.type);
                const color = typeToColor[type];

                const safeData = JSON.stringify(res).replace(/"/g, '&quot;');
                html += '<span class="as-squiggle" data-res="' + safeData.replace(/"/g, '&quot;') + '" style="border-bottom:2px wavy ' + color + ';background:transparent;pointer-events:auto;cursor:pointer;">' + errorText + '</span>';
                lastIndex = res.end;
            });

            html += esc(text.substring(lastIndex));
            html = html.replace(/\n/g, '<br/>');
            mirror.innerHTML = html;

            mirror._asCurrentInputEl = inputEl;
            if (!mirror._asListenerAttached) {
                mirror._asListenerAttached = true;
                mirror.addEventListener('mouseover', (e) => {
                    if (e.target.classList?.contains('as-squiggle')) {
                    try {
                        const raw = e.target.getAttribute('data-res');
                        if (!raw) return;
                        const res = JSON.parse(raw);
                        window.AutoSuggest.UI?.showPopover(
                                e.target.getBoundingClientRect(), res, mirror._asCurrentInputEl
                            );
                        } catch (err) { /* ignore parse errors */ }
                    }
                });
            }

            window.AutoSuggest.TextExtractor.syncMirrorScroll(inputEl);
        },

        renderForContentEditable(inputEl, extractionData, results) {
            results.forEach(res => {
                let targetNode = null;
                let nodeLocalStart = 0;
                let nodeLocalEnd = 0;

                for (const mapping of extractionData.map) {
                    if (res.start >= mapping.globalStart && res.start < mapping.globalEnd) {
                        targetNode = mapping.node;
                        nodeLocalStart = res.start - mapping.globalStart;
                        nodeLocalEnd = Math.min(
                            res.end - mapping.globalStart,
                            mapping.globalEnd - mapping.globalStart
                        );
                        break;
                    }
                }

                if (!targetNode) return;

                try {
                    const range = document.createRange();
                    const maxLen = targetNode.nodeValue?.length || 0;
                    range.setStart(targetNode, Math.min(nodeLocalStart, maxLen));
                    range.setEnd(targetNode, Math.min(nodeLocalEnd, maxLen));
                    const rects = range.getClientRects();

                    let color = '#ef4444';
                    if (res.type === 'grammar') color = '#3b82f6';
                    if (res.type === 'style') color = '#10b981';

                    Array.from(rects).forEach(rect => {
                        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                        svg.style.cssText = 'position:absolute;top:' + (rect.bottom + window.scrollY - 3) + 'px;left:' + (rect.left + window.scrollX) + 'px;width:' + rect.width + 'px;height:4px;pointer-events:none;z-index:2147483647;';

                        const w = rect.width;
                        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                        let d = 'M 0 2';
                        for (let x = 0; x < w; x += 4) {
                            d += ' L ' + (x + 2) + ' ' + (x % 8 === 0 ? 0 : 4);
                        }
                        d += ' L ' + w + ' 2';
                        path.setAttribute('d', d);
                        path.setAttribute('stroke', color);
                        path.setAttribute('stroke-width', '1.5');
                        path.setAttribute('fill', 'none');
                        svg.appendChild(path);
                        this.overlayContainer.appendChild(svg);

                        const interactDiv = document.createElement('div');
                        interactDiv.style.cssText = 'position:absolute;top:' + (rect.top + window.scrollY) + 'px;left:' + (rect.left + window.scrollX) + 'px;width:' + rect.width + 'px;height:' + rect.height + 'px;cursor:pointer;pointer-events:auto;z-index:2147483647;';
                        interactDiv.addEventListener('mouseenter', () => {
                            window.AutoSuggest.UI?.showPopover(rect, res, inputEl);
                        });
                        this.overlayContainer.appendChild(interactDiv);
                    });
                } catch (e) {
                    console.error('Auto Suggest: Range rendering error', e instanceof Error ? e.message : 'Unknown');
                }
            });
        }
    };

    window.AutoSuggest.Renderer = Renderer;
    Renderer.init();
})();
