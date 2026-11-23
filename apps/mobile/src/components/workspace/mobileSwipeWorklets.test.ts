import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Reanimated runs these callbacks on the UI thread. Calling a plain JS
// function from there throws, and in release builds that crashes the app as
// soon as a swipeable note row renders (alpha crash on open).
const swipeFiles = [
	"mobileNoteSwipe.ts",
	"MobileNoteSwipeActions.tsx",
	"MobileSwipeableNoteRow.tsx",
	"MobileListMotion.internal.tsx",
];
const workletHooks = new Set([
	"useAnimatedStyle",
	"useDerivedValue",
	"useAnimatedReaction",
	"useAnimatedProps",
]);
const gestureCallbacks = new Set([
	"onBegin",
	"onStart",
	"onUpdate",
	"onChange",
	"onEnd",
	"onFinalize",
	"onTouchesDown",
	"onTouchesMove",
	"onTouchesUp",
	"onTouchesCancelled",
]);

type FunctionLike = ts.FunctionLikeDeclaration;
type ModuleInfo = {
	source: ts.SourceFile;
	functions: Map<string, FunctionLike>;
	imports: Map<string, { module: string; name: string }>;
};

const modules = new Map<string, ModuleInfo>();
const UI_THREAD_ESCAPES = new Set(["runOnJS", "scheduleOnRN"]);

function readSibling(fileName: string): string | undefined {
	try {
		return readFileSync(
			fileURLToPath(new URL(`./${fileName}`, import.meta.url)),
			"utf8",
		);
	} catch {
		return undefined;
	}
}

function isFunctionValue(node: ts.Node | undefined): node is FunctionLike {
	return (
		!!node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node))
	);
}

function declaredFunction(node: ts.Node): [string, FunctionLike] | undefined {
	if (ts.isFunctionDeclaration(node) && node.name) return [node.name.text, node];
	if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name)) {
		return undefined;
	}
	return isFunctionValue(node.initializer)
		? [node.name.text, node.initializer]
		: undefined;
}

function siblingNamedImports(node: ts.Node): ts.NamedImports | undefined {
	if (!ts.isImportDeclaration(node)) return undefined;
	const specifier = node.moduleSpecifier;
	if (!ts.isStringLiteral(specifier) || !specifier.text.startsWith("./")) {
		return undefined;
	}
	const bindings = node.importClause?.namedBindings;
	return bindings && ts.isNamedImports(bindings) ? bindings : undefined;
}

function recordImports(node: ts.Node, imports: ModuleInfo["imports"]) {
	const bindings = siblingNamedImports(node);
	if (!bindings) return;
	const module = (
		(node as ts.ImportDeclaration).moduleSpecifier as ts.StringLiteral
	).text.slice(2);
	for (const element of bindings.elements) {
		imports.set(element.name.text, {
			module,
			name: (element.propertyName ?? element.name).text,
		});
	}
}

function parseModule(fileName: string, text: string): ModuleInfo {
	const source = ts.createSourceFile(
		fileName,
		text,
		ts.ScriptTarget.Latest,
		true,
		fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
	);
	const functions = new Map<string, FunctionLike>();
	const imports: ModuleInfo["imports"] = new Map();
	const visit = (node: ts.Node) => {
		const declared = declaredFunction(node);
		if (declared) functions.set(...declared);
		recordImports(node, imports);
		ts.forEachChild(node, visit);
	};
	visit(source);
	return { source, functions, imports };
}

function loadModule(fileName: string): ModuleInfo | undefined {
	if (modules.has(fileName)) return modules.get(fileName);
	const text = readSibling(fileName);
	if (text === undefined) return undefined;
	const info = parseModule(fileName, text);
	modules.set(fileName, info);
	return info;
}

function firstStatement(fn: FunctionLike): ts.Statement | undefined {
	return fn.body && ts.isBlock(fn.body) ? fn.body.statements[0] : undefined;
}

function isWorklet(fn: FunctionLike) {
	const first = firstStatement(fn);
	if (!first || !ts.isExpressionStatement(first)) return false;
	const { expression } = first;
	return ts.isStringLiteral(expression) && expression.text === "worklet";
}

function importedFunction(module: string, name: string) {
	for (const extension of [".ts", ".tsx"]) {
		const target = loadModule(`${module}${extension}`);
		const fn = target?.functions.get(name);
		if (fn && target) return { fn, where: target.source.fileName };
	}
	return undefined;
}

function resolveFunction(info: ModuleInfo, name: string) {
	const local = info.functions.get(name);
	if (local) return { fn: local, where: info.source.fileName };
	const imported = info.imports.get(name);
	return imported ? importedFunction(imported.module, imported.name) : undefined;
}

/** A hook call (`useAnimatedStyle(fn)`) or gesture callback (`.onUpdate(fn)`) whose callback runs on the UI thread. */
function isUiThreadCall(callee: ts.Expression): boolean {
	if (ts.isIdentifier(callee)) return workletHooks.has(callee.text);
	return (
		ts.isPropertyAccessExpression(callee) &&
		gestureCallbacks.has(callee.name.text)
	);
}

function uiThreadCallback(node: ts.Node): FunctionLike | undefined {
	if (!ts.isCallExpression(node) || !isUiThreadCall(node.expression)) {
		return undefined;
	}
	const first = node.arguments[0];
	return isFunctionValue(first) ? first : undefined;
}

function workletRoots(info: ModuleInfo) {
	const roots: FunctionLike[] = [];
	const visit = (node: ts.Node) => {
		if (ts.isFunctionLike(node) && isWorklet(node as FunctionLike)) {
			roots.push(node as FunctionLike);
		}
		const callback = uiThreadCallback(node);
		if (callback) roots.push(callback);
		ts.forEachChild(node, visit);
	};
	visit(info.source);
	return roots;
}

/** The name of a plain call made from UI-thread code, unless it hands work back to JS. */
function checkedCallName(node: ts.Node): string | undefined {
	if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) {
		return undefined;
	}
	const name = node.expression.text;
	return UI_THREAD_ESCAPES.has(name) ? undefined : name;
}

class WorkletWalk {
	readonly problems = new Set<string>();
	private readonly checked = new Set<FunctionLike>();

	walk(fn: FunctionLike, owner: ModuleInfo) {
		if (this.checked.has(fn)) return;
		this.checked.add(fn);
		const visit = (node: ts.Node) => {
			this.checkCall(node, owner);
			if (ts.isParameter(node) && node.initializer) visit(node.initializer);
			ts.forEachChild(node, visit);
		};
		fn.parameters.forEach(visit);
		if (fn.body) visit(fn.body);
	}

	private checkCall(node: ts.Node, owner: ModuleInfo) {
		const name = checkedCallName(node);
		if (!name) return;
		const resolved = resolveFunction(owner, name);
		if (!resolved) return;
		if (!isWorklet(resolved.fn)) {
			this.problems.add(`${name} (${resolved.where})`);
			return;
		}
		const target = loadModule(resolved.where);
		if (target) this.walk(resolved.fn, target);
	}
}

function nonWorkletCalls(fileName: string) {
	const info = loadModule(fileName);
	if (!info) throw new Error(`Missing ${fileName}`);
	const walk = new WorkletWalk();
	for (const root of workletRoots(info)) walk.walk(root, info);
	return [...walk.problems].sort();
}

describe("note swipe worklets", () => {
	it.each(swipeFiles)(
		"%s only calls worklets from UI-thread code",
		(fileName) => {
			expect(nonWorkletCalls(fileName)).toEqual([]);
		},
	);
});
