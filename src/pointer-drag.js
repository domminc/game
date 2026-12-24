function bindPointerDrag(e, t) {
  let r = null,
    l = 0,
    a = 0,
    i = !1,
    s = 0;
  const n = (c) => ({
    x: c.clientX,
    y: c.clientY,
  });
  function v(c) {
    const g = r;
    g &&
      ((r = null),
      cancelAnimationFrame(l),
      e.hasPointerCapture(g.id) && e.releasePointerCapture(g.id),
      g.active &&
        ((i = !0),
        clearTimeout(s),
        (s = window.setTimeout(() => {
          i = !1;
        }, 250)),
        document.body.classList.remove("dragging-icons"),
        t.end(g.item, g.point, c)));
  }
  function F(c) {
    if (
      !r?.active ||
      !(typeof t.scroll == "function" ? t.scroll(r.item) : t.scroll)
    )
      return;
    const g = Math.min(32, c - a);
    a = c;
    const b = 64,
      $ = r.point.y,
      E =
        $ < b
          ? -Math.min(1, (b - $) / b)
          : $ > innerHeight - b
            ? Math.min(1, ($ - innerHeight + b) / b)
            : 0,
      ft = scrollY;
    E && window.scrollBy(0, E * g * 0.55);
    const K = t.scrollContainer?.(r.item),
      pt = K?.scrollLeft;
    if (K) {
      const V = K.getBoundingClientRect(),
        _ = r.point.x;
      if (
        $ >= V.top &&
        $ <= V.bottom &&
        _ >= V.left - 20 &&
        _ <= V.right + 20
      ) {
        const Qe =
          _ < V.left + b
            ? -Math.min(1, (V.left + b - _) / b)
            : _ > V.right - b
              ? Math.min(1, (_ - V.right + b) / b)
              : 0;
        Qe && (K.scrollLeft += Qe * g * 0.55);
      }
    }
    ((scrollY !== ft || K?.scrollLeft !== pt) && t.move(r.item, r.point),
      (l = requestAnimationFrame(F)));
  }
  (e.addEventListener("pointerdown", (c) => {
    if (
      ((i = !1),
      r || !c.isPrimary || c.button !== 0 || !(c.target instanceof Element))
    )
      return;
    const g = n(c),
      b = t.pick(c.target, g, c);
    b !== null &&
      (r = {
        id: c.pointerId,
        item: b,
        origin: g,
        point: g,
        active: !1,
      });
  }),
    window.addEventListener(
      "pointermove",
      (c) => {
        if (!(!r || r.id !== c.pointerId)) {
          if (((r.point = n(c)), !r.active)) {
            if (Math.hypot(r.point.x - r.origin.x, r.point.y - r.origin.y) < 6)
              return;
            if ((e.setPointerCapture(c.pointerId), !t.start(r.item, r.point))) {
              v(!0);
              return;
            }
            ((r.active = !0),
              document.body.classList.add("dragging-icons"),
              (a = performance.now()),
              t.scroll && (l = requestAnimationFrame(F)));
          }
          (c.cancelable && c.preventDefault(), t.move(r.item, r.point));
        }
      },
      {
        passive: !1,
      },
    ),
    window.addEventListener("pointerup", (c) => {
      r?.id === c.pointerId &&
        ((r.point = n(c)), r.active && t.move(r.item, r.point), v(!1));
    }),
    window.addEventListener("pointercancel", (c) => {
      r?.id === c.pointerId && v(!0);
    }),
    e.addEventListener("lostpointercapture", (c) => {
      r?.id === c.pointerId && v(!0);
    }),
    window.addEventListener("blur", () => v(!0)),
    window.addEventListener(
      "keydown",
      (c) => {
        r?.active &&
          c.key === "Escape" &&
          (c.preventDefault(), c.stopImmediatePropagation(), v(!0));
      },
      !0,
    ),
    e.addEventListener(
      "click",
      (c) => {
        !i ||
          c.detail === 0 ||
          ((i = !1), c.preventDefault(), c.stopImmediatePropagation());
      },
      !0,
    ));
}
export { bindPointerDrag };
