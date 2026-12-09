import { invoke } from "@tauri-apps/api/core";
import { nativeDocumentRequiresRevision, nativeFileRevision, recordRejectedBase, type DocumentBase } from "../lib/vaultBackend/contentRevision";
import { inDocumentWriteLane } from "../utils/documentWriteLane";
import { notePathsMatch } from "../utils/notePathIdentity";
import { useCallback } from "react";
import {
	saveRemoteNoteContent,
	savesToRemoteVault,
} from "../lib/offline/offlineNoteWrites";
import { isTauri, mockInvoke, updateMockContent } from "../mock-tauri";
import { notifyNoteContentSaved } from "./headingRenameLinks";
import { getCachedNoteContentEntry } from "./noteContentCache";
import { cacheNoteContent } from "./useTabManagement";

const MAX_JSON_NOTE_CHARS = 256 * 1024;

type SaveTargetCheck = (path: string) => boolean;

export interface NativeSaveRetry {
	canWrite: SaveTargetCheck;
	/** Exactly the guard submitted by the failed write, including an unguarded write. */
	expectedRevision: string | undefined;
}

export interface NativeSaveAttempt {
	retry?: NativeSaveRetry;
	onBusy: (retry: NativeSaveRetry) => void;
	/** A queued retry can be superseded until its request reaches the native writer. */
	submitted?: boolean;
}

interface NoteWrite {
	path: string;
	content: string;
	base?: DocumentBase;
	attempt?: NativeSaveAttempt;
}

interface NativeNoteWrite {
	path: string;
	content: string;
	expectedRevision?: string;
	vaultPath?: string;
}

async function requestedRevision({ path, base, attempt }: NoteWrite) {
	const retry = attempt?.retry;
	if (retry) return retry.expectedRevision;
	if (!await nativeDocumentRequiresRevision(path, base?.vaultPath, invoke)) return undefined;
	if (!base) throw new Error("stale");
	return base.revision ?? nativeFileRevision(base.content);
}

function encodedPath(value: string) {
	const bytes = new TextEncoder().encode(value);
	return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
}

function saveBytes({ path, content, expectedRevision, vaultPath }: NativeNoteWrite) {
	const headers: Record<string, string> = { "x-metis-note-path": encodedPath(path) };
	if (expectedRevision) headers["x-metis-expected-revision"] = expectedRevision;
	if (vaultPath) headers["x-metis-vault-path"] = encodedPath(vaultPath);
	return invoke("save_note_content_bytes", new TextEncoder().encode(content), { headers });
}

function captureRetryTarget(path: string, base?: DocumentBase): SaveTargetCheck {
	const { content, revision, vaultPath } = base ?? {};
	return targetPath => notePathsMatch(path, targetPath) &&
		base?.content === content && base?.revision === revision && base?.vaultPath === vaultPath;
}

async function writeNative(write: NativeNoteWrite) {
	if (write.content.length > MAX_JSON_NOTE_CHARS) return saveBytes(write);
	return invoke("save_note_content", { ...write });
}

function canSubmit({ attempt, path }: NoteWrite) {
	return attempt?.retry?.canWrite(path) !== false;
}

function observeBusy({ path, base, attempt }: NoteWrite) {
	const canWrite = attempt && captureRetryTarget(path, base);
	return (error: unknown, expectedRevision: string | undefined): never => {
		if (error === "busy" && canWrite) attempt?.onBusy({ canWrite, expectedRevision });
		throw error;
	};
}

async function saveNative(write: NoteWrite) {
	const { path, content, base, attempt } = write;
	if (!canSubmit(write)) return false;
	const propagateFailure = observeBusy(write);
	const expectedRevision = await requestedRevision(write);
	if (!canSubmit(write)) return false;
	if (attempt) attempt.submitted = true;
	await writeNative({ path, content, expectedRevision, vaultPath: base?.vaultPath })
		.catch(error => propagateFailure(error, expectedRevision));
	if (base) {
		base.content = content;
		delete base.revision;
	}
	return true;
}

async function persistSaveAttempt(write: NoteWrite) {
	const { path, content, base } = write;
	if (!isTauri()) {
		if (savesToRemoteVault()) {
			// Métis remote: the server, or the offline outbox without a network.
			await saveRemoteNoteContent({ path, content });
		} else {
			await mockInvoke<void>("save_note_content", { path, content });
		}
		return true;
	}
	try {
		const saved = await inDocumentWriteLane(path, () => saveNative(write));
		if (saved && base) base.rejected = false;
		return saved;
	} catch (error) {
		recordRejectedBase(base, error);
		throw error;
	}
}

export async function persistContent(path: string, content: string, base?: DocumentBase): Promise<void> {
	await persistSaveAttempt({ path, content, base });
}

/**
 * Persists one save attempt and updates in-memory state after confirmation.
 */
export function useSaveNote(
	updateContent: (path: string, content: string) => void,
	onContentConfirmed?: (path: string, content: string) => void,
) {
	const saveNoteAttempt = useCallback(
		async ({ path, content, base, attempt }: NoteWrite) => {
			const previousContent = getCachedNoteContentEntry(path)?.value;
			if (!await persistSaveAttempt({ path, content, base, attempt })) return false;
			onContentConfirmed?.(path, content);
			cacheNoteContent(path, content);
			notifyNoteContentSaved({ path, previousContent, content });
			if (!isTauri()) {
				updateMockContent(path, content);
			}
			updateContent(path, content);
			return true;
		},
		[onContentConfirmed, updateContent],
	);

	const saveNote = useCallback(async (path: string, content: string, base?: DocumentBase) => {
		await saveNoteAttempt({ path, content, base });
	}, [saveNoteAttempt]);

	return { saveNote, saveNoteAttempt };
}
