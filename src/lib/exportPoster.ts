import { jsPDF } from "jspdf";
import { inlinePosterFonts } from "./embedFonts";
import type { PosterSize } from "./types";

function slugifyFileName(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "splits-poster"
  );
}

/**
 * Clones the live poster SVG, embeds its web fonts as data URLs, and rasterizes
 * it onto an offscreen canvas at exact 300 DPI dimensions for print output.
 */
async function renderSvgToCanvas(
  svgElement: SVGSVGElement,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(targetWidth));
  clone.setAttribute("height", String(targetHeight));

  // Ensure fonts have loaded before rasterizing
  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready;
  }

  // The serialized SVG is drawn as a standalone image, which can't see the page's
  // CSS variables or web fonts. Resolve the families and embed the fonts.
  await inlinePosterFonts(clone);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Failed to rasterize poster SVG."));
      image.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not initialize 2D canvas context for export.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}

/**
 * Exports a 300 DPI print-ready PNG matching the selected physical poster size.
 * Falls back gracefully to a safe max canvas dimension if a browser enforces a smaller limit.
 */
export async function exportPosterPng(
  svgElement: SVGSVGElement,
  size: PosterSize,
  raceName: string,
): Promise<{ width: number; height: number; filename: string }> {
  const targetWidth = size.pxWidth300;
  const targetHeight = size.pxHeight300;

  let canvas: HTMLCanvasElement;
  try {
    canvas = await renderSvgToCanvas(svgElement, targetWidth, targetHeight);
  } catch {
    // Fallback for browsers with strict canvas pixel caps (e.g. mobile Safari)
    const scale = Math.min(1, 4096 / Math.max(targetWidth, targetHeight));
    canvas = await renderSvgToCanvas(
      svgElement,
      Math.round(targetWidth * scale),
      Math.round(targetHeight * scale),
    );
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("PNG encoding failed in browser."));
    }, "image/png");
  });

  const filename = `${slugifyFileName(raceName)}-${size.id}-300dpi.png`;
  triggerDownload(blob, filename);
  return { width: canvas.width, height: canvas.height, filename };
}

/**
 * Exports a print-ready PDF sized to exact physical millimeters (A3, A2, 18x24in, 24x36in)
 * with a crisp 300 DPI embedded image (capped smoothly for memory safety on 24x36in).
 */
export async function exportPosterPdf(
  svgElement: SVGSVGElement,
  size: PosterSize,
  raceName: string,
): Promise<{ filename: string }> {
  // 200-300 DPI rasterization for PDF keeps file size crisp and fast without OOMing 24x36in
  const maxDim = 6000;
  const scale = Math.min(1, maxDim / Math.max(size.pxWidth300, size.pxHeight300));
  const w = Math.round(size.pxWidth300 * scale);
  const h = Math.round(size.pxHeight300 * scale);

  const canvas = await renderSvgToCanvas(svgElement, w, h);
  const dataUrl = canvas.toDataURL("image/png");

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [size.widthMm, size.heightMm],
    compress: true,
  });

  pdf.addImage(dataUrl, "PNG", 0, 0, size.widthMm, size.heightMm, undefined, "FAST");
  const filename = `${slugifyFileName(raceName)}-${size.id}-print.pdf`;
  pdf.save(filename);
  return { filename };
}
