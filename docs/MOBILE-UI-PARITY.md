# Mobile UI parity

The Expo app in `apps/mobile` opens the same vault as the desktop app ([ADR 0008](adr/0008-expo-mobile-app-reads-the-same-vault.md)). If Helena opens `project-aurora-labor-defense.md` on her iPad, she should see the same note type, the same icon, the same property rows and the same words as on her Mac.

Keeping that true by hand does not scale. So parity here is enforced by code: four inventories that fail `pnpm mobile:test` or `pnpm mobile:typecheck` when a surface drifts.

## What is actually shared

There is no shared package and no path alias. `apps/mobile/tsconfig.json` sets `baseUrl` to null, and `metro.config.js` watches the workspace root. Mobile reaches into the desktop tree with plain relative imports like `../../../../src/utils/noteSort`.

Three things come across that way:

**Vault logic.** Pure TypeScript with no DOM: `relationshipKeys`, `systemMetadata`, `noteSlug`, `noteSort`, `editorFind`, `fuzzyMatch`, `wikilinkSuggestions`, `viewSchema`, `viewOrdering`, `viewFilterEvaluation`, `viewFilename`, `filterDates`, `dateDisplay`, `colorUtils`, `emoji`, `externalUrl`, `deepLinks`, `propertyLabels`, plus `src/shared/typeLabels` and `src/shared/appCommandManifest.json`. `mobileSavedViews.ts` runs the desktop filter engine. `mobileNoteSearch.ts` runs the desktop fuzzy matcher.

**Copy.** `apps/mobile/src/i18n/mobileText.ts` imports `src/lib/locales/en.json` directly and types its key against it, so a renamed key is a compile error. The 130 `mobile.*` keys live in that same catalog, which means `pnpm l10n:validate` covers mobile strings with no mobile-specific step ([ADR 0012](adr/0012-en-json-is-the-canonical-locale-keyset.md)). Mobile reads English only; there is no locale setting in `mobileSettings.ts`.

**Colors.** `apps/mobile/scripts/generate-desktop-themes.ts` parses `src/index.css` with postcss and writes `src/ui/theme/desktopThemes.generated.json`, light and dark, with `var()` references resolved and cycles rejected. `mobilePalette.ts` maps semantic roles onto those variables (`app` to `--surface-app`, `blue` to `--accent-blue`), `nativewindPalette.ts` converts hex to the HSL triples nativewind wants, and `MobileThemeProvider` applies them with `vars()`. No package.json script runs the generator, so you run it by hand after touching desktop theme variables.

Pixel metrics are copied, not generated. `src/ui/desktopParity.ts` holds the desktop constants (sidebar 260, note list 340, inspector 300), and `mobileMetrics.ts` scales the whole set by the `uiScale` setting, which defaults to 1.2. Radii and border widths stay unscaled. `tests/mobile-ui-desktopParitySources.ts` re-reads `src/index.css` and `src/theme.json` on every Playwright run and fails when those constants fall behind.

## What is rebuilt

| Area | Desktop | Mobile |
| --- | --- | --- |
| Rich text editor | BlockNote ([ADR 0005](adr/0005-blocknote-editor-with-a-yjs-markdown-codec.md)) | Tiptap in a WebView through `@10play/tentap-editor` |
| Source editor | `RawEditorView.tsx` | `MobileMarkdownSourceEditor.tsx` |
| Markdown and frontmatter writes | desktop vault code | `localVaultMarkdown.ts`, `localVaultFrontmatter.ts`, `mobileFrontmatterWrites.ts`, `mobileViewYaml.ts` |
| Git | Tauri commands in Rust | isomorphic-git over Expo FileSystem (`src/workspace/git/`, `expoGitFileSystem.ts`) |
| Type icons | `@phosphor-icons/react` with `iconRegistry.ts` | `phosphor-react-native` with `MobileWorkspaceIconResolver.tsx` |

The two editors are the biggest gap, and it is deliberate. A WebView-hosted Tiptap gives real touch behavior for selection, tables and the slash menu; BlockNote in a WebView did not. The cost is two editors to keep honest, which is what `mobileEditorParityInventory.ts` exists for.

