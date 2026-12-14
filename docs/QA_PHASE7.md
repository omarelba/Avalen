# Phase 7 — QA and definition of done

Branch `ux-overhaul-phase-1`. Checked 14 December 2026 against the handoff's Phase 7 checklist.

## How it was checked

- **Automated sweep** (isolated browser profile, temporary demo workspace; never the real `.avalen-data` or saved browser data):
  - every client screen (Home, Train, Chat, Nutrition, Progress, You) and every coach screen (Home, Clients, a client profile, Programs, Chats, Business, More);
  - at 320 × 568 (iPhone SE 1st gen), 390 × 844, 430 × 932 (Pro Max) and 1440 × 900 desktop;
  - in English and Arabic × dark and light: 16 combinations, 208 screens.
- **Each screen checks for:**
  - console errors and warnings;
  - the page scrolling sideways;
  - the assistant button sitting on a control or text, at rest and while scrolling back up;
  - English text left in the Arabic app.
- **The project's test suites:** unit and integration tests (`pnpm test`), Postgres for server changes, and the full Playwright browser suite.

## Results

| Checklist item | Status |
| --- | --- |
| Personas end to end, small and large iPhone and browser, EN/AR × dark/light; no dead ends; nothing under the assistant button | **Done in the browser.** First sweep found 2 overflow cases, 10 assistant overlaps and 1 untranslated label. After fixes: **0 console errors, 0 overflow, 0 overlaps** in all 16 combinations. The English left in the Arabic app is intentional: currency (EGP), brand names (InstaPay, Paymob), an email address, the "English" language option, and training abbreviations (RPE, RIR, JSON). The persona flows themselves are covered by the browser suite (new client sign-up, returning client, new coach, busy coach review). **Still needed: a pass on a real iPhone.** |
| All Phase 1 screenshot issues fixed | All P0/P1 items fixed (`docs/UX_AUDIT.md` rows 1–16, 22–26). Item 19 (where the assistant lives on dense screens) is a decision for you. |
| Haptics from launch on a real iPhone, including Let's go | Code path verified: one tap handler covers every button, including Let's go; there is an on/off setting under You → Preferences. **Must be felt on a real iPhone**; the simulator and browser have no haptics. |
| Welcome unchanged; sign-up/sign-in videos fast, seamless, with fallbacks; code check; walkthrough | Verified in Phase 4 (`docs/AUTH_VIDEO.md`, `tests/auth-video.spec.js`). Pexels licence check still open. |
| `docs/COACH_JOURNEYS.md`: every daily job in 3 taps or fewer, review mode to "all caught up" | Done in Phase 3, with before and after tap counts; review mode is covered by tests. |
| Coach side as premium as the client side | Phase 3 before and after screenshots; Phase 7 tidied the review queue's later rows. |
| Coach Home one page; New Members, Clients, Profile, Builder fast and obvious | Phase 3. |
| Chat: photos, contact info, wallpapers, replies, reactions, voice notes, media, read receipts, privacy | Phase 5 (`docs/CHAT_PHASE5.md`, `tests/chat-plus.spec.js`, `tests/chat.test.js`). |
| P0/P1 audit items fixed; `docs/UX_AUDIT.md` updated | Yes. |
| Tests, lint and type checks pass; no new warnings or console errors | Tests pass: unit and integration 238 passed, 0 failed, 13 skipped; browser 227 out of 227 passed. The project has no linter or type checker configured (plain JavaScript, no ESLint or TypeScript config), so none were run. The build has no warnings, and the sweep found no console errors. |

## Fixed in Phase 7

- Coach Business in Arabic at 320 px scrolled sideways (month chart couldn't shrink).
- Six coach tab labels ran together in Arabic at 320 px.
- The assistant button could sit on the edge of a card: its coverage check now samples its real outer edge.
- Coach Home review queue: later rows were cramped. "Message" is now an icon button there, with a full spoken label.
- "YOUR PROGRAMME" spelling; "Review program" and "Review client" had no Arabic.
- Water amount is whole millilitres. (Moving the logger's weight to a comma-safe text field was tried and reverted: it removes the number spin button that screen readers announce. Audit item 21 stays open, P2.)
- Opening a chat with unread messages now jumps to the divider before the screen paints, so it can't land after you've started scrolling.
- Docs: `UX_AUDIT.md` items that were finished in earlier phases are now marked Fixed.

## Still open

- **Real-iPhone pass** (SE and Pro Max): haptics, Low Power mode video fallback, the keyboard over chat and forms, safe areas.
- **Typing indicator, online status, push notifications, link previews, edit/delete/forward messages:** see `docs/CHAT_PHASE5.md`.
- **Your images** for covers, exercises and empty states (`src/assets/imagery/README.md`).
- **Image and video licences** for ads (`docs/IMAGE_LICENCES.md`).

## Decisions for you

1. Coach tabs: move Business into More (proposed in `docs/COACH_JOURNEYS.md`); no tab was changed.
2. Where the assistant button lives on dense screens (audit item 19).
3. Push and email delivery service, and an analytics service; neither is configured.
4. Chat edit, delete for everyone and forward: messages are currently immutable history.
5. Confirm the Pexels clip licences and the source of the six "unknown source" photos before using them in ads.
