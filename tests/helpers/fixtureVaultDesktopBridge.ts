export function installFixtureVaultDesktopBridgeInBrowser(): void {

	const specialHandlers: Record<
		string,
		(args?: Record<string, unknown>) => unknown
	> = {
		trigger_menu_command: (args) => {
			const dispatch = window.__metisTest?.dispatchBrowserMenuCommand;
			if (!dispatch) throw new Error("Metis test bridge is missing dispatchBrowserMenuCommand");
			dispatch(String(args?.id ?? ""));
			return null;
		},
	};

	const decodeByteSave = (
		args: Uint8Array,
		options?: { headers?: Record<string, string> },
	): Record<string, unknown> => {
		const encodedPath = options?.headers?.["x-metis-note-path"] ?? "";
		const decodePath = (encoded: string) => decoder.decode(Uint8Array.from(atob(encoded), character => character.charCodeAt(0)));
		const owner = options?.headers?.["x-metis-vault-path"];
		const decoder = new TextDecoder("utf-8", { fatal: true });
		return {
			path: decodePath(encodedPath),
			vaultPath: owner ? decodePath(owner) : undefined,
			expectedRevision: options?.headers?.["x-metis-expected-revision"],
			content: decoder.decode(args),
		};
	};

	const invoke = (
		command: string,
		args?: Record<string, unknown> | Uint8Array,
		options?: { headers?: Record<string, string> },
	): unknown => {
		if (command === "save_note_content_bytes" && args instanceof Uint8Array) {
			return invoke("save_note_content", decodeByteSave(args, options));
		}
		if (args instanceof Uint8Array)
			throw new Error(`Unexpected byte body: ${command}`);
		const handler =
			specialHandlers[command] ?? window.__mockHandlers?.[command];
		if (!handler) throw new Error(`Unhandled invoke: ${command}`);
		return handler(args);
	};

	Object.defineProperty(window, "__TAURI__", {
		configurable: true,
		value: {},
	});
	Object.defineProperty(window, "__TAURI_INTERNALS__", {
		configurable: true,
		value: { invoke },
	});
}
