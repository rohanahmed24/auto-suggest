# Comprehensive Architecture and Implementation Prompt: "Auto Suggest" Browser Extension

## 1. Project Overview & Core Philosophy

**Project Name:** Auto Suggest
**Target Platform:** Firefox (Manifest V3 compatible, easily portable to Chrome/Edge)
**Core Functionality:** Advanced, real-time text analysis, grammar correction, tone adjustment, and LLM-powered writing assistance directly injected into any web text input.
**Design Philosophy:** The extension must embody consumer-grade excellence. It should feel as premium, responsive, and beautifully animated as products from Vercel, Linear, or Apple. Zero layout shifts in host pages, zero CSS leakage, and sub-10ms UI thread blocking.

Your role as an AI agent reading this prompt is to act as a Staff-level Browser Extension Engineer and a Principal UX Designer. You will execute this build precisely according to the architecture laid out in this document.

---

## 2. Comprehensive Feature Specification

### 2.1. Real-Time Grammar and syntax engine
- **Typo Detection:** Identify and highlight spelling mistakes with a red squiggly underline.
- **Grammar & Punctuation:** Highlight missing commas, subject-verb agreement issues, and incorrect tenses with a blue squiggly underline.
- **Style & Clarity:** Highlight passive voice, wordy sentences, or repetitive vocabulary with a green or purple squiggly underline.

### 2.2. Generative AI Writing Assistant (Premium Features)
- **Tone Adjustment:** A dedicated menu to rewrite entire paragraphs or selected text into specific tones:
  - Professional / Corporate
  - Friendly / Casual
  - Confident / Direct
  - Empathetic
- **Fluency & Conciseness:** "Make it punchy" or "Expand" buttons that trigger LLM rewrites of the active text block.
- **Ghost Auto-Complete:** As the user pauses typing, predict the next 3-5 words in light gray (ghost text) ahead of the cursor. Pressing `Tab` accepts the suggestion.

### 2.3. Personalization & Dictionary
- **Custom Dictionary:** Users can add domain-specific words (e.g., technical jargon, brand names) to a personal dictionary so they are ignored by the typo checker.
- **Saved Snippets:** Users can save commonly used phrases and trigger them via slash commands (e.g., `/intro`).

### 2.4. Cross-Platform Input Support
The extension MUST seamlessly attach and function across:
- Standard HTML `<textarea>` elements.
- Standard HTML `<input type="text">` and `<input type="email">` elements.
- `contenteditable="true"` elements.
- Complex Rich Text Editors:
  - Draft.js (Facebook/X)
  - ProseMirror (Notion/Confluence)
  - Quill, Slate.js, TinyMCE
  - Google Docs (Canvas-based rendering - requires specialized DOM accessibility tree hooks if possible, or gracefully disable).
- Handle nested `iframe` inputs where permissions allow.

---

## 3. High-Level Architectural Design (Manifest V3)

The extension follows a strict separation of concerns mandated by MV3 and best practices for performance.

### 3.1. Background Service Worker (`background.js`)
- **Role:** The brain of the extension. It maintains global state, manages user preferences, securely interacts with external APIs (LLMs), and coordinates messages between different tabs.
- **Responsibilities:**
  - Initialize extension on `onInstalled`.
  - Listen for messages via `browser.runtime.onMessage`.
  - Maintain a secure cache of the user's API Key (`browser.storage.local`).
  - Route HTTP requests to the LLM backend or direct OpenAI/Anthropic API calls to avoid Content Security Policy (CSP) blocking on the host page.
  - Rate limiting and request batching.

### 3.2. Content Scripts (`content.js` and modules)
- **Role:** The boots on the ground. Modifies the DOM of the web pages the user visits.
- **Responsibilities:**
  - Setup `MutationObserver` to detect inputs dynamically added to the DOM (e.g., in Single Page Applications like React/Vue apps).
  - Attach event listeners (`focus`, `blur`, `input`, `keydown`, `keyup`, `scroll`) to supported input elements.
  - Extract text content accurately from complex DOM structures, maintaining an internal map of string index to DOM text node.
  - Inject the Extension UI via Shadow DOM to prevent CSS collision.

