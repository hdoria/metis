import { withWorkspaceRead } from "./git/workspaceOperationQueue";
import { persistWorkspaceOperations } from "./git/workspaceWriteQueue";
import {
	buildLocalVaultWorkspaceSnapshot,
	type LocalVaultFile,
} from "./localVaultSnapshot";
import type { MobileWorkspaceWrite } from "./mobileWorkspaceEditing";
import type {
	MobileNote,
	MobileVaultConfig,
	MobileWorkspaceSnapshot,
} from "./mobileWorkspaceModel";
import { takePreparedWorkspaceSnapshot } from "./preparedWorkspaceSnapshot";
import type {
	ReadOnlyWorkspaceRepository,
	ReadOnlyWorkspaceRequest,
} from "./readOnlyWorkspaceRepository";
import { trackWorkspacePathWrites } from "./workspacePathGenerations";
import {
	type WorkspaceTextBatchWriter,
	type WorkspaceTextChange,
	WorkspaceViewSourceChanged,
	workspaceTextBatch,
} from "./workspaceTextBatch";
import {
	normalizedWorkspaceRelativePath,
	requireWorkspaceWritePath,
	validateWorkspaceWrites,
} from "./workspaceWriteValidation";

export { normalizedWorkspaceRelativePath } from "./workspaceWriteValidation";

type WorkspaceMutation = void | Promise<void>;
type GuardedViewDeletion = { path: string; expectedSource: string };
type WorkspaceRoot = { fileSystem: WorkspaceFileSystem; rootUri: string };

export type WorkspaceFileSystem = {
	recoverPendingWrites?: (rootUri: string) => boolean;
	createDirectory: (rootUri: string, relativePath: string) => WorkspaceMutation;
	deleteDirectory: (rootUri: string, relativePath: string) => WorkspaceMutation;
	deleteTextFile: (rootUri: string, relativePath: string) => WorkspaceMutation;
	deleteGuardedView?: (rootUri: string, source: GuardedViewDeletion) => WorkspaceMutation;
	moveDirectory: (
		rootUri: string,
		fromRelativePath: string,
		toRelativePath: string,
	) => WorkspaceMutation;
	moveTextFile: (
		rootUri: string,
		fromRelativePath: string,
		toRelativePath: string,
	) => WorkspaceMutation;
	readVaultConfig?: (rootUri: string) => MobileVaultConfig | null;
	readVaultDirectories: (rootUri: string) => string[];
	readTextFile: (rootUri: string, relativePath: string) => string | null;
	readTextFileAsync?: (
		rootUri: string,
		relativePath: string,
	) => Promise<string | null>;
	readVaultFiles: (rootUri: string) => LocalVaultFile[];
	writeVaultConfig?: (
		rootUri: string,
		config: MobileVaultConfig,
	) => WorkspaceMutation;
	writeTextFile: (
		rootUri: string,
		relativePath: string,
		content: string,
	) => WorkspaceMutation;
	writeTextBatch?: WorkspaceTextBatchWriter;
	writeGuardedTextBatch?: WorkspaceTextBatchWriter;
};

export type WorkspaceFileIndex = {
	directories: string[];
	files: LocalVaultFile[];
};

export function createFileSystemWorkspaceRepository(
	fileSystem: WorkspaceFileSystem,
): ReadOnlyWorkspaceRepository {
	return {
		persistWrites: async (writes, request) => {
			if (writes.length === 0) return;
			const rootUri = workspaceRootUri(request);
			if (!rootUri) throw new Error("workspaceNotSelected");
			validateWorkspaceWrites(writes);

			const operations = workspaceWriteOperations({ fileSystem, rootUri }, writes);
			trackWorkspacePathWrites(rootUri, workspaceWritePaths(writes));
			await persistWorkspaceOperations(rootUri, operations);
		},
		readNoteContent: async (note, request) => {
			const rootUri = workspaceRootUri(request);
			if (!rootUri) return note.rawContent ?? null;
			return withWorkspaceRead(rootUri, (duringLinkedSync) =>
				readWorkspaceNote({ fileSystem, rootUri }, note, duringLinkedSync),
			);
		},
		readSnapshot: (request) => {
			const rootUri = workspaceRootUri(request);
			if (!rootUri) return emptyFileSystemSnapshot(request);

			const options = workspaceSnapshotOptions({ fileSystem, rootUri }, request);
			return (
				takePreparedWorkspaceSnapshot(
					request?.workspaceIndex ?? undefined,
					options,
				) ?? buildLocalVaultWorkspaceSnapshot(options)
			);
		},
	};
}

