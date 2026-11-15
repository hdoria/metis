// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
	mobileDocumentBody,
	mobileDocumentWithBody,
	mobileMarkdownBodyToTentapHtml,
	tiptapJsonToMobileMarkdown,
} from "../../workspace/mobileDocumentContent";
import { mobileWikilinkHref } from "../../workspace/mobileWikilinks";
import { createTestTentapEditor } from "./MobileTentapTestHarness";
import { nativeWysiwygDocumentContentFromJson } from "./MobileWysiwygDocumentSerialization";
import { nativeWysiwygDocumentWithInsertedWikilink } from "./MobileWysiwygWikilinkBridgeModel";

const disposals: Array<() => void> = [];
const gettingStartedNotes = [
	`---\ntype: Note\nrelated_to: "[[metis]]"\nonboarding: 3\n---\n# Note List\n\n\`+\` at the top creates a note right here. If you are inside a type, the note starts with that type. From anywhere else, \`Cmd+N\` (\`Ctrl+N\`) or the [[command-palette]].`,
	`---\ntype: Note\nrelated_to: "[[metis]]"\nonboarding: 4\n---\n# Editor\n\n\`[[\` opens a picker with every note in the vault. Pick one and the link is in. Link to a name that has no note yet and you can create the note straight from the link. Rename a note later and the links pointing at it change with it.\n\nHere is the kind of thing I write after a call:\n\n- [ ] Send the hearing summary to Padaria Aurora\n- [ ] Ask Caio to add the new deadline\n  - due Friday, before the partners meeting\n\n> Hearing moved to 18 November. Helena wants the witness list by the 11th.\n\nSomeone needs the note and doesn't use Métis? Export it as PDF from the toolbar button or with \`Export note as PDF\` in the [[command-palette]].`,
	`---\ntype: Project\nstatus: In progress\nrelated_to: "[[metis]]"\n_organized: true\n---\n# Get familiar with Métis\n\nHi, I'm Hugo. I built Métis to keep my own notes, and this vault is the tour I'd give you in person.\n\nTick a box when you're done with a stop. The order is a suggestion: start with whatever you came here to do. \`Cmd+click\` (\`Ctrl+click\`) follows a link.\n\n## Write your first note\n\n- [ ] [[editor-playground]]: a scratch note built to be broken, so try every block in it\n- [ ] [[metis-editor|The editor]]: what rich mode and raw mode each do, and when the file name changes\n- [ ] [[command-palette]]: \`Cmd+K\` finds any command, so you don't need to learn the menus\n\n## Find it again next month\n\n- [ ] [[metis-sidebar]]: the Inbox habit, favorites, saved views and types\n- [ ] [[metis-note-list]]: columns, sorting and the neighborhood of a single note\n- [ ] [[the-properties-panel|Properties panel]]: fields and links that give a note its place\n\n## Keep the history\n\n- [ ] [[autogit]]: commits you never have to remember\n- [ ] [[metis-bottom-bar]]: pending changes, recent history and the vault switcher\n- [ ] [[multiple-vaults]]: work and personal notes kept apart and searched together\n\n## Notes that hold more than text\n\n- [ ] [[launch-plan-spreadsheet]]: a caseload plan that recalculates as you type\n- [ ] [[project-dashboard]]: cards filled from the note's own frontmatter\n- [ ] [[sample-report.html]]: a standalone HTML page shown next to your notes\n\n## Last stops\n\n- [ ] [[make-it-yours]]: theme, language, width and panels\n- [ ] [[metis-ai]]: ask an agent about this vault, with the diff in front of you\n- [ ] [[metis-principles|Why Métis works this way]]: the choices behind all of the above, and what they cost`,
	`---\ntype: Note\nrelated_to: "[[metis]]"\nonboarding: 1\n---\n# Principles\n\n### 3. Structure is in the vault too\n\nA type is a note. A saved view is a YAML file in \`views/\`. Both travel with the vault and show up in \`git log\` like any other change. Your phone reads the same files.\n\nTypes group and color notes. They never require a field or reject a note.\n\n### 6. Free, with the source in the open\n\nMétis costs nothing and the [code is public](https://github.com/hdoria/metis) under the GNU AGPL, version 3 or later. If something here doesn't match what the code does, the code wins, and I'd like an issue about it.`,
];

