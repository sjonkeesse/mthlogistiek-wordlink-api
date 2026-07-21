import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isLabelUnavailable, isPdf } from "../src/labels.js";

// Real PDFs captured from the portal, kept in the repo root.
const load = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url));

describe("isLabelUnavailable", () => {
  it("detects the placeholder label", () => {
    expect(isLabelUnavailable(load("unavailable-label.pdf"))).toBe(true);
  });

  it("accepts a real single-collo label", () => {
    expect(isLabelUnavailable(load("single-collo-label.pdf"))).toBe(false);
  });

  it("accepts a real multi-collo label", () => {
    expect(isLabelUnavailable(load("multi-collo-label.pdf"))).toBe(false);
  });
});

describe("isPdf", () => {
  it("recognises PDF magic bytes", () => {
    expect(isPdf(load("single-collo-label.pdf"))).toBe(true);
    expect(isPdf(Buffer.from("<html>login</html>"))).toBe(false);
  });
});
