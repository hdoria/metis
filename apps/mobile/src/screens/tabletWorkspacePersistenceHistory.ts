import type { Dispatch, SetStateAction } from "react";
import { useCallback, useRef } from "react";
import type { MobileWorkspaceEdit } from "../workspace/mobileWorkspaceEditing";
import type { MobileWorkspaceSnapshot } from "../workspace/mobileWorkspaceModel";
import {
	type MobileWorkspaceHistoryEntry,
	mobileWorkspaceHistoryEntry,
	recordMobileWorkspaceHistory,
} from "./tabletWorkspaceHistory";
import type { WorkspaceEditOptions } from "./usePreparedWorkspaceEdits";

type WorkspaceHistory = {
	future: MobileWorkspaceHistoryEntry[];
	past: MobileWorkspaceHistoryEntry[];
};
type WorkspaceHistorySetter = Dispatch<SetStateAction<WorkspaceHistory>>;

export function useWorkspaceHistoryControls({
	applyWorkspaceEdit,
	setWorkspaceHistory,
	workspaceHistory,
}: {
	applyWorkspaceEdit: (
		edit: MobileWorkspaceEdit,
		options?: WorkspaceEditOptions,
	) => Promise<unknown>;
	setWorkspaceHistory: WorkspaceHistorySetter;
	workspaceHistory: WorkspaceHistory;
}) {
	const historyPending = useRef(false);
	const applyEntry = useCallback(
		async (entry: MobileWorkspaceHistoryEntry, direction: "redo" | "undo") => {
			const edits = direction === "undo" ? entry.undoEdits : entry.redoEdits;
			const needsViewAcknowledgement = edits.some((edit) => edit.type === "deleteView" || edit.type === "restoreView");
			let acknowledged = Promise.resolve(!needsViewAcknowledgement);
			const result = await applyWorkspaceEdit(
				{ type: "bulkEdit", edits },
				{
					recordHistory: false,
					onViewPersistence: (pending) => { acknowledged = pending; },
				},
			);
			return Boolean(result) && (await acknowledged);
		},
		[applyWorkspaceEdit],
	);
	const undoWorkspaceEdit = useHistoryDirection(
		"undo",
		applyEntry,
		historyPending,
		setWorkspaceHistory,
		workspaceHistory,
	);
	const redoWorkspaceEdit = useHistoryDirection(
		"redo",
		applyEntry,
		historyPending,
		setWorkspaceHistory,
		workspaceHistory,
	);
	return {
		canRedoWorkspaceEdit: isHistoryEntryReady(workspaceHistory.future[0]),
		canUndoWorkspaceEdit: isHistoryEntryReady(workspaceHistory.past.at(-1)),
		redoWorkspaceEdit,
		undoWorkspaceEdit,
	};
}

function isHistoryEntryReady(entry: MobileWorkspaceHistoryEntry | undefined): entry is MobileWorkspaceHistoryEntry {
	return entry !== undefined && !entry.pendingViewWrite;
}

function useHistoryDirection(
	direction: "redo" | "undo",
	applyEntry: (
		entry: MobileWorkspaceHistoryEntry,
		direction: "redo" | "undo",
	) => Promise<unknown>,
	historyPending: { current: boolean },
	setWorkspaceHistory: WorkspaceHistorySetter,
	workspaceHistory: WorkspaceHistory,
) {
	return useCallback(async () => {
		const entry =
			direction === "undo"
				? workspaceHistory.past.at(-1)
				: workspaceHistory.future[0];
		if (!isHistoryEntryReady(entry) || historyPending.current) return;
		historyPending.current = true;
		try {
			if (!(await applyEntry(entry, direction))) return;
			setWorkspaceHistory((current) => settleHistoryReplay({ direction, entry, current, invoked: workspaceHistory }));
		} finally {
			historyPending.current = false;
		}
	}, [
		applyEntry,
		direction,
		historyPending,
		setWorkspaceHistory,
		workspaceHistory,
	]);
}

function settleHistoryReplay({ direction, entry, current, invoked }: {
	direction: "redo" | "undo";
	entry: MobileWorkspaceHistoryEntry;
	current: WorkspaceHistory;
	invoked: WorkspaceHistory;
}) {
	return direction === "undo" ? settleUndo(current, entry) : settleRedo(current, entry, invoked.past);
}

function settleUndo(history: WorkspaceHistory, entry: MobileWorkspaceHistoryEntry): WorkspaceHistory {
	const index = history.past.indexOf(entry);
	if (index === -1) return history;
	const past = history.past.filter((candidate) => candidate !== entry);
	const future = index === history.past.length - 1 ? [entry, ...history.future] : history.future;
	return { past, future };
}

function settleRedo(history: WorkspaceHistory, entry: MobileWorkspaceHistoryEntry, previousPast: MobileWorkspaceHistoryEntry[]): WorkspaceHistory {
	const future = history.future.filter((candidate) => candidate !== entry);
	if (history.future.includes(entry)) return { past: [...history.past, entry], future };
	if (!history.past.length) return history;
	const index = history.past.reduce((after, candidate, i) => previousPast.includes(candidate) ? i + 1 : after, 0);
	return { past: [...history.past.slice(0, index), entry, ...history.past.slice(index)], future };
}

export function recordWorkspaceEditHistory({
	edit,
	options,
	previousSnapshot,
	resultSnapshot,
	setWorkspaceHistory,
	pendingViewWrite,
}: {
	edit: MobileWorkspaceEdit;
	options: WorkspaceEditOptions;
	previousSnapshot: MobileWorkspaceSnapshot;
	resultSnapshot: MobileWorkspaceSnapshot;
	setWorkspaceHistory: WorkspaceHistorySetter;
	pendingViewWrite: boolean;
}) {
	if (options.recordHistory === false) return null;
	const historyEntry = mobileWorkspaceHistoryEntry(previousSnapshot, resultSnapshot, edit);
	const entry = historyEntry && pendingViewWrite
		? { ...historyEntry, pendingViewWrite: true as const }
		: historyEntry;
	setWorkspaceHistory((history) =>
		recordMobileWorkspaceHistory(history, entry),
	);
	return entry;
}

export function settleWorkspaceViewHistory(
	entry: MobileWorkspaceHistoryEntry,
	saved: boolean,
	setWorkspaceHistory: WorkspaceHistorySetter,
) {
	setWorkspaceHistory((history) => {
		if (!history.past.includes(entry)) return history;
		const settled = { ...entry, pendingViewWrite: undefined };
		const past = saved
			? history.past.map((candidate) => candidate === entry ? settled : candidate)
			: history.past.filter((candidate) => candidate !== entry);
		return { ...history, past };
	});
}
