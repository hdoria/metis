const LETTER_OR_NUMBER_PATTERN = /[\p{L}\p{N}]/u;
const WHITESPACE_PATTERN = /\s/u;
const LOW_SURROGATE_PATTERN = /[\uDC00-\uDFFF]/u;

interface UnderscoreRun {
	text: string;
	offset: number;
	length: number;
}

export function isIntrawordUnderscoreRun({ text, offset, length }: UnderscoreRun): boolean {
	return (
		isLetterOrNumber(codePointBefore(text, offset)) &&
		isLetterOrNumber(codePointAt(text, offset + length))
	);
}

function isLetterOrNumber(char: string | undefined): boolean {
	return char !== undefined && LETTER_OR_NUMBER_PATTERN.test(char);
}

function isWhitespace(char: string | undefined): boolean {
	return char !== undefined && WHITESPACE_PATTERN.test(char);
}

function codePointBefore(text: string, index: number): string | undefined {
	if (index <= 0) return undefined;
	const codeUnit = text.charCodeAt(index - 1);
	if (index >= 2 && LOW_SURROGATE_PATTERN.test(String.fromCharCode(codeUnit))) {
		return text.slice(index - 2, index);
	}
	return text.charAt(index - 1);
}

function codePointAt(text: string, index: number): string | undefined {
	if (index >= text.length) return undefined;
	const point = text.codePointAt(index);
	return point === undefined ? undefined : String.fromCodePoint(point);
}

function canOpenUnderscoreEmphasis({ text, offset: index, length: markerLength }: UnderscoreRun): boolean {
	const prev = codePointBefore(text, index);
	const next = codePointAt(text, index + markerLength);
	if (prev === "_" || isLetterOrNumber(prev)) return false;
	return next !== undefined && next !== "_" && !isWhitespace(next);
}

function canCloseUnderscoreEmphasis({ text, offset: index, length: markerLength }: UnderscoreRun): boolean {
	const prev = codePointBefore(text, index);
	const next = codePointAt(text, index + markerLength);
	if (next === "_" || isLetterOrNumber(next)) return false;
	return prev !== undefined && prev !== "_" && !isWhitespace(prev);
}

function findUnderscoreEmphasisClose({ text, offset: startIndex, length }: UnderscoreRun, marker: string): number {
	let cursor = startIndex + marker.length;
	while (cursor <= text.length - marker.length) {
		const candidate = text.indexOf(marker, cursor);
		if (candidate === -1) return -1;
		if (
			candidate > startIndex + marker.length &&
			canCloseUnderscoreEmphasis({ text, offset: candidate, length })
		) {
			return candidate;
		}
		cursor = candidate + 1;
	}
	return -1;
}

interface EmphasisStyle {
	marker: "_" | "__";
	tag: "em" | "strong";
}

export function replaceUnderscoreEmphasis(text: string, { marker, tag }: EmphasisStyle): string {
	let result = "";
	let cursor = 0;

	while (cursor < text.length) {
		if (
			text.startsWith(marker, cursor) &&
			canOpenUnderscoreEmphasis({ text, offset: cursor, length: marker.length })
		) {
			const closeIndex = findUnderscoreEmphasisClose({ text, offset: cursor, length: marker.length }, marker);
			if (closeIndex !== -1) {
				const inner = text.slice(cursor + marker.length, closeIndex);
				result += `<${tag}>${inner}</${tag}>`;
				cursor = closeIndex + marker.length;
				continue;
			}
			result += marker;
			cursor += marker.length;
			continue;
		}
		result += text.charAt(cursor);
		cursor += 1;
	}

	return result;
}