### 3.3. Injectable UI (Shadow DOM)
- **Role:** All visually rendered elements belonging to the extension.
- **Elements:**
  - **Floating Action Button (FAB):** A small icon anchored to the bottom right of the active input.
  - **Highlights/Squiggles Overlay:** A transparent `div` perfectly overlaid on top of the host input, rendering spans with borders or SVG squiggles exactly where the text errors are.
  - **Popover Cards:** The glassmorphic tooltips containing suggestions and action buttons.

### 3.4. Options Page (`options.html`)
- **Role:** A dedicated dashboard page for user settings.
- **Features:** Input for API keys, model selection (GPT-4o, Claude 3.5 Sonnet, Gemini 1.5 Pro), custom prompts, and toggles for specific features (e.g., turn off auto-complete).

### 3.5. Toolbar Popup (`popup.html`)
- **Role:** Quick access when clicking the extension icon in the browser toolbar.
- **Features:** Global enable/disable toggle, current site enable/disable switch, quick link to options page.

---

## 4. Deep Dive: Text Extraction & Positional Mapping (The Hardest Problem)

To draw squiggly lines exactly over the correct word in a `<textarea>` or `contenteditable`, we must build a robust mirror system.

### 4.1. The Mirror Div Strategy (For `<textarea>` and `<input>`)
Since we cannot inject HTML directly into a `<textarea>`, we use a "Mirror Div".
1. Create a `div` element that is an exact replica of the `<textarea>`'s computed CSS properties (font-family, font-size, line-height, padding, border, white-space, word-wrap).
2. Position this mirror `div` absolutely behind or directly over the textarea, making it `pointer-events: none` and `color: transparent`.
3. The content of the mirror `div` matches the textarea text exactly.
4. For the error word, wrap it in a `<span class="squiggle">` inside the mirror div.
5. The user types in the textarea, sees their own text, but sees the squiggle from the mirror div seamlessly overlapping it.
6. Synchronize `scrollTop` and `scrollLeft` between the textarea and the mirror div on the `scroll` event.

### 4.2. DOM Range Mapping (For `contenteditable`)
In a `contenteditable`, the text is spread across multiple nested tags (`p`, `span`, `br`, `div`).
1. **Tree Walker:** Use `document.createTreeWalker()` to traverse all text nodes within the editable.
2. **Global String:** Concatenate text node values into one continuous master string.
3. **Index Mapping:** Maintain an array of objects mapping the master string index back to the specific text node and local offset: `[{ textNode: Node, globalStart: 0, globalEnd: 15, localStart: 0 }]`.
4. **Range Creation:** When the LLM reports an error at indices [25, 30], use the map to find which text node(s) contain those indices. Use `document.createRange()` to select those precise coordinates in the DOM.
5. **Bounding Client Rect:** Call `range.getBoundingClientRect()` to get the exact X,Y pixel coordinates of the word on the screen.
6. **Overlay UI:** Position an absolute SVG squiggle at those X,Y coordinates via a topmost Overlay layer in our Shadow DOM.

---

## 5. LLM Integration & Prompt Engineering Strategy

The backend logic for analyzing text relies on perfectly crafted system prompts hitting advanced LLMs. This must be handled by `background.js` to avoid exposing the structure to the client site and bypassing CSP.

### 5.1. The Analysis Prompt
When text is extracted and debounced (user stops typing for 1000ms), `background.js` sends it to the LLM with this structure:

```json
{
  "system": "You are a world-class copyeditor. Analyze the following text for spelling, grammar, punctuation, and clarity issues. You must output ONLY a raw JSON array of objects representing the errors. Do not output markdown, do not output explanations outside the JSON. Format: [{\"start\": int, \"end\": int, \"type\": \"typo|grammar|style\", \"original\": \"string\", \"suggestions\": [\"string\"], \"description\": \"string\"}]",
  "user": "The text extracted from the input field goes here. Teh quick brown fox jump over the lazy dog."
}
```

