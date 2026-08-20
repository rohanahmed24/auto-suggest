# Auto Suggest

A Firefox writing-assistant prototype with configurable local or cloud language-model providers.

## Implemented scope

- Grammar/style suggestion interface
- Tone-rewrite controls
- Short inline completion suggestions
- Support for standard text fields and contenteditable areas
- Provider configuration for Ollama and several cloud APIs

## Stack

Firefox WebExtensions · Manifest V3 · JavaScript · browser storage · LLM APIs

## Load for development

1. Clone this repository.
2. Open `about:debugging` in Firefox.
3. Choose **This Firefox** → **Load Temporary Add-on**.
4. Select `manifest.json`.
5. Configure a provider and model in the extension options.

## Privacy note

Text is sent to the provider selected by the user. Use Ollama for a local workflow. Review the extension permissions and provider terms before entering sensitive content.

## Project status

Prototype; it is not presented here as a published Firefox Add-on.
