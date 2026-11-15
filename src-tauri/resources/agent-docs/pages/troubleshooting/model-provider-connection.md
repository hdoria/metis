# Model provider errors

Generated from `site/troubleshooting/model-provider-connection.md` for the docs route `/troubleshooting/model-provider-connection`.

# Model provider errors

## The symptom

**Test model** does not answer with "Connection works. The model replied successfully." Instead you get a message, and the message tells you which of four things went wrong: the URL, the key, the model id, or the provider itself.

## Read the message

| Message | What it means |
| --- | --- |
| `Custom API providers need a base URL.` | An OpenAI-compatible entry with no endpoint. Métis fills defaults for known providers only. |
| `Environment variable {name} is not set for this AI provider.` | Storage is set to **Read from env var** and that variable is empty in the process and in your login shell. |
| `No local API key is saved for {provider}.` | Storage is set to **Save locally in Métis** and nothing was saved. Enter the key again. |
| `AI provider returned {status}: ...` | The endpoint answered and rejected the call. The provider's own body follows, truncated at 600 characters. |
| `AI provider request failed: ...` | The request never completed. Wrong host, wrong port, or nothing listening. |
| `AI provider response did not include assistant text.` | A 200 with no usable content, usually a model id the endpoint does not serve. |

A 401 or 403 inside `AI provider returned` is a key problem. A 404 is almost always the **Model ID** field. Requests give up after 120 seconds.

## Fix it by field

**Base URL.** Métis appends `/chat/completions` (or `/messages` for Anthropic) to exactly what you typed, so the API prefix has to be there: `http://127.0.0.1:11434/v1` works for Ollama and `http://127.0.0.1:11434` fails. For Ollama, `http://localhost` is rewritten to `http://127.0.0.1` before sending, which is the address your server log will show. Ollama and LM Studio only answer on loopback while you have them running, so `AI provider request failed` from a local entry usually means the server is not started.

**Model ID.** It has to match a model the endpoint serves for you. Locally, compare it with `ollama list`; a model you never pulled comes back as the server's own rejection. On hosted APIs access is per account, so a model the vendor documents can still be closed to your key. A 404 inside `AI provider returned` points here.

**Key.** A 401 or 403 points here. Check the storage choice first: **Read from env var** looks in the app's environment and your login shell, **Save locally in Métis** reads `ai-provider-secrets.json` from the app config directory, which is written with owner-only permissions. Keys never go into vault settings, so none of this ends up in a commit.

**Provider.** The kind decides the request shape. An Anthropic key on an entry set to OpenAI-compatible sends an OpenAI body to an Anthropic endpoint, and the error reads like a bad key. Set the kind to Anthropic and test again.

## After the fix

**Test model** sends a real request, so a pass means URL, key and model all work together.

A working provider still only chats. Its one tool is `create_note`, which adds a file and never edits one. For work that changes existing notes, switch the **AI target** to a local agent ([Ask the AI](/guides/use-ai-panel)).