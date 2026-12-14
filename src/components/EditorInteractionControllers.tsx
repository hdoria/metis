import { LinkToolbarExtension } from '@blocknote/core/extensions'
import {
  type FormattingToolbarProps,
  GridSuggestionMenuController,
  LinkToolbarController,
  SideMenuController,
  type SideMenuProps,
  SuggestionMenuController,
  type useCreateBlockNote,
} from '@blocknote/react'
import { useCallback } from 'react'
import type { AppLocale } from '../lib/i18n'
import { errorMessageIncludes } from '../utils/vaultErrors'
import type { SuggestionAction, useSuggestionMenuItems } from './singleEditorSuggestionItems'
import { MetisFilePanelController } from './MetisFilePanel'
import { MetisLinkToolbar } from './MetisLinkToolbar'
import { MetisSlashMenu } from './MetisSlashMenu'
import { MetisTableHandlesController } from './MetisTableHandles'
import { MetisCollapsedHeadingsController, MetisSideMenu } from './metisBlockNoteSideMenu'
import { MetisFormattingToolbar, MetisFormattingToolbarController } from './metisEditorFormatting'
import { WikilinkEditController } from './WikilinkEditController'
import { type WikilinkSuggestionItem, WikilinkSuggestionMenu } from './WikilinkSuggestionMenu'

type EditorInteractionControllersProps = ReturnType<typeof useSuggestionMenuItems> & {
  editor: ReturnType<typeof useCreateBlockNote>
  locale: AppLocale
  onToolbarMouseDown: (event: Pick<React.MouseEvent<HTMLElement>, 'target' | 'preventDefault'>) => void
  runEditorAction: (action: SuggestionAction) => void
  vaultPath?: string
}

type LinkToolbarElementLookup = {
  getLinkElementAtPos: (position: number) => HTMLAnchorElement | null
}

const guardedLinkToolbarExtensions = new WeakSet<LinkToolbarElementLookup>()

function isUnavailableEditorViewError(error: unknown) {
  return errorMessageIncludes(error, '[tiptap error]', 'editor view is not available')
}

function guardLinkToolbarElementLookup(extension: LinkToolbarElementLookup) {
  if (guardedLinkToolbarExtensions.has(extension)) return

  const getLinkElementAtPos = extension.getLinkElementAtPos.bind(extension)
  extension.getLinkElementAtPos = (position) => {
    try {
      return getLinkElementAtPos(position)
    } catch (error) {
      if (isUnavailableEditorViewError(error)) return null
      throw error
    }
  }
  guardedLinkToolbarExtensions.add(extension)
}

function MetisLinkToolbarController({
  editor,
  ...props
}: React.ComponentProps<typeof LinkToolbarController> & Pick<EditorInteractionControllersProps, 'editor'>) {
  const extension = editor.getExtension?.(LinkToolbarExtension)
  if (extension) guardLinkToolbarElementLookup(extension)

  return <LinkToolbarController {...props} />
}

function EditorToolbarControllers({
  editor,
  getWikilinkRetargetItems,
  locale,
  onToolbarMouseDown,
  vaultPath,
}: Pick<EditorInteractionControllersProps, 'editor' | 'getWikilinkRetargetItems' | 'locale' | 'onToolbarMouseDown' | 'vaultPath'>) {
  const sideMenu = useCallback((props: SideMenuProps) => <MetisSideMenu {...props} locale={locale} />, [locale])
  const formattingToolbar = useCallback(
    (props: FormattingToolbarProps) => (
      <MetisFormattingToolbar {...props} locale={locale} vaultPath={vaultPath} />
    ),
    [locale, vaultPath],
  )
  const linkToolbar = useCallback(
    (props: React.ComponentProps<typeof MetisLinkToolbar>) => (
      <MetisLinkToolbar {...props} vaultPath={vaultPath} />
    ),
    [vaultPath],
  )
  const floatingUIOptions = { elementProps: { onMouseDownCapture: onToolbarMouseDown } }

  return (
    <>
      <MetisCollapsedHeadingsController />
      <SideMenuController sideMenu={sideMenu} />
      <MetisFormattingToolbarController
        formattingToolbar={formattingToolbar}
        floatingUIOptions={floatingUIOptions}
      />
      <MetisLinkToolbarController
        editor={editor}
        linkToolbar={linkToolbar}
        floatingUIOptions={floatingUIOptions}
      />
      <WikilinkEditController locale={locale} getItems={getWikilinkRetargetItems} />
      <MetisFilePanelController />
      <MetisTableHandlesController locale={locale} />
    </>
  )
}

function EditorSuggestionControllers({
  getAtWikilinkItems,
  getEmojiItems,
  getSlashMenuItems,
  getWikilinkItems,
  runEditorAction,
}: Pick<
  EditorInteractionControllersProps,
  'getAtWikilinkItems' | 'getEmojiItems' | 'getSlashMenuItems' | 'getWikilinkItems' | 'runEditorAction'
>) {
  const handleItemClick = useCallback(
    (item: WikilinkSuggestionItem) => runEditorAction(item.onItemClick),
    [runEditorAction],
  )

  return (
    <>
      <SuggestionMenuController
        triggerCharacter="/"
        getItems={getSlashMenuItems}
        suggestionMenuComponent={MetisSlashMenu}
      />
      <GridSuggestionMenuController triggerCharacter=":" columns={10} minQueryLength={1} getItems={getEmojiItems} />
      <SuggestionMenuController
        triggerCharacter="[["
        getItems={getWikilinkItems}
        suggestionMenuComponent={WikilinkSuggestionMenu}
        onItemClick={handleItemClick}
      />
      <SuggestionMenuController
        triggerCharacter="@"
        getItems={getAtWikilinkItems}
        suggestionMenuComponent={WikilinkSuggestionMenu}
        onItemClick={handleItemClick}
      />
    </>
  )
}

export function EditorInteractionControllers(props: EditorInteractionControllersProps) {
  return (
    <>
      <EditorToolbarControllers {...props} />
      <EditorSuggestionControllers {...props} />
    </>
  )
}
