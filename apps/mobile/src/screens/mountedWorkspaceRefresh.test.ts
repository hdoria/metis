// @vitest-environment jsdom
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { act, createElement, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as gitVault from "../workspace/git/gitVault";
import { checkpointAndAcknowledgeMobileGitVault } from "../workspace/git/mobileGitCheckpoint";
import { runSavedVaultOperation } from "../workspace/git/savedVaultOperation";
import { withWorkspaceOperation } from "../workspace/git/workspaceOperationQueue";
import { createFileSystemWorkspaceRepository } from "../workspace/fileSystemWorkspaceRepository";
import { buildLocalVaultWorkspaceSnapshot } from "../workspace/localVaultSnapshot";
import { MobileVaultProvider } from "../workspace/MobileVaultProvider";
import type { MobileWorkspaceSnapshot } from "../workspace/mobileWorkspaceModel";
import type { ReadOnlyWorkspaceRepository } from "../workspace/readOnlyWorkspaceRepository";
import { createWorkspaceSyncEditors } from "../workspace/workspaceSyncEditors";
import { useTabletWorkspaceNavigation } from "./tabletWorkspaceNavigation";
import { useWorkspaceEditPipeline } from "./tabletWorkspacePersistence";
import { useMobileNoteRead } from "./useMobileNoteRead";

const state = vi.hoisted(() => ({ manager: () => ({}) }));
const repositoryRequest = {
	source: "native" as const,
	vaultRootUri: "file:///owned",
};
vi.mock("../workspace/git/useMobileVaults", () => ({
	useMobileVaults: () => state.manager(),
}));
vi.mock("../settings/useMobileSettings", () => ({
	useMobileSettings: () => ({ open: vi.fn() }),
}));
vi.mock("../settings/MobileSettingsSheet", () => ({
	MobileSettingsSheet: () => null,
}));
vi.mock("../components/vaults/MobileVaultNotice", () => ({
	MobileVaultNotice: () => null,
}));
vi.mock("../components/workspace/MobileWorkspaceStartup", () => ({
	MobileWorkspaceStartup: ({ children }: { children: React.ReactNode }) =>
		children,
}));
vi.mock("../components/vaults/MobileWorkspaceLoadFailure", () => ({
	MobileWorkspaceLoadFailure: () => null,
}));

let root: ReturnType<typeof createRoot> | undefined;
beforeEach(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
afterEach(async () => {
	await act(async () => root?.unmount());
	vi.unstubAllGlobals();
});

it("keeps search, selection, navigation history and the same list node across authoritative refresh", async () => {
	const h = harness();
	await h.render();
	const input = h.host.querySelector("input");
	await act(async () => h.current().navigation.selectNote("notes/first.md"));
	await act(async () => {
		h.current().setSearch("Second");
		h.current().navigation.selectNote("notes/second.md");
	});
	expect(h.current().navigation.canGoBack).toBe(true);
	await h.refresh(snapshot("Fresh first", "Fresh second"));
	expect(h.host.querySelector("input")).toBe(input);
	expect(h.current().search).toBe("Second");
	expect(h.current().navigation.selectedNoteId).toBe("notes/second.md");
	expect(h.current().navigation.canGoBack).toBe(true);
	expect(h.current().pipeline.workspaceSnapshot.notes[0].title).toBe(
		"Fresh second",
	);
});

it("rejects old immediate callbacks after refresh but accepts the freshly published editor", async () => {
	const h = harness();
	await h.render();
	const oldApply = h.current().pipeline.applyWorkspaceEdit;
	await h.refresh(snapshot("Fresh first", "Fresh second"));
	await act(async () => {
		await oldApply({
			type: "updateNoteContent",
			noteId: "notes/first.md",
			content: "# Stale\n",
		});
	});
	expect(h.repository.persistWrites).not.toHaveBeenCalled();
	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.notes.find((n) => n.id === "notes/first.md")
			?.title,
	).toBe("Fresh first");
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "updateNoteContent",
			noteId: "notes/first.md",
			content: "# Fresh edit\n",
		});
	});
	expect(h.repository.persistWrites).toHaveBeenCalledOnce();
	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.notes.find((n) => n.id === "notes/first.md")
			?.title,
	).toBe("Fresh edit");
});

