import { describe, expect, it } from "vitest";
import {
  extractFamilies,
  findCssUrls,
  replaceCssUrls,
  resolveFontFamilyVars,
} from "../embedFonts";
import {
  estimateTextWidth,
  fitHeadlineFontSize,
  FINISH_TIME_EM_PER_CHAR,
  HEADLINE_EM_PER_CHAR,
} from "../posterLayout";

describe("resolveFontFamilyVars", () => {
  const vars: Record<string, string> = {
    "--font-poster-grotesque": "'Archivo', 'Archivo Fallback'",
  };
  const lookup = (name: string) => vars[name] ?? "";

  it("replaces CSS variables with the resolved family list", () => {
    expect(
      resolveFontFamilyVars("var(--font-poster-grotesque), 'Archivo', Arial, sans-serif", lookup),
    ).toBe("'Archivo', 'Archivo Fallback', 'Archivo', Arial, sans-serif");
  });

  it("drops unknown variables instead of leaving an invalid var()", () => {
    expect(resolveFontFamilyVars("var(--missing), 'IBM Plex Mono', monospace", lookup)).toBe(
      "'IBM Plex Mono', monospace",
    );
  });

  it("uses the var() fallback when the variable is unset", () => {
    expect(resolveFontFamilyVars("var(--missing, Georgia), serif", lookup)).toBe(
      "Georgia, serif",
    );
  });
});

describe("font CSS helpers", () => {
  it("extracts unquoted family names", () => {
    expect(extractFamilies(`'Archivo', "Archivo Fallback", sans-serif`)).toEqual([
      "Archivo",
      "Archivo Fallback",
      "sans-serif",
    ]);
  });

  it("finds and replaces font urls but leaves data urls alone", () => {
    const css = `@font-face { src: url("/_next/static/media/a.woff2") format("woff2"), url(data:font/woff2;base64,AA) }`;
    expect(findCssUrls(css)).toEqual(["/_next/static/media/a.woff2"]);
    const out = replaceCssUrls(
      css,
      new Map([["/_next/static/media/a.woff2", "data:font/woff2;base64,BB"]]),
    );
    expect(out).toContain('url("data:font/woff2;base64,BB")');
    expect(out).not.toContain("/_next/static/media/a.woff2");
  });
});

describe("fitHeadlineFontSize", () => {
  const contentW = 856;
  const timeW = estimateTextWidth("1:46:07", 68, FINISH_TIME_EM_PER_CHAR);
  const maxW = contentW - timeW - 36;

  it("keeps short race names at full size", () => {
    expect(fitHeadlineFontSize("BERLIN", maxW)).toBe(80);
  });

  it("shrinks long race names so they end before the finish time", () => {
    const name = "ABUJA CITY HALF MARATHON";
    const size = fitHeadlineFontSize(name, maxW);
    expect(size).toBeLessThan(66);
    expect(estimateTextWidth(name, size, HEADLINE_EM_PER_CHAR)).toBeLessThanOrEqual(maxW);
  });

  it("fits the longest truncated headline (26 chars) above the minimum size", () => {
    const name = "OYE-EKITI COMMUNITY HALF …";
    const size = fitHeadlineFontSize(name, maxW);
    expect(size).toBeGreaterThan(36);
    expect(estimateTextWidth(name, size, HEADLINE_EM_PER_CHAR)).toBeLessThanOrEqual(maxW);
  });
});
