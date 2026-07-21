import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { isLabelUnavailable, isPdf } from "../src/labels.js";

/**
 * The portal's labels are PDFs whose text lives in deflate-compressed content
 * streams. These fixtures reproduce that structure synthetically; the
 * detection logic was originally validated against real portal PDFs (both the
 * "STICKER NOG NIET BESCHIKBAAR" placeholder and generated labels), which are
 * not committed here because real labels carry customer addresses.
 */
function fakeLabelPdf(streamText: string, compress = true): Buffer {
  const content = Buffer.from(`BT /F1 12 Tf (${streamText}) Tj ET`, "latin1");
  const stream = compress ? deflateSync(content) : content;
  return Buffer.concat([
    Buffer.from(
      `%PDF-1.4\n1 0 obj\n<< /Length ${stream.length}${compress ? " /Filter /FlateDecode" : ""} >>\nstream\n`,
      "latin1",
    ),
    stream,
    Buffer.from("\nendstream\nendobj\n%%EOF\n", "latin1"),
  ]);
}

describe("isLabelUnavailable", () => {
  it("detects the placeholder text inside a compressed stream", () => {
    expect(isLabelUnavailable(fakeLabelPdf("STICKER NOG NIET BESCHIKBAAR"))).toBe(true);
  });

  it("detects the placeholder text in an uncompressed stream", () => {
    expect(isLabelUnavailable(fakeLabelPdf("STICKER NOG NIET BESCHIKBAAR", false))).toBe(true);
  });

  it("accepts a label without the placeholder text", () => {
    expect(
      isLabelUnavailable(fakeLabelPdf("Collo 1 van 1 - 1234AB Amsterdam - Referentie: 00123")),
    ).toBe(false);
  });
});

describe("isPdf", () => {
  it("recognises PDF magic bytes", () => {
    expect(isPdf(fakeLabelPdf("anything"))).toBe(true);
    expect(isPdf(Buffer.from("<html>login</html>"))).toBe(false);
  });
});
