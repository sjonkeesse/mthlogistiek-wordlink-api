import { inflateSync } from "node:zlib";

/**
 * While a label is still being generated, the portal serves a placeholder PDF
 * whose (deflate-compressed) content streams contain the text
 * "STICKER NOG NIET BESCHIKBAAR". Detecting that lets callers poll until the
 * real label is ready instead of printing an empty sticker.
 */
const PLACEHOLDER_MARKER = Buffer.from("BESCHIKBAAR", "latin1");
const STREAM = Buffer.from("stream", "latin1");
const ENDSTREAM = Buffer.from("endstream", "latin1");

export function isPdf(data: Buffer): boolean {
  return data.subarray(0, 5).toString("latin1") === "%PDF-";
}

export function isLabelUnavailable(pdf: Buffer): boolean {
  if (pdf.includes(PLACEHOLDER_MARKER)) return true;

  let idx = 0;
  while ((idx = pdf.indexOf(STREAM, idx)) !== -1) {
    let start = idx + STREAM.length;
    if (pdf[start] === 0x0d) start++;
    if (pdf[start] === 0x0a) start++;
    const end = pdf.indexOf(ENDSTREAM, start);
    if (end === -1) break;
    try {
      if (inflateSync(pdf.subarray(start, end)).includes(PLACEHOLDER_MARKER)) {
        return true;
      }
    } catch {
      // Not a deflate stream (image data etc.) — skip it.
    }
    idx = end + ENDSTREAM.length;
  }
  return false;
}
