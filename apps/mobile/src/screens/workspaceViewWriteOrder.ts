import { registerWorkspaceViewWrite } from "../workspace/git/workspaceWriteQueue";
import type { MobileWorkspaceWrite } from "../workspace/mobileWorkspaceEditing";

type Acknowledgement = Promise<boolean>;
type Save = (prerequisites?: Acknowledgement) => Acknowledgement;

/** A View command can depend on the optimistic bytes of an earlier command. */
export class WorkspaceViewWriteOrder {
	private writes = new Map<string, Acknowledgement>();

	constructor(private readonly rootUri?: string | null) {}

	submit(writes: MobileWorkspaceWrite[], save: Save): Acknowledgement {
		const paths = savedViewPaths(writes);
		const acknowledged = save(this.prerequisites(paths));
		for (const path of paths) this.writes.set(path, acknowledged);
		if (paths.length) this.observe(paths, acknowledged);
		return acknowledged;
	}

	private observe(paths: string[], acknowledged: Acknowledgement) {
		if (this.rootUri) registerWorkspaceViewWrite(this.rootUri, acknowledged);
		void acknowledged.then((saved) => {
			if (saved) this.release(paths, acknowledged);
		});
	}

	private prerequisites(paths: string[]): Acknowledgement | undefined {
		const pending = paths.map((path) => this.writes.get(path)).filter(isAcknowledgement);
		if (pending.length) return Promise.all(pending).then((all) => all.every(Boolean));
	}

	private release(paths: string[], acknowledged: Acknowledgement) {
		for (const path of paths) {
			if (this.writes.get(path) === acknowledged) this.writes.delete(path);
		}
	}
}

function savedViewPaths(writes: MobileWorkspaceWrite[]) {
	return writes.filter(isSavedViewWrite).map((write) => write.path);
}

function isSavedViewWrite(write: MobileWorkspaceWrite) {
	return write.kind === "saveView" || write.kind === "deleteView";
}

function isAcknowledgement(value: Acknowledgement | undefined): value is Acknowledgement {
	return value !== undefined;
}
