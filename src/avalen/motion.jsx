import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { t } from './i18n.js';
// One policy for CSS, Web Animations and visual-only number interpolation.
const MotionScope = createContext("workspace");
export const MotionProvider = MotionScope.Provider;
export const timing = {
  press: 110,
  state: 180,
  panel: 190,
  screen: 195,
  reveal: 210,
  sheet: 260,
  achievement: 640,
};
// Avalen's spring: quick to move, a small settle past the mark (about 3%), then still.
// Browsers without linear() easing fall back to the earlier overshooting curve.
export const SPRING = "linear(0, 0.06 2.5%, 0.24 6%, 0.5 11%, 0.76 17%, 0.92 23%, 1.01 30%, 1.03 36%, 1.02 45%, 1.005 60%, 1)";
const springSupported = typeof CSS !== "undefined" && CSS.supports?.("animation-timing-function", "linear(0, 1)");
// The three named springs (tokens.css has the same values as CSS variables). Each is an
// easing plus the duration it was tuned for.
const curve = (linearCurve, fallback) => (springSupported ? linearCurve : fallback);
export const springs = {
  snappy: { easing: curve("linear(0, 0.1 4%, 0.42 12%, 0.78 22%, 0.97 32%, 1.02 40%, 1.01 52%, 1)", "cubic-bezier(.2,1.1,.3,1)"), duration: 260 },
  smooth: { easing: curve("linear(0, 0.08 4%, 0.3 11%, 0.58 20%, 0.8 31%, 0.93 44%, 0.98 58%, 1)", "cubic-bezier(.22,1,.36,1)"), duration: 420 },
  bouncy: { easing: curve("linear(0, 0.07 3%, 0.3 9%, 0.68 17%, 1.04 26%, 1.11 33%, 1.06 42%, 0.99 52%, 1.01 64%, 1)", "cubic-bezier(.34,1.56,.64,1)"), duration: 560 },
};
export const STAGGER_STEP = 18;
export const ease = {
  out: "cubic-bezier(.2,.8,.2,1)",
  spring: springSupported ? SPRING : "cubic-bezier(.16,1.08,.32,1)",
  sheetOut: "cubic-bezier(.4,0,1,1)",
};
export function motionReduced() {
  return (
    typeof document === "undefined" ||
    document.documentElement.dataset.motion === "reduced" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
const listeners = new Set();
let disconnect;
function subscribe(listener) {
  listeners.add(listener);
  if (!disconnect) {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => {
      if (motionReduced()) {
        transition?.skipTransition();
        document.getAnimations().forEach((a) => {
          try {
            if (a.effect?.getComputedTiming().iterations !== Infinity)
              a.finish();
            else a.cancel();
          } catch {
            a.cancel();
          }
        });
      }
      listeners.forEach((fn) => fn());
    };
    const observer = new MutationObserver(changed);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    query.addEventListener("change", changed);
    disconnect = () => {
      observer.disconnect();
      query.removeEventListener("change", changed);
      disconnect = null;
    };
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) disconnect?.();
  };
}
export const useMotionReduced = () =>
  useSyncExternalStore(subscribe, motionReduced, () => true);
export function animate(element, frames, options = {}) {
  if (!element?.animate || motionReduced()) return null;
  const effect = element.animate(frames, {
    duration: timing.panel,
    easing: ease.out,
    ...options,
  });
  // Navigation can interrupt a running animation. Its finished promise
  // rejects on cancellation even if no component is awaiting it.
  effect.finished.catch(error => {
    if (error.name !== 'AbortError') console.error(error);
  });
  return effect;
}

// Keep the first frame readable. Later visits are handled once by transitionRoute.
export function useSectionReveal(scope, enabled = true) {
  const appeared = useRef(false);
  useLayoutEffect(() => {
    if (!enabled || appeared.current) return;
    appeared.current = true;
    const main = document.getElementById('main-content');
    if (!main || motionReduced() || main.querySelector('.route-skeleton')) return;
    return playEntrance(main, 0);
  }, [scope, enabled]);
}
function playEntrance(el, offset) {
  if (!el || motionReduced()) return;
  const effect = animate(el, [
    {opacity: .79, transform: offset ? 'translateX('+offset+'px)' : 'translateY(3px)'},
    {opacity: 1, transform: 'none'}
  ], { duration: timing.screen, easing: 'cubic-bezier(.2,.78,.24,1)', id:'avalen-enter' });
  return () => effect?.cancel();
}

// Remember actual targets, scoped by person/day/metric. Re-entering a screen never
// counts up from zero. Frames are presentation only; accessible values stay exact.
const values = new Map();
export function useAnimatedNumber(value, identity, from) {
  const scope = useContext(MotionScope),
    reduced = useMotionReduced();
  const key = identity ? `${scope}:${identity}` : null;
  const [display, setDisplay] = useState(() =>
    key && values.has(key) && !motionReduced()
      ? values.get(key)
      : !motionReduced() && Number.isFinite(from)
        ? from
        : value,
  );
  const latest = useRef(display),
    previousKey = useRef(key);
  useEffect(() => {
    let frame;
    const startValue = previousKey.current === key ? latest.current : value;
    previousKey.current = key;
    if (key) {
      values.delete(key);
      values.set(key, value);
      if (values.size > 300) values.delete(values.keys().next().value);
    }
    const started = performance.now();
    const paint = (n) => {
      latest.current = n;
      setDisplay(n);
    };
    if (reduced || !Number.isFinite(startValue) || startValue === value)
      paint(value);
    else {
      const tick = (now) => {
        const p = Math.min(
          1,
          (now - started) /
            (Number.isFinite(from) ? timing.achievement : timing.screen),
        );
        paint(startValue + (value - startValue) * (1 - (1 - p) ** 3));
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [value, key, reduced]);
  return previousKey.current !== key || reduced ? value : display;
}
const numberFormats = new Map();
function formatNumber(value, decimals) {
  if (!numberFormats.has(decimals)) numberFormats.set(decimals, new Intl.NumberFormat(undefined, {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  }));
  return numberFormats.get(decimals).format(value);
}
export function MotionNumber({ value, identity, decimals, from }) {
  decimals ??= Number.isInteger(Number(value)) ? 0 : Math.min(3, String(value).split(".")[1]?.length || 3);
  const shown = useAnimatedNumber(Number(value), identity, from);
  const format = n => formatNumber(n, decimals);
  return (
    <>
      <span aria-hidden="true" className="motion-number">
        {format(shown)}
      </span>
      <span className="sr-only">{format(Number(value))}</span>
    </>
  );
}

// A counting number as plain text, for places that read as one value (a running total
// beside a label). It settles on the real value, so its text is always the true number.
export function CountUp({ value, identity, from }) {
  const shown = useAnimatedNumber(Number(value), identity, from);
  const decimals = Number.isInteger(Number(value)) ? 0 : Math.min(3, String(value).split('.')[1]?.length || 0);
  return formatNumber(shown, decimals);
}

// Measure only when selection/layout changes; animate a single indicator.
export function MovingIndicator({
  container,
  value,
  selector = '[aria-selected="true"]',
  className = "motion-tab-indicator",
}) {
  const ref = useRef(null),
    last = useRef(null),
    reduced = useMotionReduced();
  useLayoutEffect(() => {
    const host = container.current || ref.current?.parentElement,
      indicator = ref.current;
    if (!host || !indicator) return;
    const measure = () => {
      const active = host.querySelector(selector);
      if (!active || !active.offsetWidth || !host.offsetWidth) {
        indicator.hidden = true;
        last.current = null;
        return;
      }
      const nav = className === 'motion-nav-indicator';
      const width = nav ? Math.min(32, active.offsetWidth * .48) : active.offsetWidth;
      const left = active.offsetLeft + (active.offsetWidth - width) / 2;
      const old = last.current;
      // ResizeObserver also fires once after observing. It must not cancel
      // the animation started by the selection change in this same frame.
      if (!indicator.hidden && old?.left === left && old.width === width) return;
      const running = indicator.getAnimations();
      let origin = old?.left;
      if (old && running.length && !reduced) {
        const matrix = getComputedStyle(indicator).transform;
        if (matrix !== 'none' && window.DOMMatrixReadOnly) origin = new DOMMatrixReadOnly(matrix).m41;
      }
      indicator.hidden = false;
      indicator.style.width = `${width}px`;
      indicator.style.transform = `translateX(${left}px)`;
      running.forEach((a) => a.cancel());
      if (old && !reduced && (old.left !== left || old.width !== width))
        animate(
          indicator,
          [
            {
              transform: `translateX(${origin}px) scaleX(${old.width / width})`,
            },
            { transform: `translateX(${left}px) scaleX(1)` },
          ],
          { duration: timing.screen, easing: ease.out },
        );
      last.current = { left, width };
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    const active = host.querySelector(selector);
    if (active) observer.observe(active);
    return () => observer.disconnect();
  }, [value, reduced, selector, container, className]);
  return <span ref={ref} className={className} aria-hidden="true" />;
}

// Keyed list continuity: surviving items move, inserted items settle, detached
// inert copies exit. Animation never delays or triggers a data mutation.
export function MotionList({
  children,
  className = "",
  as: Tag = "div",
  ...props
}) {
  const ref = useRef(null),
    before = useRef(new Map()),
    running = useRef([]);
  const reduced = useMotionReduced();
  const items = React.Children.toArray(children);
  const signature = items.map((c) => c.key).join("|");
  useLayoutEffect(() => {
    const host = ref.current;
    running.current.forEach((a) => a.cancel());
    running.current = [];
    host
      .querySelectorAll(":scope > [data-motion-ghost]")
      .forEach((n) => n.remove());
    if (reduced) {
      before.current.clear();
      return;
    }
    const children = [...host.children];
    const next = new Map();
    const measured = children.map(node => ({
      left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight
    }));
    children.forEach((node, indexInList) => {
      const id = node.dataset.motionId;
      if (!id) return;
      const rect = measured[indexInList];
      next.set(id, { ...rect, node });
      // First render: the rows arrive in a short stagger (only the first four).
      if (!before.current.size) {
        const index = next.size - 1;
        if (index >= 4) return;
        const entrance = animate(node, [
          { opacity: 0.72, transform: "translateY(4px)" },
          { opacity: 1, transform: "translateY(0)" },
        ], { duration: timing.state, easing: ease.out, delay: index * STAGGER_STEP, fill: "backwards" });
        if (entrance) running.current.push(entrance);
        return;
      }
      const old = before.current.get(id);
      if (old && old.left === rect.left && old.top === rect.top) return;
      const animation = old
        ? animate(node, [
            {
              transform: `translate(${old.left - rect.left}px, ${old.top - rect.top}px)`,
            },
            { transform: "translate(0, 0)" },
          ])
        : animate(node, [
            { opacity: 0, transform: "translateY(6px)" },
            { opacity: 1, transform: "translateY(0)" },
          ]);
      if (animation) running.current.push(animation);
    });
    before.current.forEach((old, id) => {
        if (next.has(id)) return;
        const ghost = old.node.cloneNode(true);
        ghost.dataset.motionGhost = "";
        ghost.removeAttribute("data-motion-id");
        ghost.setAttribute("aria-hidden", "true");
        ghost.inert = true;
        ghost.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
        ghost.removeAttribute("id");
        Object.assign(ghost.style, {
          position: "absolute",
          left: `${old.left}px`,
          top: `${old.top}px`,
          width: `${old.width}px`,
          height: `${old.height}px`,
          margin: "0",
          pointerEvents: "none",
          zIndex: "1",
        });
        host.append(ghost);
        const animation = animate(
          ghost,
          [{ opacity: 1 }, { opacity: 0, transform: "translateX(-8px)" }],
          { duration: timing.state },
        );
        animation?.finished.catch(() => {}).finally(() => ghost.remove());
        if (animation) running.current.push(animation);
        else ghost.remove();
      });
    before.current = next;
  }, [signature, reduced]);
  useEffect(() => () => running.current.forEach((a) => a.cancel()), []);
  return (
    <Tag ref={ref} className={`motion-list ${className}`} {...props}>
      {items.map((child) =>
        React.isValidElement(child)
          ? React.cloneElement(child, { "data-motion-id": child.key })
          : child,
      )}
    </Tag>
  );
}

export function MotionDetails({ children, ...props }) {
  const ref = useRef(null),
    animation = useRef(null),
    target = useRef(null);
  const reduced = useMotionReduced();
  useEffect(() => {
    if (reduced) animation.current?.finish();
  }, [reduced]);
  useEffect(() => () => animation.current?.cancel(), []);
  function toggle(event) {
    if (
      event.target.closest("summary") !==
        ref.current.querySelector(":scope > summary") ||
      event.target.closest("button, a, input")
    )
      return;
    event.preventDefault();
    const el = ref.current;
    const opening = !(target.current ?? el.open);
    target.current = opening;
    const start = el.getBoundingClientRect().height;
    animation.current?.cancel();
    if (reduced) {
      el.open = opening;
      target.current = null;
      return;
    }
    el.open = true;
    const summary = el.querySelector("summary");
    const end = opening
      ? el.getBoundingClientRect().height
      : summary.getBoundingClientRect().height +
        parseFloat(getComputedStyle(el).paddingTop || 0) +
        parseFloat(getComputedStyle(el).paddingBottom || 0);
    el.style.overflow = "hidden";
    const a = animate(el, [{ height: `${start}px` }, { height: `${end}px` }], {
      duration: timing.panel,
    });
    animation.current = a;
    if (!a) {
      el.open = opening;
      el.style.overflow = "";
      target.current = null;
      return;
    }
    a.finished
      .then(() => {
        el.open = opening;
        el.style.overflow = "";
        target.current = null;
        animation.current = null;
      })
      .catch(() => {});
  }
  return (
    <details
      {...props}
      ref={ref}
      className={`motion-details ${props.className || ""}`}
      onClick={toggle}
    >
      {children}
    </details>
  );
}

let transition,
  generation = 0;
// A change within one screen (sub-tab, day, client section): the heading, tab row
// and calendar stay exactly where they are and only the content beneath settles in.
function settleInPlace(anchor) {
  const main = document.getElementById('main-content');
  if (!main) return;
  const fixed = (anchor === 'day' && main.querySelector('.calendar, .date-nav')) || main.querySelector('.tabs');
  const nodes = fixed ? [...main.children].filter(node => node !== fixed && (fixed.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING)) : [...main.children];
  nodes.filter(node => !node.matches('.page-heading,.tabs,.page-footer')).slice(0, 3)
    .forEach(node => { if (!node.getAnimations?.().length) playEntrance(node, 0); });
}

export function transitionRoute(commit, motion = {}) {
  const ticket = ++generation;
  transition?.skipTransition();
  transition = null;
  const reduced = motionReduced();
  // Only the shared session photo needs native snapshots. Tabs, dates and
  // the chat screen can update in the same turn as the original click.
  if (motion.kind === 'expand' && document.startViewTransition && !reduced && !document.hidden) {
    const root = document.documentElement;
    root.dataset.routeDirection = motion.direction;
    root.dataset.routeKind = motion.kind;
    const current = transition = document.startViewTransition(() => {
      if (ticket === generation) commit();
    });
    current.ready.catch(() => {});
    current.updateCallbackDone.catch(error => console.error(error));
    current.finished.catch(() => {}).finally(() => {
      if (transition === current) transition = null;
    });
    return;
  }
  queueMicrotask(() => {
    if (ticket !== generation) return;
    commit();
    if (reduced || document.hidden) return;
    const main = document.getElementById('main-content');
    if (!main || main.classList.contains('page-chat')) return;
    if (motion.kind === 'swap') return settleInPlace(motion.anchor);
    const sign = (motion.direction === 'back' ? -1 : 1) * (document.documentElement.dir === 'rtl' ? -1 : 1);
    playEntrance(main, main.classList.contains('page-today') ? 0 : sign * (motion.kind === 'push' ? 14 : 6));
  });
}

const revealedTrends = new Set();
export function TrendLine({ points, identity }) {
  const ref = useRef(null),
    previous = useRef(null);
  const scope = useContext(MotionScope),
    reduced = useMotionReduced();
  useEffect(() => {
    const key = `${scope}:${identity}`;
    const first = !revealedTrends.has(key);
    let animation;
    if (first) {
      revealedTrends.add(key);
      if (revealedTrends.size > 200)
        revealedTrends.delete(revealedTrends.values().next().value);
      animation = animate(
        ref.current,
        [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }],
        { duration: 420 },
      );
    } else if (previous.current && previous.current !== points) {
      animation = animate(ref.current, [{ opacity: 0.25 }, { opacity: 1 }], {
        duration: timing.panel,
      });
    }
    previous.current = points;
    return () => animation?.cancel();
  }, [points, identity, scope, reduced]);
  return <polyline ref={ref} points={points} className="chart-line" />;
}

export function WeeklyProgress({ value, target, identity }) {
  const shown = useAnimatedNumber(value, identity);
  const previous = useRef(value),
    [earned, setEarned] = useState(false);
  useEffect(() => {
    if (target > 0 && previous.current < target && value >= target)
      setEarned(true);
    previous.current = value;
    const timer = setTimeout(() => setEarned(false), timing.achievement);
    return () => clearTimeout(timer);
  }, [value, target]);
  if (!target) return null;
  const complete = value >= target;
  return (
    <div className={`home-week-goal ${earned ? "goal-earned" : ""}`}>
      <div
        className="weekly-track"
        role="meter"
        aria-label={t('Weekly training goal')}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(value, target)}
        aria-valuetext={`${value} of ${target} sessions`}
      >
        <i
          style={{
            transform: `scaleX(${Math.max(0, Math.min(1, shown / target))})`,
          }}
        />
      </div>
      {complete && (
        <small className="weekly-complete" role="status">
          {t('Weekly training goal reached')}
        </small>
      )}
    </div>
  );
}