function workspaceWritePaths(writes: MobileWorkspaceWrite[]): string[] {
	return writes.flatMap((write) => {
		if (write.kind === "saveVaultConfig") return ["@vault-config"];
		if (write.kind === "moveNote" || write.kind === "renameFolder")
			return [write.path, write.toPath];
		return [write.path];
	});
}

function workspaceSnapshotOptions(target: WorkspaceRoot, request?: ReadOnlyWorkspaceRequest) {
	const { fileSystem, rootUri } = target;
	const index = recoveredWorkspaceIndex(target, request);
	return {
		...workspaceSnapshotIdentity(target, request),
		files: index?.files ?? fileSystem.readVaultFiles(rootUri),
		folderPaths: index?.directories ?? fileSystem.readVaultDirectories(rootUri),
		vaultConfig: fileSystem.readVaultConfig?.(rootUri) ?? null,
	};
}

function workspaceSnapshotIdentity(target: WorkspaceRoot, request?: ReadOnlyWorkspaceRequest) {
	return {
		vaultAlias: request?.vaultAlias,
		vaultLabel: workspaceLabel(target, request),
		vaultPath: target.rootUri,
	};
}

async function readWorkspaceNote(
	{ fileSystem, rootUri }: WorkspaceRoot,
	note: MobileNote,
	duringLinkedSync = false,
) {
	if (!duringLinkedSync) fileSystem.recoverPendingWrites?.(rootUri);
	const relativePath = noteRelativePath(note);
	if (!relativePath) return null;
	return fileSystem.readTextFileAsync
		? fileSystem.readTextFileAsync(rootUri, relativePath)
		: fileSystem.readTextFile(rootUri, relativePath);
}

type WorkspaceOperation = () => WorkspaceMutation;
type ViewWrite = Extract<MobileWorkspaceWrite, { kind: "saveView" }>;

function workspaceWriteOperations(target: WorkspaceRoot, writes: MobileWorkspaceWrite[]) {
	const batch = batchWriteOperation(target, writes);
	return batch ? [batch] : individualWriteOperations(target, writes);
}

function batchWriteOperation(target: WorkspaceRoot, writes: MobileWorkspaceWrite[]): WorkspaceOperation | null {
	const guarded = writes.some(isViewSave);
	const minimumBatchSize = guarded ? 1 : 2;
	if (writes.length < minimumBatchSize) return null;

	const { fileSystem, rootUri } = target;
	const writer = guarded ? fileSystem.writeGuardedTextBatch : fileSystem.writeTextBatch;
	if (!writer) return null;
	const batch = workspaceTextBatch(writes);
	return batch ? () => writer(rootUri, batch) : null;
}

function individualWriteOperations(target: WorkspaceRoot, writes: MobileWorkspaceWrite[]) {
	const operations: WorkspaceOperation[] = [];
	let views: ViewWrite[] = [];
	for (const write of writes) {
		if (isViewSave(write)) {
			views.push(write);
			continue;
		}
		appendViewWriteOperation(operations, target, views);
		views = [];
		operations.push(() => persistWorkspaceWrite(target, write));
	}
	appendViewWriteOperation(operations, target, views);
	return operations;
}

function isViewSave(write: MobileWorkspaceWrite): write is ViewWrite {
	return write.kind === "saveView";
}

function appendViewWriteOperation(operations: WorkspaceOperation[], target: WorkspaceRoot, writes: ViewWrite[]) {
	if (writes.length) operations.push(workspaceViewWriteOperation(target, writes));
}

function workspaceViewWriteOperation(target: WorkspaceRoot, writes: ViewWrite[]): WorkspaceOperation {
	const pending = workspaceTextBatch(writes);
	if (!pending) throw new Error("invalidWorkspaceViewWrites");

	const writer = target.fileSystem.writeGuardedTextBatch;
	if (writer) return () => writer(target.rootUri, pending);

	return () => writeViewsThroughFallback(target, pending);
}