Icons are the weakest seam. Both sides read an icon name out of the Type document's frontmatter, then resolve it independently: desktop through a lazy glob over the Phosphor CSR build, mobile through a normalized-name lookup with its own alias table (`inbox` to `tray`, `project` to `folderopen`, `person` to `users`). The type-to-color tables are duplicated too, in `src/utils/typeColors.ts` and `apps/mobile/src/workspace/mobileWorkspaceTypeTone.ts`. No test compares them. Change one, check the other.

## The four inventories

| Inventory | Entries | What breaks |
| --- | --- | --- |
| `src/ui/mobileParityInventory.ts` | 49 | `mobileParityInventory.test.ts` globs `src/ui/*.tsx`, `src/components/workspace/*.tsx` and `src/screens/Tablet*.tsx`, then asserts the inventory lists exactly that set. A new visible component fails the test until you name its desktop source, contracts and assertions. |
| `src/ui/mobileEditorParityInventory.ts` | 29 | Editor surfaces, same shape. |
| `src/workspace/mobileEditingParityInventory.ts` | 39 | One entry per edit operation, each with a `desktopParity` sentence, an `evidence` list and the surfaces it touches. `mobileEditingParityInventoryGaps()` returns anything missing one of the three. |
| `src/workspace/mobileDesktopCommandParity.ts` | 49 | Keyed by `keyof typeof appCommandManifest.commands` with `satisfies`, so adding a desktop command to the manifest is a mobile compile error until you classify it. |

Command parity today: 25 implemented, 5 mobile-adapted, 19 out of scope, 0 gaps.

One of those classifications is stale. Six Git commands (`vaultAddRemote`, `vaultCommitPush`, `vaultPull`, `vaultResolveConflicts`, `goChanges`, `vaultViewChanges`) are marked out of scope with the note that Git sync is excluded from the mobile batch. The Git code shipped anyway: clone, device-code sign-in, local commit, sync with retry, auto-git and conflict review all exist under `src/workspace/git/` and `src/components/vaults/`. Trust the code over that table until someone reclassifies those rows.

## Surface map

| Mobile | Desktop |
| --- | --- |
| `MobileWorkspaceSidebar.tsx`, `MobileWorkspaceSidebarFolderTree.tsx` | `SidebarParts.tsx`, `FolderTree.tsx` |
| `MobileNoteListPanel.tsx`, `MobileNoteListItems.tsx`, `ui/MobileListRow.tsx` | `NoteList.tsx`, `note-list/NoteListHeader.tsx`, `NoteItem.tsx` |
| `MobileNoteListBulkActionBar.tsx` | `BulkActionBar.tsx` |
| `MobilePropertiesPanel.tsx`, `MobilePropertyRows.tsx`, `MobileRelationshipRows.tsx` | `Inspector.tsx`, `inspector/RelationshipsPanel`, `inspector/BacklinksPanel`, `DynamicPropertiesPanel.tsx` |
| `TabletEditorPanel.tsx`, `MobileWysiwygMarkdownEditor.native.tsx` | `Editor.tsx`, `BreadcrumbBar.tsx` |
| `MobileEditorFindBar.tsx`, `MobileEditorFindSheet.tsx` | `RawEditorFindBar.tsx` |
| `MobileTableOfContentsSheet.tsx` | `TableOfContentsPanel.tsx` |
| `MobileCommandPalette.tsx` | `CommandPalette.tsx` |
| `MobileFilePreview.tsx` | `FilePreview.tsx` |
| `MobileViewFilterBuilder.tsx`, `MobileSortPicker.tsx` | `FilterBuilder.tsx`, `SortDropdown.tsx` |
| `MobileWysiwygSlashMenu.native.tsx` | `MetisSlashMenu.tsx` |
| `settings/MobileSettingsSheet.tsx` | `SettingsPanel.tsx` |

`components/vaults/*` (vault manager, GitHub account, clone progress, conflict review) has desktop analogues in `CloneVaultModal.tsx`, `ConflictResolverModal.tsx` and `CommitDialog.tsx`, with no inventory entries yet.

## Phone and tablet

`App.tsx` mounts `MobileUiLab`, and `useMobileDeviceLayout` picks the shell: the iPad flag on iOS, width at or above 900 on web, otherwise a shortest screen side of 600 or more.

Tablet (`TabletWorkspace.tsx`) runs the desktop panel layout with swipe and resize gestures. `?tabletPanels=all` forces all panels open.

