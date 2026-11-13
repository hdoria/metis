# Native UI tests (iOS)

This folder holds 80 Swift files with 150 XCUITest cases that drive the Métis mobile app on a simulator. They tap, swipe, rotate, background and relaunch the real app, which is the only way I can check panel gestures, keyboard geometry, safe-area edges and frame pacing.

CI does not run them. `.github/workflows/ci.yml` has no iOS job, so these are something you run locally on a Mac before you push a change to mobile layout or navigation.

## What you need

- Xcode and a booted iOS simulator. The generated target builds for phone and iPad (`TARGETED_DEVICE_FAMILY` is `1,2`).
- The `xcodeproj` Ruby gem, required by `create_project.rb`.
- The dev app installed on that simulator as `io.github.hdoria.metis.mobile.dev`. Build it with `pnpm mobile:ios`.
- Metro on port 8081 for every test that loads a JavaScript bundle. Start it with `pnpm mobile:start`.

There is no Xcode project checked in. `create_project.rb <directory>` writes one on demand: a UI test bundle target named `TabletPanelGestureTests` at iOS 15.1, Swift 5.0, bundle id `io.github.hdoria.metis.mobile.tablet-gesture-tests`, code signing off, plus a matching scheme. It globs every `*Tests.swift` sitting next to it, so a new file joins the target the moment you save it. No project file to edit, no merge conflicts over one.

## Run the interaction suite

```sh
node apps/mobile/scripts/test-ios-panel-gestures.mjs <SIMULATOR_UDID> [ARTIFACT_DIRECTORY]
```

The script checks two preconditions before it builds anything: Metro has to answer `packager-status:running` on `http://127.0.0.1:8081/status`, and `simctl get_app_container` has to find the dev app on that device. It then regenerates the project, uninstalls `io.github.hdoria.metis.mobile.tablet-gesture-tests.xctrunner`, and runs `xcodebuild test` with parallel testing off.

That uninstall matters. Xcode caches the unsigned runner and will happily re-run yesterday's test code against today's app.

Artifacts go to `$TMPDIR/metis-native-panel-tests` when you pass no directory, with a `panels-<timestamp>.xcresult` bundle inside.

The script runs the whole target. To narrow a run, call `xcodebuild` yourself against the generated project and add a filter:

```sh
xcodebuild -project <artifacts>/project/TabletPanelGestureTests.xcodeproj \
  -scheme TabletPanelGestureTests -destination id=<SIMULATOR_UDID> \
  -only-testing:TabletPanelGestureTests/PhoneNoteCreationTests \
  CODE_SIGNING_ALLOWED=NO test
```

## Run the frame-pacing tests

