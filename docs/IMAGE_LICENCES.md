# Image and video licence register

Every photo and video the app ships with: where it came from, the evidence for that, and whether it is cleared for use **in the app** and **in advertising** (store listings, social ads, the website).
Add a row before adding any new image. Supplied images go in `src/assets/imagery/` (see its README).

Last reviewed: 13 December 2026 (UX overhaul Phase 6).

## Summary

| Group | Source | In the app | In advertising |
| --- | --- | --- | --- |
| Session covers, welcome and campaign photos | Generated for Avalen | Yes | Yes, but see note 1 |
| Share backgrounds, coach Home landscape, recovery cover | **Source not recorded** | Yes, with caution | **No — not until the source is confirmed** |
| Exercise photographs | Free Exercise DB (Unlicense) | Yes | **Check first** (note 2) |
| Sign-in videos | Pexels (supplied by the owner) | Yes | **Check first** (note 3) |

## In use

| File | Where it appears | Source and evidence | App | Ads |
| --- | --- | --- | --- | --- |
| `public/design/campaign-welcome-v2.webp` | Device-preview welcome; sign-in fallback | Generated with the built-in image tool; prompt recorded in `DESIGN_AND_NUTRITION_UPDATE.md` | Yes | Yes (1) |
| `public/design/campaign-strength-v2.webp` | Strength session cover | As above | Yes | Yes (1) |
| `public/design/campaign-movement-v2.webp` | Movement session cover | As above | Yes | Yes (1) |
| `src/assets/campaign-athlete.webp` | Today: training hero | Content Credentials in the PNG original: `gpt-image`, "trainedAlgorithmicMedia" (AI-generated) | Yes | Yes (1) |
| `src/assets/cover-recovery.webp` | Rest-day and session covers | Content Credentials: `gpt-image`, AI-generated | Yes | Yes (1) |
| `src/assets/cover-lower-strength.webp` | Lower-body session cover | Content Credentials: `gpt-image`, AI-generated | Yes | Yes (1) |
| `src/assets/cover-conditioning.webp` | Conditioning session cover | Content Credentials: `gpt-image`, AI-generated | Yes | Yes (1) |
| `src/assets/share-strength-rack-v2.webp` | Share artwork, feed, upper-body exercise fallback | **Unknown.** Exported from Photoshop; no source recorded. Same 941 × 1672 frame as the generated share images, so probably edited AI images, but unconfirmed. | Yes, with caution | **No (4)** |
| `src/assets/share-dumbbells-studio-v2.webp` | Share artwork, feed, lower-body exercise fallback | Unknown (as above) | Yes, with caution | **No (4)** |
| `src/assets/share-track-dawn-v2.webp` | Share artwork, feed | Unknown (as above) | Yes, with caution | **No (4)** |
| `src/assets/share-recovery-v2.webp` | Share artwork, feed, Today rest day | Unknown (as above) | Yes, with caution | **No (4)** |
| `src/assets/share-night-gym-v2.webp` | Share artwork, feed | Unknown (as above) | Yes, with caution | **No (4)** |
| `src/assets/avalen-mountains.webp` | Coach Home | Unknown (as above) | Yes, with caution | **No (4)** |
| `public/exercises/*.jpg`, `public/exercises/library/*.webp` | Exercise thumbnails, logger, exercise detail | [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), distributed under the Unlicense; mapping in `public/exercises/SOURCES.md` | Yes | **Check first (2)** |
| `public/media/auth/*` | Sign-up and sign-in video | Pexels clips 6388410 and 6389061, supplied by the owner; details in `docs/AUTH_VIDEO.md` | Yes | **Check first (3)** |

## Not shown in the app

These files are only used as upload fixtures in tests, by the archived prototype `src/main.jsx`, or not at all. They are not cleared for anything new.

- The JPEG originals of the six "Unknown" files above (kept because tests upload them).
- `src/assets/onboarding-coach-client-v2.jpg`: unknown.
- `src/assets/brand-intro-v2.*`, `cover-upper-strength.*`, `cover-pull-power.*`, `share-dumbbells.*`, `share-gym.*`: AI-generated (`gpt-image`).
- `public/design/athlete-olive.webp`, `meal-olive.webp`, `studio-ice-v1.webp`: generated for the app (`OLIVE_WATER_UPDATE.md`, `ICE_REFERENCE_UPDATE.md`).

## Notes

1. **AI-generated images.** No real person is shown, so no model release is needed. Some ad platforms and stores ask you to label AI-generated imagery; check each platform's current rules before running ads. Don't present these images as real clients or real results.
2. **Exercise photographs** show real people. The dataset is released under the Unlicense, but it does not document model releases. Using them inside the app as exercise references is reasonable. Before using them in an ad, confirm the original photographer's terms, or replace them with your own photos via `src/assets/imagery/exercises/`.
3. **Pexels videos.** The Pexels licence allows commercial use without attribution. It does not allow implying that the people shown endorse Avalen. Confirm on pexels.com that clips 6388410 and 6389061 are still published under the standard Pexels licence.
4. **Unknown source.** Use in ads only after you confirm where these six images came from. The simplest alternative is to replace them with generated or owned images: the share backgrounds are in `src/avalen/ui.jsx` (`IMAGES`).