Phone (`PhoneWorkspace.tsx`) splits the same panels into four screens: `sidebar`, `list`, `editor`, `properties`, in slots named `phone-sidebar-slot` through `phone-properties-slot`. Transitions run on a rail (`phonePanelRail.ts`, `PhoneWorkspaceTransition.tsx`) so a swipe always settles on a whole screen. `?phoneState=` selects the starting screen.

## What mobile writes

With a native vault, writes are supported. The kinds in `mobileWorkspaceEditing.types.ts`: `createNote`, `deleteNote`, `saveNote`, `moveNote`, `createFolder`, `renameFolder`, `deleteFolder`, `saveView`, `deleteView`, `saveVaultConfig`. They queue through `workspaceWriteQueue.ts` and land through the `metis-workspace-access` native module.

The 39 editing inventory entries cover note create, delete, rename, move, content and type changes; property and relationship edits including creating a relationship target; folder and Type document lifecycle with restore; view create, update, delete and restore; archive, organize, favorites and reorder; bulk edit; text file content; undo and redo.

Three sources are read-only, and `MobileSyncStatus.kind` includes `readOnly` for them. The dev vault bridge throws on persist, the fixture repository no-ops, and the `host` source writes to injected `window` globals for Playwright. In `readOnly` or `noVault`, tapping create opens the native vault picker instead of making a note.

File kinds are `markdown`, `text` and `binary`. Text files are editable. Images and PDFs preview, with PDF on iOS only. Frontmatter state reports `unsupported` for anything that is not Markdown.

Out of scope on purpose: AI chat, MCP install, diff and changes views, window zoom, open in new window, restore deleted note, vault remove and vault repair.

## Mobile-only parts

Nothing on desktop corresponds to these, so they get reviewed on their own terms:

- `components/ui/` (shadcn-style primitives on `@rn-primitives/*`) and `ui/` (`MobilePanel`, `MobileToolbar`, `MobileChip`, `MobileListRow`).
- Safe areas and keyboard: `MobilePanelSafeArea.tsx`, `MobileKeyboardAvoidingView.tsx`, `useMobileBottomInset.ts`.
- Gestures on Reanimated and Gesture Handler: the phone rail, tablet panel drag and resize, `horizontalSwipePolicy.ts`, swipeable note rows, pull-to-sync.
- Sheets, since phones have no popovers: action sheets, quick open, find, table of contents, settings, the various More menus.
- Formatting toolbars: wide on tablet (`MobileMarkdownFormattingToolbar.tsx`), compact on phone (`MobileCompactFormattingToolbar.tsx`), with table commands appearing only inside a table.
- Native modules in `apps/mobile/modules/`: workspace access, hardware key commands, crash reporting.
- A bundled starter vault, Expo OTA update settings, and a `src/qa/` directory of in-app probes turned on by query parameters.

## Checking a change

```sh
pnpm mobile:lint
pnpm mobile:typecheck
pnpm mobile:test          # vitest, src/**/*.test.ts, node environment
pnpm l10n:validate
pnpm mobile:qa:screenshots
```

`mobile:qa:screenshots` exports the web bundle and runs `apps/mobile/playwright.config.ts`: Chromium at three viewports, `tablet-landscape` 1366x1024, `tablet-portrait` 1024x1366 and `phone-portrait` 390x844. `tests/mobile-ui-lab.spec.ts` drives the app through fixture scenarios (`empty-inbox`, `long-title`, `property-heavy`, `folder-tree`), writes screenshots plus a `manifest.json` to `/tmp/metis-mobile-ui-screenshots`, and runs three assertions beyond the images: the sidebar layout probe, computed-style desktop parity from `mobile-ui-parityAssertions.ts`, and the token drift check.

One pixel baseline is committed, `tablet-landscape-parity-baseline-tablet-landscape-darwin.png`, at `maxDiffPixelRatio: 0.002`, macOS and tablet landscape only. Phone and tablet-portrait captures are for review by eye; nothing diffs them. Nothing renders desktop and mobile side by side; parity is checked through constants and computed styles.

For real touch behavior, gestures, keyboard geometry and process relaunch, use the XCUITest suite in `apps/mobile/native-ui-tests/`. None of this runs in CI: `.github/workflows/ci.yml` has no mobile job, and the root `pnpm test` covers `src/**` only. Every mobile check above is one you run yourself.
