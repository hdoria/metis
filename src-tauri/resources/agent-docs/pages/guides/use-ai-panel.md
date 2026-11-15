# Ask the AI

Generated from `site/guides/use-ai-panel.md` for the docs route `/guides/use-ai-panel`.

# Ask the AI

Every Monday Caio Mendes opens the AI workspace and types one prompt: "Compare the filing dates in [[project-aurora-labor-defense]] and [[project-vale-norte-contract]] and list anything due before Friday." Both notes go along with the question, because a `[[wikilink]]` in a prompt attaches that note's content before sending. The header shows `+ {count} linked` so he can see how much is leaving with the message.

None of this appears unless **Enable Métis AI features** is on in Settings. With it off, the AI workspace, the palette mode and the related commands are hidden.

## Asking without leaving the note

For a quick question mid-draft, press `Cmd+K` and type a space before anything else. That space flips the command palette into AI mode (the footer reads `{agent} mode` and `↵ send`), and the open note goes along as context. Bianca uses it to check a clause against the estate inventory without opening a second panel.

Anything longer, or anything you want to come back to, belongs in the workspace, which keeps a list of chats in its sidebar.

## The controls at the top

| Control | What it decides |
| --- | --- |
| **AI target** | Who answers. Grouped into **Local agents**, **Local models** and **API models**; agents carry an **Installed** or **Unavailable** tag. Empty, it says **No installed AI targets**. |
| **Model** | Only for agents that publish a model list. **Agent default** leaves the choice to the CLI. Remembered per agent on this computer. |
| **Vault Safe** / **Power User** | Vault Safe allows file, search and edit tools only. Power User adds shell commands in this vault. Stored per vault. |

Flipping the permission mode while an answer is streaming changes the next message, not the current one.

Chat management lives in the sidebar: **New chat**, **Archive chat**, and **Open in separate window** for a second monitor (**Dock AI workspace** puts it back).

## Reading the answer

Each reply has **Copy response** and **Regenerate response**. **Fork chat from here** starts a branch at that point, which is how I try a second follow-up without losing the first thread. Tool calls show as **Tool use** blocks with their input and output, and agents that stream their reasoning get a collapsible **Reasoning** block.

**Stop response** cuts a stream short. What arrived so far stays, marked "Stopped.", and the target you picked is still selected for the next prompt.

## When the target does not answer

While Métis checks for the agent, the panel says "Checking AI agent availability". If the check fails you see "{agent} is not available on this machine", and the prompt box says "{agent} is not installed. Open AI Agents in Settings." Install that CLI or pick another target. If it is installed and still not found, go to [Agent not detected](/troubleshooting/ai-agent-not-found).

Local and API models skip this check since there is no program to look for. They only need an endpoint that responds, set up in [Set up AI models](/guides/configure-ai-models).

## Check the files afterwards

Vault Safe limits the tools, and an edit tool can still rewrite a whole note. Before committing what an agent did, open **Changes** or switch the editor to **Git diff** and read it. Having the vault in Git is what makes that cheap; see [Commit and push](/guides/commit-and-push).