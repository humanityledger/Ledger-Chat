/**
 * lib/ui/canvasFont.ts: the text face of the brand, for a canvas. A canvas does not read CSS variables, and the family that
 * next/font serves has a generated name, so it is taken from the page as the browser resolved it.
 */
export function textFace(): string {
  if (typeof document === 'undefined' || !document.body) return 'system-ui, sans-serif';
  return getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
}