### 5.2. Example Expected LLM JSON Output
```json
[
  {
    "start": 56,
    "end": 59,
    "type": "typo",
    "original": "Teh",
    "suggestions": ["The"],
    "description": "Spelling mistake."
  },
  {
    "start": 76,
    "end": 80,
    "type": "grammar",
    "original": "jump",
    "suggestions": ["jumps", "jumped"],
    "description": "Subject-verb agreement error."
  }
]
```

### 5.3. LLM API Abstraction (`lib/llm.js`)
Build an abstraction layer that can normalize requests to:
- OpenAI (`/v1/chat/completions`)
- Anthropic (`/v1/messages`)
- Google Gemini (`/v1beta/models/gemini-1.5-pro:generateContent`)
Ensure timeouts (max 5s), retry logic with exponential backoff, and abort controllers to cancel inflight requests if the user starts typing again.

---

## 6. Shadow DOM & CSS Architecture

To ensure 100% isolation from the host website's CSS (`reset.css`, `!important` tags, global tag selectors), all Auto Suggest UI (FAB, Popovers, Overlays) MUST reside inside a distinct Shadow Root.

### 6.1. Injecting the Shadow Root container
```javascript
// content.js
const hostElement = document.createElement('div');
hostElement.id = 'auto-suggest-extension-root';
// Must have exactly z-index: 2147483647 (max 32-bit int) to ensure top visibility
hostElement.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2147483647;';
document.body.appendChild(hostElement);

const shadowRoot = hostElement.attachShadow({ mode: 'closed' }); 
// closed mode prevents host site JS from accessing our internal DOM.
```

### 6.2. Design System Tokens (CSS Variables)
Inject a compiled CSS string into the Shadow DOM. Use variables for strict consistency:

```css
:host {
  /* Brand Colors */
  --as-brand-primary: #6366f1; /* Indigo 500 */
  --as-brand-hover: #4f46e5;
  
  /* Error Typology */
  --as-color-typo: #ef4444;    /* Red 500 */
  --as-color-grammar: #3b82f6; /* Blue 500 */
  --as-color-style: #10b981;   /* Green 500 */
  --as-color-tone: #8b5cf6;    /* Violet 500 */
  
  /* Backgrounds & Glassmorphism */
  --as-bg-popover: rgba(255, 255, 255, 0.95);
  --as-bg-popover-dark: rgba(30, 41, 59, 0.95);
  --as-blur-amount: 12px;
  
  /* Borders & Shadows */
  --as-border-subtle: rgba(0, 0, 0, 0.05);
  --as-border-dark: rgba(255, 255, 255, 0.1);
  --as-shadow-elevation: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
  
  /* Typography */
  --as-font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  --as-font-size-base: 14px;
  --as-font-size-sm: 12px;
}

@media (prefers-color-scheme: dark) {
  :host {
     --as-bg-popover: var(--as-bg-popover-dark);
     /* Inverse text colors etc */
  }
}
```

### 6.3. UI Component Details
- **The FAB (Floating Action Button):** 
  - Size: 32x32px circle.
  - Positioning: Absolute, snapping to bottom-right of the active input's bounding rect with an 8px offset padding.
  - State: Idle (gray logo), Analyzing (spinning/pulsing border), Error (badge with number, logo turns red/blue).
- **The Suggestion Card:**
  - Layout: Flexbox, Column. Top row: Error type (e.g., "Grammar"). Middle row: Original text struck through, animated arrow to Suggested Text (bolded). Bottom row: Accept Button.
  - Animations: `transform: scale(0.95)` to `scale(1)` and `opacity: 0` to `opacity: 1` over 200ms using a spring cubic-bezier.

---

## 7. Event Architecture & State Synchronization

Handling the chaotic DOM requires strict event orchestration.

### 7.1. Global Input Tracker
Keep a track of the currently "active" input element.
- Listen on `document` for `focusin` events. Check if `event.target` is valid (`TEXTAREA`, `INPUT[type=text]`, or `[contenteditable=true]`).
- If valid, set it as `activeInput`. Render the FAB.
- Listen for `focusout` or `blur`. If focus moves entirely outside an input (and not into our Shadow DOM popover), hide the FAB and overlays.

