import { invoke } from "@tauri-apps/api/core";
import { nativeDocumentRequiresRevision, nativeFileRevision, recordRejectedBase, type DocumentBase } from "../lib/vaultBackend/contentRevision";
import { inDocumentWriteLane, recordDocumentConfirmation } from "../utils/documentWriteLane";
import { useCallback } from "react";
import { isTauri, mockInvoke, updateMockContent } from "../mock-tauri";
import { cacheNoteContent } from "./useTabManagement";

const MAX_JSON_NOTE_CHARS = 256 * 1024;

async function baseRevision(path: string, base?: DocumentBase) {
	if (!await nativeDocumentRequiresRevision(path, base?.vaultPath, invoke)) return undefined;
	if (!base) throw new Error("stale");
	return base.revision ?? nativeFileRevision(base.content);
}

function encodedPath(value: string) {
	const bytes = new TextEncoder().encode(value);
	return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
}

function saveBytes(path: string, content: string, expectedRevision?: string, vaultPath?: string) {
	const headers: Record<string, string> = { "x-metis-note-path": encodedPath(path) };
	if (expectedRevision) headers["x-metis-expected-revision"] = expectedRevision;
	if (vaultPath) headers["x-metis-vault-path"] = encodedPath(vaultPath);
	return invoke("save_note_content_bytes", new TextEncoder().encode(content), { headers });
}

async function saveNative(path: string, content: string, base?: DocumentBase) {
	const expectedRevision = await baseRevision(path, base);
	const vaultPath = base?.vaultPath;
	if (content.length > MAX_JSON_NOTE_CHARS) {
		await saveBytes(path, content, expectedRevision, vaultPath);
	} else {
		await invoke("save_note_content", { path, content, expectedRevision, vaultPath });
	}
	recordDocumentConfirmation(path);
	if (base) {
		base.content = content;
		delete base.revision;
	}
}

export async function persistContent(path: string, content: string, base?: DocumentBase): Promise<void> {
	if (!isTauri()) return mockInvoke<void>("save_note_content", { path, content });
	try {
		await inDocumentWriteLane(path, () => saveNative(path, content, base));
		if (base) base.rejected = false;
	} catch (error) {
		recordRejectedBase(base, error);
		throw error;
	}
}

/**
 * Hook that provides an explicit save function for note content.
 * Called on Cmd+S — no debounce, no auto-save.
 *
 * @param updateContent - callback to also update in-memory state after save
 */
export function useSaveNote(
	updateContent: (path: string, content: string) => void,
	onContentConfirmed?: (path: string, content: string) => void,
) {
	const saveNote = useCallback(
		async (path: string, content: string, base?: DocumentBase) => {
			await persistContent(path, content, base);
			onContentConfirmed?.(path, content);
			cacheNoteContent(path, content);
			if (!isTauri()) {
				updateMockContent(path, content);
			}
			updateContent(path, content);
		},
		[onContentConfirmed, updateContent],
	);

	return { saveNote };
}