`test-ios-motion-frames.mjs` measures frame pacing on phone transitions. It needs a build whose probe is logging, so it refuses to start until three variables are set:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_METIS_MOTION_FRAME_PROBE=1` | Turns the frame probe on. `src/qa/mobileMotionFrameLog.ts` stays silent without it, and in a non-dev build. |
| `EXPO_PUBLIC_METIS_MOTION_BUILD_ID` | The commit or build id Metro loaded. Every logged sample has to carry this exact value, which is how the analysis catches a stale bundle. |
| `METIS_MOTION_LOG_PATH` | The file receiving this build's Metro output. The script records its byte size up front and keeps only what the run appends. |

```sh
EXPO_PUBLIC_METIS_MOTION_FRAME_PROBE=1 \
EXPO_PUBLIC_METIS_MOTION_BUILD_ID=$(git rev-parse --short HEAD) \
METIS_MOTION_LOG_PATH=/tmp/metro.log \
node apps/mobile/scripts/test-ios-motion-frames.mjs <SIMULATOR_UDID>
```

Then it builds for testing, relaunches the app through `simctl launch --terminate-running-process` with a QA search string, runs the tests without rebuilding, slices the new Metro output into `simulator-motion.log`, and pipes that through `analyze-motion-frame-log.mjs`. You get `motion-analysis.json` next to a `motion-<timestamp>.xcresult` in `$TMPDIR/metis-motion-frame-qa`. Exit code comes from the native tests first, then from the analysis.

Two optional variables shape the run. `METIS_MOTION_SEARCH` replaces the default launch query. `METIS_MOTION_CHECK` picks one case out of `MobileMotionFrameTests` and the matching analysis flag:

| `METIS_MOTION_CHECK` | Test |
| --- | --- |
| unset | `testListChromeEditorReturnSidebarCloseAndOrganizeSwipeAreReachable` and `testNewNoteHeaderAndBodyEnterTogether` |
| `note-open`, `note-open-route` | `testNoteOpenBodyRenderCountViaEditorEntryRoute` |
| `new-note` | `testNewNoteHeaderAndBodyEnterTogether` |
| `startup` | `testCachedStartupKeepsFirstFrameChromeUsable` |
| `startup-create` | `testCachedStartupCreateActionAcceptsFirstFrameTapWhilePreparationRuns` |
| `launch` | `testLargeVaultLaunchKeepsListChromeReachable` |

### What the analysis asserts

`analyze-motion-frame-log.mjs` reads `METIS_MOTION_FRAME` and `METIS_MOTION_EVENT` lines out of the log, groups the frame samples by id, and checks hard numbers:

- Frame budget: the largest gap between samples in a series stays at or under 16.67 ms (60 fps), with 0.1 ms of slack.
- Monotonic motion: a series never reverses by more than 1.5 px once it has picked a direction.
- The create button holds still when you come back to the list, within 1.5 px.
- A new note's rail travels at least 80% of the viewport width, and the body is ready before the editor state arrives.
- Opening a note renders its body exactly once, with exactly one content fingerprint change.
- The first list frame already has usable chrome.
- Every build id in the log matches `EXPO_PUBLIC_METIS_MOTION_BUILD_ID`.

Set `METIS_MOTION_EXPECT_PREPARATION_DELAY_MS` above zero when the fixture delays workspace preparation; a missing `native-workspace-prepared` event then counts as preparation still pending, and the editor has to open before it.

## How a test talks to the app

Tests pass a URL query to the app, either as the `--metis-mobile-search` launch argument or as the `METIS_MOBILE_SEARCH` launch environment value. The environment wins when both are set. The contract lives in `src/native/mobileNativeKeyCommandsContract.ts`, and the query is parsed in `src/screens/MobileUiLab.tsx`.

```swift
app.launchArguments = ["--metis-mobile-search",
  "?source=fixture&phoneState=list&editorMode=source&qaRun=phone-create"]
