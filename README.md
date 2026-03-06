# Auto Suggest

**Real-time AI writing assistant for Firefox** — grammar checks, tone refinements, and ghost autocomplete in any text field. Powered by your choice of local or cloud LLM.

[![Firefox Add-on](https://img.shields.io/badge/Firefox-Add--on-FF7139?logo=firefox-browser&logoColor=white)](https://addons.mozilla.org/)
[![Manifest V3](https://img.shields.io/badge/Manifest-V3-green)](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

---

## Features

- **Grammar & spelling** — Squiggly underlines for typos, grammar, and style. Hover to see suggestions and apply with one click.
- **Tone refinement** — Rewrite selected text as **Professional**, **Warm & casual**, or **Concise** via the floating action button.
- **Ghost autocomplete** — Gray inline suggestions (1–5 words) as you type; press **Tab** to accept.
- **Works everywhere** — Textareas, inputs, and `contenteditable` fields across the web. No data collection; your text goes only to the LLM you configure.

---

## Supported providers (API key)

| Provider | Default model | Notes |
|----------|----------------|--------|
| **Ollama** | `llama3.2` | Local, no API key |
| **OpenAI** | `gpt-4o-mini` | |
| **Anthropic** | `claude-3-haiku-20240307` | |
| **Google Gemini** | `gemini-1.5-flash` | |
| **Groq** | `llama-3.3-70b-versatile` | Fast inference |
| **Mistral** | `mistral-small-latest` | |
| **OpenRouter** | `openai/gpt-4o-mini` | One key, many models (`provider/model`) |
| **Together** | `meta-llama/Llama-3.2-3B-Instruct-Turbo` | |
| **DeepSeek** | `deepseek-chat` | |
| **Cohere** | `command-r-plus` | |

---

## Installation

### From Firefox Add-ons (when published)

Install from [addons.mozilla.org](https://addons.mozilla.org/) once the extension is listed.

### Load unpacked (development)

1. Clone the repo:
   ```bash
   git clone https://github.com/rohanahmed24/auto-suggest.git
   cd auto-suggest
   ```
2. Open Firefox → `about:debugging` → **This Firefox** → **Load Temporary Add-on…**
3. Select the project folder (or any file inside it).
4. Click the extension icon or go to **Add-ons** → Auto Suggest → **Preferences** to set your LLM provider and API key.

---

## Configuration

- **Ollama** — Set **Ollama server URL** (default `http://localhost:11434`) and **Model name** (e.g. `llama3.2`). No API key.
- **Cloud providers** — Choose the provider, enter your **API key** and **Model name**. Use **Test connection** (Ollama only) to verify.

Sensitive fields (e.g. password inputs) are ignored. API keys are stored locally and used only by the extension’s background script.

---

## Requirements

- **Firefox 140+** (desktop)
- For **Ollama**: [Ollama](https://ollama.com/) installed and running with a model (e.g. `ollama run llama3.2`)

---

## Project structure

```
auto-suggest/
├── manifest.json          # Extension manifest (MV3)
├── background/
│   ├── llm-service.js     # LLM API calls (all providers)
│   └── worker.js          # Message handling, config
├── content/
│   ├── injector.js        # FAB, ghost text, tone menu
│   ├── extractor.js       # Text extraction (textarea / contenteditable)
│   ├── renderer.js        # Squiggles overlay
│   └── ui.js              # Suggestion popover
├── options/
│   ├── options.html       # Settings page
│   └── options.js         # Provider & API key UI
└── icons/
    └── icon.svg           # Extension icon
```

---

## Privacy & security

- **No telemetry** — The extension does not collect or send data to any third party except the LLM API you choose.
- **Local-first** — Use Ollama for fully local processing; API keys are stored in browser storage and never exposed to content scripts.
- **Minimal permissions** — `storage`, `activeTab`, `scripting`, and host access only to inject the assistant into pages.

---

## License

MIT © [Rogency](https://github.com/rohanahmed24)
