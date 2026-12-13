# Avalen design system (short reference)

The source of truth is the CSS: `src/avalen/tokens.css` first, then `refresh.css`, `motion.css`,
`motion-language.css` and `editorial.css`. Use these tokens; don't add new colours.

## Colour (both themes, `tokens.css`)
- Base: `--bg`, `--card`, `--surface-inset`, `--surface-raised`, `--text`, `--muted`, `--line`.
- Meaning only: `--green` progress / confirmed success · `--amber` needs attention · `--red` error or
  overdue · `--accent-name` the person's name in a greeting (and "New").
- Nutrition only: `--macro-calories`, `--macro-protein`, `--macro-carbs`, `--macro-fat`.
- Light theme overrides live under `:root[data-theme='light']`.

## Type, spacing, radii, elevation
- Type: `--text-11 … --text-44` (never below 11 px; form fields 16 px so iOS doesn't zoom).
- Spacing: `--space-1 … --space-8` (4 px steps).
- Radii: square editorial default (`--radius-control: 0`, `--radius-card: 4px`); `--radius-pill` only for
  chips, badges and counts.
- Elevation: `--elevation-flat` (cards use a line), `--elevation-raised` (floating controls, toasts),
  `--elevation-overlay` (sheets, dialogs).

## Motion
- Durations: press `--motion-press` 110 ms · state `--motion-state` 180 ms · sheet `--motion-sheet`
  420 ms · success `--motion-success` 640 ms.
- Springs (easing + tuned duration), in CSS and in `motion.jsx` as `springs`:
  - `--spring-snappy` / 260 ms: small things that move (chips, toggles, pressed cards).
  - `--spring-smooth` / 420 ms: panels and lists settling, no overshoot.
  - `--spring-bouncy` / 560 ms: earned moments only.
- Press: every button scales to `--press-scale` (0.97) while pressed.
- Lists: `MotionList` rows arrive in a short stagger (`--stagger-step` 35 ms, first eight rows), then
  move, enter and leave in place.
- Everything stops under the system Reduce Motion setting and Avalen's own Reduce motion switch.

## Haptics (`haptics.js`)
One helper, `haptic(name)`, with seven tokens: `tap`, `select`, `toggle`, `success`, `warning`,
`error`, `celebrate`. Every control gives `tap` automatically (switches and checkboxes give
`toggle`), from app launch, before sign-in. Call `success` only after a save is confirmed. Settings
→ Haptics turns them off on this phone (on by default). In a browser every call does nothing.

## Components (`ui.jsx`)
| Need | Use |
|---|---|
| Main / secondary action | `Button` (`secondary`, `small`) · icon-only: `IconButton` |
| Settings or list row with chevron | `ListRow` (link with `href`, else button) |
| On/off setting | `ToggleRow` |
| Status label | `Badge` (`tone`: neutral, green, amber, red, accent) |
| Text field, select, date | `Field` (dates show in the app's format) · passwords: `PasswordField` |
| Bottom sheet / dialog | `Modal` |
| Section title with action | `SectionHead` · page title: `Heading` |
| Nothing here yet | `Empty` (icon + one sentence + action) · empty chart: `EmptyTrend` |
| Loading | `Skeleton` (`lines`, `block`) |
| Tabs / filters | `Tabs` (counts go in a `<small>` and render as a pill) |
| Person | `Avatar` |
| Confirmation | the app toast via `notify()` from `useApp()` — only after the save is acknowledged |
