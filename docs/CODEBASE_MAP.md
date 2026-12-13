# Avalen codebase map (short)

A quick orientation for the UX overhaul. `docs/ARCHITECTURE.md` has the full detail on the
server and storage; this file covers the front end and where to change things.

## Stack
- **Front end:** React 19 + Vite 8, plain CSS (no CSS-in-JS), `lucide-react` icons. Entry:
  `src/avalen/main.jsx` (the archived `src/main.jsx` prototype is not used).
- **iPhone app:** Capacitor 8 (`ios/`), the same web bundle in a WKWebView. Native plugin in
  use: `@capacitor/haptics`. TestFlight builds point at staging via `VITE_AVALEN_API_URL`.
- **Server:** Node raw HTTP (`server/app.js` + `server/routes/*.js`), PostgreSQL when
  `DATABASE_URL` is set, otherwise SQLite. Media in R2 (or the local data folder).
- **Tests:** `pnpm test` (node:test, SQLite), `pnpm test:postgres`, Playwright in `tests/*.spec.js`
  (`pnpm exec playwright test --project=chrome`, needs `pnpm build` first).

## Roles and navigation
- Two roles, `client` and `coach`. Routes are hash URLs (`#/client/today`, `#/coach/clients?client=…`),
  parsed in `route-model.js`, driven by `useAppRoute()` in `navigation.js` (keeps scroll per route).
- Client tabs: today (Home) · plan (Train) · chat · nutrition · progress; `you` and `coach` sit behind
  the header avatar/gear. Coach tabs: dashboard · clients · programs · inbox (Chats) · business · more.
- In the demo (no account) a `.role-select` switches role; with an account the role comes from sign-in.

## State and persistence
- One **workspace** object per account (clients, programmes, logs, check-ins, messages, payments…),
  held in `AppContext` (`context.js`) and changed with `update(fn)` / `useWorkspaceSave().save(fn)`.
- **Demo / device preview:** saved in `localStorage` (`avalen.workspace.v1`), see `persistence.js`.
- **Connected account:** `ecosystem/connection.js` sends only the changes (`ecosystem/changes.js`)
  with optimistic revisions and idempotent retries; UI success follows the server acknowledgement.
- Accounts, sign-in, coach codes: `ecosystem/accounts.jsx` (UI) and `server/routes/accounts.js`.

## Screens (where to look)
- Client: `client/Today.jsx`, `client/Plan.jsx`, `client/Nutrition.jsx`, `client/Progress.jsx`,
  `Chat.jsx`, `WorkoutLogger.jsx`, `checkins.jsx` + `checkin-due.jsx`, `Milestones.jsx`, `more/You.jsx`.
- Coach: `coach/Dashboard.jsx`, `coach/Clients.jsx`, `coach/ClientDetail.jsx`, `coach/ClientPlan.jsx`,
  `coach/ProgramEditor.jsx` (programme builder), `coach/Programs.jsx`, `coach/Inbox.jsx`,
  `coach/Business.jsx`, `CoachCode.jsx`.
- First run: `more/Welcome.jsx` (welcome + join with coach code), `IntakeFlow.jsx`, `Walkthrough.jsx`.
- Shared UI: `ui.jsx` (Button, Modal, Field, Empty, toasts…), `GlassTabSelector.jsx`, `RulerPicker.jsx`.

## Design tokens and motion
- Tokens: `tokens.css`; theme layers `refresh.css`, `editorial.css`, `motion.css`; many later polish
  layers (`experience-polish.css`, `product-refinements.css` …) loaded after them in `main.jsx`.
- Light theme: `:root[data-theme='light']`. Arabic: `dir="rtl"` on `<html>`, logical CSS properties.
- Motion respects Reduce Motion (`motionReduced()` in `motion.jsx`, CSS `prefers-reduced-motion`).
- Haptics: `haptics.js`, one semantic map (`select`, `log`, `confirm`, `success`, `warning`…);
  no-ops in the browser.

## Text and languages
- Every visible string goes through `t('English text')` (`i18n.js`); Arabic lives in
  `locales/ar.js` + `locales/ar/*.js`, keyed by the English string. `tests/i18n.test.js` checks coverage.

## Integrations (treat as unconfigured unless set up)
- Payments: coaches record payments and send requests; Paymob code exists but card payments are not live.
- Wearables, external push/email, AI features: code paths exist but are not connected in the pilot.
- No analytics service is configured.
