# Sign-up and sign-in over film (UX overhaul Phase 4)

## Flow

**Connected app (iPhone app, staging, production):**

1. **Welcome.** The welcome screen is the one the preview already had ("Realize your potential.", photo, **Let's go**). It adds:
   - a language switch;
   - "Already have an account? **Sign in**";
   - Explore the demo;
   - the legal links.
2. **Let's go** opens the role choice over the ropes film: "I'm a client" or "I'm a coach". There is also a link for "I already have an account".
3. **Your details.** These are the fields the app already used: name, email, mobile number, password and confirm password. The dumbbell film plays behind the form.
   - Coaches create their account here (step 2 of 2).
   - Clients continue to step 3.
4. **Coach code (clients).**
   - A large code field with a **Paste** button.
   - A live check runs as soon as six characters are typed. A valid code shows "You're joining {coach name}" with a success haptic. Otherwise it says "That code doesn't match a coach. Check it with your coach and try again."
   - A `?code=` in the link prefills the field.
   - **Join your coach** then creates the account. After that, the existing intake and walkthrough follow as before.
5. **Sign in, forgot password and invitations** use the same film and panel.

**Other behaviour:**
- **Back:** every step has Back and a step indicator. Back keeps everything typed, and the password is held only in memory.
- **Errors:** they stay inline and keep the input.
- **Busy state:** every button shows a busy label while working.
- **Arabic:** the layout, arrows and slide direction mirror. The film does not.

**Device preview:** the welcome and its "Make it personal" join sheet are unchanged.

## Films

| Clip | Used on | Why |
|---|---|---|
| `welcome-ropes`, trimmed to 0:03–0:15 | Role choice, the first screen after Let's go | A person in motion makes the strongest first impression. The ceiling is dark, so the wordmark reads well. The bright windows sit in the middle third, between the top and bottom scrims. The first 3 s were dropped because the athlete is crouched and the framing is different. |
| `auth-dumbbells`, the full 15.8 s | Details, coach code, sign in, password reset | A slow, quiet camera move that doesn't compete with a form. |

How the films are made:
- **Clip changes:** changing clips cross-fades over 0.7 s.
- **Separate players:** each clip has its own player, so steps never restart the film. Going back resumes where it was.
- **Loops:** the last 0.5 s of each file is cross-faded into its start, so the loop has no visible cut.
- **Encoding:** no audio track, 25 fps, faststart. Re-encode with `ffmpeg` from the sources in `videos-to-use/`. That folder is git-ignored, and the commands are in the Phase 4 notes.

| File | Size | Served to |
|---|---|---|
| `*-1920.hevc.mp4` (1080×1920 HEVC) | 0.6 / 0.8 MB | iPhone app, where HEVC plays |
| `*-1920.mp4` (1080×1920 H.264) | 1.5 / 2.0 MB | iPhone app without HEVC; wide browser windows |
| `*-1280.mp4` (720×1280 H.264) | 0.7 / 1.0 MB | Phone browsers and slow (3G) connections |
| `*-poster.jpg` (720×1280) | ~30 KB | Shown instantly; the fallback |

## Fallbacks and good behaviour

- The poster shows immediately, and both posters are warmed while the welcome screen is open, so there's no black flash. The film fades in over the poster once it's playing.
- These situations show only the still:
  - Reduce Motion (the system setting or the app's setting);
  - Data Saver, or a 2G connection;
  - a failed load;
  - autoplay refused (as in iOS Low Power Mode).
- The film is muted and inline, with no audio track, so it never takes audio focus or stops the user's music. AirPlay and remote playback are off.
- The film pauses when the app goes to the background and resumes when it returns.
- These screens stay dark in both themes. A scrim keeps text readable: it is stronger at the top (behind the wordmark) and at the bottom (behind the form).
- The keyboard can't hide the focused field, because it scrolls into view as the keyboard opens and the panel scrolls.

## Server

`POST /api/coach-code/check {code}` returns only `{ valid, coachName }`. It is rate-limited to 30 checks per 15 minutes per IP, and it creates nothing. Joining still validates the code on the server.

## Analytics

`signup_started` (with role), `coach_code_valid`, `coach_code_invalid`, `signup_completed` and `signin_completed` are raised as in-page `avalen:analytics` events by `src/avalen/analytics.js`. **No analytics service is configured, so nothing is sent anywhere.** Events never carry names, emails, phone numbers or codes.

## Licence

The file names (`6388410-uhd_2160_3840_25fps.mp4`, `6389061-…`) match Pexels downloads.
- **Pexels licence:** free for commercial use in apps and in ads and marketing, with no attribution required.
- **Pexels restrictions:**
  - no implying that people shown endorse the product;
  - no showing identifiable people in a bad light;
  - no selling unaltered copies;
  - no use in a trademark.
- **Not confirmed:** the Pexels pages for these two clips refused automated access, so the source isn't verified. Before ads: confirm both clips on pexels.com. The ropes clip shows a person, so avoid implying that person endorses Avalen.
