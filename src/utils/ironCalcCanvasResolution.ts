export interface IronCalcCanvasModuleSource {
	code: string;
	moduleId: string;
}

const IRONCALC_RENDERER_MODULE_SUFFIX = "/@ironcalc/workbook/dist/ironcalc.js";
const IRONCALC_DEVICE_PIXEL_RATIO = "rn = window.devicePixelRatio || 1";
// Métis: only the native Tauri webview (WebKitGTK) oversamples. Linux browsers on
// Métis Web keep their own scale, since downscaling a 1.5x canvas softens text.
const NATIVE_LINUX_WEBVIEW =
	'("__TAURI_INTERNALS__" in window && /Linux/.test(window.navigator.platform))';
const LINUX_HIGH_RESOLUTION_DEVICE_PIXEL_RATIO = `rn = ${NATIVE_LINUX_WEBVIEW} ? Math.max(window.devicePixelRatio || 1, 1.5) : window.devicePixelRatio || 1`;

export function patchIronCalcCanvasResolution({
	code,
	moduleId,
}: IronCalcCanvasModuleSource): string | null {
	const cleanModuleId = moduleId.split("?")[0];
	if (!cleanModuleId.endsWith(IRONCALC_RENDERER_MODULE_SUFFIX)) return null;
	if (!code.includes(IRONCALC_DEVICE_PIXEL_RATIO)) {
		throw new Error(
			"IronCalc's canvas scale expression changed; update the Linux resolution patch",
		);
	}

	return code.replace(
		IRONCALC_DEVICE_PIXEL_RATIO,
		LINUX_HIGH_RESOLUTION_DEVICE_PIXEL_RATIO,
	);
}
