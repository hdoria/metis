import { memo, useCallback, useEffect } from "react";
import { useNoteListPaintedMark } from "../hooks/useNoteListPaintedMark";
import { usePhoneNoteOpener } from "../hooks/phoneNoteStackStore";
import type { NoteListMultiSelectionCommands } from "./note-list/multiSelectionCommands";
import { NoteListKanban, type NoteListKanbanProps } from "./note-list/NoteListKanban";
import { KanbanToolbar } from "./note-list/KanbanToolbar";
import { useSavedViewPresentation, type SavedViewPresentationOptions } from "./note-list/useSavedViewPresentation";
import { NoteListLayout } from "./note-list/NoteListLayout";
import { useMultiSelectKeyboard } from "./note-list/useMultiSelectKeyboard";
import { useNoteListDeletionFocus } from "./note-list/useNoteListDeletionFocus";
import {
	type NoteListProps,
	useNoteListModel,
} from "./note-list/useNoteListModel";

type KanbanSurface = NonNullable<SavedViewPresentationOptions["surface"]> & {
	vaultPath: string;
	contentGeneration: number;
	entryMembershipReady: boolean;
	verifyCachedEntryMembership?: () => void;
	moveCard: NoteListKanbanProps["moveCard"];
};

type NoteListInnerProps = NoteListProps & {
	kanban?: KanbanSurface;
	onBulkOrganize?: (paths: string[]) => void;
	multiSelectionCommandRef?: React.MutableRefObject<NoteListMultiSelectionCommands | null>;
};

function savedViewControls({ kanban, presentation, onOpenNote, selectedNote, locale }: {
	kanban?: KanbanSurface;
	presentation: ReturnType<typeof useSavedViewPresentation>;
} & Pick<NoteListKanbanProps, "onOpenNote" | "selectedNote" | "locale">) {
	if (!presentation.context || !kanban) return {};
	const { view, hostKey } = presentation.context;
	const { mode, observed, onModeChange, onPropertyChange, onReorder } = presentation;
	return {
		toolbar: <KanbanToolbar key={"toolbar:" + hostKey} view={view} mode={mode} property={observed.property}
			availableKeys={observed.candidateKeys} onModeChange={onModeChange} onPropertyChange={onPropertyChange} locale={locale} />,
		board: mode === "kanban" && <NoteListKanban key={"board:" + hostKey} view={view} columns={observed.columns}
			property={observed.property} selectedNote={selectedNote} moveCard={kanban.moveCard} onOpenNote={onOpenNote}
			canReorder={presentation.canReorder} onReorder={onReorder} locale={locale} />,
	};
}

function useListBulkActions({ model, boardActive, multiSelectionCommandRef, onBulkOrganize, onBulkDeletePermanently }: {
	model: ReturnType<typeof useNoteListModel>;
	boardActive: boolean;
} & Pick<NoteListInnerProps, "multiSelectionCommandRef" | "onBulkOrganize" | "onBulkDeletePermanently">) {
	const handleBulkOrganize = useCallback(() => {
		const paths = [...model.multiSelect.selectedPaths];
		model.multiSelect.clear();
		onBulkOrganize?.(paths);
	}, [model.multiSelect, onBulkOrganize]);

	const organizeSelected = onBulkOrganize ? handleBulkOrganize : undefined;
	const deleteSelected = onBulkDeletePermanently ? model.handleBulkDeletePermanently : undefined;
	const clearMultiSelect = model.multiSelect.clear;
	useEffect(() => { if (boardActive) clearMultiSelect(); }, [boardActive, clearMultiSelect]);
	useMultiSelectKeyboard({
		enabled: !boardActive,
		multiSelect: model.multiSelect,
		isEntityView: model.isEntityView,
		onBulkOrganize: organizeSelected,
		onBulkDelete: deleteSelected,
		enableActionShortcuts: !multiSelectionCommandRef,
	});

	useEffect(() => {
		if (boardActive || !multiSelectionCommandRef) return;

		multiSelectionCommandRef.current = {
			selectedPaths: [...model.multiSelect.selectedPaths],
			deleteSelected,
			organizeSelected,
		};

		return () => {
			multiSelectionCommandRef.current = null;
		};
	}, [
		boardActive,
		deleteSelected,
		organizeSelected,
		model.multiSelect.selectedPaths,
		multiSelectionCommandRef,
	]);

	return organizeSelected;
}

function useVerifySelectedView(hostKey?: string, verify?: () => void) {
	useEffect(() => { if (hostKey) verify?.(); }, [hostKey, verify]);
}

function NoteListInner({
	onBulkOrganize,
	kanban,
	multiSelectionCommandRef,
	...props
}: NoteListInnerProps) {
	// On the phone a tapped note takes the screen, the open one included.
	const onReplaceActiveTab = usePhoneNoteOpener(props.onReplaceActiveTab);
	const model = useNoteListModel({ ...props, onReplaceActiveTab });
	const view = model.selectedView;
	const presentation = useSavedViewPresentation({
		view, filtered: model.filtered, searched: model.searched, vaultPath: kanban?.vaultPath ?? "",
		collectionReady: !props.loading && kanban?.entryMembershipReady === true,
		contentGeneration: kanban?.contentGeneration ?? 0, surface: kanban,
	});
	useVerifySelectedView(presentation.context?.hostKey, kanban?.verifyCachedEntryMembership);
	const boardActive = presentation.mode === "kanban";
	useNoteListPaintedMark(model.visibleEntries.length > 0);
	useNoteListDeletionFocus({
		entries: props.entries,
		visible: model.visibleEntries,
		selection: props.selection,
		loading: boardActive || !!props.loading,
		openNote: props.onReplaceActiveTab,
		focusList: model.focusNoteList,
	});

	const handleBulkOrganize = useListBulkActions({ model, boardActive, multiSelectionCommandRef, onBulkOrganize,
		onBulkDeletePermanently: props.onBulkDeletePermanently });

	return (
		<NoteListLayout
			{...model}
			{...savedViewControls({ kanban, presentation, onOpenNote: onReplaceActiveTab, selectedNote: props.selectedNote, locale: props.locale })}
			handleBulkOrganize={handleBulkOrganize}
		/>
	);
}

export const NoteList = memo(NoteListInner);
