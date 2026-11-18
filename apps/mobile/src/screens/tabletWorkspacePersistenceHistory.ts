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
type HistoryFrame = { setWorkspaceHistory: WorkspaceHistorySetter; workspaceHistory: WorkspaceHistory };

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
	const historyPending = useRef(new WeakSet<WorkspaceHistorySetter>());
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
	const frame = { setWorkspaceHistory, workspaceHistory };
	const undoWorkspaceEdit = useHistoryDirection(
		"undo",
		applyEntry,
		historyPending,
		frame,
	);
	const redoWorkspaceEdit = useHistoryDirection(
		"redo",
		applyEntry,
		historyPending,
		frame,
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

type HistoryDirection = "redo" | "undo";
type ApplyHistoryEntry = (entry: MobileWorkspaceHistoryEntry, direction: HistoryDirection) => Promise<unknown>;
type HistoryReplay = {
	entry: MobileWorkspaceHistoryEntry;
	applyEntry: ApplyHistoryEntry;
	setWorkspaceHistory: WorkspaceHistorySetter;
};

function useHistoryDirection(
	direction: HistoryDirection,
	applyEntry: ApplyHistoryEntry,
	historyPending: { current: WeakSet<WorkspaceHistorySetter> },
	{ setWorkspaceHistory, workspaceHistory }: HistoryFrame,
) {
	return useCallback(async () => {
		const entry = direction === "undo" ? workspaceHistory.past.at(-1) : workspaceHistory.future[0];
		if (!isHistoryEntryReady(entry) || historyPending.current.has(setWorkspaceHistory)) return;
		historyPending.current.add(setWorkspaceHistory);
		try {
			await replayHistoryEntry(direction, { entry, applyEntry, setWorkspaceHistory });
		} finally {
			historyPending.current.delete(setWorkspaceHistory);
		}
	}, [applyEntry, direction, historyPending, setWorkspaceHistory, workspaceHistory]);
}

async function replayHistoryEntry(direction: HistoryDirection, replay: HistoryReplay) {
	if (direction === "redo") return replayReservedRedo(replay);
	const { entry, applyEntry, setWorkspaceHistory } = replay;
	if (await applyEntry(entry, "undo")) setWorkspaceHistory((history) => settleUndo(history, entry));
}

function settleUndo(history: WorkspaceHistory, entry: MobileWorkspaceHistoryEntry): WorkspaceHistory {
	const index = history.past.indexOf(entry);
	if (index === -1) return history;
	const past = history.past.filter((candidate) => candidate !== entry);
	const future = index === history.past.length - 1 ? [entry, ...history.future] : history.future;
	return { past, future };
}

async function replayReservedRedo({ entry, applyEntry, setWorkspaceHistory }: HistoryReplay) {
	const reservation = { ...entry, pendingViewWrite: true as const };
	setWorkspaceHistory((history) => reserveRedo(history, entry, reservation));
	let saved = false;
	try {
		saved = Boolean(await applyEntry(entry, "redo"));
	} finally {
		setWorkspaceHistory((history) => settleReservedRedo({ history, entry, reservation, saved }));
	}
}

function reserveRedo(history: WorkspaceHistory, entry: MobileWorkspaceHistoryEntry, reservation: MobileWorkspaceHistoryEntry) {
	if (history.future[0] !== entry) return history;
	return { past: [...history.past, reservation], future: [reservation, ...history.future.slice(1)] };
}

function settleReservedRedo({ history, entry, reservation, saved }: {
	history: WorkspaceHistory;
	entry: MobileWorkspaceHistoryEntry;
	reservation: MobileWorkspaceHistoryEntry;
	saved: boolean;
}) {
	if (!hasRedoReservation(history, reservation)) return history;
	return {
		past: settleHistoryReservation(history.past, reservation, saved ? entry : null),
		future: settleHistoryReservation(history.future, reservation, saved ? null : entry),
	};
}

function hasRedoReservation(history: WorkspaceHistory, reservation: MobileWorkspaceHistoryEntry) {
	return history.past.includes(reservation) || history.future.includes(reservation);
}

function settleHistoryReservation(
	entries: MobileWorkspaceHistoryEntry[],
	reservation: MobileWorkspaceHistoryEntry,
	replacement: MobileWorkspaceHistoryEntry | null,
) {
	if (!replacement) return entries.filter((entry) => entry !== reservation);
	return entries.map((entry) => entry === reservation ? replacement : entry);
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