it("does not reset local edits or undo on ordinary parent renders with a cloned input snapshot", async () => {
	const h = harness();
	await h.render();
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "toggleFavorite",
			noteId: "notes/first.md",
		});
	});
	expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(true);
	await h.render({ ...snapshot("Unpublished", "Unpublished") });
	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.notes.find((n) => n.id === "notes/first.md")
			?.favorite,
	).toBe(true);
	expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(true);
	await h.refresh(snapshot("Fresh first", "Fresh second"));
	expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(false);
});

it("does not let an old write failure poison a freshly prepared workspace", async () => {
	const h = harness();
	let rejectWrite: (error: Error) => void = () => {};
	vi.mocked(h.repository.persistWrites).mockImplementationOnce(
		() =>
			new Promise((_resolve, reject) => {
				rejectWrite = reject;
			}),
	);
	await h.render();
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "toggleFavorite",
			noteId: "notes/first.md",
		});
	});
	await h.refresh(snapshot("Fresh first", "Fresh second"));
	await act(async () => rejectWrite(new Error("old write failed")));
	expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("synced");
});

it("projects a list action before its disk write finishes", async () => {
	const h = harness();
	let finishWrite: () => void = () => {};
	vi.mocked(h.repository.persistWrites).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finishWrite = resolve;
			}),
	);
	await h.render();

	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "toggleFavorite",
			noteId: "notes/first.md",
		});
	});

	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.notes.find(
				(note) => note.id === "notes/first.md",
			)?.favorite,
	).toBe(true);
	expect(h.repository.persistWrites).toHaveBeenCalledOnce();
	await act(async () => finishWrite());
});

it("restores a deleted row and offers retry when its disk write fails", async () => {
	const h = harness();
	let rejectWrite: (error: Error) => void = () => {};
	vi.mocked(h.repository.persistWrites)
		.mockImplementationOnce(
			() =>
				new Promise((_resolve, reject) => {
					rejectWrite = reject;
				}),
		)
		.mockResolvedValueOnce();
	await h.render();

	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "deleteNote",
			noteId: "notes/first.md",
		});
	});
	expect(workspaceNote(h, "notes/first.md")).toBeUndefined();

	await act(async () => rejectWrite(new Error("disk full")));

	expect(workspaceNote(h, "notes/first.md")).toBeDefined();
	expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");
	expect(h.current().pipeline.retryFailedEdit).toBeTypeOf("function");

	await act(async () => {
		h.current().pipeline.retryFailedEdit?.();
		await Promise.resolve();
		await Promise.resolve();
	});

	expect(h.repository.persistWrites).toHaveBeenCalledTimes(2);
	expect(workspaceNote(h, "notes/first.md")).toBeUndefined();
	expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("synced");
});

it("restores an archived note to the active list when the disk write fails", async () => {
	const h = harness();
	let rejectWrite: (error: Error) => void = () => {};
	vi.mocked(h.repository.persistWrites).mockImplementationOnce(
		() =>
			new Promise((_resolve, reject) => {
				rejectWrite = reject;
			}),
	);
	await h.render();

	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "setArchived",
			noteId: "notes/first.md",
			archived: true,
		});
	});
	expect(workspaceNote(h, "notes/first.md")?.archived).toBe(true);

	await act(async () => rejectWrite(new Error("disk full")));

	expect(workspaceNote(h, "notes/first.md")?.archived).toBe(false);
	expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");
});

it("ignores a late failed write after a newer same-note edit has been persisted", async () => {
	const h = harness();
	let rejectFirstWrite: (error: Error) => void = () => {};
	vi.mocked(h.repository.persistWrites)
		.mockImplementationOnce(
			() =>
				new Promise((_resolve, reject) => {
					rejectFirstWrite = reject;
				}),
		)
		.mockResolvedValueOnce();
	await h.render();

	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "toggleFavorite",
			noteId: "notes/first.md",
		});
	});
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "setOrganized",
			noteId: "notes/first.md",
			organized: true,
		});
	});
	await act(async () => rejectFirstWrite(new Error("late failure")));

	const note = h
		.current()
		.pipeline.workspaceSnapshot.notes.find(
			(candidate) => candidate.id === "notes/first.md",
		);
	expect(note?.favorite).toBe(true);
	expect(note?.organized).toBe(true);
	expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("synced");
});

