// Bind only while the portrait owns the visible host. Transparent pixels and
// toolbar controls retain the page's existing interactions.
export function bindPortraitPointer(host, actor, signal) {
  let grip = null, hovered = false, pending = 0;
  const on = (target, name, listener) => target.addEventListener(name, listener, { signal });
  const hover = inside => {
    cancelAnimationFrame(pending);
    if (inside !== hovered) actor.hover(hovered = inside);
  };
  const release = (cancel = false) => {
    if (grip === null) return;
    const id = grip;
    grip = null;
    if (cancel) actor.cancelCheek();
    else actor.endCheek();
    if (host.hasPointerCapture(id)) host.releasePointerCapture(id);
  };
  on(host, 'pointerdown', event => {
    if (grip !== null || !event.isPrimary || event.button !== 0 || event.target.closest('button,a,input')) return;
    const { clientX: x, clientY: y } = event;
    if (!actor.hit(x, y)) return;
    if (actor.beginCheek(x, y)) {
      hover(false);
      host.setPointerCapture(event.pointerId);
      grip = event.pointerId;
      event.preventDefault();
    } else actor.pet();
  });
  on(host, 'pointermove', event => {
    if (grip === event.pointerId) return actor.moveCheek(event.clientX, event.clientY);
    if (grip !== null || event.pointerType !== 'mouse') return;
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => hover(Boolean(actor.hit(event.clientX, event.clientY, true))));
  });
  on(host, 'pointerleave', () => hover(false));
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    on(host, type, event => { if (grip === event.pointerId) release(type !== 'pointerup'); });
  }
  const reset = () => { hover(false); release(true); };
  on(window, 'blur', reset);
  on(document, 'visibilitychange', reset);
  signal.addEventListener('abort', reset, { once: true });
}
