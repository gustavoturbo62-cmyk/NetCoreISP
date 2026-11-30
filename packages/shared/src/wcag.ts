/**
 * Computes relative luminance (WCAG 2.1) for a 6-digit hex color (e.g. "#2563EB").
 */
export function getRelativeLuminance(hexColor: string): number {
  const clean = hexColor.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return 0;
  }

  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Returns WCAG contrast ratio between two hex colors (1 to 21).
 */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Returns "#FFFFFF" if contrast against white >= 4.5, else "#0F172A".
 */
export function computeWcagForeground(backgroundHex: string): '#FFFFFF' | '#0F172A' {
  const contrastWithWhite = getContrastRatio(backgroundHex, '#FFFFFF');
  return contrastWithWhite >= 4.5 ? '#FFFFFF' : '#0F172A';
}
