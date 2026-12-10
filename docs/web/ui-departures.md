# Where the web build departs from the desktop UI

The web build runs the desktop shell: the same BlockNote editor, components, design tokens, type, Phosphor icons and dark mode. A difference exists only where a browser, a phone or a finger forces one, and each difference is listed below with its reason and the files that hold it. Anything missing from this page looks and works as on the desktop.

Phone and tablet widths come from `PHONE_LAYOUT_QUERY` (`src/hooks/usePhoneLayout.ts`, up to 640 px) and `TABLET_LAYOUT_QUERY` (`src/hooks/useTabletSidebar.ts`, 641 to 1366 px with a coarse pointer).

## Small screens

**Phone: one pane at a time.** You see the note list or the note, never both. The sidebar and the resize handles go away. Three columns at 393 px pushed the editor past the edge of the screen. `src/hooks/usePhoneNoteStack.ts`, and `html[data-phone-pane]` in `src/App.css`.

**Phone: a way back to the list.** A "‹ Notes" bar sits above the open note, and the browser's back button does the same, since the list's URL carries no note. The desktop breadcrumb moves through note history, which is a different thing from going back a pane. `src/components/phone/PhoneNoteBackBar.tsx`, `src/hooks/useWebRouting.ts`.

**Phone: the keyboard and the notch.** The shell follows the visual viewport, pads itself by the safe-area insets (`viewport-fit=cover` in `index.html`) and scrolls the caret back into view when the on-screen keyboard opens. `src/hooks/useKeyboardAwareViewport.ts`, `src/App.css`.

**Tablet: two panes to start.** The shell opens with the note list and the note, and the sidebar stays collapsed for the session until you open it. The vault's saved view mode is left alone. At 834 px the editor used to be cut off. `src/hooks/useTabletSidebar.ts`, and `html[data-tablet-layout]` in `src/App.css`.

**Tablet portrait: a floating sidebar.** When opened, the sidebar slides over the note list with a shadow, has no resize handle, and closes when you tap next to it. That is how iPadOS apps handle a sidebar on a narrow screen. Same files.

## Fingers

The touch rules apply only while `(pointer: coarse)` matches, which puts `data-touch-input` on `<html>`. Plug in a mouse and the desktop behavior is back.

- **Long press is the right click.** Hold a note, type, view or folder for 500 ms (`LONG_PRESS_MS`) and its context menu opens. Lifting the finger afterwards does not open the note. iOS Safari never sends a right click, and the menu is where rename, archive, delete and customize live. `src/lib/touchInput.ts`, installed from `src/main.tsx`.
- **44 px targets.** Note list header controls, sidebar icon buttons and rows, the phone back button and context menu items grow to at least 44 × 44 px, which is what both Apple and Google recommend. The header icons drop their gaps because the larger hit areas fill them. `src/App.css`.
- **No text selection on long press** in the sidebar and the note list, and no iOS callout. Text fields still select. `src/App.css`.
- **No traffic-light inset.** The note list header keeps a 90 px gap for the macOS window buttons on the desktop. On a touch browser it shrinks to the 16 px edge margin, because on an iPad that gap hid the header title. `src/App.css`.
- **An empty editor you can tap.** It says "Tap a note to start editing" and shows "Search notes" and "Create new note" buttons where the desktop lists shortcuts. `src/components/TouchEmptyState.tsx`, `src/components/EditorLayout.tsx`.

## Shortcuts the browser keeps

In a browser, ⌘N, ⌘P, ⌘1 to ⌘3, page zoom, ⌘D, ⌘E, ⌘, and the ⌘⇧ panel toggles belong to the browser, and people expect its action there: print, bookmark, page zoom. Métis moves new note to ⌥⌘N, quick open to ⌥⌘P and the view modes to ⌥⌘1, ⌥⌘2 and ⌥⌘3, with Ctrl+Alt on non-Apple keyboards, and stops showing the old chords as hints. The empty editor shows the web chords, and the command palette (⌘K) still reaches everything. `src/hooks/webShortcuts.ts`, `src/hooks/appCommandCatalog.ts`, `src/components/EditorLayout.tsx`.

## Sharing