function wikilinks(content: string) {
	return content.match(/\[\[[^\]]+\]\]/gu) ?? [];
}

function serialize(
	content: string,
	json: ReturnType<Awaited<ReturnType<typeof openNote>>["getJSON"]>,
	first = false,
) {
	return nativeWysiwygDocumentContentFromJson({
		currentContent: content,
		initialBodyHasContent: mobileDocumentBody(content).trim().length > 0,
		isFirstSerialization: first,
		json,
	}).content;
}

async function openNote(content: string) {
	const mounted = await createTestTentapEditor(
		mobileMarkdownBodyToTentapHtml(mobileDocumentBody(content)),
	);
	disposals.push(mounted.dispose);
	return mounted.editor;
}

afterEach(async () => {
	for (const dispose of disposals.splice(0)) dispose();
	await new Promise((resolve) => setTimeout(resolve, 25));
});

describe("native wikilink persistence", () => {
	it.each(["Projects/Launch", "A note with spaces"])(
		"preserves %s and its alias after reopening",
		async (target) => {
			const source =
				"---\ntype: Note\ncustom: preserved\n---\n\n# First note\n\n";
			const editor = await openNote(source);
			const json = nativeWysiwygDocumentWithInsertedWikilink({
				json: editor.getJSON(),
				payload: { target, label: "Linked note" },
			});
			expect(json).not.toBeNull();
			if (!json) throw new Error("Wikilink insertion failed");
			editor.commands.setContent(editor.schema.nodeFromJSON(json));
			expect(editor.getHTML()).toContain(mobileWikilinkHref(target));
			const saved = mobileDocumentWithBody(
				source,
				tiptapJsonToMobileMarkdown(editor.getJSON()),
			);
			expect(saved).toContain(`[[${target}|Linked note]]`);
			expect(saved).toContain("custom: preserved");
			const reopened = await openNote(saved);
			expect(tiptapJsonToMobileMarkdown(reopened.getJSON())).toContain(
				`[[${target}|Linked note]]`,
			);
			expect(reopened.getHTML()).toContain(mobileWikilinkHref(target));
		},
	);

	it("loads existing wikilinks without dropping their link marks", async () => {
		const editor = await openNote("See [[Projects/Launch|Launch plan]].");
		expect(tiptapJsonToMobileMarkdown(editor.getJSON())).toBe(
			"See [[Projects/Launch|Launch plan]].",
		);
	});

	it("preserves Getting Started wikilinks through an unrelated edit, save, and reopen", async () => {
		for (const source of gettingStartedNotes) {
			const originalLinks = wikilinks(source);
			const editor = await openNote(source);
			const initial = serialize(source, editor.getJSON(), true);
			expect(wikilinks(initial)).toEqual(originalLinks);
			editor.commands.setTextSelection(1);
			editor.commands.insertContent(" Mobile edit.");

			const saved = serialize(initial, editor.getJSON());
			expect(wikilinks(saved)).toEqual(originalLinks);
			const reopened = await openNote(saved);
			expect(wikilinks(serialize(saved, reopened.getJSON()))).toEqual(
				originalLinks,
			);
		}
	});

	it.each([
		"javascript:alert(1)",
		"data:text/html,unsafe",
		"metis://settings",
	])("still rejects unsafe %s links", async (href) => {
		const { editor, dispose } = await createTestTentapEditor(
			`<p><a href="${href}">Unsafe</a></p>`,
		);
		disposals.push(dispose);
		expect(editor.getHTML()).toBe("<p>Unsafe</p>");
	});
});