it("discards obsolete hydration rather than applying its action to the fresh frame", async () => {
	const h = harness();
	let finishRead: (content: string) => void = () => {};
	vi.mocked(h.repository.readNoteContent).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finishRead = resolve;
			}),
	);
	const lazy = snapshot("First", "Second");
	lazy.notes = lazy.notes.map((note) => ({ ...note, rawContent: undefined }));
	await h.render(lazy);
	let pending:
		| ReturnType<
				ReturnType<typeof useWorkspaceEditPipeline>["applyWorkspaceEdit"]
		  >
		| undefined;
	await act(async () => {
		pending = h.current().pipeline.applyWorkspaceEdit({
			type: "toggleFavorite",
			noteId: "notes/first.md",
		});
	});
	await h.refresh(snapshot("Fresh first", "Fresh second"));
	await act(async () => {
		finishRead("# Old read\n");
		await pending;
	});
	expect(h.repository.persistWrites).not.toHaveBeenCalled();
	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.notes.find((n) => n.id === "notes/first.md")
			?.title,
	).toBe("Fresh first");
});

it("keeps cached native note content inert until an exact disk read completes", async () => {
	const h = harness();
	let finishRead: (content: string) => void = () => {};
	vi.mocked(h.repository.readNoteContent).mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				finishRead = resolve;
			}),
	);
	await h.render();

	expect(h.current().noteRead.status).toBe("loading");
	expect(h.repository.readNoteContent).toHaveBeenCalledOnce();
	const selectedId = h.current().navigation.selectedNoteId;
	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.notes.find((note) => note.id === selectedId)
			?.rawContent,
	).toBeDefined();

	await act(async () => finishRead("# Disk version\n"));

	expect(h.current().noteRead.status).toBe("ready");
	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.notes.find((note) => note.id === selectedId)
			?.rawContent,
	).toBe("# Disk version\n");
});

it("keeps a note created during the network wait when fresh disk results include its persisted write", async () => {
	const h = harness();
	await h.render();
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "createNote",
			title: "During fetch",
		});
	});
	const createdId = h.current().pipeline.workspaceSnapshot.selectedNoteId;
	await act(async () => h.current().navigation.selectNote(createdId ?? null));
	const created = vi
		.mocked(h.repository.persistWrites)
		.mock.calls.flatMap(([writes]) => writes)
		.find((write) => write.kind === "createNote");
	if (created?.kind !== "createNote")
		throw new Error("Missing persisted new note");
	const fresh = snapshot("Remote first", "Remote second", [
		{ relativePath: created.path, content: created.content },
	]);
	await h.refresh(fresh);
	expect(h.current().navigation.selectedNoteId).toBe(createdId);
	expect(
		h
			.current()
			.pipeline.workspaceSnapshot.allNotes?.filter(
				(note) => note.id === createdId,
			),
	).toHaveLength(1);
	expect(h.current().navigation.selectedNote?.rawContent).toBe(created.content);
});

it("does not revive an invalidated editor before authoritative revision publication", async () => {
	const h = harness();
	await h.render();
	h.editors.beginReplacement();
	await h.render(snapshot("Not published", "Not published"));
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "toggleFavorite",
			noteId: "notes/first.md",
		});
	});
	expect(h.repository.persistWrites).not.toHaveBeenCalled();
	expect(h.current().pipeline.workspaceSnapshot.notes[0].title).toBe("Second");
});

it("does not offer a stale failed action for retry in the next workspace frame", async () => {
	const h = harness();
	const lazy = snapshot();
	lazy.notes = lazy.notes.map((note) => ({ ...note, rawContent: undefined }));
	vi.mocked(h.repository.readNoteContent).mockRejectedValueOnce(
		new Error("read unavailable"),
	);
	await h.render(lazy);
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "toggleFavorite",
			noteId: "notes/first.md",
		});
	});
	const oldRetry = h.current().pipeline.retryFailedEdit;
	expect(oldRetry).toBeTypeOf("function");
	await h.refresh(snapshot("Fresh first", "Fresh second"));
	expect(h.current().pipeline.retryFailedEdit).toBeUndefined();
	await act(async () => oldRetry?.());
	expect(h.repository.persistWrites).not.toHaveBeenCalled();
});

const projectsPath = "views/projects.yml";
const createProjects = {
	type: "createView" as const,
	definition: { name: "Projects", icon: null, color: null, sort: null, filters: { all: [] } },
};

