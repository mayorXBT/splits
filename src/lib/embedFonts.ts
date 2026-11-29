/**
 * Helpers that make an exported poster SVG self-contained.
 *
 * When the live SVG is serialized and drawn into a canvas it becomes an isolated
 * image: page CSS variables (`var(--font-poster-grotesque)`) are undefined there,
 * which invalidates the whole `font-family` value and drops text to the browser's
 * default serif. These helpers resolve the variables to real family names and
 * inline the matching `@font-face` rules as data URLs.
 */

const CSS_VAR_RE = /var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g;

/** Replaces `var(--x)` references with their resolved values (or the var() fallback). */
export function resolveFontFamilyVars(
  family: string,
  lookup: (name: string) => string,
): string {
  const resolved = family.replace(CSS_VAR_RE, (_m, name: string, fallback?: string) => {
    const value = lookup(name).trim();
    return value || (fallback ?? "").trim();
  });
  return resolved
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(", ");
}

/** Splits a font-family list into unquoted family names. */
export function extractFamilies(family: string): string[] {
  return family
    .split(",")
    .map((part) => part.trim().replace(/^['"]|['"]$/g, "").trim())
    .filter(Boolean);
}

/** Returns every `url(...)` referenced in a CSS text, unquoted. */
export function findCssUrls(cssText: string): string[] {
  const urls: string[] = [];
  const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cssText)) !== null) {
    if (!m[2].startsWith("data:")) urls.push(m[2]);
  }
  return urls;
}

/** Replaces `url(...)` references using the given mapping (unmapped urls are kept). */
export function replaceCssUrls(cssText: string, mapping: Map<string, string>): string {
  return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (match, _q, url: string) => {
    const replacement = mapping.get(url);
    return replacement ? `url("${replacement}")` : match;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read font data."));
    reader.readAsDataURL(blob);
  });
}

const fontCssCache = new Map<string, Promise<string>>();

/**
 * Builds `@font-face` CSS (with fonts inlined as data URLs) for the given families,
 * using the same-origin stylesheets already loaded in the document.
 */
export function buildEmbeddedFontCss(families: Iterable<string>): Promise<string> {
  const wanted = new Set(Array.from(families));
  const key = Array.from(wanted).sort().join("|");
  const cached = fontCssCache.get(key);
  if (cached) return cached;

  const promise = (async () => {
    const rules: Array<{ cssText: string; base: string }> = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList;
      try {
        cssRules = sheet.cssRules;
      } catch {
        continue; // cross-origin stylesheet
      }
      for (const rule of Array.from(cssRules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const family = extractFamilies(rule.style.getPropertyValue("font-family"))[0];
        if (family && wanted.has(family)) {
          rules.push({ cssText: rule.cssText, base: sheet.href ?? document.baseURI });
        }
      }
    }

    const dataUrls = new Map<string, string>();
    await Promise.all(
      rules.flatMap(({ cssText, base }) =>
        findCssUrls(cssText).map(async (url) => {
          if (dataUrls.has(url)) return;
          const response = await fetch(new URL(url, base).href);
          if (!response.ok) throw new Error(`Font request failed (${response.status}): ${url}`);
          dataUrls.set(url, await blobToDataUrl(await response.blob()));
        }),
      ),
    );

    return rules.map(({ cssText }) => replaceCssUrls(cssText, dataUrls)).join("\n");
  })();

  fontCssCache.set(key, promise);
  promise.catch(() => fontCssCache.delete(key));
  return promise;
}

/**
 * Resolves font-family CSS variables on every element of a cloned poster SVG and
 * prepends a `<style>` block with the fonts embedded, so the SVG renders with the
 * same typefaces when rasterized as a standalone image.
 */
export async function inlinePosterFonts(clone: SVGSVGElement): Promise<void> {
  const rootStyle = getComputedStyle(document.documentElement);
  const lookup = (name: string) => rootStyle.getPropertyValue(name);
  const families = new Set<string>();

  for (const el of Array.from(clone.querySelectorAll("[font-family]"))) {
    const resolved = resolveFontFamilyVars(el.getAttribute("font-family") ?? "", lookup);
    el.setAttribute("font-family", resolved);
    extractFamilies(resolved).forEach((f) => families.add(f));
  }

  const css = await buildEmbeddedFontCss(families);
  if (!css) return;
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = css;
  clone.insertBefore(style, clone.firstChild);
}
