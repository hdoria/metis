import "./App.testUtils";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { isTauri } from "./mock-tauri";
import type { EditorView } from "@codemirror/view";
import { createHash } from "node:crypto";
import {
	AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME,
	CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME,
	createMockUpdaterResult,
	createSettings,
	mockCommandResults,
	render,
	SLOW_APP_READY_TIMEOUT_MS,
} from "./App.testUtils";
import { useUpdater } from "./hooks/useUpdater";
import type { Settings } from "./types";
import { streamAiAgent } from "./utils/streamAiAgent";

describe("App.integrations", () => {
    it("opens the Add Remote dialog from a desktop menu command", async () => {
        mockCommandResults.git_remote_status = { hasRemote: false };
        render(<App />);
        await screen.findByTestId("sidebar-sync");

        act(() => {
            window.__metisTest?.dispatchBrowserMenuCommand?.("vault-add-remote");
        });

        expect(await screen.findByTestId("add-remote-modal")).toBeVisible();
    });

    it("keeps a stale draft until Reload Vault is confirmed and saves against the reloaded bytes", async ({ onTestFinished }) => {
        // Keep revision hashing inside React's awaited act scope while using real SHA-256 bytes.
        const digest = vi.spyOn(crypto.subtle, "digest").mockImplementation(async (_algorithm, data) => {
            const bytes = ArrayBuffer.isView(data)
                ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
                : new Uint8Array(data);
            return Uint8Array.from(createHash("sha256").update(bytes).digest()).buffer;
        });
        onTestFinished(() => { digest.mockRestore(); });

        let disk = "original";
        mockCommandResults.get_note_content = () => disk;
        mockCommandResults.save_note_content = ({ content, expectedRevision }: { content: string; expectedRevision: string }) => {
            if (createHash("sha256").update(disk).digest("hex") !== expectedRevision) throw new Error("stale");
            disk = content;
        };
        render(<App />);
        const list = await screen.findByTestId("note-list-container");
        // Enable the native file transport after the jsdom shell/menu bridge mounts.
        vi.mocked(isTauri).mockReturnValue(true);
        fireEvent.click(within(list).getByText("Test Project"));
        await screen.findByTestId("mock-editor", {}, { timeout: SLOW_APP_READY_TIMEOUT_MS });
        const menu = (id: string) => act(() => window.__metisTest?.dispatchBrowserMenuCommand?.(id));
        const openReloadConfirmation = async () => {
            await act(async () => window.__metisTest?.dispatchBrowserMenuCommand?.("vault-reload"));
            return within(await screen.findByTestId("discard-confirm-dialog"));
        };
        menu("edit-toggle-raw-editor");
        const raw = await screen.findByTestId("raw-editor-codemirror") as HTMLElement & { __cmView: EditorView };
        const type = (content: string) => act(() => raw.__cmView.dispatch({ changes: { from: 0, to: raw.__cmView.state.doc.length, insert: content } }));
        disk = "external";
        type("draft");
        menu("file-save");
        await screen.findByText(/Conflict.*Reload Vault/i);
        const cancelDialog = await openReloadConfirmation();
        fireEvent.click(cancelDialog.getByRole("button", { name: "Cancel" }));
        expect(raw.__cmView.state.doc.toString()).toBe("draft");
        expect(disk).toBe("external");
        const confirmDialog = await openReloadConfirmation();
        await act(async () => { fireEvent.click(confirmDialog.getByTestId("discard-confirm-button")); });
        await waitFor(() => expect(raw.__cmView.state.doc.toString()).toBe("external"));
        type("after recovery");
        menu("file-save");
        await waitFor(() => expect(disk).toBe("after recovery"));
    }, 20_000);
	it("explains unavailable updates from the update command outside the desktop runtime", async () => {
        const checkForUpdates = vi.fn(async () => ({ kind: "up-to-date" as const }));
        vi.mocked(useUpdater).mockReturnValue(createMockUpdaterResult(checkForUpdates));
        render(<App />);
        await screen.findByText("All Notes");
        act(() => { window.__metisTest?.dispatchBrowserMenuCommand?.("app-check-for-updates"); });
        expect(await screen.findByText("Automatic updates are not configured for this build.")).toBeInTheDocument();
        expect(checkForUpdates).not.toHaveBeenCalled();
        expect(screen.queryByTestId("update-banner")).not.toBeInTheDocument();
    });

    it("explains unavailable updates without checking a service from menu commands", async () => {
        const checkForUpdates = vi.fn(async () => ({ kind: "up-to-date" as const }));
        vi.mocked(useUpdater).mockReturnValue(createMockUpdaterResult(checkForUpdates));
        render(<App />);
        await screen.findByText("All Notes");
        act(() => window.__metisTest?.dispatchBrowserMenuCommand?.("app-check-for-updates"));
        expect(await screen.findByText("Automatic updates are not configured for this build.")).toBeInTheDocument();
        expect(checkForUpdates).not.toHaveBeenCalled();
    });

	it("shows the external AI setup dialog from the menu when AI onboarding is active", async () => {
		localStorage.removeItem(AI_AGENTS_ONBOARDING_DISMISSED_STORAGE_NAME);
		localStorage.removeItem(CLAUDE_CODE_ONBOARDING_DISMISSED_STORAGE_NAME);
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};
		mockCommandResults.check_mcp_status = "installed";

		render(<App />);

		await waitFor(
			() => {
				expect(screen.getByText("AI is ready")).toBeInTheDocument();
			},
			{ timeout: SLOW_APP_READY_TIMEOUT_MS },
		);

		await waitFor(() => {
			expect(typeof window.__metisTest?.dispatchBrowserMenuCommand).toBe(
				"function",
			);
		});

		act(() => {
			window.__metisTest?.dispatchBrowserMenuCommand?.("vault-install-mcp");
		});

		await waitFor(() => {
			expect(screen.getByText("Manage External AI Tools")).toBeInTheDocument();
		});
		expect(screen.getByTestId("mcp-setup-dialog")).toBeInTheDocument();
		expect(screen.queryByText("AI is ready")).not.toBeInTheDocument();
	});

	it("routes right-panel AI chat messages to the selected default agent", async () => {
		mockCommandResults.get_settings = createSettings({
			auto_advance_inbox_after_organize: null,
			default_ai_agent: "codex",
		});
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};

		render(<App />);

		await screen.findByText("All Notes");
		fireEvent.keyDown(window, {
			key: "l",
			code: "KeyL",
			metaKey: true,
			shiftKey: true,
		});

		const input = await screen.findByTestId("agent-input");
		await waitFor(() => {
			expect(input).toHaveAttribute("aria-placeholder", "Ask Codex");
		});

		input.textContent = "Summarize the active vault";
		fireEvent.input(input);
		fireEvent.click(screen.getByTestId("agent-send"));

		await waitFor(() => {
			expect(streamAiAgent).toHaveBeenCalledWith(
				expect.objectContaining({
					agent: "codex",
				}),
			);
		});
	});

	it("waits for saved AI agent settings before sending right-panel messages", async () => {
		let resolveSettings: ((settings: Settings) => void) | null = null;
		mockCommandResults.get_settings = () =>
			new Promise((resolve) => {
				resolveSettings = resolve;
			});
		mockCommandResults.get_ai_agents_status = {
			claude_code: { installed: true, version: "2.1.90" },
			codex: { installed: true, version: "0.122.0-alpha.1" },
			opencode: { installed: false, version: null },
			pi: { installed: false, version: null },
			antigravity: { installed: false, version: null },
		};

		render(<App />);

		await screen.findByText("All Notes");
		fireEvent.keyDown(window, {
			key: "l",
			code: "KeyL",
			metaKey: true,
			shiftKey: true,
		});

		const input = await screen.findByTestId("agent-input");
		fireEvent.click(screen.getByTestId("agent-send"));

		await act(async () => {
			await Promise.resolve();
		});
		expect(streamAiAgent).not.toHaveBeenCalled();

		await act(async () => {
			resolveSettings?.(
				createSettings({
					auto_advance_inbox_after_organize: null,
					default_ai_agent: "codex",
				}),
			);
		});

		await waitFor(() => {
			expect(input).toHaveAttribute("aria-placeholder", "Ask Codex");
		});

		input.textContent = "Summarize the active vault";
		fireEvent.input(input);
		fireEvent.click(screen.getByTestId("agent-send"));

		await waitFor(() => {
			expect(streamAiAgent).toHaveBeenCalledWith(
				expect.objectContaining({
					agent: "codex",
				}),
			);
		});
	});
});
