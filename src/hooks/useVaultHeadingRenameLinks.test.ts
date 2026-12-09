import { describe, expect, it, vi } from "vitest";
import { makeEntry } from "../test-utils/noteListTestUtils";
import { nativeFileRevision } from "../lib/vaultBackend/contentRevision";
import { readLinkingNote, writeLinkingNote } from "./useVaultHeadingRenameLinks";

const backends = vi.hoisted(() => [] as (string | undefined)[]);
const invoke = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../mock-tauri", async (importOriginal) => ({
	...(await importOriginal<typeof import("../mock-tauri")>()),
	isTauri: () => true,
}));

vi.mock("../lib/vaultBackend", () => ({
	createVaultBackend: (vaultPath?: string) => {
		backends.push(vaultPath);
		return { files: { read: async () => ({ content: "linked" }) } };
	},
}));

const teamEntry = () =>
	makeEntry({
		path: "/team/notes/index.md",
		workspace: {
			id: "team",
			label: "Team",
			alias: "team",
			path: "/team",
			shortLabel: "TE",
			color: null,
			icon: null,
			mounted: true,
			available: true,
			defaultForNewNotes: false,
		},
	});

describe("readLinkingNote", () => {
	it("reads a linking note through its own workspace", async () => {
		const entry = teamEntry();

		expect(await readLinkingNote(entry)).toBe("linked");
		expect(backends).toEqual(["/team"]);
	});
});

describe("writeLinkingNote", () => {
	it("guards a native write with the content read before the rewrite", async () => {
		const entry = teamEntry();

		await writeLinkingNote(entry, "[[index#Install]]", "[[index#Setup]]");

		expect(invoke).toHaveBeenCalledWith("save_note_content", {
			path: "/team/notes/index.md",
			content: "[[index#Install]]",
			expectedRevision: await nativeFileRevision("[[index#Setup]]"),
			vaultPath: "/team",
		});
	});
});
