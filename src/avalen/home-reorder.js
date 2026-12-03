// Press and hold a Home card (about 350 ms) to lift it, then drag it into place. The
// lifted card follows the finger, slightly larger with a shadow; the cards around it
// glide out of the way; the page scrolls when the finger nears the top or bottom.
// Letting go saves the new order. On a phone only: larger screens arrange Home in
// columns, where Customise home (which also works with the keyboard) is the way.
//
// Each card is wrapped in <div class="home-module" data-widget="id"> with
// display: contents, so the wrappers don't change the layout; every child of a wrapper
// is moved together.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { haptic } from './haptics.js';
import { motionReduced } from './motion.jsx';

const HOLD_MS = 350, SLOP = 8, PHONE = '(max-width: 760px)';
const parts = (module) => [...module.children].filter((el) => el.getBoundingClientRect().height > 0);
function box(module) {
  const rects = parts(module).map((el) => el.getBoundingClientRect());
  if (!rects.length) return null;
  return { top: Math.min(...rects.map((r) => r.top)) + scrollY, bottom: Math.max(...rects.map((r) => r.bottom)) + scrollY };
}
const setTransform = (module, value, transition) => parts(module).forEach((el) => { el.style.transition = transition; el.style.transform = value; });

export function useHomeReorder(containerRef, order, onCommit) {
  const latest = useRef({ order, onCommit });
  latest.current = { order, onCommit };
  const flip = useRef(null);

  // After a drop the new order renders; take away the drag offsets in the same frame
  // and let every card glide from where it was to where it now belongs.
  useLayoutEffect(() => {
    const pending = flip.current;
    const container = containerRef.current;
    if (!pending || !container) return;
    flip.current = null;
    const modules = [...container.querySelectorAll('.home-module')];
    modules.forEach((m) => setTransform(m, '', 'none'));
    if (motionReduced()) return;
    for (const m of modules) {
      const before = pending[m.dataset.widget], now = box(m);
      if (before == null || !now) continue;
      const delta = before - now.top;
      if (Math.abs(delta) < 1) continue;
      setTransform(m, `translateY(${delta}px)`, 'none');
      requestAnimationFrame(() => requestAnimationFrame(() => setTransform(m, '', 'transform 280ms cubic-bezier(.16,1.08,.32,1)')));
    }
  }, [order.join('|')]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let hold = null, start = null, drag = null, scrollFrame = null, lastY = 0;

    const cancelHold = () => { clearTimeout(hold); hold = null; start = null; };
    function begin(target, x, y) {
      if (!matchMedia(PHONE).matches || drag) return;
      const module = target.closest?.('.home-module');
      if (!module || !container.contains(module) || target.closest('input, textarea, select, [contenteditable="true"]')) return;
      start = { module, x, y };
      hold = setTimeout(() => lift(), HOLD_MS);
    }
    function lift() {
      const { module, y } = start;
      hold = null;
      const modules = [...container.querySelectorAll('.home-module')].filter((m) => box(m));
      const index = modules.indexOf(module);
      if (index < 0 || modules.length < 2) { start = null; return; }
      const boxes = modules.map(box);
      const next = boxes[index + 1], prev = boxes[index - 1];
      const gap = next ? next.top - boxes[index].bottom : prev ? boxes[index].top - prev.bottom : 16;
      drag = { module, modules, boxes, index, target: index, y, scroll: scrollY, span: boxes[index].bottom - boxes[index].top + Math.max(0, gap) };
      lastY = y;
      haptic('confirm');
      container.classList.add('is-reordering');
      parts(module).forEach((el) => el.classList.add('is-lifted'));
      setTransform(module, 'scale(1.02)', motionReduced() ? 'none' : 'transform 160ms ease');
    }
    function follow(y) {
      lastY = y;
      const d = drag, dy = y - d.y + (scrollY - d.scroll);
      setTransform(d.module, `translateY(${dy}px) scale(1.02)`, 'none');
      const middle = (d.boxes[d.index].top + d.boxes[d.index].bottom) / 2 + dy;
      let target = d.index;
      for (let i = 0; i < d.boxes.length; i++) {
        if (i === d.index) continue;
        const mid = (d.boxes[i].top + d.boxes[i].bottom) / 2;
        if (i > d.index && middle > mid) target = Math.max(target, i);
        if (i < d.index && middle < mid) target = Math.min(target, i);
      }
      if (target !== d.target) { d.target = target; haptic('select'); }
      const glide = motionReduced() ? 'none' : 'transform 220ms cubic-bezier(.16,1.08,.32,1)';
      d.modules.forEach((m, i) => {
        if (i === d.index) return;
        const shift = d.index < target && i > d.index && i <= target ? -d.span : target < d.index && i >= target && i < d.index ? d.span : 0;
        setTransform(m, shift ? `translateY(${shift}px)` : '', glide);
      });
    }
    // Scroll the page while the finger is near the top or the tab bar.
    function autoscroll() {
      if (!drag) return;
      const edge = lastY < 90 ? -1 : lastY > innerHeight - 130 ? 1 : 0;
      if (edge) { scrollBy(0, edge * 10); follow(lastY); }
      scrollFrame = requestAnimationFrame(autoscroll);
    }
    function drop() {
      const d = drag;
      drag = null;
      cancelAnimationFrame(scrollFrame);
      container.classList.remove('is-reordering');
      container.querySelectorAll('.is-lifted').forEach((el) => el.classList.remove('is-lifted'));
      // The tap that ends a drag doesn't also press the button under the finger.
      const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
      container.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => container.removeEventListener('click', swallow, { capture: true }), 450);
      const ids = d.modules.map((m) => m.dataset.widget);
      const [moved] = ids.splice(d.index, 1);
      ids.splice(d.target, 0, moved);
      if (d.target === d.index) { d.modules.forEach((m) => setTransform(m, '', motionReduced() ? 'none' : 'transform 220ms cubic-bezier(.16,1.08,.32,1)')); return; }
      const before = {};
      for (const m of d.modules) { const rects = parts(m).map((el) => el.getBoundingClientRect()); before[m.dataset.widget] = Math.min(...rects.map((r) => r.top)) + scrollY; }
      flip.current = before;
      haptic('log');
      latest.current.onCommit(ids);
    }

    const onTouchStart = (e) => { if (e.touches.length === 1) begin(e.target, e.touches[0].clientX, e.touches[0].clientY); else cancelHold(); };
    const onTouchMove = (e) => {
      const touch = e.touches[0];
      if (drag) { e.preventDefault(); if (!scrollFrame) scrollFrame = requestAnimationFrame(autoscroll); follow(touch.clientY); return; }
      if (start && (Math.abs(touch.clientX - start.x) > SLOP || Math.abs(touch.clientY - start.y) > SLOP)) cancelHold();
    };
    const onTouchEnd = () => { if (drag) drop(); cancelHold(); scrollFrame = null; };
    const onMouseDown = (e) => { if (e.button === 0) begin(e.target, e.clientX, e.clientY); };
    const onMouseMove = (e) => {
      if (drag) { e.preventDefault(); follow(e.clientY); return; }
      if (start && (Math.abs(e.clientX - start.x) > SLOP || Math.abs(e.clientY - start.y) > SLOP)) cancelHold();
    };
    const onMouseUp = () => { if (drag) drop(); cancelHold(); };
    // A long press normally opens the iPhone's callout or selects text; not on Home cards.
    const onContextMenu = (e) => { if (start || drag) e.preventDefault(); };

    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd);
    container.addEventListener('touchcancel', onTouchEnd);
    container.addEventListener('mousedown', onMouseDown);
    addEventListener('mousemove', onMouseMove);
    addEventListener('mouseup', onMouseUp);
    container.addEventListener('contextmenu', onContextMenu);
    return () => {
      cancelHold(); cancelAnimationFrame(scrollFrame);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
      container.removeEventListener('mousedown', onMouseDown);
      removeEventListener('mousemove', onMouseMove);
      removeEventListener('mouseup', onMouseUp);
      container.removeEventListener('contextmenu', onContextMenu);
    };
  }, []);
}