it.each(["different", "identical"] as const)("keeps a %s external creation out of Undo", async (collision) => {
	const vault = disposableWorkspace();
	try {
		const repository = {
			...vault.repository,
			persistWrites: async (writes: Parameters<ReadOnlyWorkspaceRepository["persistWrites"]>[0]) => {
				const create = writes.find((write) => write.kind === "saveView" && write.path === projectsPath);
				if (create?.kind === "saveView") vault.write(projectsPath, collision === "identical" ? create.content : "name: Desktop\n");
				await vault.repository.persistWrites(writes, vault.request);
			},
		};
		const h = harness(repository, vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		await act(async () => { await h.current().pipeline.applyWorkspaceEdit(createProjects); });
		const external = vault.read(projectsPath);
		expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");
		expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(false);
		await act(async () => h.current().pipeline.undoWorkspaceEdit());
		expect(vault.read(projectsPath)).toBe(external);

		const optimistic = h.current().pipeline.workspaceSnapshot.views?.find((view) => view.filename === "projects.yml");
		if (optimistic) {
			await act(async () => {
				await h.current().pipeline.applyWorkspaceEdit({ type: "deleteView", viewId: optimistic.id });
			});
		}
		expect(vault.read(projectsPath)).toBe(external);
	} finally {
		vault.close();
	}
});

it("checks acknowledged creation bytes when Undo reaches disk", async () => {
	const vault = disposableWorkspace();
	try {
		const h = harness(vault.repository, vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		await act(async () => { await h.current().pipeline.applyWorkspaceEdit(createProjects); });
		expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(true);
		const replacement = "name: Replaced outside mobile\n";
		vault.write(projectsPath, replacement);
		await act(async () => h.current().pipeline.undoWorkspaceEdit());
		expect(vault.read(projectsPath)).toBe(replacement);
		expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");
		expect(h.current().pipeline.canRedoWorkspaceEdit).toBe(false);
		await act(async () => h.current().pipeline.undoWorkspaceEdit());
		expect(vault.read(projectsPath)).toBe(replacement);
		expect(h.current().pipeline.canRedoWorkspaceEdit).toBe(false);
	} finally {
		vault.close();
	}
});

it("keeps a View conflict visible through successful unrelated note saves until refresh", async () => {
	const vault = disposableWorkspace();
	try {
		vault.write(projectsPath, "name: Original\n");
		const h = harness(vault.repository, vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		const [view] = h.current().pipeline.workspaceSnapshot.views ?? [];
		const external = "name: External update\n";
		vault.write(projectsPath, external);
		await act(async () => {
			await h.current().pipeline.applyWorkspaceEdit({
				type: "updateView", viewId: view.id, definition: { ...view.definition, name: "Local attempted rename" },
			});
		});
		expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");
		await renameMountedView(h, "x".repeat(262_144));
		await act(async () => {
			await h.current().pipeline.applyWorkspaceEdit({ type: "updateNoteContent", noteId: "notes/first.md", content: "# Saved\n" });
		});
		expect(vault.read("notes/first.md")).toContain("# Saved");
		expect(vault.read(projectsPath)).toBe(external);
		expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");

		await h.refresh(vault.repository.readSnapshot(vault.request));
		expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("synced");
		expect(h.current().pipeline.workspaceSnapshot.views?.[0]?.definition.name).toBe("External update");
	} finally {
		vault.close();
	}
});

it.each(["success", "identical collision"] as const)("orders a rename after its pending create, with %s", async (outcome) => {
	const vault = disposableWorkspace();
	try {
		const gate = deferredWrite();
		let attemptedSource = "";
		const h = harness(delayingViewWrites(vault, "saveView", gate, (write) => {
			if (write.kind !== "saveView" || write.expectedSource !== null) return;
			attemptedSource = write.content;
			if (outcome === "identical collision") vault.write(projectsPath, attemptedSource);
		}), vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		await act(async () => { await h.current().pipeline.applyWorkspaceEdit(createProjects); });
		await renameMountedView(h, "Renamed");
		await act(async () => gate.release());

		if (outcome === "success") {
			expect(vault.read(projectsPath)).toContain("Renamed");
			expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("synced");
		} else {
			expect(vault.read(projectsPath)).toBe(attemptedSource);
			expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");
			expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(false);
		}
	} finally {
		vault.close();
	}
});

it.each(["undo", "redo"] as const)("settles View %s behind an intervening note edit", async (direction) => {
	const vault = disposableWorkspace();
	try {
		const gate = deferredWrite();
		const delayedKind = direction === "undo" ? "deleteView" : "saveView";
		gate.enabled = direction === "undo";
		const h = harness(delayingViewWrites(vault, delayedKind, gate, () => {}), vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		await act(async () => { await h.current().pipeline.applyWorkspaceEdit(createProjects); });
		if (direction === "redo") await act(async () => h.current().pipeline.undoWorkspaceEdit());

		gate.enabled = true;
		const pending = await startViewHistory(h, direction);
		await favoriteMountedNote(h);
		await act(async () => {
			gate.release();
			await pending.done;
		});
		await act(async () => h.current().pipeline.undoWorkspaceEdit());

		expect(workspaceNote(h, "notes/first.md")?.favorite).toBe(false);
		expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(direction === "redo");
		expect(h.current().pipeline.canRedoWorkspaceEdit).toBe(true);
		if (direction === "redo") await act(async () => h.current().pipeline.undoWorkspaceEdit());
		expect(vault.read(projectsPath)).toBeNull();
		expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(false);
	} finally {
		vault.close();
	}
});

it("leaves a later local YAML refusal visible when an earlier write acknowledges", async () => {
	const vault = disposableWorkspace();
	try {
		const gate = deferredWrite();
		const h = harness(delayingViewWrites(vault, "saveView", gate, () => {}), vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		await act(async () => { await h.current().pipeline.applyWorkspaceEdit(createProjects); });
		await renameMountedView(h, "x".repeat(262_144));
		await act(async () => gate.release());

		expect(vault.read(projectsPath)).toContain("Projects");
		expect(h.current().pipeline.workspaceSnapshot.sync.kind).toBe("writeFailed");
	} finally {
		vault.close();
	}
});

it.each(["before the barrier", "while draining"] as const)("checkpoints the latest accepted View chain submitted %s", async (timing) => {
	const vault = disposableWorkspace();
	try {
		const rootUri = vault.request.vaultRootUri;
		const h = harness(vault.repository, vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		const checkpoint = mountedViewCheckpoint(h, vault);
		try {
			const gate = deferredWrite();
			const blocker = withWorkspaceOperation(rootUri, () => gate.pending);
			await act(async () => { await h.current().pipeline.applyWorkspaceEdit(createProjects); });
			await renameMountedView(h, "Middle");
			if (timing === "before the barrier") await renameMountedView(h, "Latest");

			const operation = checkpoint.run();
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			if (timing === "while draining") await renameMountedView(h, "Latest");
			await act(async () => {
				gate.release();
				await blocker;
				await operation;
			});
			expect(vault.read(projectsPath)).toContain("Latest");
			expect(checkpoint.result()).toEqual({ atBarrier: "Latest", atCheckpoint: "Latest", acknowledged: 3 });
		} finally {
			checkpoint.close();
		}
	} finally {
		vault.close();
	}
});

function mountedViewCheckpoint(h: ReturnType<typeof harness>, vault: ReturnType<typeof disposableWorkspace>) {
	const rootUri = vault.request.vaultRootUri;
	let dirty = 0;
	let acknowledged = 0;
	let atBarrier: string | undefined;
	let atCheckpoint: string | undefined;
	const nameOnDisk = () => vault.read(projectsPath)?.match(/^name: "?([^"\n]+)"?/u)?.[1];
	const unsubscribe = h.editors.subscribeDirty(() => { dirty++; });
	const checkpoint = vi.spyOn(gitVault, "createGitVault").mockReturnValue({
		checkpoint: async () => {
			atCheckpoint = nameOnDisk();
			return { changedFiles: 1 };
		},
	} as never);
	const run = () => runSavedVaultOperation({
		editors: h.editors,
		rootUri,
		refresh: () => {},
		run: async () => {
			atBarrier = nameOnDisk();
			await checkpointAndAcknowledgeMobileGitVault({
				connection: { operationKey: rootUri, dir: rootUri } as never,
				author: { name: "Probe", email: "probe@example.invalid" },
				message: "disposable test",
				setPhase: () => {},
				captureCommit: () => {},
				pendingCheckpoint: () => dirty,
				acknowledgePending: (value) => { acknowledged = value; },
			});
			return "unchanged";
		},
	});
	return {
		run,
		result: () => ({ atBarrier, atCheckpoint, acknowledged }),
		close: () => { unsubscribe(); checkpoint.mockRestore(); },
	};
}

it.each(["failed sibling", "refreshed frame"] as const)("settles an acknowledged View Redo in its invocation frame after a %s", async (intervention) => {
	const vault = disposableWorkspace();
	try {
		const otherPath = "views/other.yml";
		const original = "name: Other\norder: 0\n";
		const external = "name: Desktop\norder: 0\n";
		vault.write(otherPath, original);
		const h = harness(vault.repository, vault.request);
		await h.render(vault.repository.readSnapshot(vault.request));
		vault.write(otherPath, external);
		await renameMountedView(h, "Optimistic");
		expect(h.current().pipeline.workspaceSnapshot.sync.unresolvedViewWrite).toBe(true);
		await act(async () => { await h.current().pipeline.applyWorkspaceEdit(createProjects); });
		await act(async () => h.current().pipeline.undoWorkspaceEdit());
		expect(h.current().pipeline.canRedoWorkspaceEdit).toBe(true);

		const gate = deferredWrite();
		const blocker = withWorkspaceOperation(vault.request.vaultRootUri, () => gate.pending);
		const pending = await startViewHistory(h, "redo");
		if (intervention === "failed sibling") {
			const sibling = h.current().pipeline.workspaceSnapshot.views?.find((view) => view.filename === "other.yml");
			if (!sibling) throw new Error("Missing conflicting View");
			await act(async () => {
				await h.current().pipeline.applyWorkspaceEdit({ type: "deleteView", viewId: sibling.id });
			});
		} else {
			await h.refresh(vault.repository.readSnapshot(vault.request));
			await favoriteMountedNote(h);
			await act(async () => h.current().pipeline.undoWorkspaceEdit());
			expect(workspaceNote(h, "notes/first.md")?.favorite).toBe(false);
		}
		await act(async () => {
			gate.release();
			await blocker;
			await pending.done;
		});

		expect(vault.read(projectsPath)).toContain("Projects");
		expect(vault.read(otherPath)).toBe(external);
		expect(h.current().pipeline.canUndoWorkspaceEdit).toBe(intervention === "failed sibling");
		expect(h.current().pipeline.canRedoWorkspaceEdit).toBe(intervention === "refreshed frame");
	} finally {
		vault.close();
	}
});

async function renameMountedView(h: ReturnType<typeof harness>, name: string) {
	const [view] = h.current().pipeline.workspaceSnapshot.views ?? [];
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({
			type: "updateView", viewId: view.id, definition: { ...view.definition, name },
		});
	});
}

async function favoriteMountedNote(h: ReturnType<typeof harness>) {
	await act(async () => {
		await h.current().pipeline.applyWorkspaceEdit({ type: "toggleFavorite", noteId: "notes/first.md" });
	});
}

async function startViewHistory(h: ReturnType<typeof harness>, direction: "undo" | "redo") {
	let done: Promise<void> | undefined;
	await act(async () => {
		const pipeline = h.current().pipeline;
		done = direction === "undo" ? pipeline.undoWorkspaceEdit() : pipeline.redoWorkspaceEdit();
	});
	return { done };
}

function deferredWrite() {
	let release = () => {};
	const pending = new Promise<void>((resolve) => { release = resolve; });
	return { pending, release, enabled: true };
}

type RepositoryWrite = Parameters<ReadOnlyWorkspaceRepository["persistWrites"]>[0][number];

function delayingViewWrites(
	vault: ReturnType<typeof disposableWorkspace>,
	kind: "saveView" | "deleteView",
	gate: ReturnType<typeof deferredWrite>,
	beforeSubmit: (write: RepositoryWrite) => void,
): ReadOnlyWorkspaceRepository {
	return {
		...vault.repository,
		persistWrites: async (writes, request) => {
			const viewWrite = gate.enabled ? writes.find((write) => write.kind === kind) : undefined;
			if (viewWrite) {
				await gate.pending;
				beforeSubmit(viewWrite);
			}
			await vault.repository.persistWrites(writes, request);
		},
	};
}

function disposableWorkspace() {
	const location = mkdtempSync(join(tmpdir(), "metis-history-"));
	const request = { source: "native" as const, vaultRootUri: location };
	const paths = new Set<string>();
	const read = (path: string) => existsSync(join(location, path)) ? readFileSync(join(location, path), "utf8") : null;
	const write = (path: string, content: string) => {
		const filename = join(location, path);
		mkdirSync(dirname(filename), { recursive: true });
		writeFileSync(filename, content, "utf8");
		paths.add(path);
	};
	write("notes/first.md", "# First\n");
	const repository = createFileSystemWorkspaceRepository({
		createDirectory: () => {},
		deleteDirectory: () => {},
		deleteTextFile: (_root, path) => rmSync(join(location, path)),
		moveDirectory: () => {},
		moveTextFile: () => {},
		readTextFile: (_root, path) => read(path),
		readVaultDirectories: () => ["notes", "views"],
		readVaultFiles: () => [...paths].flatMap((relativePath) => {
			const content = read(relativePath);
			return content === null ? [] : [{
				absolutePath: join(location, relativePath), relativePath, content,
				createdAt: 0, modifiedAt: 0, size: content.length,
			}];
		}),
		writeTextFile: (_root, path, content) => write(path, content),
	});
	return { request, repository, read, write, close: () => rmSync(location, { recursive: true, force: true }) };
}

function snapshot(
	first = "First",
	second = "Second",
	additional: { relativePath: string; content: string }[] = [],
): MobileWorkspaceSnapshot {
	const files = [
		{
			relativePath: "types/Note.md",
			content: "---\ntype: Type\n---\n# Note\n",
		},
		{ relativePath: "notes/first.md", content: `# ${first}\n` },
		{ relativePath: "notes/second.md", content: `# ${second}\n` },
		...additional,
	].map((file, index) => ({
		...file,
		absolutePath: `file:///owned/${file.relativePath}`,
		createdAt: index,
		modifiedAt: index,
		size: file.content.length,
	}));
	return buildLocalVaultWorkspaceSnapshot({
		files,
		vaultPath: "file:///owned",
		vaultAlias: "owned",
		vaultLabel: "Owned",
	});
}

function useProbe(
	repository: ReadOnlyWorkspaceRepository,
	source: MobileWorkspaceSnapshot,
	request = repositoryRequest,
) {
	const pipeline = useWorkspaceEditPipeline({
		repository,
		repositoryRequest: request,
		snapshot: source,
	});
	const [search, setSearch] = useState("");
	const navigation = useTabletWorkspaceNavigation(
		pipeline.workspaceSnapshot,
		search,
	);
	const noteRead = useMobileNoteRead({
		applyEdit: pipeline.applyWorkspaceEdit,
		note: navigation.selectedNote,
		repository,
		request,
	});
	return { pipeline, navigation, noteRead, search, setSearch };
}

function harness(providedRepository?: ReadOnlyWorkspaceRepository, request = repositoryRequest) {
	const host = document.createElement("div");
	root = createRoot(host);
	const editors = createWorkspaceSyncEditors();
	const manager = {
		active: { selection: { vaultRootUri: request.vaultRootUri }, git: null },
		editors,
		revision: 0,
		catalog: { pending: false, vaults: [], localVaults: [] },
		syncHistory: { record: {}, ready: true },
		notices: {},
	};
	state.manager = () => manager;
	const repository: ReadOnlyWorkspaceRepository = providedRepository ?? {
		persistWrites: vi.fn(async () => {}),
		readNoteContent: vi.fn(async (note) => note.rawContent ?? null),
		readSnapshot: vi.fn(() => snapshot()),
	};
	let latest: ReturnType<typeof useProbe> | undefined;
	function Probe({ source }: { source: MobileWorkspaceSnapshot }) {
		const value = useProbe(repository, source, request);
		useEffect(() => {
			latest = value;
		}, [value]);
		return createElement("input", {
			value: value.search,
			onChange: (event) => value.setSearch(event.currentTarget.value),
		});
	}
	const render = async (source = snapshot()) => {
		await act(async () =>
			root?.render(
				createElement(
					MobileVaultProvider,
					null,
					createElement(Probe, { source }),
				),
			),
		);
	};
	return {
		host,
		repository,
		render,
		editors,
		current: () => {
			if (!latest) throw new Error("Probe not mounted");
			return latest;
		},
		refresh: async (source: MobileWorkspaceSnapshot) => {
			editors.beginReplacement();
			manager.revision++;
			await render(source);
		},
	};
}

function workspaceNote(h: ReturnType<typeof harness>, noteId: string) {
	return h
		.current()
		.pipeline.workspaceSnapshot.notes.find((note) => note.id === noteId);
}