### 7.2. Real-Time Editing Cycle
1. **User Types:** `input` event fires on `activeInput`.
2. **Local Updates:** Hide existing squiggles near the cursor to prevent distracting the user while they are mid-word.
3. **Debounce:** Reset a 800ms timer.
4. **Trigger:** Timer completes. Extract text.
5. **Hash Check:** Generate a quick hash (e.g., CRC32) of the text. If it hasn't changed since the last fetch, abort.
6. **Fetch:** Send message to `background.js` -> `type: "ANALYZE_TEXT", payload: {text, url}`.
7. **Background Processes:** Invokes API. Returns JSON.
8. **Render:** Content script receives JSON. Maps string indices back to DOM geometric coordinates. Renders Squiggles in Overlay. Updates FAB badge count.

### 7.3. Handling Mutations & Adjustments
If the user resizes the window, scrolls the page, or the textarea expands dynamically (e.g., auto-resize textareas):
- Setup a `ResizeObserver` on the `activeInput`.
- Setup a `scroll` listener on `window` and the `activeInput` itself.
- On trigger, run a fast repositioning calculation to move the SVG overlay and FAB to maintain their anchor points exactly over the text. Use `requestAnimationFrame` to ensure 60fps smoothness during scroll.

---

## 8. Data Structures & Message Protocols

Standardized structures are essential for robust cross-script communication.

### 8.1. API Keys & Settings Storage Schema
Stored in `browser.storage.local`:
```typescript
interface ExtensionConfig {
  apiKey: string;
  provider: "openai" | "anthropic" | "gemini";
  model: string;
  features: {
    grammarCheck: boolean;
    toneAnalyzer: boolean;
    autoComplete: boolean;
  };
  customTonePrompts: Array<{ label: string, prompt: string }>;
  blacklistURLs: string[]; // Domains where the extension ignores inputs
}
```

### 8.2. Extension Message Passing Types
`Content` -> `Background`:
- `{ type: "INIT", url: string }`
- `{ type: "ANALYZE_REQUEST", id: string, text: string }`
- `{ type: "REWRITE_REQUEST", id: string, text: string, tone: string }`

`Background` -> `Content`:
- `{ type: "ANALYZE_RESPONSE", id: string, results: AnalyzeResults[] }`
- `{ type: "REWRITE_RESPONSE", id: string, generatedText: string }`
- `{ type: "ERROR", id: string, message: string }`

---

## 9. Security & Privacy Constraints

Because this extension reads sensitive user input (emails, passwords, personal notes), security is paramount.

- **Never transmit `<input type="password">`:** Explicitly ignore these fields.
- **Credit Card Fields:** Ignore attributes like `autocomplete="cc-number"`.
- **Telemetry:** Strictly no background telemetry tracking what the user types.
- **Content Security Policy (CSP) Adherence:** Do not inject inline `<script>` tags. All logic must reside within extension files. Do not use `eval()`.
- **API Key Security:** Never expose the API key to the content script. Only the background worker should retrieve it from `storage.local` and attach it to outgoing fetch headers.

---

## 10. Step-by-Step Execution Plan

When generating the actual code, follow these sequential phases strictly. DO NOT jump ahead. Ensure each phase is perfectly functional, linted, and optimally structured before proceeding to the next.

### **Phase 1: Bootstrapping the Extension Shell**
- Define `manifest.json` ensuring MV3 compliance and correct permissions (`storage`, `activeTab`, `scripting`).
- Scaffold `background/worker.js` to ensure the service worker registers.
- Scaffold a basic `options.html` and `options.js` to allow a user to save an OpenAI API Key to `local.storage`. Verify storage works.
- Create placeholder icon assets.

