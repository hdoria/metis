# Contributing

Generated from `site/reference/contribute.md` for the docs route `/reference/contribute`.

# Contributing

Everything happens on GitHub, at [hdoria/metis](https://github.com/hdoria/metis). Read [CONTRIBUTING.md](https://github.com/hdoria/metis/blob/main/CONTRIBUTING.md) before your first pull request.

## Bugs

Open an [issue](https://github.com/hdoria/metis/issues) and paste the diagnostics bundle (below) first, since it already carries the build, platform and recent errors. Then write the shortest sequence of clicks that breaks it on your machine. "Saving is broken" gives me nothing to run. A report shaped like "open this note, type this, press that, see this" gets fixed.

## Feature requests

Also [issues](https://github.com/hdoria/metis/issues). Search first and add to an existing thread when one fits, since two half-arguments in one place beat two separate threads.

## Code

Fork, branch, open a [pull request](https://github.com/hdoria/metis/pulls). Keep it to one logical change: a PR that fixes the Git status bar and renames twelve files at the same time is very hard to review.

Before you push, run `pnpm lint`, `pnpm build` and the tests that cover what you touched. Native changes need the Rust checks, mobile changes need the mobile checks. Say in the PR which ones you ran and what came back.

## The diagnostics bundle

Open **Contribute** from the command palette, then **Copy Diagnostics**. It copies plain text to the clipboard:

- the build number and release channel
- the runtime, the platform string and the user agent
- up to eight recent `console.error` and `console.warn` lines

File paths and token-like strings are redacted, and the lines are truncated before they ever reach the clipboard. Nothing is uploaded: the bundle goes to your clipboard and stays there until you paste it. Read it before pasting anyway, because vault and note names can show up in an error message.

When the clipboard is unavailable the dialog says so and keeps the GitHub links working.