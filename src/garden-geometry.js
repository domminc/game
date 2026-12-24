const edgePadding = 2,
  placementSize = (e) => Math.max(44, Math.min(100, e * 0.16));
function rotatedSizeFactor(e) {
  const t = (e.rotation * Math.PI) / 180;
  return e.scale * (Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)));
}
function fitPlacement(e, t, r) {
  if (t <= 0 || r <= 0) return e;
  const a = (placementSize(t) * rotatedSizeFactor(e)) / 2 + edgePadding,
    i = Math.min(50, (a / t) * 100),
    s = Math.min(50, (a / r) * 100);
  return {
    ...e,
    x: Math.max(i, Math.min(100 - i, e.x)),
    y: Math.max(s, Math.min(100 - s, e.y)),
  };
}
export { placementSize, fitPlacement };
