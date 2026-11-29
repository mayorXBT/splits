import type { SourceFormat } from "../types";

export type DetectedFileKind = SourceFormat | "zip" | "unknown";

/**
 * Extracts only the lowercased suffix after the final dot (e.g. "run.2026.FIT" -> "fit").
 */
export function getLowercaseExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const lastSlash = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  const base = lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed;
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === base.length - 1) return "";
  return base.slice(dotIdx + 1).toLowerCase();
}

/**
 * Sniffs the binary/text header of an activity file.
 * - FIT: bytes 8..11 are ASCII ".FIT" (0x2E 0x46 0x49 0x54)
 * - ZIP: starts with PK\x03\x04 (or PK\x05\x06 / PK\x07\x08)
 * - TCX: XML containing <TrainingCenterDatabase
 * - GPX: XML containing <gpx
 */
export function sniffFileContent(buffer: ArrayBuffer): DetectedFileKind {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4) return "unknown";

  // ZIP magic bytes: PK\x03\x04
  if (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08)
  ) {
    return "zip";
  }

  // FIT magic bytes: ".FIT" at byte offsets 8..11 (header size is 12 or 14)
  if (
    bytes.length >= 12 &&
    (bytes[0] === 12 || bytes[0] === 14) &&
    bytes[8] === 0x2e &&
    bytes[9] === 0x46 &&
    bytes[10] === 0x49 &&
    bytes[11] === 0x54
  ) {
    return "fit";
  }

  // Text / XML sniffing (check first 4 KB)
  const sampleLen = Math.min(bytes.length, 4096);
  const head = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, sampleLen))
    .replace(/^\uFEFF/, "");

  if (/<TrainingCenterDatabase[\s>]/i.test(head) || /<Trackpoint[\s>]/i.test(head)) {
    return "tcx";
  }
  if (/<gpx[\s>]/i.test(head) || /<trkpt[\s>]/i.test(head)) {
    return "gpx";
  }

  return "unknown";
}

/**
 * Combines content sniffing with lowercased extension fallback.
 * Content sniffing wins when unambiguous (so misnamed exports still parse cleanly).
 */
export function detectActivityFileKind(
  fileName: string,
  buffer: ArrayBuffer,
): DetectedFileKind {
  const sniffed = sniffFileContent(buffer);
  if (sniffed !== "unknown") return sniffed;

  const ext = getLowercaseExtension(fileName);
  if (ext === "fit" || ext === "tcx" || ext === "gpx" || ext === "zip") {
    return ext;
  }
  return "unknown";
}
