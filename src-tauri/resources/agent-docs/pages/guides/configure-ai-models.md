# Set up AI models

Generated from `site/guides/configure-ai-models.md` for the docs route `/guides/configure-ai-models`.

# Set up AI models

A model provider gives you chat over your notes. It reads the context Métis sends and answers; at most it can create one new note. If you want something that edits existing files or runs commands, set up a local agent instead (see [AI](/concepts/ai) for where that line sits).

All of this lives in Settings, under **Model providers**.

## Example: Claude for the whole firm

Bianca wants every new chat at Sumi Advocacia to go to Anthropic, with the key kept out of the vault.

1. Click **Add API model** and pick Anthropic as the **Provider**. The endpoint and the variable name `ANTHROPIC_API_KEY` fill in.
2. Type a **Name** that will make sense in the target menu, like "Claude (firm)", and a **Model ID** her account can call.
3. Set **API key storage** to **Read from env var**, and export `ANTHROPIC_API_KEY` in her shell profile.
4. Press **Test model**. A working setup answers "Connection works. The model replied successfully."
5. Choose the entry as **Default AI target**.

From then on every new chat starts on that model. For a single conversation, the **AI target** menu in the AI panel overrides the default.

## Providers

| Provider | Button | Base URL | Key variable |
| --- | --- | --- | --- |
| Anthropic | **Add API model** | filled in | `ANTHROPIC_API_KEY` |
| OpenAI | **Add API model** | filled in | `OPENAI_API_KEY` |
| Gemini | **Add API model** | filled in | `GEMINI_API_KEY` |
| OpenRouter | **Add API model** | filled in | `OPENROUTER_API_KEY` |
| OpenAI-compatible | **Add API model** | you type it | your choice |
| Ollama | **Add local model** | `http://127.0.0.1:11434/v1` | usually none |
| LM Studio | **Add local model** | `http://127.0.0.1:1234/v1` | usually none |

An OpenAI-compatible entry with an empty base URL fails with "Custom API providers need a base URL." For Ollama and LM Studio, the **Model ID** has to be one the server already has, such as `llama3.2`.

## Three places for a key

| **API key storage** | Where the key is |
| --- | --- |
| **Read from env var** | Nowhere on disk that Métis owns. It reads the named variable from its own environment or your login shell. If it is unset: "Environment variable {name} is not set for this AI provider." |
| **Save locally in Métis** | `ai-provider-secrets.json` in the app config folder, readable only by your user account. |
| **No key** | Nothing. Right for most local servers. |

In no case does the key go into vault settings, which means it cannot reach Git by accident. I prefer the env var: the same key then works for other tools on the machine, and rotating it is a shell edit.

## When the test fails

**Test model** makes a real call. On failure it shows the provider's reply (cut short when long), and that reply usually tells a bad key apart from a model ID the account cannot use. [Model provider errors](/troubleshooting/model-provider-connection) lists the usual suspects.

What Métis sends, in case you are reading server logs:

- Anthropic gets `/messages`, with a 4096-token output cap unless the model entry sets its own. Everyone else gets `/chat/completions`.
- Requests time out after 120 seconds.
- For Ollama, a base URL starting `http://localhost` is sent to `http://127.0.0.1` instead.
- If the model entry says it supports tools, the request includes exactly one, `create_note`. That is how "draft an intake note for the Lins family inventory" ends with a file in the vault and not a block of text to paste.