async function writeViewsThroughFallback(target: WorkspaceRoot, pending: WorkspaceTextChange[]) {
	for (const change of pending) requireExpectedViewSource(target, change);
	while (pending.length) {
		const change = pending[0];
		requireExpectedViewSource(target, change);
		await target.fileSystem.writeTextFile(target.rootUri, change.path, change.content);
		pending.shift();
	}
}

function recoveredWorkspaceIndex(
	{ fileSystem, rootUri }: WorkspaceRoot,
	request?: ReadOnlyWorkspaceRequest,
) {
	if (fileSystem.recoverPendingWrites?.(rootUri)) return undefined;
	return request?.workspaceIndex;
}

function persistWorkspaceWrite(target: WorkspaceRoot, write: Exclude<MobileWorkspaceWrite, ViewWrite>) {
	const { fileSystem, rootUri } = target;
	if (write.kind === "saveVaultConfig") return persistVaultConfig(target, write.config);

	const path = requireWorkspaceWritePath(write.path);
	if (write.kind === "deleteView") return deleteExpectedView(target, { ...write, path });
	if (write.kind === "deleteNote") return fileSystem.deleteTextFile(rootUri, path);
	if (write.kind === "createFolder") return fileSystem.createDirectory(rootUri, path);
	if (write.kind === "deleteFolder") return fileSystem.deleteDirectory(rootUri, path);

	return persistMoveOrTextWrite(target, { ...write, path });
}

function persistVaultConfig({ fileSystem, rootUri }: WorkspaceRoot, config?: MobileVaultConfig) {
	if (!config || !fileSystem.writeVaultConfig) throw new Error("unsupportedWorkspaceConfig");
	return fileSystem.writeVaultConfig(rootUri, config);
}

function persistMoveOrTextWrite(
	{ fileSystem, rootUri }: WorkspaceRoot,
	write: Extract<MobileWorkspaceWrite, { kind: "createNote" | "moveNote" | "renameFolder" | "saveNote" }>,
) {
	const path = write.path;
	if (write.kind === "moveNote") {
		return fileSystem.moveTextFile(rootUri, path, requireWorkspaceWritePath(write.toPath));
	}
	if (write.kind === "renameFolder") {
		return fileSystem.moveDirectory(rootUri, path, requireWorkspaceWritePath(write.toPath));
	}
	return fileSystem.writeTextFile(rootUri, path, write.content);
}

function deleteExpectedView(target: WorkspaceRoot, write: Extract<MobileWorkspaceWrite, { kind: "deleteView" }>) {
	const { fileSystem, rootUri } = target;
	const deleteGuardedView = fileSystem.deleteGuardedView;
	if (deleteGuardedView) return deleteGuardedView(rootUri, write);
	requireExpectedViewSource(target, write);
	return fileSystem.deleteTextFile(rootUri, write.path);
}

function requireExpectedViewSource(
	{ fileSystem, rootUri }: WorkspaceRoot,
	{ path, expectedSource }: Pick<WorkspaceTextChange, "path" | "expectedSource">,
) {
	if (fileSystem.readTextFile(rootUri, path) !== expectedSource) throw new WorkspaceViewSourceChanged();
}

function workspaceRootUri(request?: ReadOnlyWorkspaceRequest): string | null {
	return request?.vaultRootUri ?? null;
}

function workspaceLabel({ rootUri }: WorkspaceRoot, request?: ReadOnlyWorkspaceRequest) {
	const directoryName = rootUri.split("/").filter(Boolean).at(-1);
	return (
		request?.vaultLabel?.trim() ||
		decodedDirectoryName(directoryName) ||
		"Metis Vault"
	);
}

function decodedDirectoryName(directoryName: string | undefined) {
	if (!directoryName) return "";

	try {
		return decodeURIComponent(directoryName);
	} catch {
		return directoryName;
	}
}

function emptyFileSystemSnapshot(
	request?: ReadOnlyWorkspaceRequest,
): MobileWorkspaceSnapshot {
	const snapshot = buildLocalVaultWorkspaceSnapshot({
		files: [],
		vaultAlias: request?.vaultAlias,
		vaultLabel: request?.vaultLabel ?? "Metis Vault",
		vaultPath: request?.vaultRootUri ?? "",
	});

	return {
		...snapshot,
		sync: { kind: "noVault" },
	};
}

function noteRelativePath(note: MobileNote): string | null {
	return normalizedWorkspaceRelativePath(note.path ?? note.id);
}