```

| Parameter | Values | Effect |
| --- | --- | --- |
| `source` | `fixture`, `native` / `native-vault`, `dev-vault` / `local-vault`, `host-vault` | Which vault the app opens. `fixture` is the bundled sample content and the only safe default. |
| `phoneState` | `editor`, `properties`, `sidebar` | Phone screen to start on. Anything else falls back to the note list. |
| `editorMode` | `source`, `wysiwyg` | Editor mode at launch. |
| `tabletPanels` | `all` | Forces the three-panel desktop layout. |
| `commandPalette` | `1` | Opens the command palette at launch. |
| `layoutProbe` | `1` | Turns on the layout readout, and selects the fixture source when no `source` is given. |
| `metricSink` | URL | Where layout metrics get posted. Read only when `layoutProbe=1`. |
| `qaRun` | any string | Run label in the QA logs. Defaults to `interactive`. |

Most cases target `io.github.hdoria.metis.mobile.dev`. The OTA tests use `io.github.hdoria.metis.mobile.ota-validation` instead, and one case drives `com.apple.springboard` to check behavior outside the app.

## Fixture gates

Anything that writes to a real vault is gated behind an environment variable and skips by default. The skip messages say it plainly: these need an empty disposable vault, never your own notes. Create a throwaway vault for them, something like `~/Documents/sumi-qa`, and point the fixture at that.

| Variable | Expected value | Gates |
| --- | --- | --- |
| `METIS_QA_FRESH_STARTER` | `1` | `MobileStarterVaultTests`, `MobileSingleTapReliabilityTests` |
| `METIS_QA_DEFAULT_NOTE_TYPE` | `1` | `MobileDefaultNoteTypeTests` |
| `METIS_QA_PUBLIC_CLONE` | `1` | `MobileCloneProgressTests` |
| `METIS_QA_AUTHENTICATED_CLONE` | `1` | `TabletAuthenticatedRepositoryTests` |
| `METIS_QA_SYNC_CONFLICT` | `1` | `TabletSyncConflictTests` |
| `METIS_QA_VAULT_CATALOG` | `1` | `TabletVaultCatalogTests` |
| `METIS_QA_SOURCE_FIND` | `1` | `TabletSourceFindTests` |
| `METIS_QA_MOUNTED_REFRESH` | `1` | `MobileMountedRefreshTests`, `MobileReloadCommandTests` |
| `METIS_QA_EDITOR_PROCESS` | `1` | `MobileEditorResumeTests` |
| `METIS_QA_LINKED_FOCUS` | `1` | `MobileEditorFocusTests` |
| `METIS_QA_SNAPSHOT_CACHE` | `1` | `MobileSnapshotCacheTests`, which also reads a title from `METIS_QA_SNAPSHOT_TITLE` |
| `METIS_LARGE_VAULT_QA` | `1` | `MobileLargeVaultReadOnlyTests` |
| `METIS_RAIL_OWNED_VAULT` | `1` | `PhonePanelContinuityTests` |
| `METIS_QA_PENDING_CATALOG` | scenario name | `MobilePendingCatalogTests` |
| `METIS_QA_RECOVERY` | scenario name | `MobileVaultRecoveryTests` |
| `METIS_SYNC_QA_LABEL` | remote label | `MobileSidebarSyncTests` |
| `METIS_STARTUP_QA_MARKER` | marker string | `MobileStartupVaultTests`, which fails when it is missing, where the others skip |

`METIS_QA_GESTURE_TRACE_URL` is optional and additive: set it and `MobileInspectorContextTests` appends `layoutProbe=1` plus a `metricSink` pointing at your URL.

## Writing a test

Find elements by accessibility identifier, never by visible label. The identifiers are the contract between the React Native tree and these tests, and they are stable where labels are localized. The ones you will reach for most:

| Identifier | Surface |
| --- | --- |
| `phone-note-list-screen`, `phone-editor-screen`, `phone-properties-screen`, `phone-sidebar-screen` | Phone screens |
| `note-list-panel`, `editor-panel`, `properties-panel`, `workspace-sidebar-panel` | Panels on both idioms |
| `note-list-create-action` | The create button at the bottom of the list |
| `editor-markdown-input`, `editor-wysiwyg-input` | Editor inputs per mode |
| `editor-source-action` | Toggles source and rich text |
| `editor-toolbar-title`, `note-list-toolbar-title` | Titles worth asserting on |
| `editor-formatting-toolbar`, `editor-format-bold` | Formatting bar |
| `mobile-command-palette-input` | Command palette |
| `note-row-<filename>` | A specific row, for example `note-row-aurora-labor-defense.md` |

`MobilePanelNavigation`, defined at the top of `MobilePanelNavigationTests.swift`, holds the shared gesture helpers: `back`, `openSidebar`, `openProperties`, `toggleProperties`, plus `swipe`, `drag` and a `wait` that fails after 10 seconds. Use them for every edge drag. They wait for the panel to settle at its final frame, which a hand-written drag will not.

Two habits worth copying from the existing tests. Set `continueAfterFailure = false` so the first bad assertion stops the run while the screen still shows why. And attach a screenshot with `lifetime = .keepAlways` at the points you would want to look at after a failure; the `.xcresult` bundle keeps them.
