import JSZip from "jszip";
import type { ParsedActivity } from "../types";
import { detectActivityFileKind, getLowercaseExtension } from "./detectFormat";
import { parseFitBuffer } from "./parseFit";
import { parseGpxString } from "./parseGpx";
import { parseTcxString } from "./parseTcx";

export interface FileLike {
  name: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

const SUPPORTED_INNER_EXTS = new Set(["fit", "tcx", "gpx"]);

async function extractFromZip(
  buffer: ArrayBuffer,
  zipFileName: string,
): Promise<{ name: string; buffer: ArrayBuffer }> {
  const zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files).filter(
    (entry) => !entry.dir && !entry.name.startsWith("__MACOSX/"),
  );

  if (entries.length === 0) {
    throw new Error(`The archive "${zipFileName}" does not contain any files.`);
  }

  // Prefer entries whose lowercased suffix is .fit, .tcx, or .gpx (in that priority)
  const prioritized = [...entries].sort((a, b) => {
    const extA = getLowercaseExtension(a.name);
    const extB = getLowercaseExtension(b.name);
    const score = (ext: string) =>
      ext === "fit" ? 0 : ext === "tcx" ? 1 : ext === "gpx" ? 2 : 3;
    return score(extA) - score(extB);
  });

  for (const entry of prioritized) {
    const ext = getLowercaseExtension(entry.name);
    const innerBuffer = await entry.async("arraybuffer");
    const kind = detectActivityFileKind(entry.name, innerBuffer);
    if (kind === "fit" || kind === "tcx" || kind === "gpx" || SUPPORTED_INNER_EXTS.has(ext)) {
      return { name: entry.name, buffer: innerBuffer };
    }
  }

  throw new Error(
    `No FIT, TCX, or GPX file found inside "${zipFileName}".`,
  );
}

/**
 * Parses a FIT, TCX, GPX, or Garmin .zip activity file entirely in the browser.
 * Detects file type by content sniffing and lowercased file extension.
 */
export async function parseActivityBuffer(
  buffer: ArrayBuffer,
  fileName: string,
): Promise<ParsedActivity> {
  const kind = detectActivityFileKind(fileName, buffer);

  if (kind === "zip") {
    const extracted = await extractFromZip(buffer, fileName);
    return parseActivityBuffer(extracted.buffer, extracted.name);
  }

  if (kind === "fit") {
    return parseFitBuffer(buffer, fileName);
  }

  if (kind === "tcx") {
    const text = new TextDecoder("utf-8").decode(buffer);
    return parseTcxString(text, fileName);
  }

  if (kind === "gpx") {
    const text = new TextDecoder("utf-8").decode(buffer);
    return parseGpxString(text, fileName);
  }

  throw new Error(
    `Unsupported file "${fileName}". Upload a .fit, .tcx, .gpx, or Garmin .zip export.`,
  );
}

export async function parseActivityFile(file: FileLike): Promise<ParsedActivity> {
  const buffer = await file.arrayBuffer();
  return parseActivityBuffer(buffer, file.name);
}