### **Phase 2: Content Injection & DOM Observers**
- Build `content/injector.js`.
- Implement global event delegation for `focusin` and `input` events.
- Build the logic to identify valid textareas and ContentEditable elements.
- Inject the Shadow DOM root element into the `body`.
- Create a basic dummy Floating Action Button (FAB) that appears inside the Shadow DOM and perfectly tracks the bottom-right corner of the active input, recalculating on scroll and resize.

### **Phase 3: The Mirror Engine & Text Extraction**
- Build the `TextExtractor` module.
- For `<textarea>`: Implement the Mirror Div pattern. Copy all computed styles from the actively focused textarea to an invisible mirror div. Ensure scroll sync.
- For `contenteditable`: Implement the TreeWalker pattern to extract a clean string.
- Create the debouncer logic (wait 800ms after last keystroke).

### **Phase 4: The LLM Brain (Background Service)**
- Build `background/llm-service.js`.
- Create the fetch wrapper that constructs the prompt, attaches the user's saved API key, and calls the OpenAI or Anthropic API.
- Implement error handling for 429 Rate Limits and 401 Unauthorized (invalid key).
- Build the messaging bridge so the Content Script can say "Analyze this string" and receive the structured JSON array back.

### **Phase 5: Rendering Overlays & Highlighting**
- This is the most visual phase.
- Parse the JSON results from the background.
- Map the character index ranges in the JSON back to the geometric coordinates inside the Mirror Div (for textareas) or Range Rects (for contenteditables).
- Draw absolute SVG squiggles or bordered spans precisely over the words. Code defensive checks to avoid drawing outside the bounds of the input field.

### **Phase 6: The Popover UI & Editing Logic**
- Build the Glassmorphic card component using Vanilla JS and the CSS variables defined in Phase 6.
- Add mouseenter/mouseleave listeners to the squiggly lines to trigger the popover to appear.
- Build the critical replacement logic: When the user clicks "Accept" on a suggestion, mathematically splice the original text, replace the error string with the suggestion, and update the host input field's `.value` or innerHTML.
- **CRITICAL:** Ensure that updating the `.value` triggers the standard React/Vue state updates if the host website is a SPA (often requires dispatching a synthetic `InputEvent`).

### **Phase 7: Premium Features (Tone Rewrite & Auto-complete)**
- Add a toolbar to the FAB popover that allows selecting a text block and requesting a full rewrite based on Tone constants.
- Implement the "Ghost Text" overlay. This requires intercepting the prediction string, calculating where the cursor currently is, and placing a gray span instantly inline with the typing. Capture `Tab` keydown to accept it and prevent default browser tab behavior.

### **Phase 8: Edge Cases, Polish, and Optimization**
- Ensure support for dark mode and light mode across all extension UI, syncing with the OS preference (`prefers-color-scheme`).
- Add sophisticated animation frames using `requestAnimationFrame` to ensure zero jank during active scrolling.
- Conduct a security audit ensuring password fields are always bypassed.
- Refine the Options page with polished UI, toggle switches, and links to documentation.

---

## 11. Code Quality Guidelines
- **Modularity:** Do not create a monolithic 3000-line `content.js`. Split into logical modules (e.g., `dom-utils.js`, `api.js`, `ui-components.js`, `state-manager.js`). Since we are vanilla JS, you will bundle them or load them sequentially in the manifest.
- **Type Safety Comments:** heavily annotate functions with JSDoc to maintain a clear understanding of data shapes (e.g., `@param {AnalyzeResults[]} results`).
- **Error Boundaries:** Wrap critical UI injections in try/catch blocks. If the extension crashes analyzing a very complex input, it MUST fail gracefully and not break the host page's text box.
- **No Dependencies:** Strive to use 0 external NPM dependencies for the content scripts to ensure absolute maximum performance and tiny extension payload size.

---

## 12. Final Deliverables Target State
By following this prompt, the final codebase will represent a state-of-the-art, premium browser extension. It will instantly elevate the user's typing experience across the entire web, seamlessly integrating massive LLM models directly into their workflow with zero friction and exceptional visual elegance. The architectural patterns implemented here are exactly those used by top-tier engineering teams building web assistants.
