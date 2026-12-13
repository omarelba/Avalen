# Supplied imagery

Drop images into these folders and rebuild. The app picks them up by file name; nothing else changes.
A missing or broken file never shows a broken image: the app falls back to the current photo, then to a plain tonal block.

| Folder | File name | Replaces | Shape and size |
| --- | --- | --- | --- |
| `workout-covers/` | `strength`, `lower-strength`, `movement`, `conditioning`, `recovery` | The session photo for that kind of workout (Today, Train, session detail) | Portrait 4:5, 1200 × 1500 px |
| `exercises/` | The exercise name, e.g. `Barbell Squat.webp` or `barbell-squat.webp` | The library photo for that exercise (Plan, logger, programme builder, exercise detail). A coach's own photo or video still wins. | Square or 4:3, 800 px wide |
| `empty-states/` | `first-checkin`, `no-sessions`, `chat-start`, `no-clients-found`, `nutrition-templates`, `caught-up` | Adds a picture above that empty state's message | Landscape 3:2, 900 × 600 px |

- Formats: WebP (preferred), AVIF, JPEG or PNG. Keep each file under about 250 KB.
- Names ignore case, spaces and punctuation: `Romanian Deadlift.webp` matches `romanian-deadlift`.
- **Licence first.** Before adding a file, add a row for it to `docs/IMAGE_LICENCES.md`: where it came from, the licence, and whether it is cleared for in-app use and for advertising. Photos of real people need a model release for advertising.
