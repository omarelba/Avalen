import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MovingIndicator, useAnimatedNumber, useMotionReduced, animate, timing, ease, TrendLine } from "./motion.jsx";
import { chartRecords, fieldMessage, passwordStrength, PASSWORD_LEVELS, PASSWORD_MAX, PASSWORD_MIN } from "./validation.js";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  X,
  Image as ImageIcon,
} from "lucide-react";
import { dayKey, offsetDay, dateOf, initials, getFile, useFile, scheduleDay } from "./store.js";
const rack = '/editorial/rack.webp', weights = '/editorial/pairs.webp';
const track = '/editorial/lanes.webp', recovery = '/editorial/studio.webp';
const night = '/editorial/iron.webp', mountain = '/editorial/bikes.webp';
import { t, locale } from './i18n.js';
import { Photo } from './photo.jsx';
import { supplied } from './imagery.js';
import { haptic, tickHaptic } from './haptics.js';
export const IMAGES = [rack, weights, track, recovery, night];
export { mountain };
export const BACKGROUNDS = [
  "Strength",
  "Dumbbells",
  "Track",
  "Recovery",
  "Night gym",
];
// Clients inherit the coach's workspace branding; no per-client copies to drift.
export function BrandLogo({ brand, large = false, className = "" }) {
  const url = useFile(brand?.logo?.id);
  return url ? (
    <img
      className={`brand-logo ${large ? "large" : ""} ${className}`}
      src={url}
      alt={t('{brand} logo', { brand: brand.brand })}
    />
  ) : (
    <Mark large={large} />
  );
}
export function Mark({ large = false }) {
  return (
    <svg
      className={large ? "a-mark large" : "a-mark"}
      viewBox="0 0 36 34"
      aria-label="Avalen"
    >
      <path d="M3 31 18 3 33 31h-5L18 12 8 31Z" fill="currentColor" />
    </svg>
  );
}
// Profile photos are small and shown many times (lists, headers, threads): each file is
// fetched once and kept for the session.
const photoUrls = new Map();
function usePhotoUrl(id) {
  const [url, setUrl] = useState(() => (id && typeof photoUrls.get(id) === 'string' ? photoUrls.get(id) : ''));
  useEffect(() => {
    if (!id) { setUrl(''); return; }
    let live = true;
    const known = photoUrls.get(id);
    if (typeof known === 'string') { setUrl(known); return; }
    const pending = known || getFile(id).then((blob) => { const value = blob ? URL.createObjectURL(blob) : null; photoUrls.set(id, value); return value; }).catch(() => { photoUrls.set(id, null); return null; });
    photoUrls.set(id, pending);
    pending.then((value) => { if (live) setUrl(value || ''); });
    return () => { live = false; };
  }, [id]);
  return url;
}
// Initials until (or unless) there's a profile photo.
export function Avatar({ name, size = "normal", photo }) {
  const url = usePhotoUrl(photo?.id);
  return (
    <span className={`avatar ${size} ${url ? 'has-photo' : ''}`} aria-label={name}>
      {url ? <img src={url} alt="" decoding="async"/> : initials(name)}
    </span>
  );
}
export function Button({
  children,
  secondary = false,
  small = false,
  className = "",
  ...props
}) {
  return (
    <button
      type="button"
      className={`${secondary ? "secondary" : "primary"} ${small ? "small" : ""} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
export function IconButton({ label, children, ...props }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}
export function Tabs({ items, value, onChange, label = "Sections" }) {
  const container = useRef(null);
  const reduced = useMotionReduced();
  useLayoutEffect(() => {
    const host = container.current, active = host?.querySelector('[aria-selected="true"]');
    if (!active) return;
    // Keep a complete label visible after keyboard selection or rotating the phone.
    function reveal(instant) {
      if (host.scrollWidth <= host.clientWidth) return;
      const tab = active.getBoundingClientRect(), box = host.getBoundingClientRect();
      if (host.parentElement.classList.contains('progress-sections') && host.clientWidth) {
        // Snap to either complete group of labels, including on RTL WebKit.
        const index = Array.from(host.querySelectorAll('[role=tab]')).indexOf(active);
        const rtl = document.documentElement.dir === 'rtl';
        const left = index >= 4 ? (rtl ? -1 : 1) * (host.scrollWidth - host.clientWidth) : 0;
        host.scrollTo({left, behavior: instant ? 'instant' : 'smooth'});
        return;
      }
      const edge = 25;
      const shift = tab.left < box.left + edge ? tab.left - box.left - edge
        : tab.right > box.right - edge ? tab.right - box.right + edge : 0;
      if (shift) host.scrollBy({left: shift, behavior: instant ? 'instant' : 'smooth'});
    }
    reveal(reduced);
    let width = host.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width !== host.clientWidth) {
        width = host.clientWidth;
        reveal(true);
      }
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [value, reduced]);
  return (
    <div ref={container} className="tabs" role="tablist" aria-label={t(label)}>
      <MovingIndicator container={container} value={value}/>
      {items.map((item, index) => {
        const [id, text] = Array.isArray(item) ? item : [item, item];
        return (
          <button
            key={id}
            type="button"
            role="tab"
            tabIndex={value === id || (index === 0 && !items.some(item => (Array.isArray(item) ? item[0] : item) === value)) ? 0 : -1}
            aria-selected={value === id}
            className={value === id ? "active" : ""}
            onClick={() => { if (id !== value) tickHaptic(); onChange(id); }}
            onKeyDown={(event) => {
              if (
                !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              )
                return;
              event.preventDefault();
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? items.length - 1
                    : (index +
                        ((event.key === "ArrowRight") !== (document.documentElement.dir === 'rtl') ? 1 : -1) +
                        items.length) %
                      items.length;
              onChange(
                Array.isArray(items[next]) ? items[next][0] : items[next],
              );
              event.currentTarget.parentElement
                .querySelectorAll('[role="tab"]')
                [next].focus({ preventScroll:true });
            }}
          >
            {t(text)}
          </button>
        );
      })}
    </div>
  );
}
export function Heading({ title, subtitle, action, eyebrow, className }) {
  return (
    <div className={className ? `page-heading ${className}` : "page-heading"}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <div>
        <h1>{title}</h1>
        {action}
      </div>
      {subtitle && <p className="page-subtitle">{subtitle}</p>}
    </div>
  );
}
export function SectionHead({ title, action }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action}
    </div>
  );
}
// Shared building blocks (UX overhaul Phase 2). Rows, switches, badges and loading
// placeholders look and behave the same on every screen.

// A settings or list row: icon, title, one line of detail and a chevron (or any trailing
// element). A link when given `href`, otherwise a button.
export function ListRow({ icon: Icon, title, detail, href, trailing, className = "", children, ...props }) {
  const body = <>
    {Icon && <Icon size={19} aria-hidden="true" />}
    <span><b>{title}</b>{detail && <small>{detail}</small>}{children}</span>
    {trailing === undefined ? <ChevronRight size={16} aria-hidden="true" /> : trailing}
  </>;
  return href
    ? <a className={`simple-row ${className}`} href={href} {...props}>{body}</a>
    : <button type="button" className={`simple-row ${className}`} {...props}>{body}</button>;
}
// A row with an on/off switch. The whole row is the label, so the switch has a 44 pt target.
export function ToggleRow({ icon: Icon, title, detail, checked, onChange, disabled }) {
  return <label className="simple-row toggle-row">
    {Icon && <Icon size={19} aria-hidden="true" />}
    <span><b>{title}</b>{detail && <small>{detail}</small>}</span>
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
  </label>;
}
// A small status label. Tones carry meaning only: green = on track or done, amber = needs
// attention, red = overdue or an error, accent = new; neutral otherwise.
export function Badge({ tone = "neutral", className = "", children, ...props }) {
  return <span className={`badge badge-${tone} ${className}`} {...props}>{children}</span>;
}
// A loading placeholder in the shape of what's coming: a few lines, or a block.
export function Skeleton({ lines = 3, block = false, label = t('Loading'), className = "" }) {
  return <div className={`skeleton-group ${className}`} role="status" aria-busy="true" aria-label={label}>
    {block && <i className="sk-block" />}
    {Array.from({ length: lines }, (_, i) => <i key={i} className={i === 0 ? "sk-title" : "sk-row"} />)}
  </div>;
}
export function Empty({ icon: Icon = ImageIcon, title, detail, action, art }) {
  // A supplied picture for this empty state (src/assets/imagery/empty-states/<art>.webp), else the icon.
  const picture = art && supplied('empty-states', art);
  return (
    <div className={`empty ${picture ? 'has-art' : ''}`}>
      {picture ? <Photo className="empty-art" src={picture} alt="" ratio="3:2" /> : <Icon size={26} />}
      <h3>{title}</h3>
      <p>{detail}</p>
      {action}
    </div>
  );
}
export function Quote() {
  return (
    <aside
      className="quote"
      style={{
        backgroundImage: `linear-gradient(90deg, #171d1dec, #11181844),url(${mountain})`,
      }}
    >
      <span>“</span>
      <p>
        {t('Discipline today')}
        <br />
        {t('builds the freedom you want tomorrow.')}
      </p>
    </aside>
  );
}
export function Stat({ label, value, note, tone, children }) {
  return (
    <div className="card stat">
      <span>{label}</span>
      <strong className="metric-value">{value}</strong>
      {children}
      {note && <small className={tone || ""}>{note}</small>}
    </div>
  );
}
export function Ring({ value, target, label, unit = "", tone = "green", motionKey = "" }) {
  // Real values on the first frame; only genuine changes animate.
  const shown = useAnimatedNumber(value, `${motionKey}:macro:${label}`);
  // A short pulse when something is logged, so the change is noticed at a glance.
  const previous = useRef(value), [bump, setBump] = useState(0);
  useEffect(() => { if (value > previous.current) setBump((n) => n + 1); previous.current = value; }, [value]);
  useEffect(() => { if (!bump) return; const timer = setTimeout(() => setBump(0), 700); return () => clearTimeout(timer); }, [bump]);
  return (
    <div className={`ring-item ${tone} ${bump ? 'is-bumped' : ''} ${target > 0 && value >= target ? 'is-reached' : ''}`} aria-label={t('{label}: {value}{unit} of {target}{unit2}', { label, value, unit, target, unit2: unit })}>
      <div className="ring" aria-hidden="true">
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="35" className="ring-track" />
          <circle
            cx="40"
            cy="40"
            r="35"
            strokeDasharray={`${(target > 0 ? Math.max(0, Math.min(100, shown / target * 100)) : 0) * 2.199} 220`}
            transform="rotate(-90 40 40)"
          />
        </svg>
        <span>
          <b>
            {shown.toLocaleString(undefined, { maximumFractionDigits: Number.isInteger(value) ? 0 : Math.min(3, String(value).split('.')[1]?.length || 3) })}
            {unit}
          </b>
          <small>
            {target.toLocaleString()}
            {unit}
          </small>
        </span>
      </div>
      <span>{label}</span>
    </div>
  );
}
export function Bars({ values = [4, 6, 5, 7, 8, 6, 9], tone = "green" }) {
  return (
    <div className={`mini-bars ${tone}`} aria-hidden="true">
      {values.map((n, i) => (
        <i
          key={i}
          style={{
            height: `${n ? Math.max(8, (n / (Math.max(...values) || 1)) * 100) : 3}%`,
            opacity: 0.35 + (i / values.length) * 0.65,
          }}
        />
      ))}
    </div>
  );
}
export function Meter({ value, target, tone = "green", label = t('Progress toward target') }) {
  return (
    <div
      className={`meter ${tone}`}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(1, target)}
      aria-valuenow={Math.max(0, Math.min(value, Math.max(1, target)))}
      aria-valuetext={`${value} of ${target}`}
    >
      <i style={{ transform: `scaleX(${target > 0 ? Math.max(0, Math.min(1, value / target)) : 0})` }} />
    </div>
  );
}
export function Calendar({ selected, onChange, client, sessions = [] }) {
  const ref = useRef(null),
    drag = useRef(null),
    centered = useRef(false);
  const reduced = useMotionReduced();
  const today = dayKey();
  const days = Array.from({ length: 35 }, (_, i) => offsetDay(i - 21));
  useEffect(() => {
    const calendar = ref.current;
    const centerSelectedDay = (behavior = 'instant') => {
      const el = calendar?.querySelector('[aria-pressed="true"]');
      if (el) calendar.scrollTo({ left: el.offsetLeft - calendar.offsetLeft - calendar.clientWidth / 2 + el.clientWidth / 2, behavior });
    };
    // Only a day the person chose glides; first paint and resizes land directly.
    centerSelectedDay(centered.current && !reduced ? 'smooth' : 'instant');
    centered.current = true;
    let width = calendar.clientWidth;
    const observer = new ResizeObserver(() => {
      if (calendar.clientWidth === width) return;
      width = calendar.clientWidth;
      centerSelectedDay();
    });
    observer.observe(calendar);
    return () => observer.disconnect();
  }, [selected, reduced]);
  return (
    <>
    <div className="training-month-row"><p className="calendar-month" aria-live="polite">{dateOf(selected).toLocaleDateString(locale(), { month: "long", year: "numeric" })}</p>
      {selected !== today && <button type="button" className="return-today" onClick={()=>onChange(today)}>{t('Back to today')}</button>}
    </div>
    <div
      className="calendar"
      ref={ref}
      onPointerDown={(e) => {
        if (e.pointerType === "mouse")
          drag.current = {
            x: e.clientX,
            left: ref.current.scrollLeft,
            moved: false,
          };
      }}
      onPointerMove={(e) => {
        if (drag.current) {
          const dx = e.clientX - drag.current.x;
          if (Math.abs(dx) > 5) drag.current.moved = true;
          ref.current.scrollLeft = drag.current.left - dx;
        }
      }}
      onPointerUp={() => {
        setTimeout(() => {
          drag.current = null;
        }, 0);
      }}
      onPointerLeave={() => {
        drag.current = null;
      }}
    >
      {days.map((d) => {
        const complete = sessions.some(
          (s) => s.clientId === client.id && s.date === d,
        );
        const scheduled = Boolean(scheduleDay(client, d));
        return (
          <button
            key={d}
            aria-label={dateOf(d).toLocaleDateString(locale(), {
              weekday: "long",
              month: "long",
              day: "numeric",
            })}
            aria-pressed={d === selected}
            aria-current={d === today ? 'date' : undefined}
            aria-description={complete ? t('Workout completed') : scheduled ? t('Workout scheduled') : t('Rest day')}
            className={`${d === selected ? "active" : ""} ${d === today ? "today" : ""}`}
            onClick={() => {
              if (!drag.current?.moved) onChange(d);
            }}
          >
            <small>
              {dateOf(d).toLocaleDateString(locale(), { weekday: "short" })}
            </small>
            <b>{dateOf(d).getDate()}</b>
            {complete ? <Check className="calendar-complete" size={12} strokeWidth={3} aria-hidden="true"/> : scheduled && <i className="calendar-scheduled" aria-hidden="true"/>}
          </button>
        );
      })}
    </div>
    </>
  );
}
// Page scrolling is locked while any sheet is open. Sheets often overlap (the workout,
// its review and the result open and close in sequence), so the lock is counted: the
// page unlocks when the last sheet closes, never earlier or later. Each sheet used to
// save and restore the previous value itself, which could restore "locked" after
// everything had closed and freeze scrolling after a workout.
let openSheets = 0, openModals = 0;
// While a sheet is open on a phone the page behind it eases back a little (Phase 5). The
// page scales around the middle of what is on screen, so nothing appears to jump.
function markSheet(open) {
  const root = document.documentElement;
  if (!open) { delete root.dataset.sheet; return; }
  const main = document.getElementById('main-content');
  if (main) root.style.setProperty('--sheet-origin-y', `${Math.round(innerHeight / 2 - main.getBoundingClientRect().top)}px`);
  root.dataset.sheet = 'open';
}
// A sheet starts closing: the page behind comes back and scrolls again from the first
// frame, together with the sheet sliding away, instead of after it has gone. If the
// close doesn't go through, resumeSheet() puts things back.
export function beginSheetClose() {
  if (openModals <= 1) markSheet(false);
  if (openSheets <= 1) document.body.style.overflow = "";
}
export function resumeSheet() {
  if (openModals >= 1) markSheet(true);
  if (openSheets >= 1) document.body.style.overflow = "hidden";
}
export function lockPageScroll(sheet = false) {
  openSheets += 1;
  if (sheet && ++openModals === 1) markSheet(true);
  document.body.style.overflow = "hidden";
}
export function unlockPageScroll(sheet = false) {
  openSheets = Math.max(0, openSheets - 1);
  if (sheet && (openModals = Math.max(0, openModals - 1)) === 0) markSheet(false);
  if (openSheets === 0) { document.body.style.overflow = ""; openModals = 0; markSheet(false); }
}
// A safety net for anything that bypasses the count (an interrupted close, hot reload):
// when no sheet is actually open, the page can always scroll.
export function releaseStalePageLock() {
  if (!document.querySelector("dialog[open]")) { openSheets = 0; openModals = 0; document.body.style.overflow = ""; markSheet(false); }
}
export function Modal({ title, onClose, children, wide = false, className = "", canClose = true }) {
  const ref = useRef(null), closing = useRef(false), closeAnimation = useRef(null), latestClose = useRef(onClose), gesture = useRef(null);
  latestClose.current = onClose;
  const closeAllowed = useRef(canClose); closeAllowed.current = canClose;
  const reduced = useMotionReduced();
  useEffect(() => { if (reduced) closeAnimation.current?.finish(); }, [reduced]);
  async function requestClose() {
    if (closing.current || !closeAllowed.current) return;
    closing.current = true;
    const el = ref.current;
    const currentTransform = getComputedStyle(el).transform;
    const from = currentTransform === 'none' ? 'translateY(0)' : currentTransform;
    el.dataset.closing = "true";
    beginSheetClose();
    // Phone sheets leave the way they arrived; desktop dialogs fade.
    closeAnimation.current = matchMedia("(max-width: 760px)").matches
      ? animate(el, [{ transform: from }, { transform: `${from} translateY(100%)` }], { duration: timing.panel, easing: ease.sheetOut, fill: 'forwards' })
      : animate(el, [{ opacity: 1, transform: from }, { opacity: 0, transform: `${from} translateY(14px)` }], { duration: timing.state, fill: 'forwards' });
    const exit = closeAnimation.current;
    if (exit) {
      // WebKit may pause its timeline when the Mac window loses focus.
      // A suspended animation must never keep a sheet locked.
      let fallback;
      try {
        await Promise.race([exit.finished, new Promise(resolve => {
          fallback = setTimeout(resolve, timing.panel + 85);
        })]);
      } catch {} finally { clearTimeout(fallback); }
    }
    if (!ref.current) return;
    // The sheet stays where the animation left it (off screen, dim faded) until it is
    // removed, so it never flashes back for a frame while the screen behind updates.
    try { await latestClose.current(); } finally {
      closing.current = false;
      // Still open (the close was refused): show it again as it was.
      requestAnimationFrame(() => {
        if (ref.current?.open && !closing.current && ref.current.dataset.closing) {
          closeAnimation.current?.cancel();
          delete ref.current.dataset.closing;
          resumeSheet();
        }
      });
    }
  }
  function beginDrag(event) {
    if (closing.current || !closeAllowed.current || event.pointerType !== 'touch' || event.target.closest('button')) return;
    closeAnimation.current?.cancel();
    gesture.current = { y: event.clientY, dy: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event) {
    if (!gesture.current) return;
    gesture.current.dy = Math.max(0, Math.min(100, event.clientY - gesture.current.y));
    if (!reduced) ref.current.style.transform = `translateY(${gesture.current.dy * .55}px)`;
  }
  function endDrag(cancelled = false) {
    if (!gesture.current || !ref.current) return;
    const dismiss = !cancelled && gesture.current.dy > 65;
    gesture.current = null;
    const el = ref.current, from = el.style.transform || 'translateY(0)';
    if (dismiss) requestClose();
    el.style.transform = '';
    if (!dismiss) closeAnimation.current = animate(el, [{ transform: from }, { transform: 'translateY(0)' }], { duration: timing.state, easing: ease.spring });
  }
  const titleId = useId();
  useLayoutEffect(() => {
    const el = ref.current;
    const prior = document.activeElement;
    el.showModal();
    // Start on the title, not the close button: screen readers announce the sheet, and
    // iPhone doesn't draw a keyboard focus ring around the X on every open.
    // A field that asks for focus (autofocus, such as search) keeps it.
    const landed = document.activeElement;
    if (!landed || landed === el || landed.closest('.modal-drag-handle')) el.querySelector(':scope > .modal-drag-handle > h2')?.focus({ preventScroll: true });
    lockPageScroll(true);
    return () => {
      unlockPageScroll(true);
      closeAnimation.current?.cancel();
      if (el.open) el.close();
      if (prior?.isConnected) prior.focus?.({preventScroll:true});
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`modal ${wide ? "wide" : ""} ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const bounds = ref.current.getBoundingClientRect();
          if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) requestClose();
        }
      }}
    >
      <header className="modal-drag-handle" onPointerDown={beginDrag} onPointerMove={moveDrag} onPointerUp={() => endDrag()} onPointerCancel={() => endDrag(true)}>
        <h2 id={titleId} tabIndex={-1}>{title}</h2>
        <IconButton label={t('Close dialog')} disabled={!canClose} onClick={requestClose}>
          <X size={20} />
        </IconButton>
      </header>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
// A date field shows its date in the app's own format ("Sep 17, 2026"), the same as
// every other date in Avalen, rather than the browser's regional "17/09/2026". The native
// date input stays underneath, so tapping it still opens the system date picker.
function DateShell({ input, children }) {
  const { type, value } = input.props || {};
  if (type !== 'date' || value === undefined) return children;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? new Date(`${value}T12:00:00`) : null;
  const text = date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString(locale(), { month: 'short', day: 'numeric', year: 'numeric' })
    : t('Choose a date');
  const open = (event) => { if (event.target.matches?.('input[type="date"]')) try { event.target.showPicker?.(); } catch { /* not allowed here */ } };
  return <span className={`date-shell ${date ? '' : 'is-empty'}`} onClick={open}>
    {children}
    <span className="date-shell-text" aria-hidden="true">{text}</span>
  </span>;
}
export function Field({ label, hint, children, ...props }) {
  const hintId = useId();
  const [error, setError] = useState('');
  const errorId = useId();
  const labelId = useId();
  function validate(input) {
    input.setCustomValidity('');
    const message = fieldMessage(input, label);
    input.setCustomValidity(message);
    setError(message);
  }
  return (
    <label className="field">
      <span id={labelId}>{label}</span>
      {children ? (React.isValidElement(children) && ['input', 'select', 'textarea'].includes(children.type) ? <DateShell input={children}>{React.cloneElement(children, { 'aria-labelledby': children.props['aria-labelledby'] || labelId })}</DateShell> : children) : <DateShell input={{ props }}><input {...props}
        aria-labelledby={props['aria-labelledby'] || labelId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : hint ? hintId : props['aria-describedby']}
        onInvalid={(event) => { validate(event.currentTarget); props.onInvalid?.(event); }}
        onBlur={(event) => { validate(event.currentTarget); props.onBlur?.(event); }}
        onChange={(event) => {
          const input = event.currentTarget;
          input.setCustomValidity(input.required && input.value && !input.value.trim() ? `Please enter ${label.toLowerCase()}.` : '');
          setError('');
          props.onChange?.(event);
        }}
      /></DateShell>}
      {hint && !error && <small id={hintId} className="field-hint muted">{hint}</small>}
      {error && <small id={errorId} className="error" role="alert">{error}</small>}
    </label>
  );
}
// An empty chart, shown as a faint ghost of the trend that will appear, with one way forward.
export function EmptyTrend({ title, detail, action, onAction }) {
  return <div className="empty-trend">
    <svg className="empty-trend-ghost" viewBox="0 0 240 64" preserveAspectRatio="none" aria-hidden="true"><path d="M0 50 C30 46 42 30 70 34 S120 52 150 36 S204 14 240 18"/></svg>
    <b>{title}</b>
    {detail && <p>{detail}</p>}
    {action && <Button small onClick={onAction}>{action}</Button>}
  </div>;
}
// A password input with a show/hide button. New passwords (strength) get a live meter
// that updates as the person types, and the minimum length the server accepts.
export function PasswordField({ label, name = 'password', strength = false, newPassword = strength, hint, ...props }) {
  const [shown, setShown] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const id = useId(), hintId = useId(), errorId = useId(), meterId = useId();
  const level = strength ? passwordStrength(value) : null;
  function validate(input) {
    input.setCustomValidity('');
    const message = fieldMessage(input, label);
    input.setCustomValidity(message);
    setError(message);
  }
  const described = [error ? errorId : hint ? hintId : null, level != null ? meterId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field password-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input {...props} id={id} name={name} type={shown ? 'text' : 'password'}
          minLength={newPassword ? PASSWORD_MIN : undefined} maxLength={PASSWORD_MAX}
          autoComplete={newPassword ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-invalid={error ? true : undefined} aria-describedby={described}
          onInvalid={(event) => { validate(event.currentTarget); props.onInvalid?.(event); }}
          onBlur={(event) => { if (event.currentTarget.value) validate(event.currentTarget); props.onBlur?.(event); }}
          onChange={(event) => { event.currentTarget.setCustomValidity(''); setError(''); setValue(event.currentTarget.value); props.onChange?.(event); }} />
        <button type="button" className="password-toggle" aria-label={shown ? t('Hide password') : t('Show password')} aria-pressed={shown} aria-controls={id}
          onPointerDown={(event) => event.preventDefault()} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff size={19} aria-hidden="true"/> : <Eye size={19} aria-hidden="true"/>}
        </button>
      </div>
      {level != null && <div className={`password-strength is-${PASSWORD_LEVELS[level].toLowerCase()}`} id={meterId}>
        <span className="password-strength-bars" aria-hidden="true">{PASSWORD_LEVELS.map((_, i) => <i key={i} className={i <= level ? 'on' : ''}/>)}</span>
        <small aria-live="polite">{t('Password strength: {level}', { level: t(PASSWORD_LEVELS[level]) })}</small>
      </div>}
      {hint && !error && <small id={hintId} className="field-hint muted">{hint}</small>}
      {error && <small id={errorId} className="error" role="alert">{error}</small>}
    </div>
  );
}
export function Media({ fileId, alt = "", className = "", type }) {
  const url = useFile(fileId);
  const [failed, setFailed] = useState(null);
  if (url === null || (url && failed === url))
    return (
      <div className={`media-placeholder ${className}`} role="status">
        {t('This file is unavailable in this browser.')}
      </div>
    );
  if (!url)
    return (
      <div className={`media-placeholder skeleton ${className}`} role="status" aria-busy="true">
        <ImageIcon size={18} />
        <span>{t('Loading file…')}</span>
      </div>
    );
  return type?.startsWith("video/") ? (
    <video className={className} src={url} controls preload="metadata" aria-label={alt || t('Attached video')} onError={() => setFailed(url)} />
  ) : type?.startsWith("audio/") ? (
    <audio src={url} controls preload="metadata" aria-label={alt || t('Attached audio')} onError={() => setFailed(url)} />
  ) : (
    <img className={className} src={url} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(url)} />
  );
}
// Readable names for the measured fields, so a chart is never announced as "bodyFat history".
const CHART_LABELS = { weight: "Weight", bodyFat: "Body fat", muscle: "Muscle mass" };
export function LineChart({
  records,
  field = "weight",
  unit = "kg",
  color = "green",
  label = CHART_LABELS[field] || field,
  timeScale = false,
  domain,
}) {
  const [active, setActive] = useState(null);
  const data = useMemo(() => chartRecords(records, field), [records, field]);
  const datasetKey = data.map(point => `${point.date}:${point[field]}`).join('|');
  useEffect(() => setActive(null), [datasetKey, field]);
  if (!data.length)
    return (
      <Empty
        title={t('Your trend starts here')}
        detail={t('Log a measurement to see your progress.')}
      />
    );
  const vals = data.map((x) => Number(x[field]));
  const smallest = Math.min(...vals);
  const low = domain?.[0] ?? (smallest >= 0 ? Math.max(0, Math.floor(smallest - 1)) : Math.floor(smallest - 1)),
    high = domain?.[1] ?? Math.ceil(Math.max(...vals) + 1),
    range = high - low || 1;
  const firstDate = dateOf(data[0].date).getTime(), lastDate = dateOf(data.at(-1).date).getTime();
  const pts = data.map((x, i) => [
    data.length === 1 ? 180 : 35 + (timeScale ? (dateOf(x.date).getTime() - firstDate) / (lastDate - firstDate || 1) : i / (data.length - 1)) * 290,
    145 - ((x[field] - low) / range) * 120,
  ]);
  const i =
    active === null ? data.length - 1 : Math.min(active, data.length - 1);
  const path = pts.map((p) => p.join(",")).join(" ");
  function scrub(e) {
    const box = e.currentTarget.getBoundingClientRect();
    const pointer = (e.clientX - box.left) / box.width * 350;
    const next = pts.reduce((best,point,index) => Math.abs(point[0] - pointer) < Math.abs(pts[best][0] - pointer) ? index : best,0);
    if (next !== active) {
      setActive(next);
      haptic('scrub');
    }
  }
  return (
    <div className={`chart ${color}`}>
      <div className="chart-readout">
        <span>
          {new Date(data[i].date + "T12:00:00").toLocaleDateString(locale(), {
            month: "short",
            day: "numeric",
          })}
        </span>
        <b className="metric-value">
          {Number(data[i][field]).toFixed(1)} <small>{unit}</small>
        </b>
      </div>
      <svg
        viewBox="0 0 350 180"
        role="slider"
        tabIndex={0}
        aria-label={t('{label} history, use arrow keys to explore', { label: t(label) })}
        aria-valuemin={0}
        aria-valuemax={data.length - 1}
        aria-valuenow={i}
        aria-valuetext={`${data[i].date}: ${data[i][field]} ${unit}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          scrub(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons || e.pointerType === "mouse") scrub(e);
        }}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            setActive(
              Math.max(
                0,
                Math.min(
                  data.length - 1,
                  e.key === "Home" ? 0 : e.key === "End" ? data.length - 1 : i + (e.key === "ArrowRight" ? 1 : -1),
                ),
              ),
            );
          }
        }}
      >
        {[0, 1, 2, 3].map((n) => (
          <g key={n}>
            <line
              x1="35"
              x2="325"
              y1={25 + n * 40}
              y2={25 + n * 40}
              className="gridline"
            />
            <text x="0" y={29 + n * 40}>
              {(high - (n * range) / 3).toFixed(0)}
            </text>
          </g>
        ))}
        {data.length > 1 && <polygon points={`35,145 ${path} 325,145`} className="chart-area" />}
        <TrendLine points={path} identity={`${label}:${field}`} />
        {timeScale && pts.map((point,index)=><circle key={`${data[index].date}-${index}`} className="chart-point" cx={point[0]} cy={point[1]} r="2.5"/>)}
        <line
          x1={pts[i][0]}
          x2={pts[i][0]}
          y1="20"
          y2="150"
          className="chart-cursor"
        />
        <circle cx={pts[i][0]} cy={pts[i][1]} r="4.5" />
        <text x="35" y="174">
          {dateOf(data[0].date).toLocaleDateString(locale(), {
            month: "short",
            day: "numeric",
          })}
        </text>
        <text x="325" y="174" textAnchor="end">
          {dateOf(data.at(-1).date).toLocaleDateString(locale(), {
            month: "short",
            day: "numeric",
          })}
        </text>
      </svg>
    </div>
  );
}
export function Notice({ children }) {
  return <div className="notice" role="status">{children}</div>;
}
