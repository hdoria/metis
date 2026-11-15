import { describe, expect, it } from "vitest";
import { extractSnippet } from "../src/markdown";

describe("extractSnippet underscores", () => {
	it("keeps underscores inside identifiers and drops emphasis underscores", () => {
		const snippet = extractSnippet("Caio tracks has_measures for _every_ matter in snake_case_name.");
		expect(snippet).toContain("has_measures");
		expect(snippet).toContain("snake_case_name");
		expect(snippet).toContain("every matter");
		expect(snippet).not.toContain("_every_");
	});

	it("stays linear on long notes full of identifiers", () => {
		const body = "- has_measures and _emphasis_ plus snake_case_name here\n".repeat(25_000);
		const started = performance.now();
		extractSnippet(body);
		expect(performance.now() - started).toBeLessThan(1_000);
	});
});
