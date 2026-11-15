# First launch

Generated from `site/start/first-launch.md` for the docs route `/start/first-launch`.

# First launch

Métis cannot do anything until it knows which folder holds your notes, so the first screen asks. Nothing is created in the background while you decide.

## The three doors

**Get started with a template** asks for a parent folder and builds a `Getting Started` folder inside it. The content comes from a manifest compiled into the app, so it works with the network off. [The starter vault](/start/getting-started-vault) lists what is in it.

**Create empty vault** wants a folder that is missing or empty. Point it at a folder with anything in it and Métis refuses with *Choose an empty folder to create a new vault*. It initializes Git and writes the vault config files, nothing else.

**Open existing vault** takes any folder you already have. Métis reads the `.md` files it finds and leaves the rest alone.

If you skip the template and hit **Get started with a template** later without naming a parent, Métis defaults to `~/Documents/Métis`.

## Where things end up

Helena Sumi keeps the firm's vault at `~/Documents/sumi`. Every note, attachment, type definition and saved view lives under that path, which means a Time Machine backup of `~/Documents` is a backup of the vault.

What does not live there:

| Data | Location |
| --- | --- |
| Registered vaults and the active one | `vaults.json` under `io.github.hdoria.metis` in the OS config directory |
| Settings, zoom, window geometry | the same config directory |
| Scan cache | `~/.metis/cache/<hash>.json`, one file per vault |

Delete the cache and Métis rebuilds it on the next scan. Delete `vaults.json` and you are back to the welcome screen with your notes untouched.

## The AI screen

After the vault opens, one more screen appears while Métis looks for agent CLIs it supports. On Helena's machine it found Claude Code and showed **AI is ready** with the version next to it. On Caio's it found nothing, said **AI setup is optional**, and he pressed **Set up later**. Local models and API providers are configured in Settings whenever you get to them, as the screen itself points out.

## If a vault disappears

Move or delete the folder of the active vault and the next launch shows *Choose a vault to start*, with the missing path named. Métis clears that path from `vaults.json` and does not guess at a replacement. Re-register the folder from its new location and the vault comes back.

If you are about to bring in an existing folder of notes, [Open or create a vault](/start/open-or-create-vault) says what Métis adds to it.