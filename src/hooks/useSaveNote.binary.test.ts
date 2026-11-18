import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { persistContent } from "./useSaveNote";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../mock-tauri", () => ({ isTauri: () => true }));

describe("native note persistence", () => {
	beforeEach(() => vi.mocked(invoke).mockClear());

	it("sends embedded images as UTF-8 bytes instead of a JSON note payload", async () => {
		const content = `# Photo\n\n![photo](data:image/png;base64,${"A".repeat(8 * 1024 * 1024)})\n\nTyped after clicking the image — 日本語`;
		const path = "/vault/日本語 🖼.md";
		await persistContent(path, content, { content: "abc" });
		const [command, body, options] = vi.mocked(invoke).mock.calls[0];
		expect(command).toBe("save_note_content_bytes");
		expect(ArrayBuffer.isView(body)).toBe(true);
		expect(new TextDecoder().decode(body as Uint8Array)).toBe(content);
		const encodedPath = new TextEncoder().encode(path);
		expect(options).toEqual({
			headers: {
				"x-metis-expected-revision": "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
				"x-metis-note-path": btoa(
					Array.from(encodedPath, (byte) => String.fromCharCode(byte)).join(""),
				),
			},
		});
	});

	it("keeps JSON serialization bounded at the small-note threshold", async () => {
		const content = "x".repeat(256 * 1024);
		await persistContent("/vault/note.md", content, { content: "abc" });
		expect(invoke).toHaveBeenLastCalledWith("save_note_content", {
			path: "/vault/note.md",
			expectedRevision: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
			content,
		});
		await persistContent("/vault/note.md", `${content}x`, { content });
		expect(vi.mocked(invoke).mock.calls[1][0]).toBe("save_note_content_bytes");
	});

    it.each([
        ["config/views/a.yml", false], ["views/a.yaml", false], ["Views/a.yml", false], ["boards/a.yml", true],
    ] as const)("uses the canonical guarded status for %s", async (relative, guarded) => {
        const path = "/vault/" + relative;
        if (path.endsWith(".yml")) vi.mocked(invoke).mockResolvedValueOnce(guarded);
        await persistContent(path, "x".repeat(256 * 1024 + 1), { content: "abc", vaultPath: "/vault" });
        const save = vi.mocked(invoke).mock.calls.find(([command]) => command === "save_note_content_bytes");
        expect(save).toBeDefined();
        const headers = save![2]?.headers;
        expect(headers).toMatchObject({ "x-metis-vault-path": btoa("/vault") });
        if (guarded) expect(headers).toHaveProperty("x-metis-expected-revision", "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        else expect(headers).not.toHaveProperty("x-metis-expected-revision");
    });

	it("propagates native save failures without retrying through JSON", async () => {
		vi.mocked(invoke).mockRejectedValueOnce(new Error("Disk full"));
		await expect(
			persistContent("/vault/note.md", "x".repeat(256 * 1024 + 1), { content: "abc" }),
		).rejects.toThrow("Disk full");
		expect(invoke).toHaveBeenCalledTimes(1);
		expect(vi.mocked(invoke).mock.calls[0][0]).toBe("save_note_content_bytes");
	});
});
