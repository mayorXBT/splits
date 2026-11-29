/**
 * Width estimates for poster text, measured from the rendered fonts
 * (Barlow Condensed 800 headline ≈ 0.45 em per uppercase character incl. spacing,
 * Archivo 800 finish time ≈ 0.51 em per character). The factors below are rounded
 * up so the estimates stay conservative.
 */
export const HEADLINE_EM_PER_CHAR = 0.47;
export const FINISH_TIME_EM_PER_CHAR = 0.53;

export function estimateTextWidth(text: string, fontSize: number, emPerChar: number): number {
  return text.length * fontSize * emPerChar;
}

/**
 * Largest headline font size (between minSize and maxSize) whose estimated width
 * fits in maxWidth.
 */
export function fitHeadlineFontSize(
  text: string,
  maxWidth: number,
  maxSize = 80,
  minSize = 36,
): number {
  if (!text.length || maxWidth <= 0) return maxSize;
  const fitted = maxWidth / (text.length * HEADLINE_EM_PER_CHAR);
  return Math.max(minSize, Math.min(maxSize, Math.floor(fitted)));
}
