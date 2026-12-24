// Keep the shared SVG viewport used by the board, inventory and drag ghost.
const images = import.meta.glob("./clay/*.webp", { eager: true, import: "default" });
export const poolLandscape = images["./clay/pool-scene.webp"];
export const yardLandscape = images["./clay/yard-tall.webp"];

export function clayArtwork(key) {
  const src = images[`./clay/${key}.webp`];
  if (!src) return null;
  return `<svg viewBox="0 0 100 100" focusable="false" aria-hidden="true"><image href="${src}" width="100" height="100" preserveAspectRatio="xMidYMid meet"/></svg>`;
}
