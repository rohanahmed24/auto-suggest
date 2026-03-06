// content/extractor.js

window.AutoSuggest = window.AutoSuggest || {};

(function () {
    const DEBOUNCE_WAIT = 800;
    let debounceTimer = null;

    const TextExtractor = {
        mirrorDiv: null,

        init() {},

        debounceAnalysis(inputEl) {
            if (debounceTimer) {
                clearTimeout(debounceTimer);
            }
            debounceTimer = setTimeout(() => {
                this.performAnalysis(inputEl);
            }, DEBOUNCE_WAIT);
        },

        performAnalysis(inputEl) {
            this.currentExtraction = this.extractData(inputEl);
            if (!this.currentExtraction.text || this.currentExtraction.text.trim().length === 0) return;

            // Sending text for analysis
            chrome.runtime.sendMessage({
                type: 'ANALYZE_REQUEST',
                id: Date.now().toString(),
                text: this.currentExtraction.text
            }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('Auto Suggest: Analysis error —', chrome.runtime.lastError?.message || 'Unknown');
                    return;
                }
                if (response?.type === 'ANALYZE_RESPONSE' && response.results) {
                    window.AutoSuggest.Renderer?.renderHighlights(inputEl, this.currentExtraction, response.results);
                }
            });
        },

        extractData(element) {
            if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT') {
                return { text: element.value, type: 'input' };
            } else if (element.isContentEditable) {
                return { ...this.extractFromContentEditable(element), type: 'contenteditable' };
            }
            return { text: '', type: 'unknown' };
        },

        extractFromContentEditable(element) {
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null, false);
            let text = '';
            const map = [];
            let node;
            while ((node = walker.nextNode())) {
                const nodeText = node.nodeValue;
                const start = text.length;
                text += nodeText;
                map.push({
                    node: node,
                    globalStart: start,
                    globalEnd: text.length
                });
            }
            return { text, map };
        },

        setupMirror(textarea) {
            if (!this.mirrorDiv) {
                this.mirrorDiv = document.createElement('div');
                this.mirrorDiv.className = 'as-mirror-div';
                document.body.appendChild(this.mirrorDiv);
            }

            const style = window.getComputedStyle(textarea);
            const properties = [
                'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'textTransform', 'wordSpacing', 'textIndent',
                'lineHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth',
                'borderBottomWidth', 'borderLeftWidth', 'boxSizing', 'whiteSpace', 'wordWrap', 'direction', 'textAlign'
            ];

            let cssText = 'position: absolute; pointer-events: none; color: transparent; background: transparent; overflow: hidden; z-index: 2147483646;';
            properties.forEach(prop => {
                cssText += prop.replace(/([A-Z])/g, '-$1').toLowerCase() + ':' + style[prop] + ';';
            });

            const rect = textarea.getBoundingClientRect();
            cssText += 'top:' + (rect.top + window.scrollY) + 'px;';
            cssText += 'left:' + (rect.left + window.scrollX) + 'px;';
            cssText += 'width:' + rect.width + 'px;';
            cssText += 'height:' + rect.height + 'px;';

            this.mirrorDiv.style.cssText = cssText;
        },

        syncMirrorScroll(textarea) {
            if (this.mirrorDiv) {
                this.mirrorDiv.scrollTop = textarea.scrollTop;
                this.mirrorDiv.scrollLeft = textarea.scrollLeft;
            }
        },

        destroyMirror() {
            if (this.mirrorDiv) {
                this.mirrorDiv.remove();
                this.mirrorDiv = null;
            }
        }
    };

    window.AutoSuggest.TextExtractor = TextExtractor;
    TextExtractor.init();
})();