Sharing exists only on the web, and it needs a server with a share API. The self-hosted server in `apps/server` has none, so every sharing surface hides itself when sharing is unavailable.

- **Share button.** A Phosphor `ShareNetwork` button in the note bar, next to the presence avatars and outside the overflow menu. The note bar is visible in every layout, including the phone. The dialog picks this note or the whole vault, takes an email or a GitHub username, sets "Can edit" or "Can view", and lists who has access with a role and a remove button. `src/components/sharing/ShareNoteButton.tsx`, `ShareDialog.tsx`, `ShareInviteForm.tsx`, `SharePeopleList.tsx`.
- **"Shared with me" in the status bar.** In your own vault it is an icon that also offers "Share my vault". In a vault someone shared with you it reads "Shared · Can edit" or "Shared · View only". It lives in the status bar because the phone layout has no sidebar. `src/components/sharing/SharingStatusButton.tsx`, `SharedWithMeDialog.tsx`.
- **A shared vault is its own page.** If Rafael shares his vault with Bianca, she opens it at `/vaults/<id>/` with a full page load. The desktop vault switcher handles local folders, and every remote vault needs its own backend, cache and live documents. `src/lib/sharing/sharedVaultLocation.ts`, `src/lib/vaultBackend/remoteConfig.ts`.
- **"View only" banner.** A viewer gets a read-only editor with a banner above it in the archived-note style. Desktop notes have no read-only reader. `src/components/sharing/SharedReadOnlyBanner.tsx`.
- **"Access removed".** When the owner revokes a share while it is open, a dialog that cannot be closed offers "Shared with me" or "Go to my vault", and the page stops trying to reconnect. Without it you would see an empty editor or endless reconnects and no reason. `src/components/sharing/AccessRevokedDialog.tsx`.
- **Members, guests and anyone with the link.** The dialog says whether an invitation makes a free guest (this note, with the guest places used of 5 per paid seat) or a member (the entire vault), asks to confirm the paid seat before a member is invited, and labels people Member or Guest. "Anyone with the link" sets a note's public link to No access, Can view, Can comment or Can edit, with Copy link. A link visitor reads "Link visitor" in the status bar, the avatars ("LV") and caret labels. Seats and public links belong to a hosted service the desktop does not have ([ADR 0327](../adr/0327-members-guests-and-public-link-visitors.md)). `src/components/sharing/ShareSeatNotice.tsx`, `ShareLinkSection.tsx`, `SharePeopleList.tsx`, `src/components/NotePresence.tsx`, `src/components/collabCursor.ts`.

## The live note page

`/apps/web/collab.html?note=<path>` opens one note for live editing, outside the three-pane shell. The shell reuses a single editor and swaps Markdown into it, and a Yjs document needs an editor built around it from the start.

- **Who is here.** Overlapping initials in the header, one colour per person, the name on hover, and "(you)" on your own. `apps/web/src/collab/PresenceAvatars.tsx`.
- **Other people's cursors.** BlockNote's collaboration cursors and selections, in each person's presence colour, with the name shown while that person is active. `apps/web/src/collab/CollabEditor.tsx`.
- **Sync state.** A badge reads "Connecting…", "Syncing…", "All changes synced" or "Offline. Your changes are kept…" where the desktop status bar has its git controls. Nobody commits from this page; the question is whether the server has the edits. When an edit could not be merged, a notice names the conflict copy the server already wrote. `apps/web/src/collab/CollabStatusBadge.tsx`.
- **Connect form.** Server token, display name and note path, with the token kept in session storage. The page skips the shell's login and navigation on purpose. `apps/web/src/collab/ConnectForm.tsx`.
- **Phone layout.** Header and editor use `100dvh` and the safe-area insets. Avatars are not in the tab order, and each exposes its name as an image label. `apps/web/src/collab/collab.css`.

## Still open

- **The sidebar on a phone.** Types, saved views and favorites are hidden at phone width and nothing else reaches them. They need their own pane ahead of the list, in the same stack.
- **Touch sizing beyond the shell.** `data-touch-input` reaches the sidebar, the note list, the phone back bar and the context menus. The status bar and the editor toolbars still have desktop-sized targets.
