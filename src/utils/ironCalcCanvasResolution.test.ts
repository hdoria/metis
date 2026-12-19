import { describe, expect, it } from "vitest";
import { patchIronCalcCanvasResolution } from "./ironCalcCanvasResolution";

const IRONCALC_MODULE = "/node_modules/@ironcalc/workbook/dist/ironcalc.js";
const IRONCALC_RENDERER_SOURCE = "const rn = window.devicePixelRatio || 1";

describe("patchIronCalcCanvasResolution", () => {
	it("uses a higher backing resolution for Linux sheet canvases", () => {
		expect(
			patchIronCalcCanvasResolution({
				code: IRONCALC_RENDERER_SOURCE,
				moduleId: IRONCALC_MODULE,
			}),
		).toBe(
			'const rn = ("__TAURI_INTERNALS__" in window && /Linux/.test(window.navigator.platform)) ? Math.max(window.devicePixelRatio || 1, 1.5) : window.devicePixelRatio || 1',
		);
	});

	it("oversamples only inside the native Linux webview", () => {
		const patched = patchIronCalcCanvasResolution({
			code: IRONCALC_RENDERER_SOURCE,
			moduleId: IRONCALC_MODULE,
		});
		const scaleFor = (globals: { platform: string; tauri: boolean; ratio: number }) => {
			const window = {
				devicePixelRatio: globals.ratio,
				navigator: { platform: globals.platform },
				...(globals.tauri ? { __TAURI_INTERNALS__: {} } : {}),
			};
			return new Function("window", `${patched}; return rn;`)(window) as number;
		};

		expect(scaleFor({ platform: "Linux x86_64", tauri: true, ratio: 1 })).toBe(1.5);
		expect(scaleFor({ platform: "Linux x86_64", tauri: true, ratio: 2 })).toBe(2);
		expect(scaleFor({ platform: "Linux x86_64", tauri: false, ratio: 1 })).toBe(1);
		expect(scaleFor({ platform: "MacIntel", tauri: true, ratio: 1 })).toBe(1);
	});

	it("fails loudly when the IronCalc scale expression changes", () => {
		expect(() =>
			patchIronCalcCanvasResolution({
				code: "const rn = 2",
				moduleId: `${IRONCALC_MODULE}?v=abc`,
			}),
		).toThrow(/scale expression changed/);
	});

	it("leaves other modules untouched", () => {
		expect(
			patchIronCalcCanvasResolution({
				code: IRONCALC_RENDERER_SOURCE,
				moduleId: "/src/main.tsx",
			}),
		).toBeNull();
	});
});
