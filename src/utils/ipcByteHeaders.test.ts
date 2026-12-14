import { describe, expect, it } from "vitest";
import { encodeIpcHeaders } from "./ipcByteHeaders";

function decodeHeader(value: string): string {
	return new TextDecoder().decode(
		Uint8Array.from(atob(value), (character) => character.charCodeAt(0)),
	);
}

describe("encodeIpcHeaders", () => {
	it("encodes every header value as ASCII-safe base64 UTF-8", () => {
		const headers = encodeIpcHeaders({
			"x-metis-vault-path": "/Users/me/日本 vault",
			"x-metis-image-filename": "photo 🖼.png",
		});

		expect(Object.keys(headers)).toEqual([
			"x-metis-vault-path",
			"x-metis-image-filename",
		]);
		expect(
			Object.values(headers).every((value) => /^[A-Za-z0-9+/=]*$/u.test(value)),
		).toBe(true);
		expect(decodeHeader(headers["x-metis-vault-path"])).toBe(
			"/Users/me/日本 vault",
		);
		expect(decodeHeader(headers["x-metis-image-filename"])).toBe(
			"photo 🖼.png",
		);
	});
});
